import type { AppointmentStatus, Role } from '@clintry/shared';
import { InvalidStateTransitionError, ForbiddenError } from '../../core/errors.js';

/**
 * Valid state transitions table for AppointmentStatus:
 *
 * SCHEDULED   -> CANCELLED_BY_PATIENT, CANCELLED_BY_CLINIC, CHECKED_IN, NO_SHOW, RESCHEDULED
 * CHECKED_IN  -> IN_PROGRESS, CANCELLED_BY_CLINIC
 * IN_PROGRESS -> COMPLETED
 * Terminal: COMPLETED, CANCELLED_BY_PATIENT, CANCELLED_BY_CLINIC, NO_SHOW, RESCHEDULED
 */
const ALLOWED_TRANSITIONS: Record<AppointmentStatus, readonly AppointmentStatus[]> = {
  SCHEDULED: [
    'CANCELLED_BY_PATIENT',
    'CANCELLED_BY_CLINIC',
    'CHECKED_IN',
    'NO_SHOW',
    'RESCHEDULED',
  ],
  CHECKED_IN: ['IN_PROGRESS', 'CANCELLED_BY_CLINIC'],
  IN_PROGRESS: ['COMPLETED'],
  CANCELLED_BY_PATIENT: [],
  CANCELLED_BY_CLINIC: [],
  COMPLETED: [],
  NO_SHOW: [],
  RESCHEDULED: [],
} as const;

/**
 * Role-based transition permissions.
 */
const ROLE_ALLOWED_TRANSITIONS: Record<
  Role,
  Partial<Record<AppointmentStatus, readonly AppointmentStatus[]>>
> = {
  PATIENT: {
    SCHEDULED: ['CANCELLED_BY_PATIENT', 'RESCHEDULED', 'CHECKED_IN'],
  },
  DOCTOR: {
    SCHEDULED: ['NO_SHOW'],
    CHECKED_IN: ['IN_PROGRESS'],
    IN_PROGRESS: ['COMPLETED'],
  },
  RECEPTIONIST: {
    SCHEDULED: ['CANCELLED_BY_CLINIC', 'CHECKED_IN', 'NO_SHOW', 'RESCHEDULED'],
    CHECKED_IN: ['CANCELLED_BY_CLINIC'],
  },
  ADMIN: {
    SCHEDULED: ['CANCELLED_BY_PATIENT', 'CANCELLED_BY_CLINIC', 'CHECKED_IN', 'NO_SHOW', 'RESCHEDULED'],
    CHECKED_IN: ['IN_PROGRESS', 'CANCELLED_BY_CLINIC'],
    IN_PROGRESS: ['COMPLETED'],
  },
};

export function isValidTransition(
  currentStatus: AppointmentStatus,
  targetStatus: AppointmentStatus,
): boolean {
  const allowed = ALLOWED_TRANSITIONS[currentStatus];
  return allowed ? allowed.includes(targetStatus) : false;
}

export function isRoleAllowedTransition(
  role: Role,
  currentStatus: AppointmentStatus,
  targetStatus: AppointmentStatus,
): boolean {
  if (!isValidTransition(currentStatus, targetStatus)) return false;
  const roleRules = ROLE_ALLOWED_TRANSITIONS[role]?.[currentStatus];
  return roleRules ? roleRules.includes(targetStatus) : false;
}

export function assertTransition(
  role: Role,
  currentStatus: AppointmentStatus,
  targetStatus: AppointmentStatus,
): void {
  if (!isValidTransition(currentStatus, targetStatus)) {
    throw new InvalidStateTransitionError(currentStatus, targetStatus);
  }
  if (!isRoleAllowedTransition(role, currentStatus, targetStatus)) {
    throw new ForbiddenError(
      `Role ${role} is not permitted to transition appointment from ${currentStatus} to ${targetStatus}`,
    );
  }
}
