import { db } from '../../core/db.js';
import { NotFoundError, ForbiddenError } from '../../core/errors.js';
import type { Actor } from '../../core/policy.js';
import type { NotificationChannel, Prisma } from '@prisma/client';

export interface ScheduleNotificationInput {
  userId: string;
  channel: NotificationChannel;
  template: string;
  payload: Record<string, unknown>;
  scheduledFor: Date;
  idempotencyKey: string;
}

/**
 * Schedule a notification row with idempotency key deduplication.
 * Accepts optional Prisma TransactionClient to execute inside caller's transaction.
 */
export async function scheduleNotification(
  input: ScheduleNotificationInput,
  tx?: Prisma.TransactionClient,
) {
  const prisma = tx ?? db;

  try {
    const notification = await prisma.notification.create({
      data: {
        userId: input.userId,
        channel: input.channel,
        template: input.template,
        payload: input.payload as Prisma.InputJsonValue,
        scheduledFor: input.scheduledFor,
        idempotencyKey: input.idempotencyKey,
        status: 'PENDING',
        attempts: 0,
      },
    });
    return notification;
  } catch (err: any) {
    // Unique constraint violation on idempotencyKey -> ignore duplicate scheduling
    if (err.code === 'P2002') {
      return await prisma.notification.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
      });
    }
    throw err;
  }
}

/**
 * Cancel a scheduled pending notification by idempotency key (e.g. on appointment cancel).
 */
export async function cancelNotificationByIdempotencyKey(
  idempotencyKey: string,
  tx?: Prisma.TransactionClient,
) {
  const prisma = tx ?? db;

  const existing = await prisma.notification.findUnique({
    where: { idempotencyKey },
  });

  if (!existing || existing.status !== 'PENDING') {
    return null;
  }

  return await prisma.notification.update({
    where: { idempotencyKey },
    data: { status: 'CANCELLED' },
  });
}

/**
 * Fetch paginated in-app notifications for a user.
 */
export async function getUserNotifications(
  userId: string,
  actor: Actor,
  page = 1,
  limit = 20,
) {
  if (actor.role === 'PATIENT' && actor.userId !== userId) {
    throw new ForbiddenError('You can only view your own notifications.');
  }

  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    db.notification.findMany({
      where: { userId },
      orderBy: { scheduledFor: 'desc' },
      skip,
      take: limit,
    }),
    db.notification.count({ where: { userId } }),
  ]);

  return {
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

/**
 * Mark notification as processed / read by user.
 */
export async function markNotificationRead(id: string, actor: Actor) {
  const notif = await db.notification.findUnique({
    where: { id },
  });

  if (!notif) {
    throw new NotFoundError('Notification');
  }

  if (actor.role === 'PATIENT' && actor.userId !== notif.userId) {
    throw new ForbiddenError('You can only update your own notifications.');
  }

  return await db.notification.update({
    where: { id },
    data: { sentAt: notif.sentAt ?? new Date() },
  });
}
