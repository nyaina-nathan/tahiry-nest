import {
  Body,
  Controller,
  HttpCode,
  Post,
  Req,
  StreamableFile,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { AUTH_RATE_LIMITS } from '../auth/rate-limit/rate-limit.policies.js';
import { RateLimitScope } from '../auth/rate-limit/rate-limit-scope.decorator.js';
import { TokenService } from '../auth/token.service.js';
import { exportSchema, type ExportPayload } from './exports.schemas.js';
import { ExportsService } from './exports.service.js';

const XLSX_CONTENT_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

@Controller('exports')
export class ExportsController {
  constructor(
    private readonly exports: ExportsService,
    private readonly tokens: TokenService,
  ) {}

  @Post()
  @HttpCode(200)
  @RateLimitScope('user')
  @Throttle({
    default: {
      limit: AUTH_RATE_LIMITS.export.limit,
      ttl: AUTH_RATE_LIMITS.export.ttl,
    },
  })
  async create(
    @Req() request: Request,
    @Body({ schema: exportSchema }) body: ExportPayload,
  ): Promise<StreamableFile> {
    const buffer = await this.exports.create(
      await this.tokens.userIdFromRequest(request),
      body,
    );

    return new StreamableFile(buffer, {
      type: XLSX_CONTENT_TYPE,
      disposition: 'attachment; filename="money-movements.xlsx"',
      length: buffer.length,
    });
  }
}
