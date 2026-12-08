import { Module, StandardSchemaValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_PIPE } from '@nestjs/core';
import { minutes, ThrottlerModule } from '@nestjs/throttler';
import { AccountsModule } from './accounts/accounts.module.js';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AuthModule } from './auth/auth.module.js';
import { AuthThrottlerGuard } from './auth/rate-limit/auth-throttler.guard.js';
import { BalanceModule } from './balance/balance.module.js';
import { CategoriesModule } from './categories/categories.module.js';
import { ApiExceptionFilter } from './common/api-exception.filter.js';
import { EmailRemindersModule } from './email-reminders/email-reminders.module.js';
import { ExportsModule } from './exports/exports.module.js';
import { MoneyMovementsModule } from './money-movements/money-movements.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { TransfersModule } from './transfers/transfers.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRoot({
      throttlers: [{ limit: 120, ttl: minutes(1) }],
      errorMessage: 'Too many requests. Please try again later.',
    }),
    PrismaModule,
    AuthModule,
    AccountsModule,
    CategoriesModule,
    MoneyMovementsModule,
    TransfersModule,
    BalanceModule,
    ExportsModule,
    EmailRemindersModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    { provide: APP_PIPE, useClass: StandardSchemaValidationPipe },
    { provide: APP_FILTER, useClass: ApiExceptionFilter },
    { provide: APP_GUARD, useClass: AuthThrottlerGuard },
  ],
})
export class AppModule {}
