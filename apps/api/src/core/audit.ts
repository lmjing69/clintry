import type { PrismaClient, Prisma, Role } from '@prisma/client';
import type { Actor } from './policy.js';
import { db } from './db.js';

export interface AuditContext {
  actor: Actor | null;  // null = system/cron job
  ipAddress?: string;
  userAgent?: string;
}

export interface AuditEntry {
  action: string;        // e.g. "appointment.booked", "user.suspended"
  entityType: string;
  entityId: string;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
}

/**
 * Write an audit log row **inside an existing transaction**.
 *
 * This is the only way to guarantee that every state-change has an audit row —
 * if the transaction rolls back, the audit row rolls back with it.
 *
 * Usage:
 *   await db.$transaction(async (tx) => {
 *     const appt = await tx.appointment.update({ ... });
 *     await writeAudit(tx, ctx, {
 *       action: 'appointment.status_changed',
 *       entityType: 'Appointment',
 *       entityId: appt.id,
 *       before: { status: old.status },
 *       after: { status: appt.status },
 *     });
 *   });
 */
export async function writeAudit(
  tx: Prisma.TransactionClient,
  ctx: AuditContext,
  entry: AuditEntry,
): Promise<void> {
  await tx.auditLog.create({
    data: {
      actorUserId: ctx.actor?.userId ?? null,
      actorRole: (ctx.actor?.role ?? null) as Role | null,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      before: (entry.before as Prisma.InputJsonValue) ?? null,
      after: (entry.after as Prisma.InputJsonValue) ?? null,
      ipAddress: ctx.ipAddress ?? null,
      userAgent: ctx.userAgent ? ctx.userAgent.slice(0, 250) : null,
    },
  });
}

/**
 * Build an `AuditContext` from an Express request.
 * Import this in middleware once the actor is resolved.
 */
export function auditCtxFromRequest(
  actor: Actor | null,
  req: { ip?: string; headers: Record<string, string | string[] | undefined> },
): AuditContext {
  const ua = req.headers['user-agent'];
  return {
    actor,
    ipAddress: req.ip,
    userAgent: Array.isArray(ua) ? ua[0] : ua,
  };
}
