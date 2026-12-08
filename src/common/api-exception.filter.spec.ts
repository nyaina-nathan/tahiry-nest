import {
  ArgumentsHost,
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiExceptionFilter } from './api-exception.filter.js';

function createHost() {
  const response = {
    status: vi.fn().mockReturnThis(),
    json: vi.fn(),
    setHeader: vi.fn(),
  };
  const host = {
    switchToHttp: () => ({ getResponse: () => response }),
  } as unknown as ArgumentsHost;

  return { response, host };
}

describe('ApiExceptionFilter', () => {
  let filter: ApiExceptionFilter;

  beforeEach(() => {
    filter = new ApiExceptionFilter();
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shapes validation errors with their issues', () => {
    const { response, host } = createHost();

    filter.catch(
      new BadRequestException({
        message: ['email: Invalid email', 'password: Too short'],
        error: 'Bad Request',
      }),
      host,
    );

    expect(response.status).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
    expect(response.json).toHaveBeenCalledWith({
      error: {
        code: 'validation',
        message: 'email: Invalid email; password: Too short',
        details: {
          issues: ['email: Invalid email', 'password: Too short'],
        },
      },
    });
  });

  it('maps a conflict to a 409 body', () => {
    const { response, host } = createHost();

    filter.catch(new ConflictException('Email is already registered.'), host);

    expect(response.status).toHaveBeenCalledWith(HttpStatus.CONFLICT);
    expect(response.json).toHaveBeenCalledWith({
      error: {
        code: 'conflict',
        message: 'Email is already registered.',
      },
    });
  });

  it('adds the bearer challenge on 401', () => {
    const { response, host } = createHost();

    filter.catch(
      new UnauthorizedException('Authentication is missing or invalid.'),
      host,
    );

    expect(response.setHeader).toHaveBeenCalledWith(
      'WWW-Authenticate',
      'Bearer',
    );
    expect(response.json).toHaveBeenCalledWith({
      error: {
        code: 'authentication',
        message: 'Authentication is missing or invalid.',
      },
    });
  });

  it('shapes 429s as the spec RateLimitError', () => {
    const { response, host } = createHost();

    filter.catch(
      new HttpException(
        'Too many requests. Please try again later.',
        HttpStatus.TOO_MANY_REQUESTS,
      ),
      host,
    );

    expect(response.status).toHaveBeenCalledWith(HttpStatus.TOO_MANY_REQUESTS);
    expect(response.json).toHaveBeenCalledWith({
      error: {
        title: 'Too Many Requests',
        message: 'Too many requests. Please try again later.',
        status: 429,
        origin: 'rate_limit',
      },
    });
  });

  it('hides unexpected errors behind a 500 system error', () => {
    const { response, host } = createHost();

    filter.catch(new Error('database exploded'), host);

    expect(response.status).toHaveBeenCalledWith(
      HttpStatus.INTERNAL_SERVER_ERROR,
    );
    expect(response.json).toHaveBeenCalledWith({
      error: {
        code: 'system',
        message: 'An unexpected error occurred.',
      },
    });
  });
});
