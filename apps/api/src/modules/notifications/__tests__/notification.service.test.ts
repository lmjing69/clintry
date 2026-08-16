import { describe, it, expect } from 'vitest';

describe('Notifications Unit Logic', () => {

  interface MockNotification {
    id: string;
    userId: string;
    channel: string;
    template: string;
    idempotencyKey: string;
    status: 'PENDING' | 'SENT' | 'FAILED' | 'CANCELLED';
    attempts: number;
  }

  describe('Deduplication & Idempotency Key logic', () => {
    it('prevents duplicate notification inserts with the same idempotency key', () => {
      const store = new Map<string, MockNotification>();

      function schedule(notif: MockNotification): MockNotification {
        if (store.has(notif.idempotencyKey)) {
          return store.get(notif.idempotencyKey)!; // return existing without duplicating
        }
        store.set(notif.idempotencyKey, notif);
        return notif;
      }

      const notif1 = schedule({
        id: 'n1',
        userId: 'u1',
        channel: 'IN_APP',
        template: 'APPOINTMENT_REMINDER_24H',
        idempotencyKey: 'key_123',
        status: 'PENDING',
        attempts: 0,
      });

      const notif2 = schedule({
        id: 'n2', // different id, same idempotencyKey
        userId: 'u1',
        channel: 'IN_APP',
        template: 'APPOINTMENT_REMINDER_24H',
        idempotencyKey: 'key_123',
        status: 'PENDING',
        attempts: 0,
      });

      expect(store.size).toBe(1);
      expect(notif2.id).toBe('n1'); // returned initial scheduled row
    });

    it('cancels scheduled pending notification when appointment is cancelled', () => {
      const notif: MockNotification = {
        id: 'n1',
        userId: 'u1',
        channel: 'IN_APP',
        template: 'APPOINTMENT_REMINDER_24H',
        idempotencyKey: 'appt_reminder_24h_app1',
        status: 'PENDING',
        attempts: 0,
      };

      function cancelByIdempotencyKey(key: string, item: MockNotification) {
        if (item.idempotencyKey === key && item.status === 'PENDING') {
          item.status = 'CANCELLED';
        }
      }

      cancelByIdempotencyKey('appt_reminder_24h_app1', notif);
      expect(notif.status).toBe('CANCELLED');
    });
  });
});
