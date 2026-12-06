import {
  Body,
  Controller,
  HttpCode,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { InternalGuard } from '../auth/internal.guard.js';
import { Public } from '../auth/decorators.js';
import { Sweeper } from './sweeper.js';
import { TaskRegistry } from './task-registry.js';

@Public()
@UseGuards(InternalGuard)
@Controller('internal')
export class InternalController {
  constructor(
    private readonly registry: TaskRegistry,
    private readonly sweeper: Sweeper,
  ) {}

  /** Cloud Tasks target. A non-2xx response makes Cloud Tasks retry with backoff. */
  @Post('tasks/:name')
  @HttpCode(204)
  run(@Param('name') name: string, @Body() payload: unknown) {
    return this.registry.dispatch(name, payload);
  }

  /** Cloud Scheduler target (every 5 min): re-enqueues work whose task was lost or exhausted. */
  @Post('cron/sweep')
  sweep() {
    return this.sweeper.sweep();
  }
}
