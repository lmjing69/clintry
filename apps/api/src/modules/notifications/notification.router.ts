import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { authenticate } from '../auth/auth.middleware.js';
import { ValidationError } from '../../core/errors.js';
import { PaginationSchema } from '@clintry/shared';
import * as notificationService from './notification.service.js';

export const notificationRouter = Router();

function parseQuery<T extends z.ZodTypeAny>(schema: T, query: unknown): z.infer<T> {
  const result = schema.safeParse(query);
  if (!result.success) {
    throw new ValidationError(
      result.error.issues.map((i: z.ZodIssue) => ({ path: i.path.join('.'), message: i.message })),
    );
  }
  return result.data;
}

function param(req: Request, name: string): string {
  return String(req.params[name]);
}

notificationRouter.use(authenticate);

/** GET /api/notifications — Get authenticated user's notifications */
notificationRouter.get('/', async (req: Request, res: Response) => {
  const query = parseQuery(PaginationSchema, req.query);
  const result = await notificationService.getUserNotifications(
    req.actor.userId,
    req.actor,
    query.page,
    query.limit,
  );
  res.json(result);
});

/** PATCH /api/notifications/:id/read — Mark notification as read */
notificationRouter.patch('/:id/read', async (req: Request, res: Response) => {
  const notification = await notificationService.markNotificationRead(param(req, 'id'), req.actor);
  res.json({ notification });
});
