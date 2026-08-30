# Clintry Workspace Memory & Operating Guidelines

## Session Checkpoint Context
If resuming or continuing work on Clintry, refer to [PROJECT_MEMORY.md](file:///d:/MFlinux/clintry/PROJECT_MEMORY.md) for full architectural details.

### System Stack Summary
- **Architecture**: npm workspaces monorepo (`apps/api`, `apps/web`, `packages/shared`)
- **Backend**: Express + Prisma + TypeScript (Port 3000)
- **Frontend**: React + Vite + Tailwind CSS (Minimalist Chromomorphic Light Theme)
- **Security Scope**: DPDP Act 2023 compliant, Argon2id passwords, AES-256-GCM encryption at rest, mandatory TOTP MFA for staff roles.
- **Key Features**:
  - Practo-inspired doctor search & 15-min embedded slot drawer (`DoctorCard.tsx`, `DoctorSearchFilters.tsx`).
  - Booking confirmation & printable PDF receipt modal (`BookingModal.tsx`).
  - Live OPD Queue counter widget (`LiveQueueWidget.tsx`).
  - Automatic slot waitlist modal (`WaitlistModal.tsx`).
  - AI Assistant drawer with tool-calling & clinical guardrails (`AiChatDrawer.tsx`).

### Verification Commands
```bash
npm run typecheck
npm run test --workspace=@clintry/api
npm run build --workspaces
```
