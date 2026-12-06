import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { sql } from 'drizzle-orm';
import { Public } from '../auth/decorators.js';
import type { Database } from '../db/database.js';

@Public()
@Controller()
export class HealthController {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  /** Liveness: the process is up. */
  @Get('healthz')
  live() {
    return { status: 'ok' };
  }

  /** Readiness / startup probe: the database is reachable. */
  @Get('readyz')
  async ready() {
    try {
      await this.db.execute(sql`select 1`);
      return { status: 'ok' };
    } catch {
      throw new ServiceUnavailableException({ status: 'db_unavailable' });
    }
  }
}
