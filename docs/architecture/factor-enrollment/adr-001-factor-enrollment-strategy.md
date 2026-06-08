# ADR 001: Factor Enrollment Strategy (TOTP, Email, Phone)

**Status**: Proposed  
**Date**: 2026-05-21  
**Deciders**: Tech Lead, Product  

---

## Context

The My Account API pillar in RetailZero claims that "End-users self-manage their factors...against Auth0 directly," but the profile page currently surfaces factors as read-only tiles. To close this gap and complete the pillar narrative, we need to add enrollment ceremonies for TOTP, email, and phone factors.

Three architectural choices require decision:

1. **Route Structure**: Single unified `/enroll/{start,verify}` pair for all factor types, or three pairs split by type (`/totp/{start,verify}`, `/email/{start,verify}`, `/phone/{start,verify}`)?
2. **QR Rendering**: Which library or approach for generating TOTP QR codes?
3. **New Component vs. Extend Existing**: Build a new `FactorEnrollmentDialog` or extend `InlineAuthGate`?
4. **TOTP Verification**: Accept any 6-digit code in DEMO_MODE, or compute HMAC-SHA1(secret, time-window)?
5. **Session State Persistence**: In-memory map, cookies, or static fixture?

---

## D1: Unified Routes vs. Split Routes

### Decision

Implement a single pair of routes: `POST /api/me/authentication-methods/enroll/start` and `POST /api/me/authentication-methods/enroll/verify`.

### Rationale

- **Mirrors Auth0 spec exactly**: The My Account API spec defines one `/authentication-methods` endpoint with a type discriminator. Replicating that pattern on the application side keeps client logic deterministic and familiar to developers who read the official spec.
- **Reduces surface area**: One pair of routes is easier to test, document, and maintain than three pairs with similar error handling and state logic.
- **Future-proof**: When Auth0 adds a new factor type (e.g., passkeys as recovery codes), a single pair scales without adding new routes.
- **Backward compatibility**: The existing passkey routes (`/passkey/start` and `/passkey/finish`) remain unchanged, preserving the chat flow's auth gate behavior.

### Consequences (Positive)

- Client and server share the same mental model as the spec.
- Type discriminator in request body is idiomatic in modern APIs.

### Consequences (Negative)

- Server-side route handler is slightly more complex (type-specific branching in the start and verify methods).
- Implementer must remember that `/enroll/*` is distinct from `/passkey/*` despite both enrolling factors.

### Mitigation

Add a code comment in each route explaining why passkeys use a separate pair:
```typescript
// Passkey enrollment uses /passkey/{start,finish} due to historical reasons.
// New factor types (TOTP, email, phone) follow the My Account API spec shape.
// Both patterns coexist to preserve backward compatibility with the chat auth gate.
```

---

## D2: QR Rendering Library

### Decision

Use `react-qr-code` (~10KB, zero dependencies).

### Rationale

- **Smallest bundle footprint**: 10KB vs. 25KB for `qrcode`.
- **Zero dependencies**: Only React. No npm supply-chain risk or upgrade burden.
- **Deterministic**: Same input always produces the same SVG, no network calls.
- **In-JSX rendering**: Render directly in component without wrapping a canvas or img element.

### Alternatives Considered

1. **`qrcode` npm** (~25KB): Server-side SVG generation, data-URI in response. Trade-off: +15KB vs. no client-side JS. Not chosen because SVG rendering is trivial in the browser and the extra bundle size is not justified.

2. **Third-party QR service** (zxing.org, ngrok, etc.): Trade-off: introduces dependency on external service (availability risk, rate limits, HTTPS only). Not chosen because it adds an external dependency to a demo flow that should be self-contained.

3. **Inline QR generation (no library)**: Hand-implement Datamatrix or Reed-Solomon encoding. Trade-off: 100+ lines of complex math, high maintenance burden. Not chosen.

### Consequences (Positive)

- Smallest bundle size.
- Zero external dependencies.
- SVG rendering is fast and crisp on all screens.

### Consequences (Negative)

- Adds a new npm dependency (albeit small and low-maintenance).

### Mitigation

- Evaluate `react-qr-code` as part of monthly dependency audits to catch security or compatibility issues.

---

## D3: Component Architecture (New vs. Extend InlineAuthGate)

### Decision

Build a new `FactorEnrollmentDialog` component. Do not extend `InlineAuthGate`.

### Rationale

- **Lifecycle mismatch**: InlineAuthGate's lifecycle is tied to a chat attachment (gets superseded when the user continues chatting). FactorEnrollmentDialog's lifecycle is tied to a modal that persists independently of chat flow.
- **State machine complexity**: InlineAuthGate's state machine (choose passkey or passwordless, then authenticate) is orthogonal to factor enrollment's state machine (choose factor type, collect input, ceremony, verify). Mixing them would couple unrelated concerns.
- **Reusability**: A dedicated component is more obvious to future maintainers and can be reused in other contexts (account settings, onboarding) without forcing unnecessary coupling to chat semantics.

### Consequences (Positive)

- Clear separation of concerns.
- No accidental chat-specific logic leaking into factor enrollment.
- Easier to unit test in isolation.

### Consequences (Negative)

- Slight duplication of error handling, loading states, and demo-otp callout rendering.

### Mitigation

- Extract shared utilities (e.g., `formatErr`, `translateMyAccountError`, demo-otp callout component) into `src/lib/utils/` so they can be reused.

---

## D4: TOTP Verification in DEMO_MODE

### Decision

Accept any 6-digit code in DEMO_MODE. Do not compute HMAC-SHA1(secret, time-window).

### Rationale

- **Demo intent**: The demo's purpose is to showcase the enrollment ceremony and Auth0's orchestration, not to validate TOTP cryptography. A real tenant's server will compute HMAC-SHA1 correctly.
- **Smoother UX**: Allowing any 6-digit code keeps the demo flow smooth even if the viewer's authenticator app is slightly out of sync or they enter a typo.
- **Consistency with other demos**: The InlineAuthGate's passwordless flow also accepts a hardcoded OTP in DEMO_MODE without validating it.

### Consequences (Positive)

- Faster, simpler DEMO_MODE implementation.
- Demo never stalls on timing issues or typos.

### Consequences (Negative)

- The demo TOTP verifier is unrealistic. However, this is acceptable because production tenants run the real verifier.

### Mitigation

- Document this explicitly in code comments so future maintainers understand it's intentional, not a bug.
- Add a test case that confirms any 6-digit code is accepted (to prevent a well-meaning refactor from "fixing" this to validate HMAC-SHA1).

---

## D5: Session State Persistence

### Decision

Use an in-memory map keyed by `sub`. Persist within a session until the dev server restarts.

### Rationale

- **Matches existing pattern**: The demo store already uses in-memory maps for orders, Strava state, and support agent assignments (all in `src/lib/store/`).
- **Survives page refreshes**: In-memory state persists across client-side navigation within a single dev server instance.
- **Clean resets**: Restarting `npm run dev` clears state, so demo runs are independent.
- **Simple**: No serialization/deserialization or cookie encoding/decoding overhead.

### Alternatives Considered

1. **Cookie-based**: Store enrolled factor IDs in cookies, hydrate against a static fixture. Trade-off: more complex serialization, state visible in DevTools (arguably good for transparency but unnecessary). Not chosen.

2. **Static fixture**: Hard-code enrolled factors in `demoFactors()`. Trade-off: no state changes between runs, less interactive. Not chosen.

### Consequences (Positive)

- Simple implementation.
- Matches established demo patterns in the codebase.
- Transparent to the viewer (they don't see cookies or serialization).

### Consequences (Negative)

- Enrolled factors are lost on server restart (acceptable for a demo, unacceptable for production; acceptable risk because this is DEMO_MODE only).
- No cross-browser persistence (if the viewer opens the demo in a different browser tab, they don't see enrolled factors from the first tab). Acceptable because each browser context gets its own dev server instance.

### Mitigation

- Document the session-scoped lifetime in code comments.
- Add a console message on server startup ("Demo factor enrollments reset") so viewers understand state resets on restart.

---

## Rejected Alternatives

### Why Not Three Separate Routes (/totp/*, /email/*, /phone/*)?

- Diverges from the spec's unified endpoint shape.
- Increases test matrix (3x error cases, 3x happy paths).
- Harder to add new factor types in the future (requires new route pair + new client code).

### Why Not Compute TOTP HMAC-SHA1 in DEMO_MODE?

- Adds complexity without value (production handles it correctly).
- Demo risks stalling on timing skew or typos.

### Why Not Use External QR Service?

- Introduces external dependency (availability, rate limit, HTTPS requirement).
- Misses opportunity to keep demo self-contained.

### Why Not Extend InlineAuthGate?

- Conflates two unrelated state machines (sign-in vs. enrollment).
- Makes both components harder to reason about and test.

---

## Open Questions

1. Should we surface enrollment count (e.g., "2 TOTP authenticators enrolled") in the factor tile, or just toggle "Enabled" / "Off"?
   - **Answer**: Start with "Enabled" / "Off" toggle. Enrollment count is a future enhancement.

2. Should users be able to name their TOTP authenticator (e.g., "Work iPhone Authenticator")?
   - **Answer**: No. The spec and UI do not support naming for TOTP. Naming is future work.

3. Should users be able to delete individual enrolled factors, or only the factor type?
   - **Answer**: Delete individual factors (stored in `authentication_methods` with unique IDs), not by type. This matches the passkey deletion pattern already in place.

---

## Sign-Off

This decision record is approved by [Tech Lead Name] and [Product Name] on [Date].

Approval allows implementation to begin on the architecture defined in `system-design.md`.
