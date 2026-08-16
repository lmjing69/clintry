import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import {
  CreateAvailabilityRuleSchema,
  CreateAvailabilityExceptionSchema,
} from '@clintry/shared';
import { authenticate, requireRole } from '../auth/auth.middleware.js';
import { ValidationError } from '../../core/errors.js';
import * as availabilityService from './availability.service.js';

export const availabilityRouter = Router();

function parseBody<T extends z.ZodTypeAny>(schema: T, body: unknown): z.infer<T> {
  const result = schema.safeParse(body);
  if (!result.success) {
    throw new ValidationError(
      result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    );
  }
  return result.data;
}

// Helper: safely extract a named route param as string
function param(req: Request, name: string): string {
  return String(req.params[name]);
}

// ---------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------

/** GET /api/availability/rules/:doctorId */
availabilityRouter.get('/rules/:doctorId', async (req: Request, res: Response) => {
  const rules = await availabilityService.listRules(param(req, 'doctorId'));
  res.json({ rules });
});

/** POST /api/availability/rules/:doctorId — ADMIN or own DOCTOR */
availabilityRouter.post(
  '/rules/:doctorId',
  authenticate,
  requireRole('ADMIN', 'DOCTOR'),
  async (req: Request, res: Response) => {
    const body = parseBody(CreateAvailabilityRuleSchema, req.body);
    const rule = await availabilityService.createRule(
      param(req, 'doctorId'),
      body,
      req.actor,
      req.ip,
    );
    res.status(201).json({ rule });
  },
);

/** PATCH /api/availability/rules/:doctorId/:id — ADMIN or own DOCTOR */
availabilityRouter.patch(
  '/rules/:doctorId/:id',
  authenticate,
  requireRole('ADMIN', 'DOCTOR'),
  async (req: Request, res: Response) => {
    // CreateAvailabilityRuleSchema uses .refine() which wraps in ZodEffects—
    // .partial() must be called on the inner object shape instead.
    const PartialRuleSchema = CreateAvailabilityRuleSchema.innerType().partial();
    const body = parseBody(PartialRuleSchema, req.body);
    const rule = await availabilityService.updateRule(
      param(req, 'doctorId'),
      param(req, 'id'),
      body,
      req.actor,
      req.ip,
    );
    res.json({ rule });
  },
);

/** DELETE /api/availability/rules/:doctorId/:id — ADMIN or own DOCTOR */
availabilityRouter.delete(
  '/rules/:doctorId/:id',
  authenticate,
  requireRole('ADMIN', 'DOCTOR'),
  async (req: Request, res: Response) => {
    await availabilityService.deleteRule(
      param(req, 'doctorId'),
      param(req, 'id'),
      req.actor,
      req.ip,
    );
    res.status(204).send();
  },
);

// ---------------------------------------------------------------------------
// Exceptions
// ---------------------------------------------------------------------------

/** GET /api/availability/exceptions/:doctorId */
availabilityRouter.get('/exceptions/:doctorId', async (req: Request, res: Response) => {
  const exceptions = await availabilityService.listExceptions(param(req, 'doctorId'));
  res.json({ exceptions });
});

/** POST /api/availability/exceptions/:doctorId — ADMIN or own DOCTOR */
availabilityRouter.post(
  '/exceptions/:doctorId',
  authenticate,
  requireRole('ADMIN', 'DOCTOR'),
  async (req: Request, res: Response) => {
    const body = parseBody(CreateAvailabilityExceptionSchema, req.body);
    const result = await availabilityService.createException(
      param(req, 'doctorId'),
      body,
      req.actor,
      req.ip,
    );
    // Include conflicts in the response so the UI can surface them.
    // conflicts.length > 0 is informational — not an error.
    res.status(201).json({
      exception: result.exception,
      conflicts: result.conflicts,
    });
  },
);

/** DELETE /api/availability/exceptions/:doctorId/:id — ADMIN or own DOCTOR */
availabilityRouter.delete(
  '/exceptions/:doctorId/:id',
  authenticate,
  requireRole('ADMIN', 'DOCTOR'),
  async (req: Request, res: Response) => {
    await availabilityService.deleteException(
      param(req, 'doctorId'),
      param(req, 'id'),
      req.actor,
      req.ip,
    );
    res.status(204).send();
  },
);
