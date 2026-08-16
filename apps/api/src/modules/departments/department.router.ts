import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { CreateDepartmentSchema, UpdateDepartmentSchema, PaginationSchema } from '@clintry/shared';
import { authenticate, requireRole } from '../auth/auth.middleware.js';
import { assert } from '../../core/policy.js';
import * as departmentService from './department.service.js';
import { ValidationError } from '../../core/errors.js';

export const departmentRouter = Router();

function parseBody<T extends z.ZodTypeAny>(schema: T, body: unknown): z.infer<T> {
  const result = schema.safeParse(body);
  if (!result.success) {
    throw new ValidationError(
      result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    );
  }
  return result.data;
}

/** GET /api/departments — list all active departments (public) */
departmentRouter.get('/', async (req: Request, res: Response) => {
  const pagination = parseBody(PaginationSchema, req.query);
  const result = await departmentService.listDepartments(pagination);
  res.json(result);
});

/** GET /api/departments/:id */
departmentRouter.get('/:id', async (req: Request, res: Response) => {
  const dept = await departmentService.getDepartment(String(req.params['id']));
  res.json({ department: dept });
});

/** POST /api/departments — ADMIN only */
departmentRouter.post('/', authenticate, requireRole('ADMIN'), async (req: Request, res: Response) => {
  assert(req.actor, 'doctor:create'); // ADMIN check via policy
  const body = parseBody(CreateDepartmentSchema, req.body);
  const dept = await departmentService.createDepartment(body, req.actor, req.ip);
  res.status(201).json({ department: dept });
});

/** PATCH /api/departments/:id — ADMIN only */
departmentRouter.patch('/:id', authenticate, requireRole('ADMIN'), async (req: Request, res: Response) => {
  const body = parseBody(UpdateDepartmentSchema, req.body);
  const dept = await departmentService.updateDepartment(String(req.params['id']), body, req.actor, req.ip);
  res.json({ department: dept });
});

/** DELETE /api/departments/:id — soft-deactivate, ADMIN only */
departmentRouter.delete('/:id', authenticate, requireRole('ADMIN'), async (req: Request, res: Response) => {
  await departmentService.deactivateDepartment(String(req.params['id']), req.actor, req.ip);
  res.status(204).send();
});
