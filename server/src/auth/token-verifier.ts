import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { ENV, type Env } from '../config/env.js';

export interface VerifiedIdentity {
  uid: string;
  email: string;
}

@Injectable()
export class TokenVerifier {
  constructor(@Inject(ENV) private readonly env: Env) {
    if (env.AUTH_MODE === 'firebase' && getApps().length === 0) {
      // Uses Application Default Credentials (the Cloud Run service account).
      initializeApp({ projectId: env.FIREBASE_PROJECT_ID });
    }
  }

  async verify(token: string): Promise<VerifiedIdentity> {
    if (this.env.AUTH_MODE === 'dev') return this.verifyDevToken(token);

    try {
      const decoded = await getAuth().verifyIdToken(token, true);
      // Application links are emailed, so only verified addresses may receive them.
      if (!decoded.email || !decoded.email_verified) {
        throw new UnauthorizedException('A verified email address is required');
      }
      return { uid: decoded.uid, email: decoded.email };
    } catch (err) {
      if (err instanceof UnauthorizedException) throw err;
      throw new UnauthorizedException('Invalid or expired token');
    }
  }

  async deleteIdentity(uid: string): Promise<void> {
    if (this.env.AUTH_MODE === 'firebase') await getAuth().deleteUser(uid);
  }

  /** Local development only: `dev:<uid>:<email>`. */
  private verifyDevToken(token: string): VerifiedIdentity {
    const [prefix, uid, email] = token.split(':');
    if (prefix !== 'dev' || !uid || !email?.includes('@')) {
      throw new UnauthorizedException('Dev tokens look like dev:<uid>:<email>');
    }
    return { uid, email };
  }
}
