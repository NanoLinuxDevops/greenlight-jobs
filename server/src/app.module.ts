import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { DrizzleModule } from '@nestjs/drizzle';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { drizzle } from 'drizzle-orm/node-postgres';
import type { Request } from 'express';
import { AuthGuard } from './auth/auth.guard.js';
import { ConfigModule } from './config/config.module.js';
import { ENV, type Env } from './config/env.js';
import * as schema from './db/schema.js';
import { FeaturesModule } from './features.module.js';
import { StorageModule } from './storage/storage.module.js';
import { TasksModule } from './tasks/tasks.module.js';

@Module({
  imports: [
    ConfigModule,
    DrizzleModule.forRootAsync({
      inject: [ENV],
      useFactory: (env: Env) => ({
        drizzle,
        schema,
        connection: {
          connectionString: env.DATABASE_URL,
          max: env.DB_POOL_MAX,
          idleTimeoutMillis: 30_000,
          connectionTimeoutMillis: 5_000,
        },
      }),
    }),
    // Per user, because many mobile users share one carrier-NAT IP; per IP only on public routes.
    // Limits are per instance; global abuse protection belongs in Cloud Armor (see docs/ARCHITECTURE.md).
    ThrottlerModule.forRoot({
      throttlers: [{ name: 'default', ttl: 60_000, limit: 300 }],
      getTracker: (req) => {
        const { user, ip } = req as Request;
        return user ? `user:${user.id}` : `ip:${ip}`;
      },
    }),
    StorageModule.register(),
    TasksModule,
    FeaturesModule,
  ],
  providers: [
    // Global guards run in this order: authenticate first so the throttler can key on the user.
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule {}
