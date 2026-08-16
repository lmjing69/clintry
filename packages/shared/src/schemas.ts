import { z } from 'zod';
import { GENDERS, BLOOD_GROUPS, ROLES, DAYS_OF_WEEK, CONSENT_PURPOSES } from './enums.js';

// ---------------------------------------------------------------------------
// Primitives & Shared Utilities
// ---------------------------------------------------------------------------

/** E.164 phone: +91XXXXXXXXXX etc. */
export const zPhone = z
  .string()
  .regex(/^\+[1-9]\d{6,14}$/, 'Phone must be in E.164 format, e.g. +919876543210');

/** ISO 8601 date only: YYYY-MM-DD */
export const zDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD');

/** HH:MM 24-hour time */
export const zTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Expected HH:MM (24-hour)');

/** Positive integer minutes */
export const zMinutes = z.number().int().positive();

/** cuid2 or uuid — lenient ID shape */
export const zId = z.string().min(1);

export const PaginationSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------

export const RegisterPatientSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email().optional(),
  phone: zPhone.optional(),
  password: z
    .string()
    .min(10, 'Password must be at least 10 characters')
    .max(128)
    .regex(/[A-Z]/, 'Must contain an uppercase letter')
    .regex(/[0-9]/, 'Must contain a number'),
  dateOfBirth: zDate,
  gender: z.enum(GENDERS),
  /** Each purpose must be explicitly accepted. */
  consents: z.array(z.enum(CONSENT_PURPOSES)).min(1, 'At least one consent is required'),
  consentNoticeVersion: z.string().min(1),
}).refine((d) => d.email ?? d.phone, {
  message: 'At least one of email or phone is required',
  path: ['email'],
});

export const LoginSchema = z.object({
  /** email or phone */
  credential: z.string().min(1),
  password: z.string().min(1),
});

export const MfaVerifySchema = z.object({
  /** From the first-factor response */
  mfaToken: z.string().min(1),
  totp: z.string().regex(/^\d{6}$/, 'TOTP must be 6 digits'),
});

export const MfaSetupCompleteSchema = z.object({
  totp: z.string().regex(/^\d{6}$/, 'TOTP must be 6 digits'),
});

export const ChangePasswordSchema = z
  .object({
    currentPassword: z.string().min(1),
    newPassword: z
      .string()
      .min(10)
      .max(128)
      .regex(/[A-Z]/)
      .regex(/[0-9]/),
    confirmNewPassword: z.string(),
  })
  .refine((d) => d.newPassword === d.confirmNewPassword, {
    message: 'Passwords do not match',
    path: ['confirmNewPassword'],
  });

export const ClaimAccountSchema = z.object({
  token: z.string().min(1),
  password: z
    .string()
    .min(10)
    .max(128)
    .regex(/[A-Z]/)
    .regex(/[0-9]/),
});

// ---------------------------------------------------------------------------
// Users (admin creates staff)
// ---------------------------------------------------------------------------

export const CreateStaffUserSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email(),
  phone: zPhone.optional(),
  role: z.enum(['DOCTOR', 'RECEPTIONIST', 'ADMIN'] as const),
});

// ---------------------------------------------------------------------------
// Patient profile
// ---------------------------------------------------------------------------

export const UpdatePatientProfileSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  dateOfBirth: zDate.optional(),
  gender: z.enum(GENDERS).optional(),
  bloodGroup: z.enum(BLOOD_GROUPS).optional(),
  address: z.string().max(500).optional(),
  emergencyContactName: z.string().max(100).optional(),
  emergencyContactPhone: zPhone.optional(),
  allergies: z.string().max(1000).optional(),
});

// ---------------------------------------------------------------------------
// Departments
// ---------------------------------------------------------------------------

export const CreateDepartmentSchema = z.object({
  name: z.string().min(2).max(100),
  description: z.string().max(500).optional(),
  code: z.string().regex(/^[A-Z0-9_]+$/).optional(),
});

export const UpdateDepartmentSchema = CreateDepartmentSchema.partial();

// ---------------------------------------------------------------------------
// Doctor profile
// ---------------------------------------------------------------------------

export const CreateDoctorProfileSchema = z.object({
  /** The User must already exist with role DOCTOR. */
  userId: zId,
  registrationNumber: z.string().min(1).max(50),
  qualifications: z.string().max(500).optional(),
  specialisation: z.string().max(100).optional(),
  bio: z.string().max(2000).optional(),
  defaultConsultationMinutes: zMinutes.default(15),
  consultationFee: z.number().nonnegative().optional(),
  departmentIds: z.array(zId).min(1),
});

export const UpdateDoctorProfileSchema = CreateDoctorProfileSchema
  .omit({ userId: true })
  .partial();

// ---------------------------------------------------------------------------
// Availability
// ---------------------------------------------------------------------------

export const CreateAvailabilityRuleSchema = z
  .object({
    dayOfWeek: z.number().refine((d): d is typeof DAYS_OF_WEEK[number] =>
      (DAYS_OF_WEEK as readonly number[]).includes(d), 'Invalid day of week'),
    startTime: zTime,
    endTime: zTime,
    slotMinutes: zMinutes,
    effectiveFrom: zDate,
    effectiveTo: zDate.optional(),
    locationId: zId.optional(),
  })
  .refine((d) => d.startTime < d.endTime, {
    message: 'End time must be after start time',
    path: ['endTime'],
  });

export const CreateAvailabilityExceptionSchema = z.object({
  type: z.enum(['LEAVE', 'EXTRA_SESSION'] as const),
  startsAt: z.string().datetime({ offset: true }),
  endsAt: z.string().datetime({ offset: true }),
  reason: z.string().max(500).optional(),
  locationId: zId.optional(),
});

// ---------------------------------------------------------------------------
// Appointments
// ---------------------------------------------------------------------------

export const CreateAppointmentSchema = z.object({
  patientProfileId: zId,
  doctorProfileId: zId,
  departmentId: zId,
  locationId: zId.optional(),
  startsAt: z.string().datetime({ offset: true }),
  endsAt: z.string().datetime({ offset: true }),
  source: z.enum(['SELF', 'FRONT_DESK', 'AI'] as const).optional(),
  notes: z.string().max(500).optional(),
});

export const RescheduleAppointmentSchema = z.object({
  startsAt: z.string().datetime({ offset: true }),
  endsAt: z.string().datetime({ offset: true }),
  reason: z.string().max(500).optional(),
  notes: z.string().max(500).optional(),
});

export const CancelAppointmentSchema = z.object({
  reason: z.string().max(500).optional(),
});

export const AppointmentQuerySchema = z.object({
  patientProfileId: zId.optional(),
  doctorProfileId: zId.optional(),
  departmentId: zId.optional(),
  status: z.enum(['SCHEDULED', 'CHECKED_IN', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED_BY_PATIENT', 'CANCELLED_BY_CLINIC', 'NO_SHOW', 'RESCHEDULED'] as const).optional(),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
}).merge(PaginationSchema);

// ---------------------------------------------------------------------------
// Queue
// ---------------------------------------------------------------------------

export const CheckInSchema = z.object({
  appointmentId: zId,
});

// ---------------------------------------------------------------------------
// Consultation
// ---------------------------------------------------------------------------

export const RecordConsultationSchema = z.object({
  appointmentId: zId,
  complaint: z.string().min(1).max(5000),
  findings: z.string().max(5000).optional(),
  diagnosis: z.string().max(2000).optional(),
  advice: z.string().max(5000).optional(),
  /** If present, the record is locked immediately. */
  signNow: z.boolean().default(false),
});

export const AmendConsultationSchema = z.object({
  reason: z.string().min(1).max(500),
  complaint: z.string().max(5000).optional(),
  findings: z.string().max(5000).optional(),
  diagnosis: z.string().max(2000).optional(),
  advice: z.string().max(5000).optional(),
});

// ---------------------------------------------------------------------------
// Prescription
// ---------------------------------------------------------------------------

export const PrescriptionItemSchema = z.object({
  drugName: z.string().min(1).max(200),
  strength: z.string().max(100).optional(),
  doseInstructions: z.string().max(500),
  frequency: z.string().max(200),
  durationDays: z.number().int().positive().optional(),
  additionalInstructions: z.string().max(500).optional(),
});

export const CreatePrescriptionSchema = z.object({
  consultationId: zId,
  items: z.array(PrescriptionItemSchema).min(1),
  generalNotes: z.string().max(1000).optional(),
  /** Once signed it is immutable. */
  signNow: z.boolean().default(false),
});

// ---------------------------------------------------------------------------
// Follow-up booking (convenience wrapper around BookAppointmentSchema)
// ---------------------------------------------------------------------------

export const ScheduleFollowUpSchema = z.object({
  consultationId: zId,
  startsAt: z.string().datetime({ offset: true }),
  durationMinutes: zMinutes.optional(),
  notes: z.string().max(500).optional(),
});

// ---------------------------------------------------------------------------
// Waitlist
// ---------------------------------------------------------------------------

export const JoinWaitlistSchema = z.object({
  doctorId: zId,
  departmentId: zId,
  desiredFrom: z.string().datetime({ offset: true }),
  desiredTo: z.string().datetime({ offset: true }),
});

// ---------------------------------------------------------------------------
// Admin / pagination
// ---------------------------------------------------------------------------

export const DateRangeSchema = z.object({
  from: z.string().datetime({ offset: true }),
  to: z.string().datetime({ offset: true }),
}).refine((d) => d.from <= d.to, {
  message: 'from must be before to',
  path: ['to'],
});

export const DoctorSearchSchema = z.object({
  q: z.string().max(100).optional(),
  departmentId: zId.optional(),
  locationId: zId.optional(),
  date: zDate.optional(),
}).merge(PaginationSchema);
