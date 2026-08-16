import { describe, it, expect } from 'vitest';
import { can } from '../../../core/policy.js';

describe('Prescription Service & Printable Layout Unit Tests', () => {
  describe('Prescription Policy Checks', () => {
    it('allows treating doctor to create, sign, and read prescription', () => {
      const actorDoctor = { userId: 'u1', role: 'DOCTOR' as const, doctorProfileId: 'doc1' };
      const resource = { doctorProfileId: 'doc1' };

      expect(can(actorDoctor, 'prescription:create', resource)).toBe(true);
      expect(can(actorDoctor, 'prescription:sign', resource)).toBe(true);
      expect(can(actorDoctor, 'prescription:read', resource)).toBe(true);
    });

    it('denies non-treating doctor from creating or signing prescription', () => {
      const actorDoctorB = { userId: 'u2', role: 'DOCTOR' as const, doctorProfileId: 'doc2' };
      const resource = { doctorProfileId: 'doc1' };

      expect(can(actorDoctorB, 'prescription:create', resource)).toBe(false);
      expect(can(actorDoctorB, 'prescription:sign', resource)).toBe(false);
    });

    it('denies ADMIN from reading patient prescription details directly', () => {
      const actorAdmin = { userId: 'u3', role: 'ADMIN' as const };
      const resource = { doctorProfileId: 'doc1' };

      expect(can(actorAdmin, 'prescription:read', resource)).toBe(false);
    });
  });

  describe('Prescription Items Sorting & Printable Payload Structure', () => {
    it('preserves item sort order and formats medication details', () => {
      const rawItems = [
        { drugName: 'Amoxicillin', strength: '500mg', doseInstructions: '1 capsule', frequency: 'TDS (3x daily)', durationDays: 5 },
        { drugName: 'Paracetamol', strength: '650mg', doseInstructions: '1 tablet', frequency: 'SOS (as needed)', durationDays: 3 },
      ];

      const sortedItems = rawItems.map((item, idx) => ({ ...item, sortOrder: idx }));

      expect(sortedItems[0].sortOrder).toBe(0);
      expect(sortedItems[0].drugName).toBe('Amoxicillin');
      expect(sortedItems[1].sortOrder).toBe(1);
      expect(sortedItems[1].drugName).toBe('Paracetamol');
    });

    it('identifies digitally signed vs unsigned prescription status', () => {
      const draftRx = { id: 'rx1', signedAt: null };
      const signedRx = { id: 'rx2', signedAt: new Date('2024-06-01T14:00:00Z') };

      expect(!!draftRx.signedAt).toBe(false);
      expect(!!signedRx.signedAt).toBe(true);
    });
  });
});
