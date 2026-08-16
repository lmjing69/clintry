/**
 * Unit tests for core/policy.ts
 *
 * Exercises the permission truth table for PATIENT, DOCTOR, RECEPTIONIST, and ADMIN.
 */

import { describe, it, expect } from 'vitest';
import { can, assert, type Actor } from '../policy.js';
import { ForbiddenError } from '../errors.js';

describe('Policy Layer (can & assert)', () => {
  const patientActor: Actor = {
    userId: 'user-patient-1',
    role: 'PATIENT',
    patientProfileId: 'patient-prof-1',
  };

  const doctorActor: Actor = {
    userId: 'user-doctor-1',
    role: 'DOCTOR',
    doctorProfileId: 'doctor-prof-1',
  };

  const receptionistActor: Actor = {
    userId: 'user-receptionist-1',
    role: 'RECEPTIONIST',
  };

  const adminActor: Actor = {
    userId: 'user-admin-1',
    role: 'ADMIN',
  };

  // ---------------------------------------------------------------------------
  // Appointments
  // ---------------------------------------------------------------------------
  describe('appointment actions', () => {
    it('PATIENT can read own appointment, but not another patient appointment', () => {
      expect(can(patientActor, 'appointment:read', { ownerId: 'patient-prof-1', doctorProfileId: 'doc-1' })).toBe(true);
      expect(can(patientActor, 'appointment:read', { ownerId: 'patient-prof-2', doctorProfileId: 'doc-1' })).toBe(false);
    });

    it('DOCTOR can read appointments assigned to them, but not another doctor appointments', () => {
      expect(can(doctorActor, 'appointment:read', { ownerId: 'patient-prof-1', doctorProfileId: 'doctor-prof-1' })).toBe(true);
      expect(can(doctorActor, 'appointment:read', { ownerId: 'patient-prof-1', doctorProfileId: 'doctor-prof-2' })).toBe(false);
    });

    it('RECEPTIONIST and ADMIN can read any appointment', () => {
      expect(can(receptionistActor, 'appointment:read', { ownerId: 'p1', doctorProfileId: 'd1' })).toBe(true);
      expect(can(adminActor, 'appointment:read', { ownerId: 'p1', doctorProfileId: 'd1' })).toBe(true);
    });

    it('anyone can trigger appointment:book', () => {
      expect(can(patientActor, 'appointment:book')).toBe(true);
      expect(can(receptionistActor, 'appointment:book')).toBe(true);
      expect(can(adminActor, 'appointment:book')).toBe(true);
    });

    it('only RECEPTIONIST and ADMIN have appointment:cancel:any permission', () => {
      expect(can(patientActor, 'appointment:cancel:any')).toBe(false);
      expect(can(doctorActor, 'appointment:cancel:any')).toBe(false);
      expect(can(receptionistActor, 'appointment:cancel:any')).toBe(true);
      expect(can(adminActor, 'appointment:cancel:any')).toBe(true);
    });

    it('RECEPTIONIST and ADMIN can mark no-show', () => {
      expect(can(patientActor, 'appointment:mark-no-show')).toBe(false);
      expect(can(receptionistActor, 'appointment:mark-no-show')).toBe(true);
      expect(can(adminActor, 'appointment:mark-no-show')).toBe(true);
    });
  });

  // ---------------------------------------------------------------------------
  // Consultations & Prescriptions
  // ---------------------------------------------------------------------------
  describe('consultations & prescriptions actions', () => {
    it('DOCTOR can create/sign consultation for their own profile, but not for others', () => {
      expect(can(doctorActor, 'consultation:create', { doctorProfileId: 'doctor-prof-1' })).toBe(true);
      expect(can(doctorActor, 'consultation:create', { doctorProfileId: 'doctor-prof-2' })).toBe(false);
    });

    it('ADMIN and RECEPTIONIST are denied clinical consultation read by default', () => {
      expect(can(adminActor, 'consultation:read', { doctorProfileId: 'd1' })).toBe(false);
      expect(can(receptionistActor, 'consultation:read', { doctorProfileId: 'd1' })).toBe(false);
    });

    it('PATIENT can read consultation (subject to ownership check in service)', () => {
      expect(can(patientActor, 'consultation:read', { doctorProfileId: 'd1' })).toBe(true);
    });
  });

  // ---------------------------------------------------------------------------
  // Doctor & Schedule Management
  // ---------------------------------------------------------------------------
  describe('doctor & schedule actions', () => {
    it('only ADMIN can create doctor profiles', () => {
      expect(can(adminActor, 'doctor:create')).toBe(true);
      expect(can(doctorActor, 'doctor:create')).toBe(false);
      expect(can(receptionistActor, 'doctor:create')).toBe(false);
    });

    it('DOCTOR can update own profile, ADMIN can update any doctor profile', () => {
      expect(can(doctorActor, 'doctor:update:own', { doctorProfileId: 'doctor-prof-1' })).toBe(true);
      expect(can(doctorActor, 'doctor:update:own', { doctorProfileId: 'doctor-prof-2' })).toBe(false);
      expect(can(adminActor, 'doctor:update:any')).toBe(true);
    });

    it('DOCTOR can update own schedule, ADMIN can update any schedule', () => {
      expect(can(doctorActor, 'schedule:update:own', { doctorProfileId: 'doctor-prof-1' })).toBe(true);
      expect(can(adminActor, 'schedule:update:any')).toBe(true);
      expect(can(receptionistActor, 'schedule:update:any')).toBe(false);
    });
  });

  // ---------------------------------------------------------------------------
  // Admin & Audit
  // ---------------------------------------------------------------------------
  describe('admin & audit actions', () => {
    it('only ADMIN can access audit logs and reports', () => {
      expect(can(adminActor, 'audit:read')).toBe(true);
      expect(can(adminActor, 'report:read')).toBe(true);
      expect(can(doctorActor, 'audit:read')).toBe(false);
      expect(can(receptionistActor, 'report:read')).toBe(false);
      expect(can(patientActor, 'audit:read')).toBe(false);
    });

    it('only ADMIN can suspend users', () => {
      expect(can(adminActor, 'user:suspend')).toBe(true);
      expect(can(receptionistActor, 'user:suspend')).toBe(false);
    });
  });

  // ---------------------------------------------------------------------------
  // assert helper
  // ---------------------------------------------------------------------------
  describe('assert function', () => {
    it('does not throw when permission granted', () => {
      expect(() => assert(adminActor, 'user:suspend')).not.toThrow();
    });

    it('throws ForbiddenError when permission denied', () => {
      expect(() => assert(patientActor, 'user:suspend')).toThrow(ForbiddenError);
    });
  });

  // ---------------------------------------------------------------------------
  // Missing negative tests (audit-required 403 coverage)
  // ---------------------------------------------------------------------------
  describe('negative 403 tests (audit-required)', () => {
    it('PATIENT cannot cancel:any (only cancel:self)', () => {
      expect(can(patientActor, 'appointment:cancel:any')).toBe(false);
    });

    it('RECEPTIONIST cannot create doctor profiles', () => {
      expect(can(receptionistActor, 'doctor:create')).toBe(false);
    });

    it('PATIENT cannot read any user (user:read:any)', () => {
      expect(can(patientActor, 'user:read:any')).toBe(false);
    });

    it('DOCTOR cannot create doctor profiles', () => {
      expect(can(doctorActor, 'doctor:create')).toBe(false);
    });

    it('PATIENT cannot access admin reports', () => {
      expect(can(patientActor, 'report:read')).toBe(false);
    });

    it('RECEPTIONIST cannot access audit logs', () => {
      expect(can(receptionistActor, 'audit:read')).toBe(false);
    });

    it('PATIENT cannot create or sign consultations', () => {
      expect(can(patientActor, 'consultation:create', { doctorProfileId: 'any' })).toBe(false);
      expect(can(patientActor, 'consultation:sign', { doctorProfileId: 'any' })).toBe(false);
    });

    it('DOCTOR cannot sign prescriptions for another doctor', () => {
      expect(can(doctorActor, 'prescription:sign', { doctorProfileId: 'other-doctor' })).toBe(false);
    });
  });
});
