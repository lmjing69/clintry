# Clintry Monorepo — Project Memory & Session Checkpoint

> [!IMPORTANT]
> **MEMORY CHECKPOINT FOR AGENTS / CONVERSATION RESUMPTION**
> Last Updated: 2026-08-30
> GitHub Repository: https://github.com/lmjing69/clintry.git (branch: main)

---

## 1. Monorepo Architecture Overview
- **Type**: npm Workspaces Monorepo
- **Packages**:
  - `apps/api`: Express + Prisma ORM + TypeScript (Port 3000)
  - `apps/web`: React 18 + Vite + Tailwind CSS + Lucide Icons (Port 5173 / 3000 proxy)
  - `packages/shared`: `@clintry/shared` DTOs, Zod schemas, and types

---

## 2. Completed Core Features & Modules

### A. Backend (`apps/api`)
- **Authentication & Security**:
  - Argon2id password hashing (`@node-rs/argon2`).
  - AES-256-GCM encryption at rest for sensitive health data (DPDP Act 2023 scope).
  - Mandatory TOTP Multi-Factor Authentication (MFA) for staff (`DOCTOR`, `RECEPTIONIST`, `ADMIN`).
  - Role-Based Access Control (RBAC) & Audit Logging.
- **OPD Availability & Slot Engine**:
  - Dynamic 15-minute slot generator (`slots.service.ts`).
  - Atomic slot locking and concurrency guardrails.
  - Waitlist auto-sweeper for cancelled slots (`waitlist.service.ts`).
- **Live OPD Queue Engine**:
  - Real-time queue positioning (`#X in line`) and estimated wait-time calculation.
  - Front-desk instant check-in and practitioner patient calling.
- **Clinical Records & Prescriptions**:
  - Digital Consultation recorder (Chief complaint, findings, diagnosis, advice).
  - Digital Prescription Builder (Drugs, dosages, frequency, duration).
  - Instant printable PDF slip endpoint with QR metadata.
- **AI Assistant**:
  - Express tool-use AI endpoint (`/api/ai/chat`, `/api/ai/confirm-proposal`) with clinical refusal guardrails.
- **Admin & Analytics**:
  - Non-PHI aggregated metrics (Completion rates, doctor workload utilization %, wait-time accuracy offset) exportable to CSV.
- **Tests**:
  - 15 passing test files (91 unit & policy tests passing 100%).

### B. Frontend (`apps/web`)
- **Design System**: Minimalist Chromomorphic Light Theme
  - Base: Crisp Slate-50 canvas (`#f8fafc`), Slate-900 high-contrast typography.
  - Cards: White (`#ffffff`) with subtle metallic chrome borders (`border-slate-200/90`) and soft shadows.
  - Accents: Royal Medical Blue (`#2563eb`) & Slate (`#0f172a`).
- **Practo-Inspired Discovery & Slot Booking**:
  - `DoctorSearchFilters.tsx`: Debounced name/condition search + specialty pills.
  - `DoctorCard.tsx`: Verified doctor card with fee (`₹500`), ratings, and embedded 15-minute slot drawer categorized into Morning, Afternoon, Evening grids.
  - `BookingModal.tsx`: Slot summary, patient vs family member toggle, and printable PDF confirmation receipt.
  - `LiveQueueWidget.tsx`: Live OPD queue position tracker.
  - `WaitlistModal.tsx`: 1-tap slot waitlist signup.
  - `AiChatDrawer.tsx`: Interactive AI assistant drawer.

---

## 3. Current System Verification State
- `npm run typecheck`: ✅ All workspaces pass 100%.
- `npm run build --workspaces`: ✅ Vite production bundle compiles cleanly.
- `npm run test --workspace=@clintry/api`: ✅ 91/91 tests passing.
- `git status`: ✅ Clean working tree, all changes committed & pushed to `origin/main`.

---

## 4. Quick Execution Commands
```bash
# Start full development environment
npm run dev

# Run static type check across monorepo
npm run typecheck

# Run backend unit tests
npm run test --workspace=@clintry/api

# Build production bundle
npm run build --workspaces
```
