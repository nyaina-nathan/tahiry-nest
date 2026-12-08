import { ConfigService } from '@nestjs/config';
import { EmailService } from './email.service.js';

const { mockSend } = vi.hoisted(() => ({ mockSend: vi.fn() }));

vi.mock('resend', () => ({
  Resend: class {
    emails = { send: mockSend };
  },
}));

const FROM = 'Tahiry <no-reply@example.com>';

function createService(overrides: Record<string, string> = {}): EmailService {
  return new EmailService(
    new ConfigService({
      RESEND_API_KEY: 're_test_key',
      EMAIL_FROM: FROM,
      ...overrides,
    }),
  );
}

describe('EmailService', () => {
  beforeEach(() => {
    mockSend.mockReset();
    mockSend.mockResolvedValue({ data: { id: 'email-1' }, error: null });
  });

  it('fails when Resend is not configured', async () => {
    const service = createService({ RESEND_API_KEY: '' });

    await expect(
      service.sendPasswordReset('alice@example.com', 'https://app.example.com'),
    ).rejects.toThrow('RESEND_API_KEY and EMAIL_FROM must be configured.');
    expect(mockSend).not.toHaveBeenCalled();
  });

  it('sends a password reset with the configured sender and both bodies', async () => {
    const service = createService();
    const resetUrl =
      'https://app.example.com/api/auth/password-change/confirm?token=abc123';

    await service.sendPasswordReset('alice@example.com', resetUrl);

    expect(mockSend).toHaveBeenCalledWith(
      expect.objectContaining({
        from: FROM,
        to: 'alice@example.com',
        subject: 'Reset your password',
        html: expect.stringContaining(resetUrl),
        text: expect.stringContaining(resetUrl),
      }),
    );
  });

  it('sends an email-change confirmation', async () => {
    const service = createService();
    const confirmationUrl =
      'https://app.example.com/api/auth/email-change/confirm?token=abc123';

    await service.sendEmailChangeConfirmation(
      'new@example.com',
      confirmationUrl,
    );

    expect(mockSend).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'new@example.com',
        subject: 'Confirm your new email address',
        html: expect.stringContaining(confirmationUrl),
      }),
    );
  });

  it('sends the old-address notice with the new email', async () => {
    const service = createService();

    await service.sendEmailChangedNotice('old@example.com', 'new@example.com');

    expect(mockSend).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'old@example.com',
        subject: 'Your account email address was changed',
        html: expect.stringContaining('new@example.com'),
      }),
    );
  });

  it('surfaces provider errors', async () => {
    const service = createService();
    mockSend.mockResolvedValue({
      data: null,
      error: { message: 'Provider rejected the message' },
    });

    await expect(
      service.sendPasswordReset('alice@example.com', 'https://app.example.com'),
    ).rejects.toThrow('Provider rejected the message');
  });
});
