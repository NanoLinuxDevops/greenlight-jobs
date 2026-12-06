import { Inject, Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, eq, inArray, lt, or, sql } from 'drizzle-orm';
import type { Database } from '../db/database.js';
import { jobs, matches, users } from '../db/schema.js';
import { TaskRegistry } from '../tasks/task-registry.js';
import { applicationEmail } from './application-email.js';
import { EMAIL_SENDER, type EmailSender } from './email-sender.js';

const SENDING_LEASE_MS = 10 * 60_000;

@Injectable()
export class NotificationsService implements OnModuleInit {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    @InjectDrizzle() private readonly db: Database,
    @Inject(EMAIL_SENDER) private readonly sender: EmailSender,
    private readonly registry: TaskRegistry,
  ) {}

  onModuleInit() {
    this.registry.register('send-application-email', ({ matchId }) =>
      this.sendApplicationEmail(matchId),
    );
  }

  /**
   * Claims the match with a conditional update so duplicate task deliveries send at most once
   * (a crash after sending but before marking "sent" can still resend after the lease expires).
   */
  async sendApplicationEmail(matchId: string) {
    const [claimed] = await this.db
      .update(matches)
      .set({
        emailStatus: 'sending',
        emailAttempts: sql`${matches.emailAttempts} + 1`,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(matches.id, matchId),
          or(
            inArray(matches.emailStatus, ['pending', 'failed']),
            and(
              eq(matches.emailStatus, 'sending'),
              lt(matches.updatedAt, new Date(Date.now() - SENDING_LEASE_MS)),
            ),
          ),
        ),
      )
      .returning();
    if (!claimed) return; // already sent, in flight, or rewound

    const [row] = await this.db
      .select({ job: jobs, email: users.email })
      .from(jobs)
      .innerJoin(users, eq(users.id, claimed.userId))
      .where(eq(jobs.id, claimed.jobId));
    if (!row) return;

    try {
      await this.sender.send(
        applicationEmail(row.email, row.job, claimed.matchScore),
      );
    } catch (err) {
      await this.db
        .update(matches)
        .set({ emailStatus: 'failed', updatedAt: new Date() })
        .where(eq(matches.id, matchId));
      throw err; // let Cloud Tasks retry with backoff
    }

    await this.db
      .update(matches)
      .set({
        emailStatus: 'sent',
        emailSentAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(matches.id, matchId));
    this.logger.log({ msg: 'email.sent', matchId });
  }
}
