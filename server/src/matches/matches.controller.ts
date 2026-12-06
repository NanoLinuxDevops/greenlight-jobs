import { Controller, Get, Query } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, desc, eq, lt } from 'drizzle-orm';
import { z } from 'zod';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/decorators.js';
import type { Database } from '../db/database.js';
import { jobs, matches, swipes } from '../db/schema.js';
import { toJobDto } from '../jobs/job.dto.js';

const pageSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  /** Keyset cursor: `createdAt` of the last item of the previous page. */
  before: z.iso.datetime().optional(),
});

@Controller()
export class MatchesController {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  @Get('matches')
  async matches(
    @CurrentUser() user: AuthUser,
    @Query({ schema: pageSchema }) page: z.infer<typeof pageSchema>,
  ) {
    const rows = await this.db
      .select({ match: matches, job: jobs })
      .from(matches)
      .innerJoin(jobs, eq(jobs.id, matches.jobId))
      .where(
        and(
          eq(matches.userId, user.id),
          page.before
            ? lt(matches.createdAt, new Date(page.before))
            : undefined,
        ),
      )
      .orderBy(desc(matches.createdAt))
      .limit(page.limit);

    return rows.map(({ match, job }) => ({
      id: match.id,
      matchedAt: match.createdAt,
      emailStatus:
        match.emailStatus === 'sent'
          ? 'sent'
          : match.emailStatus === 'failed'
            ? 'failed'
            : 'sending',
      job: toJobDto(job, match.matchScore),
    }));
  }

  @Get('saved')
  async saved(
    @CurrentUser() user: AuthUser,
    @Query({ schema: pageSchema }) page: z.infer<typeof pageSchema>,
  ) {
    const rows = await this.db
      .select({ savedAt: swipes.createdAt, job: jobs })
      .from(swipes)
      .innerJoin(jobs, eq(jobs.id, swipes.jobId))
      .where(
        and(
          eq(swipes.userId, user.id),
          eq(swipes.direction, 'save'),
          page.before ? lt(swipes.createdAt, new Date(page.before)) : undefined,
        ),
      )
      .orderBy(desc(swipes.createdAt))
      .limit(page.limit);

    return rows.map(({ savedAt, job }) => ({ savedAt, job: toJobDto(job, 0) }));
  }
}
