import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import {
  RecordConsultationSchema,
  AmendConsultationSchema,
  ScheduleFollowUpSchema,
} from '@clintry/shared';
import { authenticate } from '../auth/auth.middleware.js';
import { ValidationError } from '../../core/errors.js';
import * as consultationService from './consultation.service.js';

export const consultationRouter = Router();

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

consultationRouter.use(authenticate);

/** POST /api/consultations — Record new consultation */
consultationRouter.post('/', async (req: Request, res: Response) => {
  const body = parseBody(RecordConsultationSchema, req.body);
  const consultation = await consultationService.recordConsultation(body, req.actor, req.ip);
  res.status(201).json({ consultation });
});

/** GET /api/consultations/:id — Get consultation with amendments and prescriptions */
consultationRouter.get('/:id', async (req: Request, res: Response) => {
  const consultation = await consultationService.getConsultation(param(req, 'id'), req.actor);
  res.json({ consultation });
});

/** POST /api/consultations/:id/amend — Append consultation amendment */
consultationRouter.post('/:id/amend', async (req: Request, res: Response) => {
  const body = parseBody(AmendConsultationSchema, req.body);
  const amendment = await consultationService.amendConsultation(param(req, 'id'), body, req.actor, req.ip);
  res.status(201).json({ amendment });
});

/** POST /api/consultations/:id/sign — Digitally sign consultation */
consultationRouter.post('/:id/sign', async (req: Request, res: Response) => {
  const consultation = await consultationService.signConsultation(param(req, 'id'), req.actor, req.ip);
  res.json({ consultation });
});

/** POST /api/consultations/:id/follow-up — Schedule follow-up appointment */
consultationRouter.post('/:id/follow-up', async (req: Request, res: Response) => {
  const body = parseBody(ScheduleFollowUpSchema, { ...req.body, consultationId: param(req, 'id') });
  const appointment = await consultationService.scheduleFollowUp(body, req.actor, req.ip);
  res.status(201).json({ appointment });
});
