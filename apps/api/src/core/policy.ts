import type { Role, AppointmentStatus } from '@clintry/shared';
import { STAFF_ROLES, isStaffRole } from '@clintry/shared';
import { ForbiddenError } from './errors.js';

/**
 * The actor context threaded through every authenticated request.
 * Set by the authentication middleware and never mutated after that.
 */
export interface Actor {
  userId: string;
  role: Role;
  /** null for a login-less patient account that hasn't been claimed yet */
  patientProfileId?: string | null;
  /** null for non-doctor actors */
  doctorProfileId?: string | null;
}

// ---------------------------------------------------------------------------
// Action definitions
// ---------------------------------------------------------------------------

type AppointmentAction =
  | 'read'
  | 'book'
  | 'cancel:self'
  | 'cancel:any'
  | 'reschedule:self'
  | 'reschedule:any'
  | 'check-in'
  | 'mark-no-show';

type ConsultationAction = 'read' | 'create' | 'sign' | 'amend';
type PrescriptionAction = 'read' | 'create' | 'sign';
type QueueAction = 'read' | 'call-next' | 'reorder';
type UserAction = 'read:own' | 'read:any' | 'update:own' | 'suspend' | 'create-staff';
type DoctorAction = 'read' | 'update:own' | 'update:any' | 'create';
type ScheduleAction = 'read' | 'update:own' | 'update:any';
type ReportAction = 'read';
type AuditAction = 'read';
type ConsentAction = 'grant' | 'revoke:own';

// ---------------------------------------------------------------------------
// Policy rules
// The policy layer is the single place that answers authz questions.
// Controllers call `can()` and throw if it returns false; they never contain
// role checks themselves.
// ---------------------------------------------------------------------------

/**
 * Returns true when `actor` may perform `action` on the described resource.
 *
 * Ownership checks that require a DB lookup belong in the service layer —
 * call this after you've resolved the resource and pass ownership flags in.
 */
export function can(actor: Actor, action: string, resource?: unknown): boolean {
  switch (action) {
    // ── Appointments ────────────────────────────────────────────────────────
    case 'appointment:read': {
      const { ownerId, doctorProfileId } = resource as {
        ownerId: string;
        doctorProfileId: string;
      };
      if (actor.role === 'ADMIN' || actor.role === 'RECEPTIONIST') return true;
      if (actor.role === 'PATIENT') return actor.patientProfileId === ownerId;
      if (actor.role === 'DOCTOR') return actor.doctorProfileId === doctorProfileId;
      return false;
    }
    case 'appointment:book':
      return true; // patients (self), receptionists (on behalf), admin
    case 'appointment:cancel:self':
      // The service layer checks the time-window; here we just check the role.
      return actor.role === 'PATIENT' || actor.role === 'RECEPTIONIST' || actor.role === 'ADMIN';
    case 'appointment:cancel:any':
      return actor.role === 'RECEPTIONIST' || actor.role === 'ADMIN';
    case 'appointment:reschedule:self':
      return actor.role === 'PATIENT' || actor.role === 'RECEPTIONIST' || actor.role === 'ADMIN';
    case 'appointment:reschedule:any':
      return actor.role === 'RECEPTIONIST' || actor.role === 'ADMIN';
    case 'appointment:check-in':
      return actor.role === 'RECEPTIONIST' || actor.role === 'ADMIN' || actor.role === 'PATIENT';
    case 'appointment:mark-no-show':
      return actor.role === 'RECEPTIONIST' || actor.role === 'ADMIN';

    // ── Consultations ────────────────────────────────────────────────────────
    case 'consultation:read': {
      const { doctorProfileId } = resource as { doctorProfileId: string };
      // Patients may read their own consultations (checked in service layer).
      // Doctors may only read consultations they created.
      // Admins have no clinical read access by default.
      if (actor.role === 'PATIENT') return true;
      if (actor.role === 'DOCTOR') return actor.doctorProfileId === doctorProfileId;
      return false; // ADMIN & RECEPTIONIST: denied — break-glass is a separate audit action
    }
    case 'consultation:create':
    case 'consultation:sign':
    case 'consultation:amend': {
      if (actor.role !== 'DOCTOR') return false;
      const { doctorProfileId } = resource as { doctorProfileId: string };
      return actor.doctorProfileId === doctorProfileId;
    }

    // ── Prescriptions ────────────────────────────────────────────────────────
    case 'prescription:read': {
      const { doctorProfileId } = resource as { doctorProfileId: string };
      if (actor.role === 'PATIENT') return true;
      if (actor.role === 'DOCTOR') return actor.doctorProfileId === doctorProfileId;
      return false;
    }
    case 'prescription:create':
    case 'prescription:sign': {
      if (actor.role !== 'DOCTOR') return false;
      const { doctorProfileId } = resource as { doctorProfileId: string };
      return actor.doctorProfileId === doctorProfileId;
    }

    // ── Queue ────────────────────────────────────────────────────────────────
    case 'queue:read':
      return true;
    case 'queue:call-next':
    case 'queue:reorder':
      return actor.role === 'DOCTOR' || actor.role === 'RECEPTIONIST' || actor.role === 'ADMIN';

    // ── Users ────────────────────────────────────────────────────────────────
    case 'user:read:own':
      return true;
    case 'user:read:any':
    case 'user:suspend':
      return actor.role === 'ADMIN';
    case 'user:update:own':
      return true;
    case 'user:create-staff':
      return actor.role === 'ADMIN';

    // ── Doctors ──────────────────────────────────────────────────────────────
    case 'doctor:read':
      return true;
    case 'doctor:create':
    case 'doctor:update:any':
      return actor.role === 'ADMIN';
    case 'doctor:update:own': {
      const { doctorProfileId } = resource as { doctorProfileId: string };
      return actor.role === 'DOCTOR' && actor.doctorProfileId === doctorProfileId;
    }

    // ── Schedules ────────────────────────────────────────────────────────────
    case 'schedule:read':
      return true;
    case 'schedule:update:any':
      return actor.role === 'ADMIN';
    case 'schedule:update:own': {
      const { doctorProfileId } = resource as { doctorProfileId: string };
      return (
        (actor.role === 'DOCTOR' && actor.doctorProfileId === doctorProfileId) ||
        actor.role === 'ADMIN'
      );
    }

    // ── Admin ────────────────────────────────────────────────────────────────
    case 'report:read':
      return actor.role === 'ADMIN';
    case 'audit:read':
      return actor.role === 'ADMIN';
    case 'consent:grant':
    case 'consent:revoke:own':
      return actor.role === 'PATIENT';

    default:
      return false;
  }
}

/**
 * Asserts the actor may perform the action.
 * Throws `ForbiddenError` if not — never returns a value.
 */
export function assert(actor: Actor, action: string, resource?: unknown): void {
  if (!can(actor, action, resource)) {
    throw new ForbiddenError();
  }
}
