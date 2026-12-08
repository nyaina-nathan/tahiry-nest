import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Resend } from 'resend';
import {
  buildEmailChangeEmail,
  buildEmailChangedNotice,
} from './email-change-email.js';
import { buildPasswordResetEmail } from './password-reset-email.js';

const PASSWORD_RESET_SUBJECT = 'Reset your password';
const EMAIL_CHANGE_SUBJECT = 'Confirm your new email address';
const EMAIL_CHANGED_SUBJECT = 'Your account email address was changed';

export type EmailMessage = {
  to: string;
  subject: string;
  html: string;
  text: string;
};

@Injectable()
export class EmailService {
  constructor(private readonly config: ConfigService) {}

  async sendPasswordReset(to: string, resetUrl: string): Promise<void> {
    const email = buildPasswordResetEmail(resetUrl);

    await this.send({
      to,
      subject: PASSWORD_RESET_SUBJECT,
      html: email.html,
      text: email.text,
    });
  }

  async sendEmailChangeConfirmation(
    to: string,
    confirmationUrl: string,
  ): Promise<void> {
    const email = buildEmailChangeEmail(confirmationUrl);

    await this.send({
      to,
      subject: EMAIL_CHANGE_SUBJECT,
      html: email.html,
      text: email.text,
    });
  }

  async sendEmailChangedNotice(to: string, newEmail: string): Promise<void> {
    const email = buildEmailChangedNotice(newEmail);

    await this.send({
      to,
      subject: EMAIL_CHANGED_SUBJECT,
      html: email.html,
      text: email.text,
    });
  }

  private async send(message: EmailMessage): Promise<void> {
    const apiKey = this.config.get<string>('RESEND_API_KEY');
    const from = this.config.get<string>('EMAIL_FROM');

    if (!apiKey || !from) {
      throw new Error('RESEND_API_KEY and EMAIL_FROM must be configured.');
    }

    const resend = new Resend(apiKey);
    const result = await resend.emails.send({ from, ...message });

    if (result.error) {
      throw new Error(result.error.message);
    }
  }
}
