import { Inject, Injectable, Logger } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, eq, inArray, lt } from 'drizzle-orm';
import type { Database } from '../db/database.js';
import { matches, resumes } from '../db/schema.js';
import { TASK_QUEUE, type TaskQueue } from './task-queue.js';

const STALE_AFTER_MS = 10 * 60_000;
const MAX_EMAIL_ATTEMPTS = 5;
const BATCH = 200;

/**
 * Safety net for the "commit then enqueue" pattern: if the process dies between the DB commit
 * and the enqueue, or Cloud Tasks gives up, the row is still pending and gets re-enqueued here.
 */
@Injectable()
export class Sweeper {
  private readonly logger = new Logger(Sweeper.name);

  constructor(
    @InjectDrizzle() private readonly db: Database,
    @Inject(TASK_QUEUE) private readonly queue: TaskQueue,
  ) {}

  async sweep() {
    const cutoff = new Date(Date.now() - STALE_AFTER_MS);

    const staleMatches = await this.db
      .select({ id: matches.id })
      .from(matches)
      .where(
        and(
          inArray(matches.emailStatus, ['pending', 'sending', 'failed']),
          lt(matches.updatedAt, cutoff),
          lt(matches.emailAttempts, MAX_EMAIL_ATTEMPTS),
        ),
      )
      .limit(BATCH);
    for (const m of staleMatches)
      await this.queue.enqueue('send-application-email', { matchId: m.id });

    const staleResumes = await this.db
      .select({ id: resumes.id })
      .from(resumes)
      .where(and(eq(resumes.status, 'uploaded'), lt(resumes.createdAt, cutoff)))
      .limit(BATCH);
    for (const r of staleResumes)
      await this.queue.enqueue('parse-resume', { resumeId: r.id });

    const result = {
      emails: staleMatches.length,
      resumes: staleResumes.length,
    };
    this.logger.log({ msg: 'sweep.done', ...result });
    return result;
  }
}
