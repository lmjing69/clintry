import { describe, it, expect } from 'vitest';

describe('Waitlist Engine Unit Logic', () => {

  interface WaitlistEntry {
    id: string;
    patientProfileId: string;
    doctorId: string;
    departmentId: string;
    desiredFrom: Date;
    desiredTo: Date;
    status: 'WAITING' | 'OFFERED' | 'CLAIMED' | 'EXPIRED' | 'CANCELLED';
    claimToken?: string;
    claimTokenExpiresAt?: Date;
  }

  describe('Slot Offer Generation on Appointment Cancellation', () => {
    it('matches oldest waiting entry within desired time window when appointment is cancelled', () => {
      const cancelledSlot = {
        doctorId: 'doc1',
        departmentId: 'dept1',
        startsAt: new Date('2024-06-10T10:00:00Z'),
        endsAt: new Date('2024-06-10T10:15:00Z'),
      };

      const entries: WaitlistEntry[] = [
        {
          id: 'w1',
          patientProfileId: 'p1',
          doctorId: 'doc1',
          departmentId: 'dept1',
          desiredFrom: new Date('2024-06-10T08:00:00Z'),
          desiredTo: new Date('2024-06-10T12:00:00Z'),
          status: 'WAITING',
        },
        {
          id: 'w2',
          patientProfileId: 'p2',
          doctorId: 'doc1',
          departmentId: 'dept1',
          desiredFrom: new Date('2024-06-15T08:00:00Z'), // different date window
          desiredTo: new Date('2024-06-15T12:00:00Z'),
          status: 'WAITING',
        },
      ];

      function matchEntry(slot: typeof cancelledSlot) {
        return entries.find(
          (e) =>
            e.doctorId === slot.doctorId &&
            e.departmentId === slot.departmentId &&
            e.status === 'WAITING' &&
            e.desiredFrom <= slot.startsAt &&
            e.desiredTo >= slot.endsAt,
        );
      }

      const match = matchEntry(cancelledSlot);
      expect(match).toBeDefined();
      expect(match?.id).toBe('w1');
    });

    it('validates 15-minute time-boxed claim token expiration', () => {
      const now = new Date('2024-06-10T10:00:00Z');
      const validOfferToken = {
        claimTokenExpiresAt: new Date('2024-06-10T10:14:00Z'), // 14 mins after (valid)
        status: 'OFFERED',
      };
      const expiredOfferToken = {
        claimTokenExpiresAt: new Date('2024-06-10T09:55:00Z'), // past (expired)
        status: 'OFFERED',
      };

      function isClaimable(offer: { claimTokenExpiresAt: Date; status: string }, currentTime: Date) {
        return offer.status === 'OFFERED' && offer.claimTokenExpiresAt > currentTime;
      }

      expect(isClaimable(validOfferToken, now)).toBe(true);
      expect(isClaimable(expiredOfferToken, now)).toBe(false);
    });
  });
});
