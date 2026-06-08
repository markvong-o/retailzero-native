# Factor Enrollment Architecture: Delivery Summary

Generated: 2026-05-21

## What Was Produced

Four complete design documents (2,161 lines of specification) ready for immediate implementation:

1. **README.md** (38 lines) - Executive summary: business value, scope, key decisions locked by user
2. **system-design.md** (881 lines) - Core architecture blueprint with 9 major sections:
   - Component map (new and modified files)
   - API contracts (RFC 7807 error shape, request/response bodies for start/verify routes)
   - Full state machine (stage progression, transitions, validation rules)
   - Visual mockups (ASCII diagrams of picker, TOTP ceremony, email/phone flows, success states)
   - QR rendering strategy (recommendation: react-qr-code, ~10KB, zero deps)
   - Demo mode fixtures (deterministic constants, session-scoped store design)
   - Refresh strategy (state lifting, GET endpoint merge logic)
   - Error handling (new error codes, route-level RFC 7807 mapping, DEMO_MODE error paths)
   - TypeScript schemas (Zod validation for /enroll/start and /enroll/verify)

3. **adr-001-factor-enrollment-strategy.md** (229 lines) - Five architectural decisions with rationale:
   - D1: Unified /enroll/{start,verify} routes (not three pairs by type)
   - D2: react-qr-code library choice (smallest bundle, zero deps)
   - D3: New FactorEnrollmentDialog (not extending InlineAuthGate)
   - D4: Accept any 6-digit TOTP in DEMO_MODE (not HMAC-SHA1 verification)
   - D5: In-memory session store (not cookies or static fixture)

4. **implementation-plan.md** (1,013 lines) - 23 ordered tasks across 5 phases:
   - Phase A (6 tasks): Backend (MyAccountClient extension, two new routes, list endpoint update, delete endpoint update)
   - Phase B (2 tasks): Client helpers (factor-enrollment.ts module, QR library install)
   - Phase C (3 tasks): UI (FactorEnrollmentDialog with full state machine, sub-components, QR component)
   - Phase D (3 tasks): State wiring (lift factors to useState, wire dialog, add refresh helper)
   - Phase E (8 tasks): Smoke test (type check, happy paths for TOTP/email/phone, error path, delete, refresh, server restart)

Each task includes:
- Exact file paths (absolute, ready to create/modify)
- Full code snippets (TypeScript, JSX, route handlers)
- Contract specifications (request/response shapes, status codes, error envelopes)
- Acceptance criteria (checkbox-based, no ambiguity)

## Key Architectural Decisions

### 1. Single Unified Route Pair
**Why**: Mirrors Auth0 My Account API spec exactly. One `/enroll/start` and `/enroll/verify` for all factor types (TOTP, email, phone). Existing passkey routes remain on their separate pair for backward compatibility.

### 2. react-qr-code Library
**Why**: Smallest bundle (~10KB), zero dependencies, deterministic SVG output, no external service calls. Recommended over `qrcode` (~25KB) or third-party services.

### 3. DEMO_MODE: Accept Any 6-Digit TOTP Code
**Why**: Demo showcases the ceremony, not cryptography. Real tenants verify correctly. Allows viewers to enroll TOTP without needing a real authenticator app synchronized to server time.

### 4. Session-Scoped In-Memory Store
**Why**: Matches existing demo patterns (orders.ts, mock-strava.ts). Survives page refreshes, resets cleanly on server restart. Acceptable trade-off for demo-only state.

### 5. New FactorEnrollmentDialog Component
**Why**: Orthogonal lifecycle from InlineAuthGate (modal vs. chat attachment). Clean separation of concerns. Easier to test and reuse.

## Decisions Confirmed / Surprises Requiring User Input

### No Surprises, All Locked

- Passkey routes remain untouched (locked by user)
- New factor routes conform to spec (locked by user)
- Internal `/api/me/authentication-methods` envelope stays `{ items: [...] }` for client compatibility (locked by user)
- No em dashes anywhere in copy (from ~/.claude/CLAUDE.md)
- Semi-formal tone, tied to business value (from ~/.claude/CLAUDE.md)

### One Question for Confirmation

**QR Library Choice**: The design recommends `react-qr-code` based on `package.json` showing no QR library installed. Before Phase C begins, confirm:
- Is react-qr-code acceptable, or do you prefer `qrcode` npm (slightly larger bundle)?
- Are there vendor/licensing preferences for QR libraries?

## Implementation Complexity

- **Estimated effort**: 40-60 hours for senior engineer (all phases A-E)
- **Blast radius**: Low (new routes under `/enroll/` namespace, new component, isolated state machine)
- **Risk level**: Low (passkey ceremony remains untouched; existing passkey UI exercises are unaffected)
- **Dependencies**: 
  - Add `react-qr-code@^2.0.0` to package.json (Phase C3)
  - No Auth0 tenant changes required (DEMO_MODE uses fixtures; real tenant calls existing My Account API endpoint)

## File Locations

All design artifacts are in:
```
/Users/mark.vong/Desktop/workspace/content/Auth0/a4aa/dev/retailzero-native/docs/architecture/factor-enrollment/
├── README.md                                  # Start here
├── system-design.md                           # Core blueprint
├── adr-001-factor-enrollment-strategy.md      # Decisions + rationale
└── implementation-plan.md                     # 23 ordered tasks
```

Hand the entire `factor-enrollment/` folder to the tech lead implementer.

## Next Steps

1. Confirm react-qr-code library choice (or suggest alternative)
2. Review system-design.md section H (error handling) to ensure error translation matches your tone/brand
3. Review implementation-plan.md smoke test steps (E1-E8) to ensure acceptance criteria match your demo flow
4. Assign tech lead to Phase A (backend) first; phases B-E can run in parallel after A is merged

All other decisions are locked and ready to implement.

