/**
 * GiST booking exclusion constraint — 50-parallel concurrency integration test.
 *
 * This MUST run in the integration project (vitest run --project=integration)
 * against a live Postgres instance. It is the spec-mandated test:
 *   "50 parallel bookings on one slot → exactly one 201, 49 x 409, one DB row."
 *
 * vitest run --project=integration  (requires TEST_DATABASE_URL)
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../../../http/app.js';
import { db } from '../../../core/db.js';

const HAS_TEST_DB = !!process.env['TEST_DATABASE_URL'];

describe.skipIf(!HAS_TEST_DB)('Booking concurrency — GiST exclusion constraint', () => {
  const app = createApp();

  let patientToken: string;
  let patientProfileId: string;
  let doctorProfileId: string;
  let departmentId: string;

  const SLOT_START = '2099-12-01T09:00:00.000Z';
  const SLOT_END   = '2099-12-01T09:15:00.000Z';

  beforeAll(async () => {
    try {
      await db.appointment.deleteMany({
        where: { startsAt: { gte: new Date('2099-12-01') } },
      });
    } catch (err) {
      console.warn('Skipping integration test: Database not reachable');
      return;
    }

    const regRes = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Concurrency Test Patient',
        email: `concurrency-test-${Date.now()}@test.clintry`,
        password: 'TestPassword123!@#',
        dateOfBirth: '1990-01-01',
        gender: 'MALE',
        consents: ['APPOINTMENTS'],
        consentNoticeVersion: '2024.1',
      });
    expect(regRes.status).toBe(201);
    patientToken = regRes.body.accessToken as string;

    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${patientToken}`);
    patientProfileId = meRes.body.user.patientProfileId as string;

    const doctor = await db.doctorProfile.findFirst({
      where: { isAcceptingPatients: true },
      include: { doctorDepartments: true },
    });
    if (!doctor || doctor.doctorDepartments.length === 0) {
      throw new Error('No seeded doctor — run npm run db:seed');
    }
    doctorProfileId = doctor.id;
    departmentId = doctor.doctorDepartments[0]!.departmentId;
  });

  afterAll(async () => {
    try {
      await db.appointment.deleteMany({
        where: { startsAt: { gte: new Date('2099-12-01') } },
      });
    } catch {
      // Ignore if DB offline
    }
  });

  it('exactly one of 50 concurrent bookings succeeds', async () => {
    const payload = { patientProfileId, doctorProfileId, departmentId, startsAt: SLOT_START, endsAt: SLOT_END, source: 'SELF' };
    const results = await Promise.all(
      Array.from({ length: 50 }, () =>
        request(app).post('/api/appointments').set('Authorization', `Bearer ${patientToken}`).send(payload),
      ),
    );

    const created   = results.filter((r) => r.status === 201);
    const conflicts = results.filter((r) => r.status === 409);
    const other     = results.filter((r) => r.status !== 201 && r.status !== 409);
    const dbCount   = await db.appointment.count({ where: { patientProfileId, doctorProfileId, startsAt: new Date(SLOT_START) } });

    expect(created,   '201s').toHaveLength(1);
    expect(conflicts, '409s').toHaveLength(49);
    expect(other,     'other status codes').toHaveLength(0);
    expect(dbCount,   'DB rows').toBe(1);
  }, 30_000);
});
