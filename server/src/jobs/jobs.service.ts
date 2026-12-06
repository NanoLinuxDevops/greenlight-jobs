import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import {
  and,
  desc,
  eq,
  getTableColumns,
  isNull,
  notExists,
  sql,
} from 'drizzle-orm';
import type { Database } from '../db/database.js';
import { jobs, swipes } from '../db/schema.js';
import { ResumesService } from '../resumes/resumes.service.js';
import { toJobDto } from './job.dto.js';
import { matchScore } from './match-score.js';

@Injectable()
export class JobsService {
  constructor(
    @InjectDrizzle() private readonly db: Database,
    private readonly resumes: ResumesService,
  ) {}

  /**
   * Unswiped open jobs ranked by skill overlap with the user's latest parsed resume.
   * Overlap is computed in Postgres so only `limit` rows leave the database.
   */
  async feed(userId: string, limit: number) {
    const resume = await this.resumes.latestParsed(userId);
    if (!resume) {
      const latest = await this.resumes.latest(userId);
      const processing =
        latest &&
        (latest.status === 'uploaded' || latest.status === 'pending_upload');
      throw new ConflictException({
        code: processing ? 'RESUME_PROCESSING' : 'RESUME_REQUIRED',
        message: processing
          ? 'Your resume is still being processed'
          : 'Upload a resume to get matches',
      });
    }

    // Drizzle expands JS arrays into parameter lists, so build an explicit array literal.
    const userSkills = sql`array[${sql.join(
      resume.skillKeys.map((k) => sql`${k}`),
      sql`, `,
    )}]::text[]`;
    const overlap = sql<number>`cardinality(array(select unnest(${jobs.skillKeys}) intersect select unnest(${userSkills})))`;

    const rows = await this.db
      .select({ job: getTableColumns(jobs), overlap })
      .from(jobs)
      .where(
        and(
          isNull(jobs.closedAt),
          notExists(
            this.db
              .select({ one: sql`1` })
              .from(swipes)
              .where(and(eq(swipes.userId, userId), eq(swipes.jobId, jobs.id))),
          ),
        ),
      )
      .orderBy(desc(overlap), desc(jobs.postedAt))
      .limit(limit);

    return rows
      .map(({ job }) =>
        toJobDto(job, matchScore(job.skillKeys, resume.skillKeys)),
      )
      .sort((a, b) => b.matchScore - a.matchScore);
  }

  async get(userId: string, id: string) {
    const [job] = await this.db.select().from(jobs).where(eq(jobs.id, id));
    if (!job) throw new NotFoundException('Job not found');
    const resume = await this.resumes.latestParsed(userId);
    return toJobDto(job, matchScore(job.skillKeys, resume?.skillKeys ?? []));
  }
}
