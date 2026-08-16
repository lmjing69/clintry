import { createApp } from './app.js';
import { config } from '../core/config.js';
import { logger } from '../core/logger.js';
import { db } from '../core/db.js';

const app = createApp();

const server = app.listen(config.PORT, () => {
  logger.info({ port: config.PORT, env: config.NODE_ENV }, 'clintry api started');
});

// ── Graceful shutdown ──────────────────────────────────────────────────────

async function shutdown(signal: string) {
  logger.info({ signal }, 'shutdown signal received');
  server.close(async () => {
    try {
      await db.$disconnect();
      logger.info('database disconnected; exiting cleanly');
      process.exit(0);
    } catch (err) {
      logger.error({ err }, 'error during shutdown');
      process.exit(1);
    }
  });

  // Force exit if graceful shutdown takes > 10 s.
  setTimeout(() => {
    logger.error('shutdown timed out; forcing exit');
    process.exit(1);
  }, 10_000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
