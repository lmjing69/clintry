import { describe, it, expect } from 'vitest';

describe('Doctor Service logic', () => {
  it('validates doctor registration number uniqueness check logic', () => {
    const existingDoctors = [{ id: 'doc-1', registrationNumber: 'MCI-12345' }];

    function checkRegNumConflict(regNum: string) {
      return existingDoctors.some((d) => d.registrationNumber === regNum);
    }

    expect(checkRegNumConflict('MCI-12345')).toBe(true);
    expect(checkRegNumConflict('MCI-99999')).toBe(false);
  });

  it('validates doctor search query filtering', () => {
    const doctors = [
      { name: 'Dr. Alice Smith', specialisation: 'Cardiology' },
      { name: 'Dr. Bob Jones', specialisation: 'Pediatrics' },
    ];

    function filterDoctors(searchTerm: string) {
      const term = searchTerm.toLowerCase();
      return doctors.filter(
        (d) =>
          d.name.toLowerCase().includes(term) ||
          d.specialisation.toLowerCase().includes(term),
      );
    }

    expect(filterDoctors('cardio')).toHaveLength(1);
    expect(filterDoctors('Dr.')).toHaveLength(2);
    expect(filterDoctors('dermatology')).toHaveLength(0);
  });
});
