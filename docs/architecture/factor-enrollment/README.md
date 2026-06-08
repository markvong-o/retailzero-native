# Factor Enrollment Architecture: TOTP, Email, Phone

## Executive Summary

RetailZero's `/me` profile page currently surfaces factors (TOTP, email, phone) as read-only tiles showing whether each factor type is "Enabled" or "Off." The My Account API pillar in `demo-guide.md` section 3 claims "End-users self-manage their factors, passkeys, and connected social accounts against Auth0 directly," but the profile UI does not yet expose the enrollment ceremonies that would prove it.

This design adds three enrollment flows (TOTP, email, phone) so a demo viewer can watch the platform absorb the complete factor lifecycle: discovery of what factor types are available, initiation of an enrollment ceremony, redemption of an OTP code, and confirmation of the new factor in the factors list.

### Business Value

- **Operational expense reduction**: Every "I enrolled TOTP wrong" or "I can't find my backup codes" support ticket the platform absorbs is one engineering does not own. Customer support can redirect factor management to the self-service profile page rather than handling it via ticketing.
- **Faster go-to-market**: The enrollment UI is backed by the Auth0 My Account API, not custom application code. Rolling out new factor types (WebAuthn recovery codes, push notification, new SMS providers) does not require an application release; Auth0 spec updates flow into the tenant's factors list automatically.
- **Regulator-friendly security posture**: TOTP is a vendor-neutral, zero-dependency MFA method that satisfies modern compliance frameworks. Email and phone provide multi-channel out-of-band recovery paths so users are never locked out of their account.

### What This Design Delivers

1. A unified pair of API routes (`POST /api/me/authentication-methods/enroll/start` and `POST /api/me/authentication-methods/enroll/verify`) that mirror the Auth0 My Account API spec exactly, so client code is deterministic across demo and real tenants.
2. Three UI stages within a single modal dialog: factor type picker (TOTP, Email, Phone), factor-specific enrollment flow (QR + manual input for TOTP, email collect for email, phone number + channel for phone), and verification (user enters OTP).
3. DEMO_MODE fixtures that are indistinguishable from real ceremonies at the page surface. Demo-only callouts (e.g., "Your code · 654321") mirror the existing `InlineAuthGate` pattern so the narrative copy never advertises simulation.
4. State persistence within a session so an enrolled TOTP persists across page refreshes until the server restarts, matching the existing demo store patterns.
5. Smooth state wiring so FactorsTab can lift to `useState`, refetch after enrollment, and immediately show the new factor as "Enabled".

### Scope: Single Pair of Routes

The design recommends one `/enroll/start` and one `/enroll/verify` route (not three pairs split by factor type). This mirrors the spec exactly. The existing passkey routes (`/passkey/start` and `/passkey/finish`) remain untouched to preserve backward compatibility with the chat flow's auth gate.

### Key Decisions Locked by the User

- New factor enrollment routes conform to the spec's unified shape (type discriminator, /verify confirm leg, auth_session round-trip).
- Passkey routes remain on their legacy pair at `/api/me/authentication-methods/passkey/{start,finish}/route.ts`.
- A comment in each new route documents why the pattern differs from passkeys.
- The internal `/api/me/authentication-methods` GET response to the client continues to use `{ items: [...] }` so existing UI does not break.

---

## Next Steps

Hand the four documents (`README.md`, `system-design.md`, `adr-001-factor-enrollment-strategy.md`, and `implementation-plan.md`) to the tech lead implementer. The system-design section C has the full state machine. Section H specifies error handling. Section F documents the DEMO_MODE fixtures and end-to-end smoke test criteria.
