import {
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import type { Request } from 'express';
import { OAuth2Client } from 'google-auth-library';
import { ENV, type Env } from '../config/env.js';

/**
 * Protects /internal routes called by Cloud Tasks and Cloud Scheduler.
 * They send a Google-signed OIDC token for TASKS_INVOKER_SA with the service URL as audience.
 */
@Injectable()
export class InternalGuard implements CanActivate {
  private readonly client = new OAuth2Client();

  constructor(@Inject(ENV) private readonly env: Env) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    if (
      this.env.TASKS_DRIVER === 'inprocess' &&
      this.env.NODE_ENV !== 'production'
    )
      return true;

    const req = ctx.switchToHttp().getRequest<Request>();
    const token = req.headers.authorization?.replace(/^Bearer /, '');
    if (!token) throw new UnauthorizedException();

    const ticket = await this.client
      .verifyIdToken({ idToken: token, audience: this.env.TASKS_TARGET_URL })
      .catch(() => {
        throw new UnauthorizedException();
      });
    const payload = ticket.getPayload();
    if (
      !payload ||
      payload.email !== this.env.TASKS_INVOKER_SA ||
      !payload.email_verified
    ) {
      throw new ForbiddenException();
    }
    return true;
  }
}
