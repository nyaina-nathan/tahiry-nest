import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { EmailRemindersController } from './email-reminders.controller.js';
import { EmailRemindersRepository } from './email-reminders.repository.js';
import { EmailRemindersService } from './email-reminders.service.js';

@Module({
  imports: [AuthModule],
  controllers: [EmailRemindersController],
  providers: [EmailRemindersService, EmailRemindersRepository],
})
export class EmailRemindersModule {}
