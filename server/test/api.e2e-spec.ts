import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { rm } from 'node:fs/promises';
import request from 'supertest';
import { makePdf } from './pdf.js';

// Requires Postgres (docker compose up -d) and DATABASE_URL; runs against the real schema.
Object.assign(process.env, {
  NODE_ENV: 'test',
  AUTH_MODE: 'dev',
  STORAGE_DRIVER: 'local',
  LOCAL_STORAGE_DIR: '.local-storage-test',
  TASKS_DRIVER: 'inprocess',
  EMAIL_DRIVER: 'log',
  DATABASE_URL:
    process.env.DATABASE_URL ??
    'postgres://greenlight:greenlight@localhost:5432/greenlight',
});

const { AppModule } = await import('../src/app.module.js');
const { configureApp } = await import('../src/configure-app.js');
const { loadEnv } = await import('../src/config/env.js');
const { TASK_QUEUE } = await import('../src/tasks/task-queue.js');
const { EMAIL_SENDER } = await import('../src/notifications/email-sender.js');
type InProcessQueue = import('../src/tasks/in-process.queue.js').InProcessQueue;
type LogSender = import('../src/notifications/email-sender.js').LogSender;

const RESUME_TEXT = 'ReactJS design systems, TypeScript, WCAG, Figma';

describe('Greenlight API (e2e)', () => {
  let app: INestApplication;
  let queue: InProcessQueue;
  let mailer: LogSender;
  const alice = 'Bearer dev:alice:alice@example.com';
  const bob = 'Bearer dev:bob:bob@example.com';
  const api = () => request(app.getHttpServer());

  beforeAll(async () => {
    const db = drizzle({
      connection: { connectionString: process.env.DATABASE_URL!, max: 1 },
    });
    await migrate(db, { migrationsFolder: 'drizzle' });
    await db.execute(sql`truncate users cascade`);
    await db.$client.end();

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = configureApp(
      moduleRef.createNestApplication<NestExpressApplication>(),
      loadEnv(),
    );
    await app.init();
    queue = app.get(TASK_QUEUE);
    mailer = app.get(EMAIL_SENDER, { strict: false });
  });

  afterAll(async () => {
    await app?.close();
    await rm('.local-storage-test', { recursive: true, force: true });
  });

  async function uploadResume(auth: string, pdf: Buffer) {
    const created = await api()
      .post('/resumes')
      .set('Authorization', auth)
      .send({
        fileName: 'resume.pdf',
        contentType: 'application/pdf',
        sizeBytes: pdf.length,
      })
      .expect(201);
    const { pathname, search } = new URL(created.body.upload.url);
    await api()
      .put(pathname + search)
      .set('Content-Type', 'application/pdf')
      .send(pdf)
      .expect(200);
    await api()
      .post(`/resumes/${created.body.resume.id}/complete`)
      .set('Authorization', auth)
      .expect(201);
    await queue.drain();
    return created.body.resume.id as string;
  }

  it('serves health checks publicly and requires auth elsewhere', async () => {
    await api().get('/healthz').expect(200);
    await api().get('/readyz').expect(200);
    await api().get('/me').expect(401);
    await api()
      .get('/me')
      .set('Authorization', 'Bearer not-a-dev-token')
      .expect(401);
  });

  it('asks for a resume before serving the feed', async () => {
    const res = await api()
      .get('/jobs/feed')
      .set('Authorization', alice)
      .expect(409);
    expect(res.body.code).toBe('RESUME_REQUIRED');
  });

  it('parses an uploaded resume and ranks the feed by skill overlap', async () => {
    const resumeId = await uploadResume(alice, makePdf(RESUME_TEXT));

    const resume = await api()
      .get(`/resumes/${resumeId}`)
      .set('Authorization', alice)
      .expect(200);
    expect(resume.body.status).toBe('parsed');
    expect(resume.body.skills).toEqual(
      expect.arrayContaining([
        'React',
        'TypeScript',
        'Design Systems',
        'Accessibility',
        'Figma',
      ]),
    );

    const feed = await api()
      .get('/jobs/feed?limit=5')
      .set('Authorization', alice)
      .expect(200);
    expect(feed.body).toHaveLength(5);
    expect(feed.body[0]).toMatchObject({
      company: 'Verdant Labs',
      matchScore: 99,
    });
    const scores = feed.body.map((j: { matchScore: number }) => j.matchScore);
    expect(scores).toEqual([...scores].sort((a, b) => b - a));

    await api()
      .get(`/resumes/${resumeId}`)
      .set('Authorization', bob)
      .expect(404);
  });

  it('matches on a right swipe, emails the link once, and supports rewind', async () => {
    const [top] = (await api().get('/jobs/feed').set('Authorization', alice))
      .body;

    const swipe = await api()
      .post('/swipes')
      .set('Authorization', alice)
      .send({ jobId: top.id, direction: 'right' });
    expect(swipe.status).toBe(201);
    expect(swipe.body.matchId).toEqual(expect.any(String));
    // Client retries are idempotent and don't send a second email.
    await api()
      .post('/swipes')
      .set('Authorization', alice)
      .send({ jobId: top.id, direction: 'right' })
      .expect(201);
    await queue.drain();

    expect(mailer.sent).toHaveLength(1);
    expect(mailer.sent[0]).toMatchObject({ to: 'alice@example.com' });
    expect(mailer.sent[0].html).toContain(top.applyUrl);

    const matches = await api()
      .get('/matches')
      .set('Authorization', alice)
      .expect(200);
    expect(matches.body).toEqual([
      expect.objectContaining({
        emailStatus: 'sent',
        job: expect.objectContaining({ id: top.id }),
      }),
    ]);

    const feedAfter = (
      await api().get('/jobs/feed').set('Authorization', alice)
    ).body;
    expect(feedAfter.map((j: { id: string }) => j.id)).not.toContain(top.id);
    await api()
      .post('/swipes')
      .set('Authorization', alice)
      .send({ jobId: top.id, direction: 'left' })
      .expect(409);

    await api()
      .delete(`/swipes/${top.id}`)
      .set('Authorization', alice)
      .expect(204);
    expect(
      (await api().get('/matches').set('Authorization', alice)).body,
    ).toEqual([]);
    expect(
      (await api().get('/jobs/feed').set('Authorization', alice)).body[0].id,
    ).toBe(top.id);
  });

  it('lets a saved job be matched later', async () => {
    const [, second] = (
      await api().get('/jobs/feed').set('Authorization', alice)
    ).body;
    await api()
      .post('/swipes')
      .set('Authorization', alice)
      .send({ jobId: second.id, direction: 'save' })
      .expect(201);
    expect(
      (await api().get('/saved').set('Authorization', alice)).body,
    ).toHaveLength(1);

    await api()
      .post('/swipes')
      .set('Authorization', alice)
      .send({ jobId: second.id, direction: 'right' })
      .expect(201);
    await queue.drain();
    expect(
      (await api().get('/saved').set('Authorization', alice)).body,
    ).toHaveLength(0);
    expect(
      (await api().get('/matches').set('Authorization', alice)).body,
    ).toHaveLength(1);
  });

  it('rejects invalid input', async () => {
    await api()
      .post('/swipes')
      .set('Authorization', alice)
      .send({ jobId: 'nope', direction: 'up' })
      .expect(400);
    await api()
      .post('/resumes')
      .set('Authorization', alice)
      .send({
        fileName: 'cv.exe',
        contentType: 'application/x-msdownload',
        sizeBytes: 10,
      })
      .expect(400);
  });

  it('rate-limits per user, not per shared IP', async () => {
    const carol = 'Bearer dev:carol:carol@example.com';
    const dave = 'Bearer dev:dave:dave@example.com';
    const invalidSwipe = (auth: string) =>
      api().post('/swipes').set('Authorization', auth).send({});
    for (let i = 0; i < 60; i++) await invalidSwipe(carol).expect(400);
    await invalidSwipe(carol).expect(429);
    await invalidSwipe(dave).expect(400);
  });

  it('deletes the account and its data', async () => {
    await api().delete('/me').set('Authorization', alice).expect(204);
    // A fresh token for the same identity starts over with no resume or matches.
    await api().get('/jobs/feed').set('Authorization', alice).expect(409);
    expect(
      (await api().get('/matches').set('Authorization', alice)).body,
    ).toEqual([]);
  });
});
