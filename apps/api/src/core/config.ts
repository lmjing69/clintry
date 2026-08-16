import 'dotenv/config';
import { z } from 'zod';

/**
 * Validated environment configuration.
 * The app refuses to start on a missing or placeholder secret.
 */
const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),

  DATABASE_URL: z.string().min(1),
  TEST_DATABASE_URL: z.string().min(1).optional(),

  JWT_ACCESS_SECRET: z
    .string()
    .min(32, 'JWT_ACCESS_SECRET must be at least 32 characters')
    .refine((s) => s !== 'CHANGE_ME', 'JWT_ACCESS_SECRET must not be the placeholder value'),
  REFRESH_TOKEN_PEPPER: z
    .string()
    .min(32, 'REFRESH_TOKEN_PEPPER must be at least 32 characters')
    .refine((s) => s !== 'CHANGE_ME', 'REFRESH_TOKEN_PEPPER must not be the placeholder value'),
  ACCESS_TOKEN_TTL: z.string().default('15m'),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),

  CLINIC_NAME: z.string().min(1).default('Clintry'),
  CLINIC_TIMEZONE: z.string().default('Asia/Kolkata'),
  CANCELLATION_CUTOFF_HOURS: z.coerce.number().nonnegative().default(4),

  WEB_ORIGIN: z.string().url(),
  COOKIE_DOMAIN: z.string().min(1),

  CONSENT_NOTICE_VERSION: z.string().min(1),
  GRIEVANCE_OFFICER_EMAIL: z.string().email(),
});

function loadConfig() {
  const env = { ...process.env };
  if (env.NODE_ENV === 'test') {
    env.DATABASE_URL = env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/clintry_test';
    env.JWT_ACCESS_SECRET = env.JWT_ACCESS_SECRET || 'test_jwt_access_secret_at_least_32_chars_long!';
    env.REFRESH_TOKEN_PEPPER = env.REFRESH_TOKEN_PEPPER || 'test_refresh_token_pepper_at_least_32_chars_long!';
    env.WEB_ORIGIN = env.WEB_ORIGIN || 'http://localhost:3000';
    env.COOKIE_DOMAIN = env.COOKIE_DOMAIN || 'localhost';
    env.CONSENT_NOTICE_VERSION = env.CONSENT_NOTICE_VERSION || '2024.1';
    env.GRIEVANCE_OFFICER_EMAIL = env.GRIEVANCE_OFFICER_EMAIL || 'grievance@clintry.test';
  }

  const result = schema.safeParse(env);
  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `  ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    // Intentionally using process.stderr before the logger is ready.
    process.stderr.write(`\n[config] Invalid environment variables:\n${issues}\n\n`);
    process.exit(1);
  }
  return result.data;
}

export const config = loadConfig();
export type Config = typeof config;
