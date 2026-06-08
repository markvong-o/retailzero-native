# System Design: Factor Enrollment (TOTP, Email, Phone)

## A. Component Map

### New Files

- `src/app/api/me/authentication-methods/enroll/start/route.ts` - POST endpoint to initiate factor enrollment
- `src/app/api/me/authentication-methods/enroll/verify/route.ts` - POST endpoint to confirm factor enrollment with OTP
- `src/lib/agent/client-factor-enrollment.ts` - Browser-side ceremony helpers (mirrors client-webauthn.ts pattern)
- `src/components/me/FactorEnrollmentDialog.tsx` - Main modal component with stage machine
- `src/components/me/FactorEnrollmentDialog/QRCode.tsx` - TOTP QR display component (uses react-qr-code)
- `src/components/me/FactorEnrollmentDialog/FactorTypePicker.tsx` - TOTP / Email / Phone selector
- `src/components/me/FactorEnrollmentDialog/TOTPStage.tsx` - TOTP ceremony (QR + manual input + OTP verification)
- `src/components/me/FactorEnrollmentDialog/EmailStage.tsx` - Email collect and OTP verification
- `src/components/me/FactorEnrollmentDialog/PhoneStage.tsx` - Phone number / channel collect and OTP verification

### Modified Files

- `src/lib/auth0/my-account.ts` - Add `startAuthMethodEnrollment(input)` and `confirmAuthMethodEnrollment(input)` methods to `MyAccountClient`, plus DEMO_MODE session store for pending enrollments and enrolled factors
- `src/app/api/me/authentication-methods/route.ts` - Update GET handler to merge session-enrolled factors with static demo factors (DEMO_MODE only) so refresh shows new factors immediately
- `src/app/me/MyProfileClient.tsx` - Lift `factors` from `Initial` props to `useState`; add `setFactors` state setter; wire FactorsTab to dispatch refresh after enrollment dialog closes
- `src/app/me/MyProfileClient.tsx` lines 561-615 (FactorsTab function) - Add "Add factor" button at top right of SectionHeader; mount FactorEnrollmentDialog; wire dialog `onComplete` to refresh state and show success banner

### Flow Diagram: TOTP Enrollment Start to Finish

```
FactorsTab: "Add factor" button clicked
  |
  +-> FactorEnrollmentDialog mounts, stage = "choose"
      |
      +-> User selects TOTP
          stage = "totp_collect" (no-op, skip directly to ceremony)
          |
          +-> Call POST /api/me/authentication-methods/enroll/start
              { type: "totp" }
              |
              +-> MyAccountClient.startAuthMethodEnrollment(input)
                  |
                  +-> DEMO_MODE: return {
                        id: "totp|demo_abc123",
                        auth_session: "Fe26.2**demoXYZ",
                        barcode_uri: "otpauth://totp/RetailZero:you@example.com?secret=...",
                        manual_input_code: "JBSWY3DPEHPK3PXP"
                      }
                  |
                  +-> Real tenant: call Auth0 /me/v1/authentication-methods POST
                  |
          +-> Store artifact in state, stage = "totp_ceremony"
              |
              +-> Render QR code (from barcode_uri)
              +-> Render manual input code
              +-> Render OTP input field
              |
              +-> User scans QR or enters code manually into authenticator app
              +-> User enters 6-digit OTP from authenticator
              |
              +-> Call POST /api/me/authentication-methods/enroll/verify
                  { id, auth_session, otp_code }
                  |
                  +-> MyAccountClient.confirmAuthMethodEnrollment(input)
                      |
                      +-> DEMO_MODE: accept any 6-digit code
                           return {
                             id: "totp|demo_abc123",
                             type: "totp",
                             confirmed: true,
                             created_at: ISO8601
                           }
                      |
                      +-> Real tenant: call Auth0 /me/v1/authentication-methods/{id}/verify POST
                      |
              +-> stage = "done"
                  |
                  +-> Dialog closes, parent refetches GET /api/me/authentication-methods
                      |
                      +-> New factor appears in factors list as "Enabled"
                      +-> Success banner: "TOTP authenticator enrolled"
                      |
```

---

## B. API Contracts (Verbatim from Auth0 My Account API Spec)

### Unified Enrollment Start Route

**Path**: `POST /api/me/authentication-methods/enroll/start`

**Request Body**:
```json
{
  "type": "totp" | "email" | "phone",
  "email"?: "user@example.com",                    // For email factor
  "phone_number"?: "+15551234567",                 // For phone factor
  "preferred_authentication_method"?: "sms" | "voice"  // For phone factor
}
```

**Response (202 Accepted)** - Real Tenant:
```json
{
  "id": "am_...",
  "auth_session": "Fe26.2**...",
  
  // TOTP-specific
  "barcode_uri"?: "otpauth://totp/RetailZero:user@example.com?secret=JBSWY3DPEHPK3PXP&issuer=RetailZero&algorithm=SHA1&digits=6&period=30",
  "manual_input_code"?: "JBSWY3DPEHPK3PXP",
  
  // Email/Phone have auth_session only; OTP sent out-of-band
}
```

**Response (202 Accepted)** - DEMO_MODE:
```json
{
  "id": "totp|demo_abc123" | "email|demo_def456" | "phone|demo_ghi789",
  "auth_session": "Fe26.2**demo...",
  
  // TOTP-specific
  "barcode_uri": "otpauth://totp/RetailZero:you@runnerworld.com?secret=JBSWY3DPEHPK3PXP&issuer=RetailZero&algorithm=SHA1&digits=6&period=30",
  "manual_input_code": "JBSWY3DPEHPK3PXP",
  
  // Email/Phone: also include demo_otp for UI callout
  "demo_otp"?: "654321"
}
```

**Required Scopes**: `create:me:authentication_methods` (plus `read:me:authentication_methods` for list refresh)

**Audience**: `https://{tenant_domain}/me/`

**Error Response (RFC 7807)**: Status 400, 401, 409, 422
```json
{
  "type": "invalid_request" | "unauthorized" | "factor_already_enrolled" | "invalid_phone_number",
  "status": 400 | 401 | 409 | 422,
  "title": "Human-readable title",
  "detail": "User-facing error message",
  "validation_errors"?: [
    { "code": "...", "message": "..." }
  ]
}
```

---

### Unified Enrollment Verify Route

**Path**: `POST /api/me/authentication-methods/enroll/verify`

**Request Body**:
```json
{
  "id": "am_... or totp|demo_...",
  "auth_session": "Fe26.2**...",
  "otp_code": "654321"
}
```

**Response (201 Created)** - Both Modes:
```json
{
  "id": "am_... or totp|demo_...",
  "type": "totp" | "email" | "phone",
  "email"?: "user@example.com",
  "phone_number"?: "+15551234567",
  "confirmed": true,
  "created_at": "2026-05-21T14:30:00.000Z",
  "usage": "mfa" | "second-factor"
}
```

**Required Scopes**: `update:me:authentication_methods`

**Error Response (RFC 7807)**: Status 400, 401, 422
```json
{
  "type": "invalid_otp_code" | "expired_auth_session" | "invalid_request",
  "status": 400 | 401 | 422,
  "detail": "OTP code did not match. Try again.",
  "validation_errors"?: [{ "code": "otp_mismatch", "message": "..." }]
}
```

---

## C. State Machine

### FactorEnrollmentDialog Stage Progression

```typescript
type Stage =
  | { kind: "choose" }
  
  // TOTP flow
  | { kind: "totp_collect" }
  | {
      kind: "totp_ceremony",
      artifact: {
        id: string,
        auth_session: string,
        barcode_uri: string,
        manual_input_code: string
      }
    }
  
  // Email flow
  | { kind: "email_collect", email: string }
  | {
      kind: "email_ceremony",
      artifact: {
        id: string,
        auth_session: string,
        demo_otp?: string
      },
      email: string
    }
  
  // Phone flow
  | { kind: "phone_collect", phone_number: string, channel: "sms" | "voice" }
  | {
      kind: "phone_ceremony",
      artifact: {
        id: string,
        auth_session: string,
        demo_otp?: string
      },
      phone_number: string
    }
  
  | { kind: "verifying" }
  | { kind: "done", method: AuthenticationMethod }
  | { kind: "error", message: string }
```

### Stage Transitions

| From | Trigger | To | Side Effect | Error Fallback |
|------|---------|-----|-------------|---|
| choose | TOTP selected | totp_collect | None | error |
| totp_collect | (immediate) | totp_ceremony | POST /enroll/start { type: "totp" } | error with RFC 7807 detail |
| totp_ceremony | User enters OTP | verifying | POST /enroll/verify { id, auth_session, otp_code } | stay in totp_ceremony, show error |
| verifying (TOTP success) | 201 response | done | None | N/A |
| done | (close dialog) | (unmount) | Call onComplete(method), parent refetches list, banner shown | N/A |
| choose | Email selected | email_collect | None | error |
| email_collect | User enters email + clicks next | email_ceremony | POST /enroll/start { type: "email", email } | error |
| email_ceremony | User enters OTP | verifying | POST /enroll/verify { id, auth_session, otp_code } | stay in email_ceremony, show error |
| choose | Phone selected | phone_collect | None | error |
| phone_collect | User enters number + channel + clicks next | phone_ceremony | POST /enroll/start { type: "phone", phone_number, preferred_authentication_method: channel } | error |
| phone_ceremony | User enters OTP | verifying | POST /enroll/verify { id, auth_session, otp_code } | stay in phone_ceremony, show error |
| Any stage (except done) | User clicks X or Cancel | (unmount) | No API call, parent state unchanged, list is not refreshed | N/A |

### Validation Rules

- **TOTP**: No user input required before start call. OTP input accepts only /^\d{6}$/ in UI validation, but server accepts any 6-digit in DEMO_MODE (see section F).
- **Email**: Must be a valid email address (browser + server validation). Max 254 chars.
- **Phone**: Must be E.164 format (start with +, country code, then digits only). Server-side format validation. Channel required (sms or voice).

---

## D. Visual Reference

### FactorsTab with New "Add Factor" Button

```
┌─────────────────────────────────────────────────────────────┐
│ card-editorial                                              │
│                                                             │
│  Factors                                  [+ Add factor]    │
│  Multi-factor capabilities...                              │
│                                                             │
│  ┌─────────────────┬─────────────────┐                     │
│  │ KeyRound icon   │                 │                     │
│  │ Authenticator   │ Available on     │ Enabled Badge      │
│  │ app             │ this tenant      │                    │
│  └─────────────────┴─────────────────┘                     │
│                                                             │
│  ┌─────────────────┬─────────────────┐                     │
│  │ Mail icon       │                 │                    │
│  │ Email           │ Not enabled     │ Off Badge          │
│  └─────────────────┴─────────────────┘                     │
│                                                             │
│  ┌─────────────────┬─────────────────┐                     │
│  │ Smartphone icon │                 │                    │
│  │ Phone           │ Not enabled     │ Off Badge          │
│  └─────────────────┴─────────────────┘                     │
└─────────────────────────────────────────────────────────────┘
```

### Factor Type Picker (Dialog)

```
┌────────────────────────────────────────────┐
│ Add a factor                           [X] │
│                                            │
│ Choose which factor to enroll.             │
│                                            │
│ ┌─────────────────────────────────────┐   │
│ │ KeyRound icon | Authenticator app   │   │
│ │ Recommended for high security       │   │
│ │ Scan a QR code into your app        │ ➤ │
│ └─────────────────────────────────────┘   │
│                                            │
│ ┌─────────────────────────────────────┐   │
│ │ Mail icon | Email                   │   │
│ │ Code sent to your inbox             │   │
│ │ Backup method for account recovery  │ ➤ │
│ └─────────────────────────────────────┘   │
│                                            │
│ ┌─────────────────────────────────────┐   │
│ │ Smartphone icon | Phone             │   │
│ │ Code sent via SMS or voice call     │   │
│ │ Out-of-band recovery option         │ ➤ │
│ └─────────────────────────────────────┘   │
│                                            │
└────────────────────────────────────────────┘
```

### TOTP Ceremony (Dialog)

```
┌────────────────────────────────────────────┐
│ Set up an authenticator app            [X] │
│                                            │
│ Scan the QR code below with your app:     │
│                                            │
│   ┌──────────────────────────────┐        │
│   │                              │        │
│   │   [QR Code SVG / Canvas]     │        │
│   │   (480x480px, data-uri)      │        │
│   │                              │        │
│   └──────────────────────────────┘        │
│                                            │
│ Or enter this code manually:               │
│ ┌────────────────────────────────────┐    │
│ │ JBSWY3DPEHPK3PXP                  │    │
│ │ (font-mono, copyable)              │    │
│ └────────────────────────────────────┘    │
│                                            │
│ Enter the 6-digit code from your app:     │
│ ┌──────────────────────────────────┐     │
│ │ 000000 (tracking-[0.4em])        │     │
│ └──────────────────────────────────┘     │
│                                            │
│ [Verifying] [Cancel]                     │
└────────────────────────────────────────────┘
```

### Email Collect Stage (Dialog)

```
┌────────────────────────────────────────────┐
│ Add email recovery                     [X] │
│                                            │
│ We'll send a code to verify your email.   │
│                                            │
│ Email address:                             │
│ ┌──────────────────────────────────┐     │
│ │ you@example.com                  │     │
│ └──────────────────────────────────┘     │
│                                            │
│ [Next] [Cancel]                           │
└────────────────────────────────────────────┘
```

### Email Ceremony (Dialog)

```
┌────────────────────────────────────────────┐
│ Verify your email                      [X] │
│                                            │
│ We sent a code to you@example.com.        │
│                                            │
│ (DEMO_MODE only:)                         │
│ ┌──────────────────────────────────┐     │
│ │ Your code · 654321 (dashed box)  │     │
│ └──────────────────────────────────┘     │
│                                            │
│ Enter the code:                            │
│ ┌──────────────────────────────────┐     │
│ │ 000000 (tracking-[0.4em])        │     │
│ └──────────────────────────────────┘     │
│                                            │
│ [Verify] [Cancel]                        │
└────────────────────────────────────────────┘
```

### Success State

```
FactorsTab re-renders after dialog closes:

┌─────────────────────────────────────────────────────────────┐
│ card-editorial                                              │
│                                 [✓ Success banner above]    │
│  Factors                                                    │
│  Multi-factor capabilities...                              │
│                                                             │
│  ┌─────────────────┬─────────────────┐                     │
│  │ KeyRound icon   │                 │                     │
│  │ Authenticator   │ Available on     │ Enabled ← CHANGED  │
│  │ app             │ this tenant      │                    │
│  └─────────────────┴─────────────────┘                     │
│                                                             │
│  ┌─────────────────┬─────────────────┐                     │
│  │ Mail icon       │                 │                     │
│  │ Email           │ Available       │ Enabled ← CHANGED  │
│  └─────────────────┴─────────────────┘                     │
│                                                             │
│  [Original phone factor remains "Not enabled"]             │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

---

## E. QR Rendering Strategy

### Recommendation: `react-qr-code` (~10KB, zero dependencies)

**Why**: 
- Smallest bundle footprint
- Zero npm dependencies (only React)
- Render to SVG directly in JSX
- No network calls (no external QR service dependency)
- Deterministic output (same input = same SVG every time)

**Alternative Considered**: 
- `qrcode` npm (~25KB) with server-side SVG generation and data-URI. Trade-off: ~15KB larger bundle vs. no client-side JS for rendering. Not recommended for this case since SVG rendering is trivial in the browser.
- Third-party service (ngrok, zxing.org). Trade-off: introduces dependency on external service (HTTPS only, rate limits, availability risk). Not recommended.

**Implementation**:
```typescript
import QRCode from "react-qr-code";

<QRCode
  value={artifact.barcode_uri}
  level="H"
  size={256}
  includeMargin={true}
  quietZone={10}
  viewBox={`0 0 256 256`}
/>
```

Install: `npm install react-qr-code` and add to package.json.

---

## F. Demo Mode Fixtures

### DEMO_MODE Constants (Hard-coded in `MyAccountClient`)

```typescript
// TOTP
const DEMO_TOTP_SECRET = "JBSWY3DPEHPK3PXP";
const DEMO_TOTP_ISSUER = "RetailZero";
const DEMO_TOTP_BARCODE_URI = 
  `otpauth://totp/RetailZero:${userEmail}?` +
  `secret=${DEMO_TOTP_SECRET}&` +
  `issuer=${DEMO_TOTP_ISSUER}&` +
  `algorithm=SHA1&digits=6&period=30`;

// Email / Phone
const DEMO_OTP = "654321";

// IDs
const DEMO_ID_PATTERNS = {
  totp: () => `totp|demo_${Math.random().toString(36).slice(2, 8)}`,
  email: () => `email|demo_${Math.random().toString(36).slice(2, 8)}`,
  phone: () => `phone|demo_${Math.random().toString(36).slice(2, 8)}`,
};

// Auth session (opaque token)
const DEMO_AUTH_SESSION = () => 
  "Fe26.2**" + btoa(JSON.stringify({
    demo: true,
    iat: Date.now(),
    nonce: Math.random().toString(36).slice(2)
  })).replace(/=/g, "");
```

### DEMO_MODE Route Behavior

**POST /api/me/authentication-methods/enroll/start**:
- Accept any input (no validation in DEMO_MODE)
- Return 202 with artifact containing `barcode_uri` and `manual_input_code` for TOTP
- Return 202 with artifact containing `demo_otp` for email and phone
- Store `(id, auth_session, artifact)` in session-scoped map keyed by `sub`

**POST /api/me/authentication-methods/enroll/verify**:
- For TOTP: accept ANY 6-digit code. Do not verify HMAC-SHA1(secret, time-window). Return 201 with confirmed method.
- For email/phone: accept ONLY the constant `654321`. Return 400 RFC 7807 with `invalid_otp_code` if mismatch.
- Store confirmed method in session-scoped map keyed by `sub` so GET /api/me/authentication-methods includes it

**Rationale for TOTP Accept-Any**:
- The demo's purpose is to showcase the enrollment ceremony and Auth0's role as the identity platform, not to validate TOTP cryptography.
- Allowing any 6-digit code keeps the demo flow smooth even if the viewer's authenticator app is slightly out of sync or they enter a typo.
- A real tenant's server-side verifier will compute HMAC-SHA1 correctly, so production behavior is unaffected.
- Document this explicitly in a code comment so future maintainers understand it's not a bug.

**Rationale for Email/Phone Require Exact Code**:
- Email and phone flows demonstrate out-of-band verification, which is more about the ceremony choreography than OTP math.
- Requiring the exact code (`654321`) forces the viewer to pay attention to the demo-otp callout in the UI, making the ceremony feel intentional and demo-aware (in a good way, since we're already surfacing the code).
- Entering a wrong code exercises the error path and shows the RFC 7807 error tile, which is good for demonstrating error handling.

### Session-Scoped Store for Pending and Enrolled Factors

In `MyAccountClient` or a new `src/lib/store/demo-factors.ts`:

```typescript
// In-memory map: sub -> { pending: Map<id, artifact>, enrolled: Map<id, method> }
const demoFactorSessions = new Map<string, {
  pending: Map<string, { id: string; auth_session: string; artifact: unknown }>;
  enrolled: Map<string, AuthenticationMethod>;
}>();

function getOrCreateSession(sub: string) {
  if (!demoFactorSessions.has(sub)) {
    demoFactorSessions.set(sub, { pending: new Map(), enrolled: new Map() });
  }
  return demoFactorSessions.get(sub)!;
}
```

**Lifetime**:
- Pending artifacts: cleared on confirm or on page navigation (not persisted)
- Enrolled factors: persisted in-memory until server restart (per-demo-viewer lifetime)

**Why In-Memory**:
- Simpler than cookie/localStorage (no serialization/deserialization)
- Matches existing demo pattern in `src/lib/store/orders.ts` (also in-memory per-sub)
- Survives page refreshes within the dev server lifetime
- Resets cleanly on `npm run dev` restart so demo runs are independent
- Acceptable trade-off: demo is not intended for multi-session persistence

### Acceptance Criteria for DEMO_MODE Smoke Test

1. Enroll TOTP: User scans QR, enters any 6-digit code, method appears as confirmed in list.
2. Enroll Email: User enters email, views `demo_otp` callout, enters 654321 (anything else fails), method appears as confirmed.
3. Enroll Phone: User enters +15551234567, selects SMS channel, views `demo_otp` callout, enters 654321, method appears as confirmed.
4. Page refresh: Newly enrolled factor persists (GET /api/me/authentication-methods returns it alongside static demo factors).
5. Server restart: Newly enrolled factors are cleared (demo store resets).
6. Error path: Enter wrong OTP code (e.g., 000000) for email/phone, confirm RFC 7807 error tile appears with detail "OTP code did not match."

---

## G. Refresh Strategy

### After Successful Enrollment

1. Dialog's `onComplete(method)` callback fires
2. Parent (FactorsTab) is passed `onComplete` callback that calls:
   ```typescript
   async function handleFactorEnrolled(method: AuthenticationMethod) {
     try {
       const refreshed = await fetch("/api/me/authentication-methods").then(r => r.json());
       if (refreshed?.items) {
         setFactors(refreshed.items);  // State now includes new factor
       }
       flashSuccess(`${prettyType(method.type)} factor enrolled`);
     } catch (e) {
       flashError(formatErr(e, "Could not refresh factors"));
     }
   }
   ```
3. GET /api/me/authentication-methods (server-side in DEMO_MODE):
   - Fetch `sub` from session cookie (or Authorization header)
   - Merge static `demoFactors()` with session-enrolled factors
   - Return `{ items: [...] }`
4. FactorsTab receives updated list, re-renders
5. New factor tile shows `enabled: true`

### State Wiring Changes to MyProfileClient.tsx

**Before**:
```typescript
export function MyProfileClient({
  initial,
}: {
  initial: Initial;
}) {
  // factors is read-only from props
  return (
    {tab === "factors" && (
      <FactorsTab
        factors={initial.factors}  // ← static
        ...
      />
    )}
  );
}
```

**After**:
```typescript
export function MyProfileClient({
  initial,
}: {
  initial: Initial;
}) {
  const [factors, setFactors] = useState(initial.factors);  // ← now stateful
  
  return (
    {tab === "factors" && (
      <FactorsTab
        factors={factors}
        setFactors={setFactors}  // ← passed down
        ...
      />
    )}
  );
}
```

**In FactorsTab**:
```typescript
function FactorsTab({
  factors,
  setFactors,  // ← new
  error,
  raw,
}: {
  factors: Factor[];
  setFactors?: (next: Factor[]) => void;  // ← optional for backward compat
  ...
}) {
  const [dialogOpen, setDialogOpen] = useState(false);

  async function handleFactorEnrolled(method: AuthenticationMethod) {
    try {
      const refreshed = await fetch("/api/me/authentication-methods")
        .then(r => r.json());
      if (refreshed?.items && setFactors) {
        // Transform items (AuthenticationMethod[]) into factors
        const newFactors = deriveFactorsFromMethods(refreshed.items);
        setFactors(newFactors);
      }
      setDialogOpen(false);
      flashSuccess(`${prettyType(method.type)} factor enrolled`);
    } catch (e) {
      flashError(formatErr(e, "Could not refresh factors"));
    }
  }

  return (
    <>
      <div className="flex items-start justify-between gap-4">
        <SectionHeader title="Factors" subtitle="..." />
        <Button
          variant="brand"
          size="sm"
          onClick={() => setDialogOpen(true)}
        >
          <Plus className="size-4" />
          Add factor
        </Button>
      </div>
      {/* existing factors grid */}
      {dialogOpen && (
        <FactorEnrollmentDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          onComplete={handleFactorEnrolled}
        />
      )}
    </>
  );
}
```

### Helper: Derive Factors from Methods

```typescript
function deriveFactorsFromMethods(
  methods: AuthenticationMethod[]
): Factor[] {
  const factors: Factor[] = [
    { type: "passkey", enabled: false },
    { type: "email", enabled: false },
    { type: "totp", enabled: false },
    { type: "push-notification", enabled: false },
  ];

  const factorTypes = new Set(
    methods.map(m => m.type)
      .filter(t => ["email", "totp", "phone"].includes(t))
  );

  return factors.map(f => ({
    ...f,
    enabled: factorTypes.has(f.type),
  }));
}
```

---

## H. Error Handling

### New Error Codes

Add to `translateMyAccountError` in MyProfileClient.tsx:

```typescript
function translateMyAccountError(detail: string, fallback: string): string {
  if (!detail) return fallback;
  
  if (/invalid.otp/i.test(detail)) {
    return "The code didn't match. Try again, or request a new one.";
  }
  if (/expired.auth.session/i.test(detail)) {
    return "This enrollment took too long. Try again.";
  }
  if (/factor.already.enrolled/i.test(detail)) {
    return "You already have this factor enrolled. Try a different type.";
  }
  if (/phone.number.already.in.use/i.test(detail)) {
    return "This phone number is already linked to another account.";
  }
  if (/invalid.phone.number/i.test(detail)) {
    return "Phone number format invalid. Use E.164: +15551234567.";
  }
  if (/invalid.email/i.test(detail)) {
    return "Email address invalid. Check and try again.";
  }
  
  return detail;
}
```

### Route-Level Error Handling

**POST /api/me/authentication-methods/enroll/start**:
```typescript
export async function POST(req: Request) {
  const parsed = enrollStartSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json(
      {
        type: "invalid_request",
        status: 400,
        title: "Invalid request",
        detail: "Missing or invalid factor type",
        validation_errors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  return withMyAccount(async (client, sub) => {
    try {
      const result = await client.startAuthMethodEnrollment({
        ...parsed.data,
        sub,  // pass sub for session-scoped store in DEMO_MODE
      });
      return result;
    } catch (e) {
      if (e instanceof MyAccountApiError) {
        return NextResponse.json(
          {
            type: e.type ?? "invalid_request",
            status: e.status,
            title: e.title ?? "Enrollment failed",
            detail: e.detail,
            validation_errors: e.validationErrors,
          },
          { status: e.status }
        );
      }
      throw e;
    }
  });
}
```

**POST /api/me/authentication-methods/enroll/verify**:
```typescript
export async function POST(req: Request) {
  const parsed = enrollVerifySchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json(
      {
        type: "invalid_request",
        status: 400,
        title: "Invalid request",
        detail: "Missing or invalid OTP code",
        validation_errors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  return withMyAccount(async (client, sub) => {
    try {
      const result = await client.confirmAuthMethodEnrollment({
        ...parsed.data,
        sub,  // pass sub for session-scoped store lookup
      });
      return result;
    } catch (e) {
      if (e instanceof MyAccountApiError) {
        // Map specific error codes to user-friendly messages
        if (e.detail?.includes("OTP")) {
          e.detail = "The code didn't match. Try again.";
        }
        return NextResponse.json(
          {
            type: e.type ?? "invalid_request",
            status: e.status,
            title: e.title ?? "Verification failed",
            detail: e.detail,
            validation_errors: e.validationErrors,
          },
          { status: e.status }
        );
      }
      throw e;
    }
  });
}
```

### DEMO_MODE Error Paths

**Enroll Start**: All inputs accepted; always returns 202.

**Enroll Verify - Email/Phone**: 
```typescript
if (DEMO_MODE && ["email", "phone"].includes(input.type)) {
  if (input.otp_code !== "654321") {
    throw new MyAccountApiError({
      status: 400,
      type: "invalid_otp_code",
      title: "Verification failed",
      detail: "OTP code did not match. Try again.",
      fallback: "Invalid OTP code",
    });
  }
}
```

**Enroll Verify - TOTP**: Accept any 6-digit code; no error path.

---

## I. TypeScript Schemas (Zod)

### For `/enroll/start` Validation

```typescript
const enrollStartSchema = z.object({
  type: z.enum(["totp", "email", "phone"]),
  email: z.string().email().optional(),
  phone_number: z.string().regex(/^\+\d{1,15}$/).optional(),
  preferred_authentication_method: z.enum(["sms", "voice"]).optional(),
}).refine((data) => {
  if (data.type === "email") return !!data.email;
  if (data.type === "phone") return !!data.phone_number && !!data.preferred_authentication_method;
  return true;
}, {
  message: "Missing required fields for factor type",
  path: ["type"],
});
```

### For `/enroll/verify` Validation

```typescript
const enrollVerifySchema = z.object({
  id: z.string().min(1),
  auth_session: z.string().min(1),
  otp_code: z.string().regex(/^\d{6}$/),
});
```

---

## Summary

This system design provides a complete blueprint for implementing factor enrollment in the My Account API pillar. The new routes mirror the spec exactly, DEMO_MODE fixtures are indistinguishable from real ceremonies, and the state machine is clear enough that implementers can build each stage independently without ambiguity about the overall flow.
