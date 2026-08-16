# Clintry — Doctor Appointment Management System

## Context

`D:\MFlinux\clintry` is empty; this is a greenfield build from a written proposal. The proposal's stack choices (Node/Express, PostgreSQL, Prisma, JWT + RBAC) are sound, but it under-specifies the parts that actually decide whether the system works: concurrency-safe booking, the appointment state machine, availability modelling, and authorization depth. It also proposes ~15 features at once, which reliably produces many half-finished ones.

**Confirmed decisions:**

| Decision | Value | Consequence |
|---|---|---|
| Target | Real clinic deployment, **India (DPDP Act 2023)** | Real patient health data. Security and privacy are requirements, not polish. |
| Frontend | **React + Vite** (deviates from proposal's vanilla JS) | Doctor dashboard, queue and calendar are far less hand-written DOM. |
| Scope | **MVP core first**, then extend | Phases 0–3 must be production-solid before anything else starts. |
| AI assistant | **Planned now, built last** (Phase 7) | API is designed so its tools map 1:1 onto real endpoints. |
| Locations | Single clinic, **schema designed for multi** | Nullable `locationId` throughout from day one. |
| Registration | **Self-service AND front-desk** | `RECEPTIONIST` role and login-less patient records are core to v1. |
| Notifications | **In-app only at launch** | Channel-agnostic dispatcher so SMS/WhatsApp drop in later. |

**Intended outcome:** a clinic can run its real appointment day on this system — patients and front desk book without ever double-booking a doctor, the queue reflects reality with honest wait estimates, doctors record consultations and prescriptions that are legally durable, and every access to a medical record is attributable.

---

## Non-negotiables (because this is real patient data)

These are not a later hardening pass; they are built into Phases 0–1 and never regressed.

1. **Encryption everywhere.** TLS 1.2+ with HSTS in transit; managed Postgres with encryption at rest and point-in-time recovery.
2. **Authorization is per-resource, not per-role.** A `DOCTOR` role does not grant access to *all* consultations — only to records where the doctor is the treating clinician. Enforced in a policy layer, not scattered through controllers.
3. **Admins do not read clinical notes by default.** Admin manages operations. Any break-glass clinical access is a distinct, logged, reason-required action.
4. **Medical records are append-only.** Consultations and prescriptions are never updated or deleted in place — corrections are amendments that preserve the original with author and timestamp.
5. **Audit log is not optional and not best-effort.** Written in the same transaction as the change it records.
6. **No PHI in logs, URLs, error messages, or analytics.** Structured logging with a redaction allowlist.
7. **Secrets never in the repo.** Validated env schema; app refuses to boot on a missing or default secret.

### DPDP Act 2023 specifics (India)

- **Consent notice at registration**, in clear language, itemised by purpose (appointments, clinical records, reminders). Consent is versioned and stored with timestamp — re-consent when the notice changes.
- **Data Principal rights**: patient-facing endpoints to access their data, request correction, and request erasure. Erasure must respect medical-record retention obligations — implement as account/identity erasure plus clinical-record retention with justification, not blanket deletion.
- **Breach notification** to the Data Protection Board and affected patients — requires an incident-response runbook and an audit log good enough to scope a breach.
- **Data fiduciary duties**: named grievance officer, published contact, documented processing purposes.
- **Data minimisation**: collect nothing "just in case". Every field on the patient form must have a stated purpose.
- Future: ABDM/ABHA health-ID integration is worth designing toward but is explicitly out of scope.

> Open item: engage a lawyer familiar with DPDP + Indian medical-records rules before go-live. This plan implements the technical controls; it does not constitute legal compliance sign-off.

---

## Architecture

npm workspaces monorepo — shared validation schemas between client and server is the single biggest correctness win available here.

```
clintry/
├─ apps/
│  ├─ api/                    Express + Prisma + TypeScript
│  │  ├─ src/
│  │  │  ├─ modules/          auth, patients, doctors, departments,
│  │  │  │                    availability, appointments, queue,
│  │  │  │                    consultations, prescriptions,
│  │  │  │                    notifications, admin, ai
│  │  │  ├─ core/             policy, audit, errors, db, config, logger
│  │  │  ├─ jobs/             cron sweepers
│  │  │  └─ http/             app, middleware, routes, openapi
│  │  └─ prisma/              schema.prisma + migrations (incl. raw SQL)
│  └─ web/                    React + Vite + TypeScript
│     └─ src/
│        ├─ features/         mirrors api modules
│        ├─ lib/              api client, auth, query setup
│        └─ routes/           patient / doctor / reception / admin shells
└─ packages/
   └─ shared/                 Zod schemas + inferred types + enums
```

**TypeScript on both sides.** The proposal said JavaScript; for a system handling medical records where an appointment status typo becomes a production incident, this is a deliberate upgrade.

**Stack:** Express 5, Prisma, Zod (shared), argon2id, Vitest + Supertest, Playwright, Pino, React Query, React Router, `node-cron`, Docker Compose for local Postgres.

---

## Data model

Core entities (Prisma; `locationId` nullable on scheduling/clinical tables throughout):

- **User** — `email?`, `phoneE164?`, `passwordHash?`, `role`, `status`, `mfaSecret?`. Nullable credentials because front-desk-created patients have **no login** until they claim the account.
- **PatientProfile** — demographics, `mrn` (human-readable medical record number), emergency contact, `claimedAt`.
- **DoctorProfile** — registration number, qualifications, `defaultConsultationMinutes`, fee, bio.
- **Department**, **DoctorDepartment** (many-to-many — a doctor can serve several departments).
- **AvailabilityRule** — recurring: `doctorId`, `dayOfWeek`, `startTime`, `endTime`, `slotMinutes`, `effectiveFrom/To`, `locationId`.
- **AvailabilityException** — `LEAVE` or `EXTRA_SESSION` over a datetime range, with reason.
- **Appointment** — `patientId`, `doctorId`, `departmentId`, `startsAt`/`endsAt` (`timestamptz`), `status`, `bookedByUserId`, `source` (`SELF` | `FRONT_DESK` | `AI`), `rescheduledFromId`, cancellation fields.
- **QueueEntry** — `appointmentId`, `checkedInAt`, `calledAt`, `startedAt`, `endedAt`.
- **Consultation** (append-only) + **ConsultationAmendment** — complaint, findings, diagnosis, advice, `signedAt`.
- **Prescription** + **PrescriptionItem** — drug, strength, dose, frequency, duration, instructions; immutable once signed.
- **WaitlistEntry** — desired window, status, `claimTokenExpiresAt`.
- **Notification** — `channel`, `template`, `payload`, `scheduledFor`, `sentAt`, `status`, `attempts`, `idempotencyKey`.
- **AuditLog** — actor, role, action, entity type/id, before/after JSONB, IP, user agent, timestamp.
- **Consent** — patient, purpose, notice version, `grantedAt`, `revokedAt`.
- **RefreshToken** — hashed token, expiry, revocation, device metadata.

**All timestamps `timestamptz`, stored UTC.** Clinic timezone (`Asia/Kolkata`) is a config value used only for display and for interpreting availability rules.

### The booking constraint — the technical heart

Application-level "check then insert" races. The database must be the arbiter. Use a **GiST exclusion constraint**, which handles variable consultation lengths that a unique index on `starts_at` cannot:

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE "Appointment" ADD CONSTRAINT appointment_no_doctor_overlap
  EXCLUDE USING gist (
    doctor_id WITH =,
    tstzrange(starts_at, ends_at, '[)') WITH &&
  ) WHERE (status IN ('SCHEDULED','CHECKED_IN','IN_PROGRESS'));
```

A second, identical constraint on `patient_id` stops a patient holding two overlapping appointments.

Prisma cannot express this — it goes in a hand-written migration (`prisma migrate dev --create-only`, then edit). Booking runs in a transaction; a `23P01 exclusion_violation` is caught and translated to `409 SLOT_TAKEN`. The constraint is the guarantee; the pre-check is only a nicer error message.

### Appointment state machine

```
SCHEDULED ──▶ CHECKED_IN ──▶ IN_PROGRESS ──▶ COMPLETED
    │              │
    └──────────────┴──▶ CANCELLED_BY_PATIENT | CANCELLED_BY_CLINIC | NO_SHOW
SCHEDULED ──▶ RESCHEDULED   (terminal; new appointment links via rescheduledFromId)
```

Transitions live in one module with an explicit allowed-transition table and required actor role per transition. No controller sets `status` directly.

---

## Phases

Each phase ends shippable. Phases 0–3 are the product; everything after is extension.

### Phase 0 — Foundations
Verify toolchain (Node 20+, npm, Docker). Monorepo scaffold, TypeScript strict, ESLint/Prettier, Docker Compose Postgres, Zod-validated env config, Pino logger with PHI redaction, consistent error envelope + error taxonomy, `/health`, GitHub Actions CI (lint, typecheck, test, migrate-check).

### Phase 1 — Identity, access, audit
Users with four roles (`PATIENT`, `DOCTOR`, `RECEPTIONIST`, `ADMIN`). argon2id hashing. Short-lived access JWT held in memory + opaque refresh token in `httpOnly`/`Secure`/`SameSite=Strict` cookie, with rotation and reuse detection. Rate limiting and lockout on auth endpoints. **TOTP MFA required for all staff roles.** The `core/policy` authorization layer (`can(actor, action, resource)`). Audit middleware writing in-transaction. Consent capture at registration. Account-claim flow for front-desk-created patients (one-time link/OTP). React app shell with four role-based route trees.

### Phase 2 — Directory & availability
Departments and doctor profiles with admin CRUD. Availability rules + exceptions with an admin/doctor editor UI. **Slot computation service** — derives bookable slots from rules minus exceptions minus existing appointments, for a date range. Public doctor/department search with filters and pagination. Leave handling explicitly answers: what happens to appointments already booked into leave (flag, notify, require staff resolution — never silently drop).

### Phase 3 — Booking core ← *the deliverable that matters*
Exclusion constraints migration. Transactional booking service. Book / cancel / reschedule for patient (self) and receptionist (on behalf of, with `source` recorded). Cancellation policy engine — configurable cutoff window, who may cancel past it, no-show marking. Patient appointment history. **Concurrency test suite: 50 parallel bookings on one slot, exactly one succeeds.**

### Phase 4 — Clinical day
Check-in (front desk or patient). Queue management with call-next. **SSE stream** for live queue on doctor dashboard and patient's own position; polling fallback. **Wait-time estimate** = sum over patients ahead of expected duration, where expected = doctor's rolling median of last 30 consultations, falling back to `defaultConsultationMinutes`. Consultation recording (append-only + amendments). Digital prescriptions, immutable once signed, printable/PDF. Follow-up booking from the consultation screen.

### Phase 5 — Notifications & waitlist
`Notification` table + `node-cron` sweeper claiming due rows with `FOR UPDATE SKIP LOCKED` (safe under multiple instances). Channel-agnostic dispatcher with only an in-app channel registered at launch — adding SMS later is one adapter. Reminder scheduling on booking, cancellation on appointment cancel, idempotency keys prevent duplicates. Waitlist: join for a desired window; when a slot frees, notify the head of the queue with a time-boxed claim token before releasing the slot publicly.

> When SMS is added for India, DLT template registration with TRAI is required before a single message sends — lead time is weeks, not days.

### Phase 6 — Admin analytics
Appointment volume, cancellation and no-show rates, doctor workload and utilisation, average wait time vs estimate (measures whether the estimator is honest), department demand. Server-side aggregation with date-range filters, CSV export. **Aggregates only — no clinical content.**

### Phase 7 — AI appointment assistant
Claude tool-use over the *existing* API: `search_doctors`, `get_availability`, `get_my_appointments`, `propose_booking`. Every call executes as the authenticated user through the same policy layer — the assistant gets no privileged path. It **proposes**; the user confirms in the UI before anything is written. `source = AI` on resulting appointments. No PHI in prompts beyond what that user may already access, and the assistant never gives medical advice — a scoped refusal plus "contact the clinic" is the correct response to clinical questions.

---

## Critical files

| File | Role |
|---|---|
| `apps/api/prisma/schema.prisma` | Whole data model |
| `apps/api/prisma/migrations/*_booking_constraints/migration.sql` | Hand-written exclusion constraints — the correctness core |
| `apps/api/src/modules/appointments/booking.service.ts` | Transactional booking, constraint-violation translation |
| `apps/api/src/modules/appointments/state-machine.ts` | Allowed transitions + required actor role |
| `apps/api/src/modules/availability/slots.service.ts` | Rules − exceptions − booked = bookable slots |
| `apps/api/src/core/policy/*` | `can(actor, action, resource)` — every resource check |
| `apps/api/src/core/audit/*` | In-transaction audit writes |
| `apps/api/src/modules/queue/wait-time.service.ts` | Rolling-median estimator |
| `packages/shared/src/schemas/*` | Zod schemas shared by API and web |
| `apps/web/src/lib/api-client.ts` | Fetch wrapper, refresh rotation, error normalisation |

---

## Verification

**Automated**
- Unit: slot computation across DST-free but multi-week ranges, exceptions, and rule edges; state-machine transition table; wait-time estimator; policy layer truth table per role × resource.
- Integration (Supertest + real Postgres): full booking lifecycle; cancellation policy; reschedule chain integrity.
- **Concurrency: 50 simultaneous bookings on one slot → exactly one 201, forty-nine 409s, one row in DB.** Run in CI on every commit.
- Authorization negative tests: doctor B reading doctor A's consultation → 403; admin reading clinical notes → 403; patient reading another patient's history → 403. These must fail loudly if someone weakens the policy layer.
- Audit assertions: every write path produces exactly one audit row with the correct actor.
- E2E (Playwright): patient books → checks in → doctor consults → prescription issued; receptionist books walk-in for a login-less patient; doctor takes leave → affected appointments surfaced.

**Manual before go-live**
- Seeded demo clinic (departments, doctors, availability, patients) via `prisma/seed.ts`.
- Two browsers racing the same slot by hand.
- Clock-skew check: book at a slot boundary, confirm times display correctly in `Asia/Kolkata`.
- **Backup restore drill** — restore PITR into a scratch DB and verify data integrity. An untested backup is not a backup.
- Log inspection confirming zero PHI leakage.
- Security review pass (`/security-review`) plus dependency audit.

---

## Open items

1. **Legal review** for DPDP + Indian medical-record retention before go-live — required, not optional.
2. **Hosting region** — recommend India-region managed Postgres (Neon/RDS Mumbai) for residency simplicity.
3. **Clinical retention period** — how long consultation records are kept; drives the erasure implementation.
4. **Grievance officer** — named person and published contact required by DPDP.
5. Payments, ABDM/ABHA, and mobile apps are documented future scope, deliberately excluded.

---

## Sequencing note

Phases 0–3 are a coherent, genuinely useful product on their own: a clinic that can register patients from both channels and book appointments without conflicts. If time or budget compresses, cut from Phase 5 onward — never from Phase 1's security work or Phase 3's constraints, because those are the parts that cannot be retrofitted safely once real patient data exists.
