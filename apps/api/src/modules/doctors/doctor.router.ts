import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import {
  CreateDoctorProfileSchema,
  UpdateDoctorProfileSchema,
  DoctorSearchSchema,
} from '@clintry/shared';
import { authenticate, requireRole } from '../auth/auth.middleware.js';
import { ValidationError } from '../../core/errors.js';
import * as doctorService from './doctor.service.js';
import { computeSlots } from '../availability/slots.service.js';
import { zDate } from '@clintry/shared';
import { config } from '../../core/config.js';

export const doctorRouter = Router();

function parseQuery<T extends z.ZodTypeAny>(schema: T, query: unknown): z.infer<T> {
  const result = schema.safeParse(query);
  if (!result.success) {
    throw new ValidationError(
      result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    );
  }
  return result.data;
}

function parseBody<T extends z.ZodTypeAny>(schema: T, body: unknown): z.infer<T> {
  const result = schema.safeParse(body);
  if (!result.success) {
    throw new ValidationError(
      result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    );
  }
  return result.data;
}

/** GET /api/doctors — public search */
doctorRouter.get('/', async (req: Request, res: Response) => {
  const query = parseQuery(DoctorSearchSchema, req.query);
  const result = await doctorService.searchDoctors(query);
  res.json(result);
});

/** GET /api/doctors/:id */
doctorRouter.get('/:id', async (req: Request, res: Response) => {
  const doctor = await doctorService.getDoctor(String(req.params['id']));
  res.json({ doctor });
});

/**
 * GET /api/doctors/:id/slots?from=YYYY-MM-DD&to=YYYY-MM-DD
 * Returns computed availability slots for a date range.
 */
doctorRouter.get('/:id/slots', async (req: Request, res: Response) => {
  const SlotQuerySchema = z.object({
    from: zDate,
    to: zDate,
  }).refine((d) => d.from <= d.to, { message: 'from must be before or equal to to', path: ['to'] });

  const query = parseQuery(SlotQuerySchema, req.query);
  const doctorId = String(req.params['id']);

  // Parse dates as start/end of day in clinic timezone
  const from = new Date(`${query.from}T00:00:00Z`);
  const to = new Date(`${query.to}T23:59:59Z`);

  const slots = await computeSlots(doctorId, from, to, config.CLINIC_TIMEZONE);
  res.json({ doctorId, from: query.from, to: query.to, slots });
});

/** POST /api/doctors — create doctor profile (ADMIN only) */
doctorRouter.post('/', authenticate, requireRole('ADMIN'), async (req: Request, res: Response) => {
  const body = parseBody(CreateDoctorProfileSchema, req.body);
  const doctor = await doctorService.createDoctorProfile(body, req.actor, req.ip);
  res.status(201).json({ doctor });
});

/** PATCH /api/doctors/:id — ADMIN or own doctor */
doctorRouter.patch('/:id', authenticate, requireRole('ADMIN', 'DOCTOR'), async (req: Request, res: Response) => {
  const body = parseBody(UpdateDoctorProfileSchema, req.body);
  const doctor = await doctorService.updateDoctorProfile(String(req.params['id']), body, req.actor, req.ip);
  res.json({ doctor });
});
