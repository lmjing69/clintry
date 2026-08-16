import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import {
  CreateAppointmentSchema,
  CancelAppointmentSchema,
  RescheduleAppointmentSchema,
  AppointmentQuerySchema,
} from '@clintry/shared';
import { authenticate } from '../auth/auth.middleware.js';
import { ValidationError } from '../../core/errors.js';
import * as bookingService from './booking.service.js';

export const appointmentRouter = Router();

function parseQuery<T extends z.ZodTypeAny>(schema: T, query: unknown): z.infer<T> {
  const result = schema.safeParse(query);
  if (!result.success) {
    throw new ValidationError(
      result.error.issues.map((i: z.ZodIssue) => ({ path: i.path.join('.'), message: i.message })),
    );
  }
  return result.data;
}

function parseBody<T extends z.ZodTypeAny>(schema: T, body: unknown): z.infer<T> {
  const result = schema.safeParse(body);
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

// ---------------------------------------------------------------------------
// Protected Appointment Routes
// ---------------------------------------------------------------------------

appointmentRouter.use(authenticate);

/** POST /api/appointments — Book a new appointment */
appointmentRouter.post('/', async (req: Request, res: Response) => {
  const body = parseBody(CreateAppointmentSchema, req.body);
  const appt = await bookingService.createAppointment(body, req.actor, req.ip);
  res.status(201).json({ appointment: appt });
});

/** GET /api/appointments — List appointments (role-scoped) */
appointmentRouter.get('/', async (req: Request, res: Response) => {
  const query = parseQuery(AppointmentQuerySchema, req.query);
  const result = await bookingService.listAppointments(query, req.actor);
  res.json(result);
});

/** GET /api/appointments/:id — Get appointment details */
appointmentRouter.get('/:id', async (req: Request, res: Response) => {
  const appt = await bookingService.getAppointment(param(req, 'id'), req.actor);
  res.json({ appointment: appt });
});

/** POST /api/appointments/:id/cancel — Cancel appointment */
appointmentRouter.post('/:id/cancel', async (req: Request, res: Response) => {
  const body = parseBody(CancelAppointmentSchema, req.body);
  const appt = await bookingService.cancelAppointment(param(req, 'id'), body, req.actor, req.ip);
  res.json({ appointment: appt });
});

/** POST /api/appointments/:id/reschedule — Reschedule appointment */
appointmentRouter.post('/:id/reschedule', async (req: Request, res: Response) => {
  const body = parseBody(RescheduleAppointmentSchema, req.body);
  const appt = await bookingService.rescheduleAppointment(
    param(req, 'id'),
    body,
    req.actor,
    req.ip,
  );
  res.json({ appointment: appt });
});

/** POST /api/appointments/:id/no-show — Mark no-show (Staff only) */
appointmentRouter.post('/:id/no-show', async (req: Request, res: Response) => {
  const appt = await bookingService.markNoShow(param(req, 'id'), req.actor, req.ip);
  res.json({ appointment: appt });
});
