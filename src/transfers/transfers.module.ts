import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { TransferController } from './transfer.controller.js';
import { TransfersRepository } from './transfers.repository.js';
import { TransfersService } from './transfers.service.js';

@Module({
  imports: [AuthModule],
  controllers: [TransferController],
  providers: [TransfersService, TransfersRepository],
})
export class TransfersModule {}
