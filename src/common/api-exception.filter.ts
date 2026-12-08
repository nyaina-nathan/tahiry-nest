import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';

const RATE_LIMIT_MESSAGE = 'Too many requests. Please try again later.';

const CODE_BY_STATUS: Record<number, string> = {
  [HttpStatus.BAD_REQUEST]: 'validation',
  [HttpStatus.UNAUTHORIZED]: 'authentication',
  [HttpStatus.FORBIDDEN]: 'forbidden',
  [HttpStatus.NOT_FOUND]: 'not_found',
  [HttpStatus.CONFLICT]: 'conflict',
  [HttpStatus.TOO_MANY_REQUESTS]: 'rate_limit',
};

function codeFor(status: number): string {
  return CODE_BY_STATUS[status] ?? (status >= 500 ? 'system' : 'request');
}

function extractMessage(exception: HttpException, body: unknown): string {
  if (typeof body === 'string') return body;

  if (body && typeof body === 'object') {
    const message = (body as { message?: unknown }).message;

    if (typeof message === 'string') return message;
    if (Array.isArray(message)) {
      return message.filter((item) => typeof item === 'string').join('; ');
    }
  }

  return exception.message;
}

function extractIssues(body: unknown): string[] | undefined {
  if (!body || typeof body !== 'object') return undefined;

  const message = (body as { message?: unknown }).message;

  if (!Array.isArray(message)) return undefined;

  return message.filter((item): item is string => typeof item === 'string');
}

/**
 * Shapes every error like `docs/api/api.yaml`: `{ error: { code, message } }`,
 * except 429s, which use the spec's `RateLimitError` shape.
 */
@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();

    if (exception instanceof HttpException) {
      this.sendHttpException(exception, response);
      return;
    }

    this.logger.error(
      exception instanceof Error
        ? (exception.stack ?? exception.message)
        : String(exception),
    );

    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      error: {
        code: 'system',
        message: 'An unexpected error occurred.',
      },
    });
  }

  private sendHttpException(
    exception: HttpException,
    response: Response,
  ): void {
    const status = exception.getStatus();
    const body = exception.getResponse();

    if (status === HttpStatus.UNAUTHORIZED) {
      response.setHeader('WWW-Authenticate', 'Bearer');
    }

    if (status === HttpStatus.TOO_MANY_REQUESTS) {
      response.status(status).json({
        error: {
          title: 'Too Many Requests',
          message: extractMessage(exception, body) || RATE_LIMIT_MESSAGE,
          status,
          origin: 'rate_limit',
        },
      });
      return;
    }

    const issues = extractIssues(body);

    response.status(status).json({
      error: {
        code: codeFor(status),
        message: extractMessage(exception, body),
        ...(issues ? { details: { issues } } : {}),
      },
    });
  }
}
