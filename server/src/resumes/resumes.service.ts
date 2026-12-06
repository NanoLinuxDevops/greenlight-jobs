import {
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleInit,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, desc, eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import type { Database } from '../db/database.js';
import { resumes, type Resume } from '../db/schema.js';
import { extractSkills, skillKey } from '../skills/extract-skills.js';
import { STORAGE, type StorageService } from '../storage/storage.service.js';
import { TASK_QUEUE, type TaskQueue } from '../tasks/task-queue.js';
import { TaskRegistry } from '../tasks/task-registry.js';
import {
  extractResumeText,
  RESUME_TYPES,
  type ResumeContentType,
} from './text-extraction.js';

export const MAX_RESUME_BYTES = 10 * 1024 * 1024;

export const toResumeDto = (r: Resume) => ({
  id: r.id,
  fileName: r.fileName,
  sizeBytes: r.sizeBytes,
  status: r.status,
  skills: r.skills,
  error: r.error,
  createdAt: r.createdAt,
  parsedAt: r.parsedAt,
});

@Injectable()
export class ResumesService implements OnModuleInit {
  private readonly logger = new Logger(ResumesService.name);

  constructor(
    @InjectDrizzle() private readonly db: Database,
    @Inject(STORAGE) private readonly storage: StorageService,
    @Inject(TASK_QUEUE) private readonly queue: TaskQueue,
    private readonly registry: TaskRegistry,
  ) {}

  onModuleInit() {
    this.registry.register('parse-resume', ({ resumeId }) =>
      this.parse(resumeId),
    );
  }

  async createUpload(
    userId: string,
    input: {
      fileName: string;
      contentType: ResumeContentType;
      sizeBytes: number;
    },
  ) {
    const id = randomUUID();
    const objectKey = `resumes/${userId}/${id}${RESUME_TYPES[input.contentType]}`;
    const [resume] = await this.db
      .insert(resumes)
      .values({ id, userId, objectKey, ...input })
      .returning();
    const upload = await this.storage.createUploadUrl(
      objectKey,
      input.contentType,
      MAX_RESUME_BYTES,
    );
    return { resume: toResumeDto(resume), upload };
  }

  async complete(userId: string, id: string) {
    const resume = await this.getOwned(userId, id);
    if (resume.status !== 'pending_upload') return toResumeDto(resume);
    if (!(await this.storage.exists(resume.objectKey)))
      throw new ConflictException('File has not been uploaded yet');

    const [updated] = await this.db
      .update(resumes)
      .set({ status: 'uploaded' })
      .where(eq(resumes.id, id))
      .returning();
    await this.queue.enqueue('parse-resume', { resumeId: id });
    return toResumeDto(updated);
  }

  async get(userId: string, id: string) {
    return toResumeDto(await this.getOwned(userId, id));
  }

  /** Latest resume of the user, whatever its status. */
  async latest(userId: string): Promise<Resume | undefined> {
    const [row] = await this.db
      .select()
      .from(resumes)
      .where(and(eq(resumes.userId, userId)))
      .orderBy(desc(resumes.createdAt))
      .limit(1);
    return row;
  }

  /** Latest successfully parsed resume; matching uses its skills. */
  async latestParsed(userId: string): Promise<Resume | undefined> {
    const [row] = await this.db
      .select()
      .from(resumes)
      .where(and(eq(resumes.userId, userId), eq(resumes.status, 'parsed')))
      .orderBy(desc(resumes.createdAt))
      .limit(1);
    return row;
  }

  private async parse(resumeId: string) {
    const [resume] = await this.db
      .select()
      .from(resumes)
      .where(eq(resumes.id, resumeId));
    if (!resume || resume.status !== 'uploaded') return;

    // Storage errors propagate so the task is retried; unreadable files are a permanent failure.
    const data = await this.storage.download(resume.objectKey);
    let text: string;
    try {
      text = await extractResumeText(data, resume.contentType);
    } catch (err) {
      this.logger.warn({
        msg: 'resume.unreadable',
        resumeId,
        err: String(err),
      });
      await this.db
        .update(resumes)
        .set({
          status: 'failed',
          error: 'We could not read this file. Try exporting it again as PDF.',
        })
        .where(eq(resumes.id, resumeId));
      return;
    }

    const skills = extractSkills(text);
    await this.db
      .update(resumes)
      .set({
        status: 'parsed',
        skills,
        skillKeys: skills.map(skillKey),
        parsedAt: new Date(),
        error: null,
      })
      .where(eq(resumes.id, resumeId));
    this.logger.log({ msg: 'resume.parsed', resumeId, skills: skills.length });
  }

  private async getOwned(userId: string, id: string) {
    const [resume] = await this.db
      .select()
      .from(resumes)
      .where(and(eq(resumes.id, id), eq(resumes.userId, userId)));
    if (!resume) throw new NotFoundException('Resume not found');
    return resume;
  }
}
