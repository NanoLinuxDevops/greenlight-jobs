// Applies SQL migrations from ./drizzle. Runs as a Cloud Run Job before each deploy.
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { resolve } from 'node:path';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is required');

const db = drizzle({ connection: { connectionString: url, max: 1 } });
await migrate(db, {
  migrationsFolder: resolve(process.env.MIGRATIONS_DIR ?? 'drizzle'),
});
await db.$client.end();
console.log('Migrations applied');
