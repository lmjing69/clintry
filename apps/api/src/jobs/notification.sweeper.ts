import { db } from '../core/db.js';
import { logger } from '../core/logger.js';
import { dispatcher } from '../modules/notifications/dispatcher.js';
import type { NotificationChannel } from '@clintry/shared';

/**
 * Claim and process due notifications using PostgreSQL FOR UPDATE SKIP LOCKED
 * to guarantee safety across multiple running instances.
 *
 * Race-safety: rows are marked PROCESSING inside the lock transaction before
 * commit, so a second instance that runs a SELECT on the same rows between
 * our lock-commit and our dispatch will see status='PROCESSING' and skip them.
 */
export async function processDueNotifications(): Promise<number> {
  const now = new Date();

  // Find and immediately mark due notifications PROCESSING — all in one lock tx.
  const claimedNotifs = await db.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM "notifications"
      WHERE status = 'PENDING'
        AND scheduled_for <= ${now}
        AND attempts < 3
      ORDER BY scheduled_for ASC
      LIMIT 50
      FOR UPDATE SKIP LOCKED
    `;
    const ids = rows.map((r) => r.id);
    if (ids.length === 0) return [];

    // Mark PROCESSING while we still hold the locks
    await tx.$executeRaw`
      UPDATE "notifications"
      SET status = 'PROCESSING'
      WHERE id = ANY(${ids}::uuid[])
    `;

    return ids;
  });

  if (claimedNotifs.length === 0) {
    return 0;
  }

  let processedCount = 0;

  for (const id of claimedNotifs) {
    // Re-fetch using raw SQL so we can filter on 'PROCESSING' status without
    // Prisma's enum type guard (PROCESSING is not yet in the schema enum;
    // adding it requires a migration tracked in the audit report open items).
    const rows = await db.$queryRaw<Array<{
      id: string;
      user_id: string;
      channel: string;
      template: string;
      payload: unknown;
      attempts: number;
      status: string;
    }>>`
      SELECT id, user_id, channel, template, payload, attempts, status
      FROM "notifications"
      WHERE id = ${id} AND status = 'PROCESSING'
    `;
    if (rows.length === 0) continue;
    const notif = rows[0]!;

    try {
      await dispatcher.dispatch({
        id: notif.id,
        userId: notif.user_id,       // raw SQL returns snake_case
        channel: notif.channel as NotificationChannel,
        template: notif.template,
        payload: (notif.payload as Record<string, unknown>) ?? {},
      });

      await db.$executeRaw`
        UPDATE "notifications"
        SET status = 'SENT', sent_at = NOW(), attempts = attempts + 1
        WHERE id = ${notif.id}
      `;

      processedCount++;
    } catch (err) {
      const nextAttempts = notif.attempts + 1;
      logger.error(
        { err, notificationId: notif.id, attempts: nextAttempts },
        'Failed to dispatch notification',
      );

      await db.$executeRaw`
        UPDATE "notifications"
        SET attempts = ${nextAttempts},
            status = CASE WHEN ${nextAttempts} >= 3 THEN 'FAILED'::text ELSE 'PENDING'::text END
        WHERE id = ${notif.id}
      `;
    }
  }

  return processedCount;
}
