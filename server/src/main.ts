import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { CloudLogger } from './cloud-logger.js';
import { loadEnv } from './config/env.js';
import { configureApp } from './configure-app.js';

const env = loadEnv();

const app = await NestFactory.create<NestExpressApplication>(AppModule, {
  // JSON logs on Cloud Run are parsed by Cloud Logging (severity, structured fields).
  logger: new CloudLogger({
    json: env.LOG_JSON,
    colors: !env.LOG_JSON,
    redact: ['authorization', 'password'],
  }),
});
configureApp(app, env);
await app.listen(env.PORT, '0.0.0.0');
