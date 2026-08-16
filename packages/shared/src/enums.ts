/**
 * Domain enums shared by API and web.
 *
 * These are the single source of truth. The Prisma schema mirrors them, and a
 * unit test asserts the two stay in sync — if you add a value here, add it in
 * `apps/api/prisma/schema.prisma` too or the test fails.
 */

export const ROLES = ['PATIENT', 'DOCTOR', 'RECEPTIONIST', 'ADMIN'] as const;
export type Role = (typeof ROLES)[number];

/** Roles that work for the clinic. Staff require MFA and never self-register. */
export const STAFF_ROLES = ['DOCTOR', 'RECEPTIONIST', 'ADMIN'] as const satisfies readonly Role[];
export type StaffRole = (typeof STAFF_ROLES)[number];

export function isStaffRole(role: Role): role is StaffRole {
  return (STAFF_ROLES as readonly Role[]).includes(role);
}

export const USER_STATUSES = ['ACTIVE', 'SUSPENDED', 'DEACTIVATED'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const APPOINTMENT_STATUSES = [
  'SCHEDULED',
  'CHECKED_IN',
  'IN_PROGRESS',
  'COMPLETED',
  'CANCELLED_BY_PATIENT',
  'CANCELLED_BY_CLINIC',
  'NO_SHOW',
  'RESCHEDULED',
] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

/**
 * Statuses that occupy a doctor's time. The GiST exclusion constraint in the
 * booking-constraints migration uses exactly this set — keep them identical or
 * double-booking protection silently changes meaning.
 */
export const BLOCKING_APPOINTMENT_STATUSES = [
  'SCHEDULED',
  'CHECKED_IN',
  'IN_PROGRESS',
] as const satisfies readonly AppointmentStatus[];
export type BlockingAppointmentStatus = (typeof BLOCKING_APPOINTMENT_STATUSES)[number];

export function isBlockingStatus(status: AppointmentStatus): status is BlockingAppointmentStatus {
  return (BLOCKING_APPOINTMENT_STATUSES as readonly AppointmentStatus[]).includes(status);
}

/** Terminal states — no further transition is permitted. */
export const TERMINAL_APPOINTMENT_STATUSES = [
  'COMPLETED',
  'CANCELLED_BY_PATIENT',
  'CANCELLED_BY_CLINIC',
  'NO_SHOW',
  'RESCHEDULED',
] as const satisfies readonly AppointmentStatus[];

export const BOOKING_SOURCES = ['SELF', 'FRONT_DESK', 'AI'] as const;
export type BookingSource = (typeof BOOKING_SOURCES)[number];

export const AVAILABILITY_EXCEPTION_TYPES = ['LEAVE', 'EXTRA_SESSION'] as const;
export type AvailabilityExceptionType = (typeof AVAILABILITY_EXCEPTION_TYPES)[number];

export const NOTIFICATION_CHANNELS = ['IN_APP', 'EMAIL', 'SMS', 'WHATSAPP'] as const;
export type NotificationChannel = (typeof NOTIFICATION_CHANNELS)[number];

export const NOTIFICATION_STATUSES = ['PENDING', 'SENT', 'FAILED', 'CANCELLED'] as const;
export type NotificationStatus = (typeof NOTIFICATION_STATUSES)[number];

export const WAITLIST_STATUSES = ['WAITING', 'OFFERED', 'CLAIMED', 'EXPIRED', 'CANCELLED'] as const;
export type WaitlistStatus = (typeof WAITLIST_STATUSES)[number];

/**
 * DPDP consent purposes. Each is captured separately at registration —
 * bundled consent is not consent.
 */
export const CONSENT_PURPOSES = [
  'APPOINTMENTS',
  'CLINICAL_RECORDS',
  'REMINDERS',
  'ANALYTICS',
] as const;
export type ConsentPurpose = (typeof CONSENT_PURPOSES)[number];

export const GENDERS = ['MALE', 'FEMALE', 'OTHER', 'UNDISCLOSED'] as const;
export type Gender = (typeof GENDERS)[number];

export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;
export type BloodGroup = (typeof BLOOD_GROUPS)[number];

/** 0 = Sunday, matching JavaScript's `Date#getDay()`. */
export const DAYS_OF_WEEK = [0, 1, 2, 3, 4, 5, 6] as const;
export type DayOfWeek = (typeof DAYS_OF_WEEK)[number];
