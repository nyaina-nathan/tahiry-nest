import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { configureApp } from '../src/app.setup.js';
import { TokenService } from '../src/auth/token.service.js';
import { EmailRemindersRepository } from '../src/email-reminders/email-reminders.repository.js';
import type { WeeklyReminderRecord } from '../src/email-reminders/email-reminders.types.js';

const USER_ID = '3f2b4c1d-9e8a-4b7c-8d6e-5f4a3b2c1d0e';

describe('Email reminders (e2e)', () => {
  let app: INestApplication<App>;
  let token: string;
  let sequence: number;
  const store = new Map<string, WeeklyReminderRecord>();
  let reminders: Record<string, ReturnType<typeof vi.fn>>;

  function nextReminderId(): string {
    sequence += 1;

    return `00000000-0000-4000-8000-${String(sequence).padStart(12, '0')}`;
  }

  function reminderRequest() {
    return request(app.getHttpServer())
      .get('/api/email-reminders')
      .set('Authorization', `Bearer ${token}`);
  }

  function createReminder(body: Record<string, unknown>) {
    return request(app.getHttpServer())
      .post('/api/email-reminders')
      .set('Authorization', `Bearer ${token}`)
      .send(body);
  }

  beforeAll(async () => {
    process.env.JWT_SECRET = 'e2e-secret-with-enough-entropy';
    process.env.DATABASE_URL =
      'postgresql://postgres:postgres@127.0.0.1:5432/tahiry_test';

    reminders = {
      findByUserId: vi.fn(async (idUser: string) => store.get(idUser) ?? null),
      create: vi.fn(async (idUser: string, dayOfWeek: number, time: Date) => {
        const reminder: WeeklyReminderRecord = {
          id: nextReminderId(),
          idUser,
          dayOfWeek,
          time,
        };

        store.set(idUser, reminder);

        return reminder;
      }),
      update: vi.fn(
        async (idUser: string, data: { dayOfWeek?: number; time?: Date }) => {
          const reminder = store.get(idUser);

          if (!reminder) {
            return null;
          }

          const updated = { ...reminder, ...data };
          store.set(idUser, updated);

          return updated;
        },
      ),
      delete: vi.fn(async (idUser: string) => store.delete(idUser)),
    };

    const { AppModule } = await import('../src/app.module.js');

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(EmailRemindersRepository)
      .useValue(reminders)
      .compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();

    token = await app.get(TokenService).issue(USER_ID);
  });

  beforeEach(() => {
    store.clear();
    sequence = 0;
    vi.clearAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects requests without a bearer token', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/email-reminders')
      .set('X-Forwarded-For', '198.51.100.13')
      .expect(401);

    expect(response.headers['www-authenticate']).toBe('Bearer');
  });

  it('creates a reminder and normalizes the time', async () => {
    const response = await createReminder({
      day_of_week: 1,
      time: '09:30',
    }).expect(201);

    expect(response.body).toEqual({
      id: expect.any(String),
      id_user: USER_ID,
      day_of_week: 1,
      time: '09:30:00',
    });
    expect(response.headers['x-ratelimit-limit']).toBe('60');
    expect(reminders.create).toHaveBeenCalledWith(
      USER_ID,
      1,
      new Date('1970-01-01T09:30:00.000Z'),
    );
  });

  it('rejects a second reminder for the same user', async () => {
    await createReminder({ day_of_week: 1, time: '09:30:00' }).expect(201);

    const response = await createReminder({
      day_of_week: 2,
      time: '10:00:00',
    }).expect(409);

    expect(response.body.error).toMatchObject({
      code: 'conflict',
      message: 'An email reminder already exists for this user.',
    });
  });

  it('returns the reminder', async () => {
    await createReminder({ day_of_week: 3, time: '18:05:00' }).expect(201);

    const response = await reminderRequest().expect(200);

    expect(response.body).toMatchObject({
      id_user: USER_ID,
      day_of_week: 3,
      time: '18:05:00',
    });
    expect(response.headers['x-ratelimit-limit']).toBe('120');
  });

  it('answers 404 before a reminder exists', async () => {
    const response = await reminderRequest().expect(404);

    expect(response.body.error).toMatchObject({
      code: 'not_found',
      message: 'Email reminder not found.',
    });
  });

  it('updates the day, the time, or both', async () => {
    await createReminder({ day_of_week: 1, time: '09:30:00' }).expect(201);

    const day = await request(app.getHttpServer())
      .patch('/api/email-reminders')
      .set('Authorization', `Bearer ${token}`)
      .send({ day_of_week: 4 })
      .expect(200);

    expect(day.body).toMatchObject({ day_of_week: 4, time: '09:30:00' });

    const time = await request(app.getHttpServer())
      .patch('/api/email-reminders')
      .set('Authorization', `Bearer ${token}`)
      .send({ time: '20:15' })
      .expect(200);

    expect(time.body).toMatchObject({ day_of_week: 4, time: '20:15:00' });
  });

  it('rejects an empty patch', async () => {
    await createReminder({ day_of_week: 1, time: '09:30:00' }).expect(201);

    const response = await request(app.getHttpServer())
      .patch('/api/email-reminders')
      .set('Authorization', `Bearer ${token}`)
      .send({})
      .expect(400);

    expect(response.body.error.code).toBe('validation');
  });

  it('rejects an out-of-range day or an invalid time', async () => {
    await createReminder({ day_of_week: 1, time: '09:30:00' }).expect(201);

    await request(app.getHttpServer())
      .patch('/api/email-reminders')
      .set('Authorization', `Bearer ${token}`)
      .send({ day_of_week: 7 })
      .expect(400);

    await request(app.getHttpServer())
      .patch('/api/email-reminders')
      .set('Authorization', `Bearer ${token}`)
      .send({ time: '24:00' })
      .expect(400);

    await createReminder({ day_of_week: -1, time: '09:30:00' }).expect(400);
  });

  it('answers 404 when patching without a reminder', async () => {
    await request(app.getHttpServer())
      .patch('/api/email-reminders')
      .set('Authorization', `Bearer ${token}`)
      .send({ day_of_week: 4 })
      .expect(404);
  });

  it('deletes the reminder and then reports it missing', async () => {
    await createReminder({ day_of_week: 1, time: '09:30:00' }).expect(201);

    await request(app.getHttpServer())
      .delete('/api/email-reminders')
      .set('Authorization', `Bearer ${token}`)
      .expect(204);

    await reminderRequest().expect(404);
  });

  it('answers 404 when deleting a missing reminder', async () => {
    await request(app.getHttpServer())
      .delete('/api/email-reminders')
      .set('Authorization', `Bearer ${token}`)
      .expect(404);
  });
});
