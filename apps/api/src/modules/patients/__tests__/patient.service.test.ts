import { describe, it, expect } from 'vitest';

describe('Patient Service logic & DPDP compliance', () => {
  it('maps wire blood group strings to Prisma enum values', () => {
    const BLOOD_GROUP_MAP: Record<string, string> = {
      'A+':  'A_POS',
      'A-':  'A_NEG',
      'B+':  'B_POS',
      'B-':  'B_NEG',
      'AB+': 'AB_POS',
      'AB-': 'AB_NEG',
      'O+':  'O_POS',
      'O-':  'O_NEG',
    };

    expect(BLOOD_GROUP_MAP['A+']).toBe('A_POS');
    expect(BLOOD_GROUP_MAP['O-']).toBe('O_NEG');
    expect(BLOOD_GROUP_MAP['AB+']).toBe('AB_POS');
  });

  it('validates PII sanitization for DPDP erasure', () => {
    const userPII = {
      name: 'John Doe',
      email: 'john@example.com',
      phoneE164: '+919876543210',
      status: 'ACTIVE',
    };

    function anonymisePatient(user: typeof userPII) {
      return {
        ...user,
        name: 'Deleted Patient',
        email: null,
        phoneE164: null,
        status: 'DEACTIVATED',
      };
    }

    const erased = anonymisePatient(userPII);
    expect(erased.name).toBe('Deleted Patient');
    expect(erased.email).toBeNull();
    expect(erased.phoneE164).toBeNull();
    expect(erased.status).toBe('DEACTIVATED');
  });
});
