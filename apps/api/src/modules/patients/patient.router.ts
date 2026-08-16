import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import {
  UpdatePatientProfileSchema,
  PaginationSchema,
  zDate,
  GENDERS,
} from '@clintry/shared';
import { authenticate, requireRole } from '../auth/auth.middleware.js';
import { ValidationError } from '../../core/errors.js';
import * as patientService from './patient.service.js';

export const patientRouter = Router();

function parseBody<T extends z.ZodTypeAny>(schema: T, body: unknown): z.infer<T> {
  const result = schema.safeParse(body);
  if (!result.success) {
    throw new ValidationError(
      result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    );
  }
  return result.data;
}

/** GET /api/patients/me — own profile */
patientRouter.get('/me', authenticate, requireRole('PATIENT'), async (req: Request, res: Response) => {
  const profile = await patientService.getOwnProfile(req.actor);
  res.json({ patient: profile });
});

/** PATCH /api/patients/me — update own profile */
patientRouter.patch('/me', authenticate, requireRole('PATIENT'), async (req: Request, res: Response) => {
  const body = parseBody(UpdatePatientProfileSchema, req.body);
  const profile = await patientService.updateOwnProfile(body, req.actor, req.ip);
  res.json({ patient: profile });
});

/**
 * POST /api/patients/me/erasure — DPDP Act 2023 Data Principal erasure request.
 *
 * What this does:
 *   - Nullifies identifying PII: name, email, phone, date-of-birth, address
 *   - Retains clinical records (consultations, prescriptions, appointments) with
 *     an anonymised patient reference — deletion of clinical data requires
 *     separate legal clearance and manual admin action.
 *   - Revokes all refresh tokens (forces logout everywhere).
 *   - Writes an audit row for the erasure action.
 *
 * What this does NOT do:
 *   - Delete audit logs (they are legally required for breach tracing).
 *   - Delete clinical records (medical-record retention period applies).
 *
 * Retention period for clinical records must be configured by the clinic
 * (see PROJECT_PLAN.md open item #3).
 */
patientRouter.post(
  '/me/erasure',
  authenticate,
  requireRole('PATIENT'),
  async (req: Request, res: Response) => {
    await patientService.requestErasure(req.actor, req.ip);
    res.status(204).send();
  },
);

/** GET /api/patients — list (ADMIN/RECEPTIONIST only) */
patientRouter.get(
  '/',
  authenticate,
  requireRole('ADMIN', 'RECEPTIONIST'),
  async (req: Request, res: Response) => {
    const pagination = parseBody(PaginationSchema, req.query);
    const result = await patientService.listPatients(pagination, req.actor);
    res.json(result);
  },
);

/** GET /api/patients/:id — (ADMIN/RECEPTIONIST only) */
patientRouter.get(
  '/:id',
  authenticate,
  requireRole('ADMIN', 'RECEPTIONIST'),
  async (req: Request, res: Response) => {
    const patient = await patientService.getPatientById(String(req.params['id']), req.actor);
    res.json({ patient });
  },
);

/**
 * POST /api/patients — front-desk creates a patient without credentials.
 * RECEPTIONIST or ADMIN only.
 */
patientRouter.post(
  '/',
  authenticate,
  requireRole('ADMIN', 'RECEPTIONIST'),
  async (req: Request, res: Response) => {
    const FrontDeskCreateSchema = z.object({
      name: z.string().min(2).max(100),
      dateOfBirth: zDate,
      gender: z.enum(GENDERS),
      email: z.string().email().optional(),
      phone: z.string().optional(),
    });
    const body = parseBody(FrontDeskCreateSchema, req.body);
    const result = await patientService.createFrontDeskPatient(
      { ...body, phone: body.phone ?? undefined },
      req.actor,
      req.ip,
    );
    res.status(201).json({
      userId: result.userId,
      patientProfileId: result.patientProfileId,
      // Return the claim token so receptionist can share the claim link with patient
      claimToken: result.claimToken,
      claimUrl: `/claim?token=${result.claimToken}`,
    });
  },
);
