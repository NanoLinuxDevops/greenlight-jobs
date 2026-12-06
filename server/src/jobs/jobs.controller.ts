import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { z } from 'zod';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/decorators.js';
import { JobsService } from './jobs.service.js';

const limitSchema = z.coerce.number().int().min(1).max(50).default(20);

@Controller('jobs')
export class JobsController {
  constructor(private readonly jobs: JobsService) {}

  /** The swipe deck. Swiped jobs drop out, so clients just refetch when the deck runs low. */
  @Get('feed')
  feed(
    @CurrentUser() user: AuthUser,
    @Query('limit', { schema: limitSchema }) limit: number,
  ) {
    return this.jobs.feed(user.id, limit);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.jobs.get(user.id, id);
  }
}
