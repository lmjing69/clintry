import { PrismaClient } from '@prisma/client';
import { config } from './config.js';
import { logger } from './logger.js';

declare global {
  // In development hot-reload the module cache is cleared on each save, so we
  // keep one shared client on `globalThis` to avoid exhausting the connection pool.
  // eslint-disable-next-line no-var
  var __prisma: PrismaClient | undefined;
}

function createClient() {
  return new PrismaClient({
    log:
      config.NODE_ENV === 'development'
        ? [
            { level: 'query', emit: 'event' },
            { level: 'warn', emit: 'event' },
            { level: 'error', emit: 'event' },
          ]
        : [
            { level: 'warn', emit: 'event' },
            { level: 'error', emit: 'event' },
          ],
    datasources: {
      db: {
        url:
          config.NODE_ENV === 'test' && config.TEST_DATABASE_URL
            ? config.TEST_DATABASE_URL
            : config.DATABASE_URL,
      },
    },
  });
}

export const db: PrismaClient =
  config.NODE_ENV === 'development'
    ? (globalThis.__prisma ??= createClient())
    : createClient();

if (config.NODE_ENV === 'development') {
  // Log slow queries to help catch N+1 problems early.
  (db as any).$on('query', (e: { query: string; duration: number }) => {
    if (e.duration > 200) {
      logger.warn({ query: e.query.slice(0, 200), durationMs: e.duration }, 'slow query');
    }
  });
}

(db as any).$on('error', (e: { message: string }) => {
  logger.error({ err: e }, 'prisma error');
});
