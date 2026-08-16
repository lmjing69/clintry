import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { CheckInSchema } from '@clintry/shared';
import { authenticate } from '../auth/auth.middleware.js';
import { ValidationError, UnprocessableError } from '../../core/errors.js';
import * as queueService from './queue.service.js';
import { addSseClient, removeSseClient } from './queue.sse.js';
import { randomUUID } from 'crypto';

export const queueRouter = Router();

function parseBody<T extends z.ZodTypeAny>(schema: T, body: unknown): z.infer<T> {
  const result = schema.safeParse(body);
  if (!result.success) {
    throw new ValidationError(
      result.error.issues.map((i: z.ZodIssue) => ({ path: i.path.join('.'), message: i.message })),
    );
  }
  return result.data;
}

// All queue actions require authentication
queueRouter.use(authenticate);

/** POST /api/queue/check-in — Check-in an appointment */
queueRouter.post('/check-in', async (req: Request, res: Response) => {
  const body = parseBody(CheckInSchema, req.body);
  const queueEntry = await queueService.checkInAppointment(body.appointmentId, req.actor, req.ip);
  res.status(201).json({ queueEntry });
});

/** POST /api/queue/call-next — Doctor/Staff calls next patient in queue */
queueRouter.post('/call-next', async (req: Request, res: Response) => {
  const doctorProfileId = req.body.doctorProfileId || req.actor.doctorProfileId;
  if (!doctorProfileId) {
    throw new UnprocessableError('MALFORMED_REQUEST', 'doctorProfileId is required');
  }
  const queueEntry = await queueService.callNextPatient(doctorProfileId, req.actor, req.ip);
  res.json({ queueEntry });
});

/** POST /api/queue/complete — Finish consultation queue entry */
queueRouter.post('/complete', async (req: Request, res: Response) => {
  const { appointmentId } = req.body;
  if (!appointmentId) {
    throw new UnprocessableError('MALFORMED_REQUEST', 'appointmentId is required');
  }
  const queueEntry = await queueService.completeQueueEntry(appointmentId, req.actor, req.ip);
  res.json({ queueEntry });
});

/** GET /api/queue — Get current doctor queue list with wait time estimates */
queueRouter.get('/', async (req: Request, res: Response) => {
  const doctorProfileId = (req.query.doctorProfileId as string) || req.actor.doctorProfileId;
  if (!doctorProfileId) {
    throw new UnprocessableError('MALFORMED_REQUEST', 'doctorProfileId query param is required');
  }
  const dateStr = req.query.date as string | undefined;
  const queue = await queueService.getDoctorQueue(doctorProfileId, dateStr, req.actor);
  res.json({ queue });
});

/** GET /api/queue/my-position — Patient's current position and estimated wait time */
queueRouter.get('/my-position', async (req: Request, res: Response) => {
  if (!req.actor.patientProfileId) {
    throw new UnprocessableError('MALFORMED_REQUEST', 'Actor is not a patient profile');
  }
  const positionInfo = await queueService.getPatientQueuePosition(req.actor.patientProfileId, req.actor);
  res.json({ queuePosition: positionInfo });
});

/** GET /api/queue/stream — SSE real-time updates stream */
queueRouter.get('/stream', (req: Request, res: Response) => {
  const doctorProfileId = req.query.doctorId as string | undefined;

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  const clientId = randomUUID();
  addSseClient(clientId, res, doctorProfileId);

  // Send initial connection ACK
  res.write(`data: ${JSON.stringify({ type: 'connected', clientId })}\n\n`);

  req.on('close', () => {
    removeSseClient(clientId);
  });
});
