import { db } from '../../core/db.js';
import { writeAudit, type AuditContext } from '../../core/audit.js';
import { NotFoundError, ConflictError, ForbiddenError } from '../../core/errors.js';
import { assert, type Actor } from '../../core/policy.js';
import type { z } from 'zod';
import type { CreatePrescriptionSchema } from '@clintry/shared';

type CreateBody = z.infer<typeof CreatePrescriptionSchema>;

/**
 * Create a new digital prescription linked to a consultation.
 */
export async function createPrescription(data: CreateBody, actor: Actor, ip?: string) {
  const consultation = await db.consultation.findUnique({
    where: { id: data.consultationId },
    include: { appointment: true },
  });

  if (!consultation) {
    throw new NotFoundError('Consultation');
  }

  assert(actor, 'prescription:create', { doctorProfileId: consultation.appointment.doctorProfileId });

  const now = new Date();
  const auditCtx: AuditContext = { actor, ipAddress: ip };

  const result = await db.$transaction(async (tx) => {
    const prescription = await tx.prescription.create({
      data: {
        consultationId: data.consultationId,
        generalNotes: data.generalNotes,
        signedAt: data.signNow ? now : null,
        items: {
          create: data.items.map((item, idx) => ({
            drugName: item.drugName,
            strength: item.strength,
            doseInstructions: item.doseInstructions,
            frequency: item.frequency,
            durationDays: item.durationDays,
            additionalInstructions: item.additionalInstructions,
            sortOrder: idx,
          })),
        },
      },
      include: {
        items: { orderBy: { sortOrder: 'asc' } },
      },
    });

    await writeAudit(tx, auditCtx, {
      action: 'prescription.created',
      entityType: 'Prescription',
      entityId: prescription.id,
      after: {
        consultationId: data.consultationId,
        itemCount: prescription.items.length,
        signed: !!prescription.signedAt,
      },
    });

    return prescription;
  });

  return result;
}

/**
 * Digitally sign a prescription (locks it for immutability).
 */
export async function signPrescription(id: string, actor: Actor, ip?: string) {
  const prescription = await db.prescription.findUnique({
    where: { id },
    include: { consultation: { include: { appointment: true } } },
  });

  if (!prescription) {
    throw new NotFoundError('Prescription');
  }

  assert(actor, 'prescription:sign', {
    doctorProfileId: prescription.consultation.appointment.doctorProfileId,
  });

  if (prescription.signedAt) {
    throw new ConflictError('CONFLICT', 'Prescription is already digitally signed.');
  }

  const now = new Date();
  const auditCtx: AuditContext = { actor, ipAddress: ip };

  const updated = await db.$transaction(async (tx) => {
    const result = await tx.prescription.update({
      where: { id },
      data: { signedAt: now },
      include: { items: { orderBy: { sortOrder: 'asc' } } },
    });

    await writeAudit(tx, auditCtx, {
      action: 'prescription.signed',
      entityType: 'Prescription',
      entityId: result.id,
      after: { signedAt: now },
    });

    return result;
  });

  return updated;
}

/**
 * Get prescription details with authorization check.
 */
export async function getPrescription(id: string, actor: Actor) {
  const prescription = await db.prescription.findUnique({
    where: { id },
    include: {
      items: { orderBy: { sortOrder: 'asc' } },
      consultation: {
        include: {
          appointment: {
            include: {
              patientProfile: {
                select: {
                  id: true,
                  mrn: true,
                  dateOfBirth: true,
                  gender: true,
                  allergies: true,
                  user: { select: { name: true, phoneE164: true } },
                },
              },
              doctorProfile: {
                select: {
                  id: true,
                  registrationNumber: true,
                  qualifications: true,
                  specialisation: true,
                  user: { select: { name: true } },
                },
              },
              department: { select: { name: true, code: true } },
            },
          },
        },
      },
    },
  });

  if (!prescription) {
    throw new NotFoundError('Prescription');
  }

  assert(actor, 'prescription:read', {
    doctorProfileId: prescription.consultation.appointment.doctorProfileId,
  });

  if (
    actor.role === 'PATIENT' &&
    actor.patientProfileId !== prescription.consultation.appointment.patientProfileId
  ) {
    throw new ForbiddenError('You may only view your own prescriptions.');
  }

  return prescription;
}

/**
 * Format structured printable payload for prescription document.
 */
export async function renderPrintablePayload(id: string, actor: Actor) {
  const rx = await getPrescription(id, actor);
  const appt = rx.consultation.appointment;
  const patient = appt.patientProfile;
  const doctor = appt.doctorProfile;

  return {
    clinic: {
      name: 'Clintry Health Clinic',
      address: 'Medical Centre, India',
    },
    prescriptionId: rx.id,
    date: rx.createdAt.toISOString(),
    signedAt: rx.signedAt?.toISOString() ?? null,
    isSigned: !!rx.signedAt,
    doctor: {
      name: doctor.user.name,
      registrationNumber: doctor.registrationNumber,
      qualifications: doctor.qualifications,
      specialisation: doctor.specialisation,
      department: appt.department.name,
    },
    patient: {
      name: patient.user.name,
      mrn: patient.mrn,
      gender: patient.gender,
      dateOfBirth: patient.dateOfBirth.toISOString().split('T')[0],
      allergies: patient.allergies,
    },
    generalNotes: rx.generalNotes,
    medications: rx.items.map((item) => ({
      drugName: item.drugName,
      strength: item.strength,
      doseInstructions: item.doseInstructions,
      frequency: item.frequency,
      durationDays: item.durationDays,
      additionalInstructions: item.additionalInstructions,
    })),
  };
}
