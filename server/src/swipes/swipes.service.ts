import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, eq } from 'drizzle-orm';
import type { Database } from '../db/database.js';
import { jobs, matches, swipes } from '../db/schema.js';
import { matchScore } from '../jobs/match-score.js';
import { ResumesService } from '../resumes/resumes.service.js';
import { TASK_QUEUE, type TaskQueue } from '../tasks/task-queue.js';

export type SwipeDirection = 'right' | 'left' | 'save';

@Injectable()
export class SwipesService {
  constructor(
    @InjectDrizzle() private readonly db: Database,
    @Inject(TASK_QUEUE) private readonly queue: TaskQueue,
    private readonly resumes: ResumesService,
  ) {}

  /**
   * Records a swipe. Idempotent for retries; a saved job may later be matched or passed.
   * A right swipe creates the match and the email task in one flow: the match row is the outbox,
   * so a lost enqueue is recovered by the sweeper.
   */
  async swipe(userId: string, jobId: string, direction: SwipeDirection) {
    const [job] = await this.db.select().from(jobs).where(eq(jobs.id, jobId));
    if (!job) throw new NotFoundException('Job not found');

    const resume =
      direction === 'right'
        ? await this.resumes.latestParsed(userId)
        : undefined;

    const result = await this.db.transaction(async (tx) => {
      const [existing] = await tx
        .select({ direction: swipes.direction })
        .from(swipes)
        .where(and(eq(swipes.userId, userId), eq(swipes.jobId, jobId)))
        .for('update');

      if (existing && existing.direction === direction)
        return { created: false };
      if (existing && existing.direction !== 'save') {
        throw new ConflictException(
          `Already swiped ${existing.direction}; rewind first`,
        );
      }

      if (existing) {
        await tx
          .update(swipes)
          .set({ direction, createdAt: new Date() })
          .where(and(eq(swipes.userId, userId), eq(swipes.jobId, jobId)));
      } else {
        await tx
          .insert(swipes)
          .values({ userId, jobId, direction })
          .onConflictDoNothing();
      }

      if (direction !== 'right') return { created: true };
      const [match] = await tx
        .insert(matches)
        .values({
          userId,
          jobId,
          matchScore: matchScore(job.skillKeys, resume?.skillKeys ?? []),
        })
        .onConflictDoNothing()
        .returning({ id: matches.id });
      return { created: true, matchId: match?.id };
    });

    if (result.matchId)
      await this.queue.enqueue('send-application-email', {
        matchId: result.matchId,
      });
    return { jobId, direction, matchId: result.matchId ?? null };
  }

  /** Undo the last decision on a job. An already-sent email can't be recalled. */
  async rewind(userId: string, jobId: string) {
    await this.db.transaction(async (tx) => {
      await tx
        .delete(matches)
        .where(and(eq(matches.userId, userId), eq(matches.jobId, jobId)));
      await tx
        .delete(swipes)
        .where(and(eq(swipes.userId, userId), eq(swipes.jobId, jobId)));
    });
  }
}
