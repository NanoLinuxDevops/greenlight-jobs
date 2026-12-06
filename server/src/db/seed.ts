// Upserts demo jobs from seed/jobs.json. Production jobs come from an ingestion pipeline (see docs/ARCHITECTURE.md).
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { skillKey } from '../skills/extract-skills.js';
import { jobs, type NewJob } from './schema.js';

type SeedJob = Omit<NewJob, 'skillKeys' | 'postedAt'> & {
  postedDaysAgo: number;
};

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is required');

const seed = JSON.parse(
  await readFile(resolve('seed/jobs.json'), 'utf8'),
) as SeedJob[];
const db = drizzle({ connection: { connectionString: url, max: 1 } });

const rows = seed.map(({ postedDaysAgo, ...job }) => ({
  ...job,
  skillKeys: job.skills.map(skillKey),
  postedAt: new Date(Date.now() - postedDaysAgo * 86_400_000),
}));

await db
  .insert(jobs)
  .values(rows)
  .onConflictDoUpdate({
    target: jobs.externalId,
    set: Object.fromEntries(
      Object.keys(rows[0])
        .filter((k) => k !== 'externalId')
        .map((k) => [
          k,
          sql.raw(`excluded.${jobs[k as keyof typeof jobs.$inferInsert].name}`),
        ]),
    ),
  });
await db.$client.end();
console.log(`Seeded ${rows.length} jobs`);
