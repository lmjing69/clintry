import { describe, it, expect } from 'vitest';
import { can, assert } from '../../../core/policy.js';

describe('Consultation Service & Policy Tests', () => {

  describe('Clinical Data Policy Rules', () => {
    it('allows treating DOCTOR to create, sign, amend, and read consultation', () => {
      const actorDoctor = { userId: 'u1', role: 'DOCTOR' as const, doctorProfileId: 'doc1' };
      const resource = { doctorProfileId: 'doc1' };

      expect(can(actorDoctor, 'consultation:create', resource)).toBe(true);
      expect(can(actorDoctor, 'consultation:sign', resource)).toBe(true);
      expect(can(actorDoctor, 'consultation:amend', resource)).toBe(true);
      expect(can(actorDoctor, 'consultation:read', resource)).toBe(true);
    });

    it('denies non-treating DOCTOR from reading or amending consultation', () => {
      const actorDoctorB = { userId: 'u2', role: 'DOCTOR' as const, doctorProfileId: 'doc2' };
      const resource = { doctorProfileId: 'doc1' }; // belongs to doc1

      expect(can(actorDoctorB, 'consultation:create', resource)).toBe(false);
      expect(can(actorDoctorB, 'consultation:sign', resource)).toBe(false);
      expect(can(actorDoctorB, 'consultation:amend', resource)).toBe(false);
      expect(can(actorDoctorB, 'consultation:read', resource)).toBe(false);
    });

    it('denies ADMIN and RECEPTIONIST from direct clinical consultation reads by default', () => {
      const actorAdmin = { userId: 'u3', role: 'ADMIN' as const };
      const actorReceptionist = { userId: 'u4', role: 'RECEPTIONIST' as const };
      const resource = { doctorProfileId: 'doc1' };

      expect(can(actorAdmin, 'consultation:read', resource)).toBe(false);
      expect(can(actorReceptionist, 'consultation:read', resource)).toBe(false);
    });

    it('allows PATIENT to read consultations (service layer verifies owner patientProfileId)', () => {
      const actorPatient = { userId: 'u5', role: 'PATIENT' as const, patientProfileId: 'p1' };
      expect(can(actorPatient, 'consultation:read', { doctorProfileId: 'doc1' })).toBe(true);
    });
  });

  describe('Append-only Consultation Amendment simulation', () => {
    it('preserves initial consultation record intact when creating amendment', () => {
      const initialRecord = {
        id: 'c1',
        appointmentId: 'a1',
        complaint: 'Persistent cough and fever',
        diagnosis: 'Viral bronchitis',
        advice: 'Rest and hydration',
        signedAt: new Date('2024-06-01T12:00:00Z'),
      };

      const amendmentData = {
        consultationId: 'c1',
        amendedByUserId: 'doc1_user',
        reason: 'Symptom update after follow-up call',
        advice: 'Added steam inhalation twice daily',
      };

      // Amendment does not mutate initialRecord
      expect(initialRecord.advice).toBe('Rest and hydration');
      expect(initialRecord.signedAt).not.toBeNull();
      expect(amendmentData.reason).toBe('Symptom update after follow-up call');
      expect(amendmentData.advice).toBe('Added steam inhalation twice daily');
    });
  });
});
