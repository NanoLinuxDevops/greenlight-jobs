import { sql } from 'drizzle-orm';
import {
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

const createdAt = () =>
  timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

export const users = pgTable('users', {
  id: uuid().primaryKey().defaultRandom(),
  firebaseUid: text('firebase_uid').notNull().unique(),
  email: text().notNull(),
  createdAt: createdAt(),
});

export const resumeStatus = pgEnum('resume_status', [
  'pending_upload',
  'uploaded',
  'parsed',
  'failed',
]);

export const resumes = pgTable(
  'resumes',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    objectKey: text('object_key').notNull(),
    fileName: text('file_name').notNull(),
    contentType: text('content_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    status: resumeStatus().notNull().default('pending_upload'),
    skills: text()
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    skillKeys: text('skill_keys')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    error: text(),
    createdAt: createdAt(),
    parsedAt: timestamp('parsed_at', { withTimezone: true }),
  },
  (t) => [index('resumes_user_created_idx').on(t.userId, t.createdAt.desc())],
);

export const workMode = pgEnum('work_mode', ['Remote', 'Hybrid', 'On-site']);

export const jobs = pgTable(
  'jobs',
  {
    id: uuid().primaryKey().defaultRandom(),
    externalId: text('external_id').notNull().unique(),
    company: text().notNull(),
    logoColor: text('logo_color').notNull(),
    title: text().notNull(),
    salary: text().notNull(),
    location: text().notNull(),
    workMode: workMode('work_mode').notNull(),
    employmentType: text('employment_type').notNull(),
    skills: text().array().notNull(),
    /** Lower-cased skills, used for matching. */
    skillKeys: text('skill_keys').array().notNull(),
    summary: text().notNull(),
    description: text().notNull(),
    responsibilities: jsonb().$type<string[]>().notNull(),
    requirements: jsonb().$type<string[]>().notNull(),
    applyUrl: text('apply_url').notNull(),
    postedAt: timestamp('posted_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    closedAt: timestamp('closed_at', { withTimezone: true }),
  },
  (t) => [
    index('jobs_skill_keys_gin').using('gin', t.skillKeys),
    index('jobs_open_posted_idx')
      .on(t.postedAt.desc())
      .where(sql`${t.closedAt} is null`),
  ],
);

export const swipeDirection = pgEnum('swipe_direction', [
  'right',
  'left',
  'save',
]);

export const swipes = pgTable(
  'swipes',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    jobId: uuid('job_id')
      .notNull()
      .references(() => jobs.id, { onDelete: 'cascade' }),
    direction: swipeDirection().notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.jobId] }),
    index('swipes_user_direction_idx').on(
      t.userId,
      t.direction,
      t.createdAt.desc(),
    ),
  ],
);

export const emailStatus = pgEnum('email_status', [
  'pending',
  'sending',
  'sent',
  'failed',
]);

export const matches = pgTable(
  'matches',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    jobId: uuid('job_id')
      .notNull()
      .references(() => jobs.id, { onDelete: 'cascade' }),
    matchScore: integer('match_score').notNull(),
    emailStatus: emailStatus('email_status').notNull().default('pending'),
    emailAttempts: integer('email_attempts').notNull().default(0),
    emailSentAt: timestamp('email_sent_at', { withTimezone: true }),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('matches_user_job_uq').on(t.userId, t.jobId),
    index('matches_user_created_idx').on(t.userId, t.createdAt.desc()),
    index('matches_email_pending_idx')
      .on(t.updatedAt)
      .where(sql`${t.emailStatus} in ('pending', 'sending', 'failed')`),
  ],
);

export type User = typeof users.$inferSelect;
export type Resume = typeof resumes.$inferSelect;
export type Job = typeof jobs.$inferSelect;
export type NewJob = typeof jobs.$inferInsert;
export type Match = typeof matches.$inferSelect;
