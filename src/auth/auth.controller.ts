import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Logger,
  Patch,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { resolveFrontendUrl } from '../common/frontend-url.js';
import { AuthService } from './auth.service.js';
import {
  emailChangeSchema,
  loginSchema,
  passwordResetChangeSchema,
  passwordResetSchema,
  registerSchema,
  userPatchSchema,
  type EmailChangePayload,
  type LoginPayload,
  type PasswordResetChangePayload,
  type PasswordResetPayload,
  type RegisterPayload,
  type UserPatchPayload,
} from './auth.schemas.js';
import type { AuthResponse, PublicUser } from './auth.types.js';
import { EmailChangeService } from './email-change.service.js';
import { PasswordResetService } from './password-reset.service.js';
import { AUTH_RATE_LIMITS } from './rate-limit/rate-limit.policies.js';
import { RateLimitScope } from './rate-limit/rate-limit-scope.decorator.js';
import { TokenService } from './token.service.js';

const { register, login, logout, passwordReset, passwordResetChange } =
  AUTH_RATE_LIMITS;

@Controller('auth')
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(
    private readonly auth: AuthService,
    private readonly passwordResetService: PasswordResetService,
    private readonly emailChangeService: EmailChangeService,
    private readonly tokens: TokenService,
    private readonly config: ConfigService,
  ) {}

  @Post('register')
  @Header('Cache-Control', 'no-store')
  @Throttle({
    default: { limit: register.limit, ttl: register.ttl },
  })
  register(
    @Body({ schema: registerSchema }) body: RegisterPayload,
  ): Promise<AuthResponse> {
    return this.auth.register(body);
  }

  @Post('login')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @Throttle({
    default: { limit: login.limit, ttl: login.ttl },
  })
  login(
    @Body({ schema: loginSchema }) body: LoginPayload,
  ): Promise<AuthResponse> {
    return this.auth.login(body);
  }

  @Post('password-reset')
  @HttpCode(202)
  @Throttle({
    default: { limit: passwordReset.limit, ttl: passwordReset.ttl },
  })
  async requestPasswordReset(
    @Body({ schema: passwordResetSchema }) body: PasswordResetPayload,
  ): Promise<void> {
    await this.passwordResetService.requestReset(body.email);
  }

  @Get('password-change/confirm')
  @Throttle({
    default: {
      limit: AUTH_RATE_LIMITS.passwordConfirm.limit,
      ttl: AUTH_RATE_LIMITS.passwordConfirm.ttl,
    },
  })
  async confirmPasswordChange(
    @Query('token') token: string | undefined,
    @Res() response: Response,
  ): Promise<void> {
    let valid = false;

    try {
      valid = await this.passwordResetService.confirm(token);
    } catch (error) {
      this.logUnexpected('Password reset confirmation failed', error);
    }

    const location =
      valid && token
        ? `/password-change?token=${encodeURIComponent(token)}`
        : '/login?isPasswordResetFail=true';

    // TODO(mobile): this redirects into the web app (/password-change or
    // /login). Mobile clients need a deep link or an app-compatible
    // confirmation response instead of a browser redirect.
    setRedirectHeaders(response);
    response.redirect(303, this.frontendUrl(location));
  }

  @Post('password-reset/change')
  @HttpCode(204)
  @Throttle({
    default: {
      limit: passwordResetChange.limit,
      ttl: passwordResetChange.ttl,
    },
  })
  async changePassword(
    @Body({ schema: passwordResetChangeSchema })
    body: PasswordResetChangePayload,
  ): Promise<void> {
    await this.passwordResetService.change(body.token, body.newPassword);
  }

  @Post('email-change')
  @HttpCode(202)
  @RateLimitScope('user')
  @Throttle({
    default: {
      limit: AUTH_RATE_LIMITS.emailChange.limit,
      ttl: AUTH_RATE_LIMITS.emailChange.ttl,
    },
  })
  async requestEmailChange(
    @Req() request: Request,
    @Body({ schema: emailChangeSchema }) body: EmailChangePayload,
  ): Promise<void> {
    const userId = await this.tokens.userIdFromRequest(request);

    await this.emailChangeService.request(userId, body);
  }

  @Get('email-change/confirm')
  @Throttle({
    default: {
      limit: AUTH_RATE_LIMITS.emailConfirm.limit,
      ttl: AUTH_RATE_LIMITS.emailConfirm.ttl,
    },
  })
  async confirmEmailChange(
    @Query('token') token: string | undefined,
    @Res() response: Response,
  ): Promise<void> {
    let success = true;

    try {
      await this.emailChangeService.confirm(token);
    } catch (error) {
      this.logUnexpected('Email change confirmation failed', error);
      success = false;
    }

    // TODO(mobile): this redirects into the web app (/settings). Mobile
    // clients need a deep link or an app-compatible confirmation response
    // instead of a browser redirect.
    setRedirectHeaders(response);
    response.redirect(
      303,
      this.frontendUrl(`/settings?emailChangeSuccess=${success}`),
    );
  }

  @Post('logout')
  @HttpCode(204)
  @Throttle({
    default: { limit: logout.limit, ttl: logout.ttl },
  })
  logout(): void {
    // Stateless JWT: the client discards its token. Nothing to revoke.
  }

  @Get('me')
  @RateLimitScope('user')
  @Throttle({
    default: {
      limit: AUTH_RATE_LIMITS.meRead.limit,
      ttl: AUTH_RATE_LIMITS.meRead.ttl,
    },
  })
  async getCurrentUser(@Req() request: Request): Promise<PublicUser> {
    const userId = await this.tokens.userIdFromRequest(request);

    return this.auth.getById(userId);
  }

  @Patch('me')
  @RateLimitScope('user')
  @Throttle({
    default: {
      limit: AUTH_RATE_LIMITS.meWrite.limit,
      ttl: AUTH_RATE_LIMITS.meWrite.ttl,
    },
  })
  async updateCurrentUser(
    @Req() request: Request,
    @Body({ schema: userPatchSchema }) body: UserPatchPayload,
  ): Promise<PublicUser> {
    const userId = await this.tokens.userIdFromRequest(request);

    return this.auth.update(userId, body);
  }

  private frontendUrl(path: string): string {
    return new URL(path, resolveFrontendUrl(this.config)).toString();
  }

  private logUnexpected(message: string, error: unknown): void {
    this.logger.error(
      `${message}: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`,
    );
  }
}

function setRedirectHeaders(response: Response): void {
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('Referrer-Policy', 'no-referrer');
}
