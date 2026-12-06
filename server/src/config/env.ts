import { z } from 'zod';

const bool = z
  .enum(['true', 'false'])
  .default('false')
  .transform((v) => v === 'true');

const envSchema = z
  .object({
    NODE_ENV: z
      .enum(['development', 'test', 'production'])
      .default('development'),
    PORT: z.coerce.number().int().default(8080),

    DATABASE_URL: z.string().min(1),
    /** Per-instance pool size. Keep (Cloud Run max instances × this) below Cloud SQL max_connections. */
    DB_POOL_MAX: z.coerce.number().int().min(1).default(5),

    /** `firebase` verifies Firebase ID tokens; `dev` accepts `Bearer dev:<uid>:<email>` (never in production). */
    AUTH_MODE: z.enum(['firebase', 'dev']).default('firebase'),
    FIREBASE_PROJECT_ID: z.string().optional(),

    STORAGE_DRIVER: z.enum(['gcs', 'local']).default('gcs'),
    RESUME_BUCKET: z.string().optional(),
    LOCAL_STORAGE_DIR: z.string().default('.local-storage'),
    /** Public base URL of this API, used to build local dev upload URLs. */
    PUBLIC_API_URL: z.string().url().default('http://localhost:8080'),

    TASKS_DRIVER: z.enum(['cloudtasks', 'inprocess']).default('cloudtasks'),
    GCP_PROJECT: z.string().optional(),
    GCP_REGION: z.string().default('europe-west1'),
    TASKS_EMAIL_QUEUE: z.string().default('application-emails'),
    TASKS_RESUME_QUEUE: z.string().default('resume-parsing'),
    /** Base URL Cloud Tasks / Scheduler call back into (the Cloud Run service URL). */
    TASKS_TARGET_URL: z.string().url().optional(),
    /** Service account Cloud Tasks / Scheduler sign OIDC tokens as; also the only identity allowed on /internal. */
    TASKS_INVOKER_SA: z.string().email().optional(),

    EMAIL_DRIVER: z.enum(['sendgrid', 'log']).default('sendgrid'),
    SENDGRID_API_KEY: z.string().optional(),
    EMAIL_FROM: z.string().email().default('links@greenlight.example'),

    CORS_ORIGINS: z
      .string()
      .default('http://localhost:5173,https://localhost,capacitor://localhost')
      .transform((v) =>
        v
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      ),
    LOG_JSON: bool,
  })
  .superRefine((env, ctx) => {
    const require = (key: keyof typeof env, when: boolean, why: string) => {
      if (when && !env[key])
        ctx.addIssue({
          code: 'custom',
          path: [key],
          message: `required when ${why}`,
        });
    };
    if (env.NODE_ENV === 'production' && env.AUTH_MODE === 'dev') {
      ctx.addIssue({
        code: 'custom',
        path: ['AUTH_MODE'],
        message: 'dev auth is not allowed in production',
      });
    }
    require('FIREBASE_PROJECT_ID', env.AUTH_MODE ===
      'firebase', 'AUTH_MODE=firebase');
    require('RESUME_BUCKET', env.STORAGE_DRIVER ===
      'gcs', 'STORAGE_DRIVER=gcs');
    require('GCP_PROJECT', env.TASKS_DRIVER ===
      'cloudtasks', 'TASKS_DRIVER=cloudtasks');
    require('TASKS_TARGET_URL', env.TASKS_DRIVER ===
      'cloudtasks', 'TASKS_DRIVER=cloudtasks');
    require('TASKS_INVOKER_SA', env.TASKS_DRIVER ===
      'cloudtasks', 'TASKS_DRIVER=cloudtasks');
    require('SENDGRID_API_KEY', env.EMAIL_DRIVER ===
      'sendgrid', 'EMAIL_DRIVER=sendgrid');
  });

export type Env = z.infer<typeof envSchema>;

export const ENV = Symbol('ENV');

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `  ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  return result.data;
}
