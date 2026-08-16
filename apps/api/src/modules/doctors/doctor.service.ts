import { db } from '../../core/db.js';
import { writeAudit } from '../../core/audit.js';
import { NotFoundError, ConflictError, ForbiddenError } from '../../core/errors.js';
import { assert } from '../../core/policy.js';
import type { Actor } from '../../core/policy.js';
import type { z } from 'zod';
import type {
  CreateDoctorProfileSchema,
  UpdateDoctorProfileSchema,
  DoctorSearchSchema,
} from '@clintry/shared';

type CreateBody = z.infer<typeof CreateDoctorProfileSchema>;
type UpdateBody = z.infer<typeof UpdateDoctorProfileSchema>;
type SearchQuery = z.infer<typeof DoctorSearchSchema>;

// ---------------------------------------------------------------------------
// Doctor profile select shape (no PHI in list views)
// ---------------------------------------------------------------------------

const doctorPublicSelect = {
  id: true,
  registrationNumber: true,
  qualifications: true,
  specialisation: true,
  bio: true,
  defaultConsultationMinutes: true,
  consultationFee: true,
  isAcceptingPatients: true,
  user: { select: { id: true, name: true } },
  doctorDepartments: {
    include: {
      department: { select: { id: true, name: true, code: true } },
    },
  },
} as const;

// ---------------------------------------------------------------------------
// Service functions
// ---------------------------------------------------------------------------

export async function searchDoctors(query: SearchQuery) {
  const { q, departmentId, locationId, page, limit } = query;
  const skip = (page - 1) * limit;

  const where = {
    isAcceptingPatients: true,
    ...(q
      ? {
          OR: [
            { user: { name: { contains: q, mode: 'insensitive' as const } } },
            { specialisation: { contains: q, mode: 'insensitive' as const } },
            { bio: { contains: q, mode: 'insensitive' as const } },
          ],
        }
      : {}),
    ...(departmentId
      ? { doctorDepartments: { some: { departmentId } } }
      : {}),
    // locationId filter: availability rules scoped to this location
    ...(locationId
      ? { availabilityRules: { some: { locationId } } }
      : {}),
  };

  const [items, total] = await Promise.all([
    db.doctorProfile.findMany({
      where,
      skip,
      take: limit,
      orderBy: { user: { name: 'asc' } },
      select: doctorPublicSelect,
    }),
    db.doctorProfile.count({ where }),
  ]);

  return { items, total, page, limit };
}

export async function getDoctor(id: string) {
  const doctor = await db.doctorProfile.findUnique({
    where: { id },
    select: doctorPublicSelect,
  });
  if (!doctor) throw new NotFoundError('Doctor');
  return doctor;
}

export async function getDoctorByUserId(userId: string) {
  const doctor = await db.doctorProfile.findUnique({
    where: { userId },
    select: doctorPublicSelect,
  });
  if (!doctor) throw new NotFoundError('Doctor');
  return doctor;
}

/**
 * Admin creates a doctor profile for an existing User with role=DOCTOR.
 */
export async function createDoctorProfile(body: CreateBody, actor: Actor, ipAddress?: string) {
  assert(actor, 'doctor:create');

  // Verify the user exists and has the DOCTOR role
  const user = await db.user.findUnique({ where: { id: body.userId } });
  if (!user) throw new NotFoundError('User');
  if (user.role !== 'DOCTOR') {
    throw new ForbiddenError('User must have the DOCTOR role before creating a profile');
  }

  const existing = await db.doctorProfile.findUnique({ where: { userId: body.userId } });
  if (existing) throw new ConflictError('CONFLICT', 'Doctor profile already exists for this user');

  const regExists = await db.doctorProfile.findUnique({
    where: { registrationNumber: body.registrationNumber },
  });
  if (regExists) {
    throw new ConflictError('CONFLICT', 'Registration number is already in use');
  }

  // Validate department IDs
  const departments = await db.department.findMany({
    where: { id: { in: body.departmentIds }, isActive: true },
  });
  if (departments.length !== body.departmentIds.length) {
    throw new NotFoundError('One or more departments');
  }

  return db.$transaction(async (tx) => {
    const profile = await tx.doctorProfile.create({
      data: {
        userId: body.userId,
        registrationNumber: body.registrationNumber,
        qualifications: body.qualifications ?? null,
        specialisation: body.specialisation ?? null,
        bio: body.bio ?? null,
        defaultConsultationMinutes: body.defaultConsultationMinutes ?? 15,
        consultationFee: body.consultationFee ?? null,
        doctorDepartments: {
          createMany: {
            data: body.departmentIds.map((departmentId: string, i: number) => ({
              departmentId,
              isPrimary: i === 0, // first listed department is primary
            })),
          },
        },
      },
      select: doctorPublicSelect,
    });

    await writeAudit(tx, { actor, ipAddress }, {
      action: 'doctor_profile.created',
      entityType: 'DoctorProfile',
      entityId: profile.id,
      after: { registrationNumber: body.registrationNumber },
    });

    return profile;
  });
}

/**
 * Update a doctor profile. Admin can update any; a doctor can only update their own.
 */
export async function updateDoctorProfile(
  id: string,
  body: UpdateBody,
  actor: Actor,
  ipAddress?: string,
) {
  const existing = await db.doctorProfile.findUnique({ where: { id } });
  if (!existing) throw new NotFoundError('Doctor');

  // Policy check: admin can update any, doctor only their own
  if (actor.role === 'DOCTOR') {
    assert(actor, 'doctor:update:own', { doctorProfileId: id });
  } else {
    assert(actor, 'doctor:update:any');
  }

  if (body.registrationNumber && body.registrationNumber !== existing.registrationNumber) {
    const conflict = await db.doctorProfile.findUnique({
      where: { registrationNumber: body.registrationNumber },
    });
    if (conflict) throw new ConflictError('CONFLICT', 'Registration number is already in use');
  }

  return db.$transaction(async (tx) => {
    // Handle department updates if provided
    if (body.departmentIds) {
      const departments = await tx.department.findMany({
        where: { id: { in: body.departmentIds }, isActive: true },
      });
      if (departments.length !== body.departmentIds.length) {
        throw new NotFoundError('One or more departments');
      }
      // Replace department assignments
      await tx.doctorDepartment.deleteMany({ where: { doctorProfileId: id } });
      await tx.doctorDepartment.createMany({
        data: body.departmentIds.map((departmentId: string, i: number) => ({
          doctorProfileId: id,
          departmentId,
          isPrimary: i === 0,
        })),
      });
    }

    const profile = await tx.doctorProfile.update({
      where: { id },
      data: {
        registrationNumber: body.registrationNumber,
        qualifications: body.qualifications,
        specialisation: body.specialisation,
        bio: body.bio,
        defaultConsultationMinutes: body.defaultConsultationMinutes,
        consultationFee: body.consultationFee,
      },
      select: doctorPublicSelect,
    });

    await writeAudit(tx, { actor, ipAddress }, {
      action: 'doctor_profile.updated',
      entityType: 'DoctorProfile',
      entityId: id,
    });

    return profile;
  });
}
