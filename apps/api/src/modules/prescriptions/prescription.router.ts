import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { CreatePrescriptionSchema } from '@clintry/shared';
import { authenticate } from '../auth/auth.middleware.js';
import { ValidationError } from '../../core/errors.js';
import * as prescriptionService from './prescription.service.js';

export const prescriptionRouter = Router();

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

prescriptionRouter.use(authenticate);

/** POST /api/prescriptions — Create digital prescription */
prescriptionRouter.post('/', async (req: Request, res: Response) => {
  const body = parseBody(CreatePrescriptionSchema, req.body);
  const prescription = await prescriptionService.createPrescription(body, req.actor, req.ip);
  res.status(201).json({ prescription });
});

/** GET /api/prescriptions/:id — Get prescription details */
prescriptionRouter.get('/:id', async (req: Request, res: Response) => {
  const prescription = await prescriptionService.getPrescription(param(req, 'id'), req.actor);
  res.json({ prescription });
});

/** POST /api/prescriptions/:id/sign — Digitally sign prescription */
prescriptionRouter.post('/:id/sign', async (req: Request, res: Response) => {
  const prescription = await prescriptionService.signPrescription(param(req, 'id'), req.actor, req.ip);
  res.json({ prescription });
});

/** GET /api/prescriptions/:id/print — Printable prescription payload */
prescriptionRouter.get('/:id/print', async (req: Request, res: Response) => {
  const printData = await prescriptionService.renderPrintablePayload(param(req, 'id'), req.actor);
  res.json({ printData });
});
