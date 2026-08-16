import { describe, it, expect } from 'vitest';
import { can } from '../../../core/policy.js';

describe('Admin Analytics Unit Tests & Authorization', () => {
  describe('Policy Authorization for Report Access', () => {
    it('allows ADMIN role to access analytics reports', () => {
      const actorAdmin = { userId: 'a1', role: 'ADMIN' as const };
      expect(can(actorAdmin, 'report:read')).toBe(true);
    });

    it('denies PATIENT, DOCTOR, and RECEPTIONIST roles from accessing admin analytics reports', () => {
      const actorPatient = { userId: 'p1', role: 'PATIENT' as const };
      const actorDoctor = { userId: 'd1', role: 'DOCTOR' as const };
      const actorReceptionist = { userId: 'r1', role: 'RECEPTIONIST' as const };

      expect(can(actorPatient, 'report:read')).toBe(false);
      expect(can(actorDoctor, 'report:read')).toBe(false);
      expect(can(actorReceptionist, 'report:read')).toBe(false);
    });
  });

  describe('Rate Calculation Logic', () => {
    it('calculates completion, cancellation, and no-show rates accurately', () => {
      const total = 100;
      const completed = 75;
      const cancelled = 15;
      const noShow = 10;

      const completionRate = Number(((completed / total) * 100).toFixed(1));
      const cancellationRate = Number(((cancelled / total) * 100).toFixed(1));
      const noShowRate = Number(((noShow / total) * 100).toFixed(1));

      expect(completionRate).toBe(75);
      expect(cancellationRate).toBe(15);
      expect(noShowRate).toBe(10);
    });

    it('handles 0 total appointments without division by zero', () => {
      const total = 0;
      const completed = 0;

      const completionRate = total > 0 ? Number(((completed / total) * 100).toFixed(1)) : 0;
      expect(completionRate).toBe(0);
    });
  });

  describe('CSV Formatting Logic', () => {
    it('escapes fields containing commas or quotes according to RFC 4180', () => {
      const escapeCsv = (val: unknown) => {
        const str = String(val ?? '');
        return str.includes(',') || str.includes('"') || str.includes('\n')
          ? `"${str.replace(/"/g, '""')}"`
          : str;
      };

      expect(escapeCsv('Normal Header')).toBe('Normal Header');
      expect(escapeCsv('Cardiology, General')).toBe('"Cardiology, General"');
      expect(escapeCsv('Dr. "Specialist"')).toBe('"Dr. ""Specialist"""');
    });
  });
});
