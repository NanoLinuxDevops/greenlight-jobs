import {
  Body,
  Controller,
  Delete,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/decorators.js';
import { SwipesService } from './swipes.service.js';

const swipeSchema = z.object({
  jobId: z.uuid(),
  direction: z.enum(['right', 'left', 'save']),
});

@Controller('swipes')
export class SwipesController {
  constructor(private readonly swipes: SwipesService) {}

  @Post()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  swipe(
    @CurrentUser() user: AuthUser,
    @Body({ schema: swipeSchema }) body: z.infer<typeof swipeSchema>,
  ) {
    return this.swipes.swipe(user.id, body.jobId, body.direction);
  }

  @Delete(':jobId')
  @HttpCode(204)
  rewind(
    @CurrentUser() user: AuthUser,
    @Param('jobId', ParseUUIDPipe) jobId: string,
  ) {
    return this.swipes.rewind(user.id, jobId);
  }
}
