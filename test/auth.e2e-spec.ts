import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { configureApp } from '../src/app.setup.js';
import { PasswordResetTokensRepository } from '../src/auth/password-reset-tokens.repository.js';
import { UsersRepository } from '../src/auth/users.repository.js';
import { EmailService } from '../src/email/email.service.js';

const USER_ID = '3f2b4c1d-9e8a-4b7c-8d6e-5f4a3b2c1d0e';
const PASSWORD = 'password123';

describe('Auth (e2e)', () => {
  let app: INestApplication<App>;
  let passwordHash: string;
  let usersRepository: Record<string, ReturnType<typeof vi.fn>>;
  let passwordResetTokens: Record<string, ReturnType<typeof vi.fn>>;

  beforeAll(async () => {
    process.env.JWT_SECRET = 'e2e-secret-with-enough-entropy';
    process.env.FRONTEND_URL = 'https://app.example.com';
    process.env.DATABASE_URL =
      'postgresql://postgres:postgres@127.0.0.1:5432/tahiry_test';

    passwordHash = await bcrypt.hash(PASSWORD, 4);

    const user = {
      id: USER_ID,
      username: 'alice',
      email: 'alice@example.com',
      currency: 'USD',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
    };

    usersRepository = {
      findPublicByEmail: vi.fn(async (email: string) =>
        email === user.email ? user : null,
      ),
      findCredentialsByEmail: vi.fn(async (email: string) =>
        email === user.email ? { ...user, passwordHash } : null,
      ),
      findPublicById: vi.fn(async (id: string) =>
        id === user.id ? user : null,
      ),
      findWithPasswordById: vi.fn(async (id: string) =>
        id === user.id ? { ...user, passwordHash } : null,
      ),
      emailExists: vi.fn(
        async (email: string) => email === 'taken@example.com',
      ),
      createWithDefaultAccount: vi.fn(async (data: Record<string, string>) => ({
        ...user,
        username: data.username,
        email: data.email,
        currency: data.currency,
      })),
      update: vi.fn(async (_id: string, patch: Record<string, string>) => ({
        ...user,
        ...patch,
      })),
      savePendingEmail: vi.fn(async () => undefined),
      clearPendingEmail: vi.fn(async () => undefined),
      applyEmailChange: vi.fn(async () => ({ status: 'invalid' })),
    };

    passwordResetTokens = {
      create: vi.fn(async () => undefined),
      delete: vi.fn(async () => undefined),
      findValid: vi.fn(async () => null),
      consumeAndUpdatePassword: vi.fn(async () => true),
    };

    const emailService = {
      sendPasswordReset: vi.fn(async () => undefined),
      sendEmailChangeConfirmation: vi.fn(async () => undefined),
      sendEmailChangedNotice: vi.fn(async () => undefined),
    };

    const { AppModule } = await import('../src/app.module.js');

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(UsersRepository)
      .useValue(usersRepository)
      .overrideProvider(PasswordResetTokensRepository)
      .useValue(passwordResetTokens)
      .overrideProvider(EmailService)
      .useValue(emailService)
      .compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('registers a user and returns a bearer token', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/auth/register')
      .set('X-Forwarded-For', '203.0.113.10')
      .send({
        username: 'alice',
        email: 'alice@example.com',
        password: PASSWORD,
        currency: 'USD',
      })
      .expect(201);

    expect(response.body.token).toEqual(expect.any(String));
    expect(response.body.user).toMatchObject({
      id: USER_ID,
      username: 'alice',
      email: 'alice@example.com',
      currency: 'USD',
    });
    expect(response.body.user).not.toHaveProperty('passwordHash');
    expect(response.headers['set-cookie']).toBeUndefined();
    expect(response.headers['x-ratelimit-limit']).toBe('5');
    expect(response.headers['x-ratelimit-remaining']).toBe('4');
    expect(Number(response.headers['x-ratelimit-reset'])).toBeGreaterThan(
      Math.ceil(Date.now() / 1000),
    );
    expect(response.headers['cache-control']).toBe('no-store');
  });

  it('returns the spec validation shape for a bad body', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/auth/register')
      .set('X-Forwarded-For', '203.0.113.11')
      .send({ username: '', email: 'not-an-email', password: 'short' })
      .expect(400);

    expect(response.body.error.code).toBe('validation');
    expect(typeof response.body.error.message).toBe('string');
    expect(response.body.error.details.issues.length).toBeGreaterThan(0);
  });

  it('authenticates with the bearer token', async () => {
    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('X-Forwarded-For', '203.0.113.12')
      .send({ email: 'alice@example.com', password: PASSWORD })
      .expect(200);

    const response = await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${login.body.token}`)
      .expect(200);

    expect(response.body).toMatchObject({
      id: USER_ID,
      username: 'alice',
      email: 'alice@example.com',
      currency: 'USD',
    });
  });

  it('rejects a missing bearer token with a challenge', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('X-Forwarded-For', '203.0.113.13')
      .expect(401);

    expect(response.headers['www-authenticate']).toBe('Bearer');
    expect(response.body.error.code).toBe('authentication');
  });

  it('rejects invalid credentials', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('X-Forwarded-For', '203.0.113.14')
      .send({ email: 'alice@example.com', password: 'wrong-password' })
      .expect(401);

    expect(response.body.error.message).toBe('Invalid email or password.');
  });

  it('updates the current user', async () => {
    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('X-Forwarded-For', '203.0.113.15')
      .send({ email: 'alice@example.com', password: PASSWORD })
      .expect(200);

    const response = await request(app.getHttpServer())
      .patch('/api/auth/me')
      .set('Authorization', `Bearer ${login.body.token}`)
      .send({ currency: 'EUR' })
      .expect(200);

    expect(response.body.currency).toBe('EUR');
  });

  it('accepts a password reset request without revealing the account', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/password-reset')
      .set('X-Forwarded-For', '203.0.113.16')
      .send({ email: 'alice@example.com' })
      .expect(202);

    await request(app.getHttpServer())
      .post('/api/auth/password-reset')
      .set('X-Forwarded-For', '203.0.113.17')
      .send({ email: 'nobody@example.com' })
      .expect(202);

    expect(passwordResetTokens.create).toHaveBeenCalledTimes(1);
  });

  it('redirects to login for an invalid password reset token', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/auth/password-change/confirm')
      .set('X-Forwarded-For', '203.0.113.18')
      .query({ token: 'not-a-valid-token' })
      .expect(303);

    expect(response.headers.location).toBe(
      'https://app.example.com/login?isPasswordResetFail=true',
    );
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.headers['referrer-policy']).toBe('no-referrer');
  });

  it('rejects an email change with the wrong password', async () => {
    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('X-Forwarded-For', '203.0.113.19')
      .send({ email: 'alice@example.com', password: PASSWORD })
      .expect(200);

    const response = await request(app.getHttpServer())
      .post('/api/auth/email-change')
      .set('Authorization', `Bearer ${login.body.token}`)
      .send({
        newEmail: 'new@example.com',
        currentPassword: 'wrong-password',
      })
      .expect(401);

    expect(response.body.error.message).toBe('Current password is incorrect.');
  });

  it('logs out with 204', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/logout')
      .set('X-Forwarded-For', '203.0.113.20')
      .expect(204);
  });

  it('rate limits repeated requests with the spec headers and body', async () => {
    const server = app.getHttpServer();
    let lastResponse: request.Response | undefined;

    for (let attempt = 0; attempt < 6; attempt += 1) {
      lastResponse = await request(server)
        .post('/api/auth/password-reset')
        .set('X-Forwarded-For', '203.0.113.99')
        .send({ email: 'nobody@example.com' });
    }

    expect(lastResponse?.status).toBe(429);
    expect(lastResponse?.headers['x-ratelimit-limit']).toBe('5');
    expect(lastResponse?.headers['x-ratelimit-remaining']).toBe('0');
    expect(Number(lastResponse?.headers['x-ratelimit-reset'])).toBeGreaterThan(
      Math.ceil(Date.now() / 1000),
    );
    expect(Number(lastResponse?.headers['retry-after'])).toBeGreaterThan(0);
    expect(lastResponse?.body.error).toMatchObject({
      title: 'Too Many Requests',
      status: 429,
      origin: 'rate_limit',
    });
  });
});
