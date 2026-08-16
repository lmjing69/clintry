import { describe, it, expect } from 'vitest';
import {
  isValidTransition,
  isRoleAllowedTransition,
  assertTransition,
} from '../state-machine.js';
import { AppError } from '../../../core/errors.js';

describe('Appointment State Machine', () => {
  describe('isValidTransition', () => {
    it('allows SCHEDULED -> CANCELLED_BY_PATIENT and CANCELLED_BY_CLINIC', () => {
      expect(isValidTransition('SCHEDULED', 'CANCELLED_BY_PATIENT')).toBe(true);
      expect(isValidTransition('SCHEDULED', 'CANCELLED_BY_CLINIC')).toBe(true);
    });

    it('allows SCHEDULED -> CHECKED_IN', () => {
      expect(isValidTransition('SCHEDULED', 'CHECKED_IN')).toBe(true);
    });

    it('allows SCHEDULED -> NO_SHOW', () => {
      expect(isValidTransition('SCHEDULED', 'NO_SHOW')).toBe(true);
    });

    it('allows CHECKED_IN -> IN_PROGRESS', () => {
      expect(isValidTransition('CHECKED_IN', 'IN_PROGRESS')).toBe(true);
    });

    it('allows CHECKED_IN -> CANCELLED_BY_CLINIC', () => {
      expect(isValidTransition('CHECKED_IN', 'CANCELLED_BY_CLINIC')).toBe(true);
    });

    it('allows IN_PROGRESS -> COMPLETED', () => {
      expect(isValidTransition('IN_PROGRESS', 'COMPLETED')).toBe(true);
    });

    it('disallows invalid transitions (e.g. COMPLETED -> SCHEDULED)', () => {
      expect(isValidTransition('COMPLETED', 'SCHEDULED')).toBe(false);
      expect(isValidTransition('CANCELLED_BY_PATIENT', 'SCHEDULED')).toBe(false);
      expect(isValidTransition('NO_SHOW', 'COMPLETED')).toBe(false);
    });
  });

  describe('isRoleAllowedTransition', () => {
    it('PATIENT can transition SCHEDULED -> CANCELLED_BY_PATIENT', () => {
      expect(isRoleAllowedTransition('PATIENT', 'SCHEDULED', 'CANCELLED_BY_PATIENT')).toBe(true);
    });

    it('PATIENT can transition SCHEDULED -> CHECKED_IN', () => {
      expect(isRoleAllowedTransition('PATIENT', 'SCHEDULED', 'CHECKED_IN')).toBe(true);
    });

    it('DOCTOR can transition CHECKED_IN -> IN_PROGRESS and IN_PROGRESS -> COMPLETED', () => {
      expect(isRoleAllowedTransition('DOCTOR', 'CHECKED_IN', 'IN_PROGRESS')).toBe(true);
      expect(isRoleAllowedTransition('DOCTOR', 'IN_PROGRESS', 'COMPLETED')).toBe(true);
    });

    it('RECEPTIONIST can transition SCHEDULED -> CHECKED_IN and CANCELLED_BY_CLINIC', () => {
      expect(isRoleAllowedTransition('RECEPTIONIST', 'SCHEDULED', 'CHECKED_IN')).toBe(true);
      expect(isRoleAllowedTransition('RECEPTIONIST', 'SCHEDULED', 'CANCELLED_BY_CLINIC')).toBe(true);
    });
  });

  describe('assertTransition', () => {
    it('does not throw when transition is valid and role is allowed', () => {
      expect(() => assertTransition('PATIENT', 'SCHEDULED', 'CANCELLED_BY_PATIENT')).not.toThrow();
    });

    it('throws AppError for invalid state transition', () => {
      try {
        assertTransition('ADMIN', 'COMPLETED', 'SCHEDULED');
        expect.fail('Should have thrown');
      } catch (err: any) {
        expect(err).toBeInstanceOf(AppError);
        expect(err.code).toBe('INVALID_STATE_TRANSITION');
      }
    });

    it('throws AppError for forbidden role transition', () => {
      try {
        assertTransition('PATIENT', 'SCHEDULED', 'NO_SHOW');
        expect.fail('Should have thrown');
      } catch (err: any) {
        expect(err).toBeInstanceOf(AppError);
        expect(err.code).toBe('FORBIDDEN');
      }
    });
  });
});
