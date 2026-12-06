import { Module } from '@nestjs/common';
import { TokenVerifier } from './auth/token-verifier.js';
import { ENV, type Env } from './config/env.js';
import { HealthController } from './health/health.controller.js';
import { JobsController } from './jobs/jobs.controller.js';
import { JobsService } from './jobs/jobs.service.js';
import { MatchesController } from './matches/matches.controller.js';
import {
  EMAIL_SENDER,
  LogSender,
  SendGridSender,
} from './notifications/email-sender.js';
import { NotificationsService } from './notifications/notifications.service.js';
import { ResumesController } from './resumes/resumes.controller.js';
import { ResumesService } from './resumes/resumes.service.js';
import { SwipesController } from './swipes/swipes.controller.js';
import { SwipesService } from './swipes/swipes.service.js';
import { UsersController } from './users/users.controller.js';
import { UsersService } from './users/users.service.js';

@Module({
  controllers: [
    HealthController,
    UsersController,
    ResumesController,
    JobsController,
    SwipesController,
    MatchesController,
  ],
  providers: [
    TokenVerifier,
    UsersService,
    ResumesService,
    JobsService,
    SwipesService,
    NotificationsService,
    {
      provide: EMAIL_SENDER,
      inject: [ENV],
      useFactory: (env: Env) =>
        env.EMAIL_DRIVER === 'sendgrid'
          ? new SendGridSender(env.SENDGRID_API_KEY!, env.EMAIL_FROM)
          : new LogSender(),
    },
  ],
  exports: [TokenVerifier, UsersService],
})
export class FeaturesModule {}
