import { StandardSchemaValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Env } from './config/env.js';

/** Shared by main.ts and e2e tests so both run the same HTTP setup. */
export function configureApp(app: NestExpressApplication, env: Env) {
  // Cloud Run has exactly one proxy hop; trusting more would let clients spoof req.ip via X-Forwarded-For.
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.enableCors({ origin: env.CORS_ORIGINS, maxAge: 3600 });
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  app.enableShutdownHooks();
  return app;
}
