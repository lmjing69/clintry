import { db } from '../../core/db.js';
import { writeAudit } from '../../core/audit.js';
import { NotFoundError, ConflictError } from '../../core/errors.js';
import type { Actor } from '../../core/policy.js';
import type { z } from 'zod';
import type {
  CreateDepartmentSchema,
  UpdateDepartmentSchema,
  PaginationSchema,
} from '@clintry/shared';

type CreateBody = z.infer<typeof CreateDepartmentSchema>;
type UpdateBody = z.infer<typeof UpdateDepartmentSchema>;
type Pagination = z.infer<typeof PaginationSchema>;

export async function listDepartments(pagination: Pagination, activeOnly = true) {
  const { page, limit } = pagination;
  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    db.department.findMany({
      where: activeOnly ? { isActive: true } : undefined,
      skip,
      take: limit,
      orderBy: { name: 'asc' },
      include: {
        _count: { select: { doctorDepartments: true } },
      },
    }),
    db.department.count({ where: activeOnly ? { isActive: true } : undefined }),
  ]);

  return { items, total, page, limit };
}

export async function getDepartment(id: string) {
  const dept = await db.department.findUnique({
    where: { id },
    include: {
      doctorDepartments: {
        include: {
          doctorProfile: {
            include: { user: { select: { id: true, name: true } } },
          },
        },
      },
    },
  });
  if (!dept) throw new NotFoundError('Department');
  return dept;
}

export async function createDepartment(body: CreateBody, actor: Actor, ipAddress?: string) {
  if (body.name) {
    const existing = await db.department.findUnique({ where: { name: body.name } });
    if (existing) throw new ConflictError('CONFLICT', `A department named "${body.name}" already exists`);
  }
  if (body.code) {
    const existing = await db.department.findUnique({ where: { code: body.code } });
    if (existing) throw new ConflictError('CONFLICT', `Department code "${body.code}" is already in use`);
  }

  return db.$transaction(async (tx) => {
    const dept = await tx.department.create({
      data: {
        name: body.name,
        description: body.description ?? null,
        code: body.code ?? null,
      },
    });
    await writeAudit(tx, { actor, ipAddress }, {
      action: 'department.created',
      entityType: 'Department',
      entityId: dept.id,
      after: { name: dept.name, code: dept.code },
    });
    return dept;
  });
}

export async function updateDepartment(
  id: string,
  body: UpdateBody,
  actor: Actor,
  ipAddress?: string,
) {
  const existing = await db.department.findUnique({ where: { id } });
  if (!existing) throw new NotFoundError('Department');

  if (body.name && body.name !== existing.name) {
    const conflict = await db.department.findUnique({ where: { name: body.name } });
    if (conflict) throw new ConflictError('CONFLICT', `A department named "${body.name}" already exists`);
  }

  return db.$transaction(async (tx) => {
    const dept = await tx.department.update({
      where: { id },
      data: {
        name: body.name,
        description: body.description,
        code: body.code,
      },
    });
    await writeAudit(tx, { actor, ipAddress }, {
      action: 'department.updated',
      entityType: 'Department',
      entityId: id,
      before: { name: existing.name },
      after: { name: dept.name },
    });
    return dept;
  });
}

/**
 * Soft-delete: sets isActive = false.
 * Does not affect existing doctor assignments or appointment history.
 */
export async function deactivateDepartment(id: string, actor: Actor, ipAddress?: string) {
  const existing = await db.department.findUnique({ where: { id } });
  if (!existing) throw new NotFoundError('Department');

  return db.$transaction(async (tx) => {
    await tx.department.update({ where: { id }, data: { isActive: false } });
    await writeAudit(tx, { actor, ipAddress }, {
      action: 'department.deactivated',
      entityType: 'Department',
      entityId: id,
    });
  });
}
