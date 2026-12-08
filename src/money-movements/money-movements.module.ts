import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { MoneyMovementsController } from './money-movements.controller.js';
import { MoneyMovementsRepository } from './money-movements.repository.js';
import { MoneyMovementsService } from './money-movements.service.js';

@Module({
  imports: [AuthModule],
  controllers: [MoneyMovementsController],
  providers: [MoneyMovementsService, MoneyMovementsRepository],
})
export class MoneyMovementsModule {}
