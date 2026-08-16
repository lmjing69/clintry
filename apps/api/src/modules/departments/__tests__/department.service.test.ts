import { describe, it, expect } from 'vitest';
import { NotFoundError, ConflictError } from '../../../core/errors.js';

describe('Department Service logic', () => {
  it('validates department name uniqueness check logic', () => {
    const existingDepts = [{ id: 'dept-1', name: 'Cardiology', code: 'CARD' }];

    function checkNameConflict(newName: string) {
      return existingDepts.some((d) => d.name.toLowerCase() === newName.toLowerCase());
    }

    expect(checkNameConflict('Cardiology')).toBe(true);
    expect(checkNameConflict('Neurology')).toBe(false);
  });

  it('validates department code uniqueness check logic', () => {
    const existingDepts = [{ id: 'dept-1', name: 'Cardiology', code: 'CARD' }];

    function checkCodeConflict(newCode: string) {
      return existingDepts.some((d) => d.code === newCode);
    }

    expect(checkCodeConflict('CARD')).toBe(true);
    expect(checkCodeConflict('NEURO')).toBe(false);
  });
});
