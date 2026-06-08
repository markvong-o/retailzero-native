# Implementation Plan: Factor Enrollment

Ordered task list for the tech lead implementer. Each task specifies file paths, contracts, and acceptance criteria that can be checked without ambiguity.

---

## Phase A: Backend (MyAccountClient + New API Routes)

### A1: Extend MyAccountClient with Enrollment Methods

**File**: `src/lib/auth0/my-account.ts`

**Add to `MyAccountClient` class**:

```typescript
async startAuthMethodEnrollment(args: {
  type: "totp" | "email" | "phone";
  email?: string;
  phone_number?: string;
  preferred_authentication_method?: "sms" | "voice";
  sub?: string;  // DEMO_MODE: pass sub for session-scoped store
}): Promise<{
  id: string;
  auth_session: string;
  barcode_uri?: string;           // TOTP only
  manual_input_code?: string;     // TOTP only
  demo_otp?: string;              // Email/Phone in DEMO_MODE
}> {
  if (DEMO_MODE) {
    // Implementation in A2
  }
  return await call(this.accessToken, "/authentication-methods", {
    method: "POST",
    body: {
      type: args.type,
      email: args.email,
      phone_number: args.phone_number,
      preferred_authentication_method: args.preferred_authentication_method,
    },
  });
}

async confirmAuthMethodEnrollment(args: {
  id: string;
  auth_session: string;
  otp_code: string;
  sub?: string;  // DEMO_MODE: pass sub for session-scoped store lookup
}): Promise<AuthenticationMethod> {
  if (DEMO_MODE) {
    // Implementation in A2
  }
  return await call<AuthenticationMethod>(
    this.accessToken,
    `/authentication-methods/${encodeURIComponent(args.id)}/verify`,
    { method: "POST", body: { auth_session: args.auth_session, otp_code: args.otp_code } }
  );
}
```

**Acceptance Criteria**:
- [ ] TypeScript compiles with `./node_modules/.bin/tsc --noEmit`
- [ ] Real tenant path calls Auth0 /authentication-methods POST and /authentication-methods/{id}/verify POST (not yet tested with real tenant, but signature is correct)
- [ ] Method signatures match the contracts in system-design.md section B

---

### A2: Implement DEMO_MODE Session Store and Fixtures

**File**: `src/lib/auth0/my-account.ts` or new `src/lib/store/demo-factors.ts`

**Constants and Store**:

```typescript
// Hard-coded DEMO_MODE fixtures
const DEMO_TOTP_SECRET = "JBSWY3DPEHPK3PXP";
const DEMO_OTP = "654321";

// Per-session store
const demoFactorSessions = new Map<
  string,
  {
    pending: Map<string, { id: string; auth_session: string }>;
    enrolled: AuthenticationMethod[];
  }
>();

function getOrCreateDemoSession(sub: string) {
  if (!demoFactorSessions.has(sub)) {
    demoFactorSessions.set(sub, { pending: new Map(), enrolled: [] });
  }
  return demoFactorSessions.get(sub)!;
}
```

**Implement `startAuthMethodEnrollment` DEMO_MODE branch**:

```typescript
if (DEMO_MODE) {
  const id = 
    args.type === "totp" ? `totp|demo_${Math.random().toString(36).slice(2, 8)}` :
    args.type === "email" ? `email|demo_${Math.random().toString(36).slice(2, 8)}` :
    `phone|demo_${Math.random().toString(36).slice(2, 8)}`;

  const auth_session = "Fe26.2**" + btoa(JSON.stringify({
    demo: true,
    type: args.type,
    iat: Date.now(),
  })).replace(/=/g, "");

  const artifact = {
    id,
    auth_session,
    ...(args.type === "totp" && {
      barcode_uri: `otpauth://totp/RetailZero:${args.email || "user"}?secret=${DEMO_TOTP_SECRET}&issuer=RetailZero&algorithm=SHA1&digits=6&period=30`,
      manual_input_code: DEMO_TOTP_SECRET,
    }),
    ...(["email", "phone"].includes(args.type) && {
      demo_otp: DEMO_OTP,
    }),
  };

  // Store in session for confirm to retrieve
  const session = getOrCreateDemoSession(args.sub || "demo_user");
  session.pending.set(id, { id, auth_session });

  return artifact;
}
```

**Implement `confirmAuthMethodEnrollment` DEMO_MODE branch**:

```typescript
if (DEMO_MODE) {
  const session = getOrCreateDemoSession(args.sub || "demo_user");
  const pending = session.pending.get(args.id);

  if (!pending) {
    throw new MyAccountApiError({
      status: 400,
      type: "invalid_request",
      detail: "No pending enrollment found",
      fallback: "Enrollment not found",
    });
  }

  // Validate OTP based on type (infer from id prefix)
  const factorType = args.id.split("|")[0];
  if (["email", "phone"].includes(factorType) && args.otp_code !== DEMO_OTP) {
    throw new MyAccountApiError({
      status: 400,
      type: "invalid_otp_code",
      detail: "OTP code did not match",
      fallback: "Invalid OTP code",
    });
  }
  // For TOTP, accept any 6-digit code

  // Create confirmed method
  const method: AuthenticationMethod = {
    id: args.id,
    type: factorType as AuthMethodType,
    confirmed: true,
    created_at: new Date().toISOString(),
    usage: "mfa",
    ...(factorType === "email" && { email: "demo@example.com" }),
    ...(factorType === "phone" && { phone_number: "+15551234567" }),
  };

  // Store in enrolled
  session.enrolled.push(method);
  session.pending.delete(args.id);

  return method;
}
```

**Acceptance Criteria**:
- [ ] DEMO_MODE start returns correct artifact shape (id, auth_session, barcode_uri, manual_input_code for TOTP; demo_otp for email/phone)
- [ ] DEMO_MODE confirm rejects email/phone with wrong OTP (anything but 654321)
- [ ] DEMO_MODE confirm accepts TOTP with any 6-digit code
- [ ] Enrolled factors are stored in session-scoped map
- [ ] TypeScript compiles

---

### A3: Create POST /api/me/authentication-methods/enroll/start/route.ts

**File**: `src/app/api/me/authentication-methods/enroll/start/route.ts`

**Contract**: See system-design.md section B

```typescript
import { z } from "zod";
import { NextResponse } from "next/server";
import { withMyAccount } from "@/lib/auth0/my-account-route";
import type { MyAccountApiError } from "@/lib/auth0/my-account";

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
});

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

  // New factor enrollment uses a unified /enroll/start endpoint. Passkey enrollment
  // uses /passkey/start for backward compatibility with the chat auth gate, which
  // has been exercised in production and carries regression risk.
  return withMyAccount(async (client, sub) => {
    try {
      const result = await client.startAuthMethodEnrollment({
        ...parsed.data,
        sub,  // Pass sub for DEMO_MODE session-scoped store
      });
      return NextResponse.json(result, { status: 202 });
    } catch (e) {
      const err = e as MyAccountApiError | Error;
      if ("status" in err) {
        return NextResponse.json(
          {
            type: (err as any).type ?? "invalid_request",
            status: (err as any).status,
            title: (err as any).title ?? "Enrollment failed",
            detail: (err as any).detail ?? (err as any).message,
            validation_errors: (err as any).validationErrors,
          },
          { status: (err as any).status }
        );
      }
      throw e;
    }
  });
}
```

**Acceptance Criteria**:
- [ ] POST with valid TOTP request returns 202 with barcode_uri and manual_input_code
- [ ] POST with valid email request returns 202 with id and auth_session
- [ ] POST with invalid JSON returns 400 with validation_errors
- [ ] POST with missing required fields returns 400 with detail
- [ ] POST without auth cookie returns 401 (via withMyAccount)
- [ ] RFC 7807 error shape is correct

---

### A4: Create POST /api/me/authentication-methods/enroll/verify/route.ts

**File**: `src/app/api/me/authentication-methods/enroll/verify/route.ts`

```typescript
import { z } from "zod";
import { NextResponse } from "next/server";
import { withMyAccount } from "@/lib/auth0/my-account-route";
import type { MyAccountApiError } from "@/lib/auth0/my-account";

const enrollVerifySchema = z.object({
  id: z.string().min(1),
  auth_session: z.string().min(1),
  otp_code: z.string().regex(/^\d{6}$/),
});

export async function POST(req: Request) {
  const parsed = enrollVerifySchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json(
      {
        type: "invalid_request",
        status: 400,
        title: "Invalid request",
        detail: "OTP code must be 6 digits",
        validation_errors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  return withMyAccount(async (client, sub) => {
    try {
      const result = await client.confirmAuthMethodEnrollment({
        ...parsed.data,
        sub,  // Pass sub for DEMO_MODE session-scoped store lookup
      });
      return NextResponse.json(result, { status: 201 });
    } catch (e) {
      const err = e as MyAccountApiError | Error;
      if ("status" in err) {
        return NextResponse.json(
          {
            type: (err as any).type ?? "invalid_request",
            status: (err as any).status,
            title: (err as any).title ?? "Verification failed",
            detail: (err as any).detail ?? (err as any).message,
            validation_errors: (err as any).validationErrors,
          },
          { status: (err as any).status }
        );
      }
      throw e;
    }
  });
}
```

**Acceptance Criteria**:
- [ ] POST with valid 6-digit code returns 201 with method object
- [ ] POST with wrong OTP for email/phone returns 400 with invalid_otp_code
- [ ] POST with invalid OTP format returns 400 with validation error
- [ ] POST with non-existent id returns 400 with invalid_request
- [ ] RFC 7807 error shape is correct

---

### A5: Update GET /api/me/authentication-methods to Include Session-Enrolled Factors

**File**: `src/app/api/me/authentication-methods/route.ts`

**Current implementation** (lines 1-9):
```typescript
import { withMyAccount } from "@/lib/auth0/my-account-route";

export async function GET() {
  return withMyAccount(async (client) => {
    const result = await client.listAuthenticationMethods();
    return { items: result.items };
  });
}
```

**Update to include session-enrolled factors** (DEMO_MODE only):

```typescript
import { withMyAccount } from "@/lib/auth0/my-account-route";
import { getOrCreateDemoSession } from "@/lib/store/demo-factors";  // or from my-account.ts
import { DEMO_MODE } from "@/lib/auth0/config";

export async function GET() {
  return withMyAccount(async (client, sub) => {
    const result = await client.listAuthenticationMethods();
    
    // In DEMO_MODE, merge session-enrolled factors
    if (DEMO_MODE && sub) {
      const session = getOrCreateDemoSession(sub);
      const merged = [...result.items, ...session.enrolled];
      return { items: merged };
    }
    
    return { items: result.items };
  });
}
```

**Acceptance Criteria**:
- [ ] Real tenant: returns static demo methods only (no session merge)
- [ ] DEMO_MODE: returns static demo methods + session-enrolled factors
- [ ] After enrolling a TOTP in DEMO_MODE and refreshing, GET returns the new factor
- [ ] Enrolled factors have correct shape (id, type, confirmed, created_at)

---

### A6: Update DELETE /api/me/authentication-methods/[id]/route.ts to Support New Factors

**File**: `src/app/api/me/authentication-methods/[id]/route.ts` (already exists, lines 27-33)

**Current DELETE implementation**:
```typescript
export async function DELETE(_req: Request, ctx: RouteContext) {
  const { id } = await ctx.params;
  return withMyAccount(async (client) => {
    await client.deleteAuthenticationMethod(id);
    return { ok: true };
  });
}
```

**Update to support DEMO_MODE delete for session-enrolled factors**:

```typescript
import { DEMO_MODE } from "@/lib/auth0/config";
import { getOrCreateDemoSession } from "@/lib/store/demo-factors";

export async function DELETE(_req: Request, ctx: RouteContext) {
  const { id } = await ctx.params;
  
  return withMyAccount(async (client, sub) => {
    // In DEMO_MODE, check if this is a session-enrolled factor
    if (DEMO_MODE && sub && id.includes("|")) {
      const session = getOrCreateDemoSession(sub);
      session.enrolled = session.enrolled.filter(m => m.id !== id);
      return { ok: true };
    }
    
    // Real tenant or passkey/legacy factors: delete via Auth0
    await client.deleteAuthenticationMethod(id);
    return { ok: true };
  });
}
```

**Acceptance Criteria**:
- [ ] DELETE with session-enrolled factor ID (e.g., totp|demo_abc123) removes it from session
- [ ] DELETE with real factor ID calls Auth0 delete
- [ ] After delete, GET /api/me/authentication-methods no longer includes the factor

---

## Phase B: Client Helpers

### B1: Create src/lib/agent/client-factor-enrollment.ts

**File**: `src/lib/agent/client-factor-enrollment.ts`

**Purpose**: Browser-side ceremony helpers (mirrors the `client-webauthn.ts` pattern but for factor enrollment).

```typescript
/**
 * Browser-side factor enrollment ceremony helpers.
 * These are wrappers around the server routes, handling error translation
 * and providing a clean Promise-based API to UI components.
 */

export async function startFactorEnrollment(input: {
  type: "totp" | "email" | "phone";
  email?: string;
  phone_number?: string;
  channel?: "sms" | "voice";
}): Promise<{
  id: string;
  auth_session: string;
  barcode_uri?: string;
  manual_input_code?: string;
  demo_otp?: string;
}> {
  const r = await fetch("/api/me/authentication-methods/enroll/start", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      type: input.type,
      email: input.email,
      phone_number: input.phone_number,
      preferred_authentication_method: input.channel,
    }),
  });

  if (!r.ok) {
    const body = await r.json().catch(() => ({}));
    throw {
      status: r.status,
      detail: body.detail || "Could not start enrollment",
      ...body,
    };
  }

  return r.json();
}

export async function confirmFactorEnrollment(input: {
  id: string;
  auth_session: string;
  otp_code: string;
}): Promise<{
  id: string;
  type: string;
  confirmed: boolean;
  created_at: string;
}> {
  const r = await fetch("/api/me/authentication-methods/enroll/verify", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });

  if (!r.ok) {
    const body = await r.json().catch(() => ({}));
    throw {
      status: r.status,
      detail: body.detail || "Could not verify enrollment",
      ...body,
    };
  }

  return r.json();
}
```

**Acceptance Criteria**:
- [ ] TypeScript compiles
- [ ] startFactorEnrollment returns artifact with correct shape
- [ ] confirmFactorEnrollment returns method with correct shape
- [ ] On 4xx/5xx response, error object includes status and detail

---

## Phase C: UI (FactorEnrollmentDialog + FactorsTab Integration)

### C1: Create src/components/me/FactorEnrollmentDialog.tsx

**File**: `src/components/me/FactorEnrollmentDialog.tsx`

This is the main orchestrator component. Implement the full state machine from system-design.md section C.

**Skeleton**:
```typescript
"use client";
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Mail, Smartphone, KeyRound, Loader2, Plus, AlertTriangle, X
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogClose,
} from "@/components/ui/dialog";
import { startFactorEnrollment, confirmFactorEnrollment } from "@/lib/agent/client-factor-enrollment";
import type { AuthenticationMethod } from "@/lib/auth0/my-account";

type Stage =
  | { kind: "choose" }
  | { kind: "totp_collect" }
  | {
      kind: "totp_ceremony",
      artifact: { id: string; auth_session: string; barcode_uri: string; manual_input_code: string },
    }
  | { kind: "email_collect"; email: string }
  | {
      kind: "email_ceremony",
      artifact: { id: string; auth_session: string; demo_otp?: string },
      email: string,
    }
  | { kind: "phone_collect"; phone_number: string; channel: "sms" | "voice" }
  | {
      kind: "phone_ceremony",
      artifact: { id: string; auth_session: string; demo_otp?: string },
      phone_number: string,
    }
  | { kind: "verifying" }
  | { kind: "done"; method: AuthenticationMethod }
  | { kind: "error"; message: string };

export function FactorEnrollmentDialog({
  open,
  onOpenChange,
  onComplete,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onComplete: (method: AuthenticationMethod) => void;
}) {
  const [stage, setStage] = useState<Stage>({ kind: "choose" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // ... implement full state machine with stage handlers

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {/* Render based on stage */}
        {stage.kind === "choose" && <ChooseStage />}
        {stage.kind === "totp_ceremony" && <TOTPCeremonyStage />}
        {/* ... etc */}
      </DialogContent>
    </Dialog>
  );
}
```

**Sub-components to implement**:
- `FactorTypePicker` (renders three tiles: TOTP, Email, Phone)
- `TOTPCeremonyStage` (QR code + manual code + OTP input)
- `EmailCollectStage` (email input + next button)
- `EmailCeremonyStage` (demo_otp callout + OTP input)
- `PhoneCollectStage` (phone number + channel picker)
- `PhoneCeremonyStage` (demo_otp callout + OTP input)
- `QRCode` sub-component (uses react-qr-code)

**Acceptance Criteria**:
- [ ] Dialog opens/closes based on `open` prop
- [ ] Factor type picker shows three tiles
- [ ] Selecting TOTP → shows barcode and manual code
- [ ] User can enter OTP → shows loading → on success, calls onComplete
- [ ] Error messages render as RFC 7807 error tiles
- [ ] Cancel button closes dialog without calling onComplete
- [ ] TypeScript compiles

---

### C2: Create src/components/me/FactorEnrollmentDialog/QRCode.tsx

**File**: `src/components/me/FactorEnrollmentDialog/QRCode.tsx`

```typescript
import QRCode from "react-qr-code";

export function QRCodeDisplay({ value }: { value: string }) {
  return (
    <div className="flex justify-center">
      <div className="rounded-lg border border-[color:var(--border)] bg-white p-4">
        <QRCode
          value={value}
          level="H"
          size={256}
          includeMargin={true}
          quietZone={10}
        />
      </div>
    </div>
  );
}
```

**Acceptance Criteria**:
- [ ] Renders QR code as SVG
- [ ] QR code is scannable and decodes to the otpauth:// URI
- [ ] No external service calls

---

### C3: Install react-qr-code

**File**: `package.json`

```bash
npm install react-qr-code
```

**Update package.json to include**:
```json
"react-qr-code": "^2.0.0"
```

**Acceptance Criteria**:
- [ ] `npm install` succeeds
- [ ] `./node_modules/.bin/tsc --noEmit` passes
- [ ] Import in FactorEnrollmentDialog compiles

---

## Phase D: State Wiring and Refresh

### D1: Lift Factors State in MyProfileClient.tsx

**File**: `src/app/me/MyProfileClient.tsx` (lines 52-90)

**Before** (read-only from props):
```typescript
type Initial = {
  factors: Factor[];
  // ...
};

export function MyProfileClient({ initial }: { initial: Initial; }) {
  // factors is static
}
```

**After** (state):
```typescript
export function MyProfileClient({ initial }: { initial: Initial; }) {
  const [factors, setFactors] = useState(initial.factors);
  // ... rest of code

  return (
    {tab === "factors" && (
      <FactorsTab
        factors={factors}
        setFactors={setFactors}  // ← pass setter
        error={initial.factorsError}
        raw={initial.factorsRaw}
      />
    )}
  );
}
```

**Acceptance Criteria**:
- [ ] TypeScript compiles
- [ ] FactorsTab receives setFactors prop
- [ ] Initial render is identical to before

---

### D2: Wire FactorEnrollmentDialog to FactorsTab

**File**: `src/app/me/MyProfileClient.tsx` (lines 561-615, FactorsTab function)

**Add state and dialog**:
```typescript
function FactorsTab({
  factors,
  setFactors,
  error,
  raw,
}: {
  factors: Factor[];
  setFactors?: (next: Factor[]) => void;
  error?: ApiErrorDetail;
  raw: unknown;
}) {
  const [dialogOpen, setDialogOpen] = useState(false);

  async function handleFactorEnrolled(method: AuthenticationMethod) {
    try {
      // Fetch canonical list from server
      const refreshed = await fetch("/api/me/authentication-methods")
        .then(r => r.json());
      
      if (refreshed?.items && setFactors) {
        // Derive factors from methods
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
    <div className="space-y-6">
      <div className="card-editorial p-6">
        <div className="flex items-start justify-between gap-4">
          <SectionHeader
            title="Factors"
            subtitle="Multi-factor capabilities the tenant exposes for this account. Enrollment for additional factors happens through the agent ceremony or your IdP."
          />
          <Button
            variant="brand"
            size="sm"
            onClick={() => setDialogOpen(true)}
          >
            <Plus className="size-4" />
            Add factor
          </Button>
        </div>
        {/* ... existing content ... */}
      </div>

      {dialogOpen && (
        <FactorEnrollmentDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          onComplete={handleFactorEnrolled}
        />
      )}
    </div>
  );
}
```

**Helper function** (add at bottom of file):
```typescript
function deriveFactorsFromMethods(
  methods: AuthenticationMethod[]
): Factor[] {
  const baseFactors: Factor[] = [
    { type: "passkey", enabled: false },
    { type: "email", enabled: false },
    { type: "totp", enabled: false },
    { type: "push-notification", enabled: false },
  ];

  const enrolledTypes = new Set(
    methods
      .map(m => m.type)
      .filter(t => ["email", "totp", "phone"].includes(t))
  );

  return baseFactors.map(f => ({
    ...f,
    enabled: enrolledTypes.has(f.type),
  }));
}
```

**Acceptance Criteria**:
- [ ] "Add factor" button appears at top right of Factors section
- [ ] Clicking button opens FactorEnrollmentDialog
- [ ] Completing enrollment calls handleFactorEnrolled
- [ ] Success banner shows after enrollment
- [ ] Factors list refreshes to include new factor
- [ ] New factor shows as "Enabled" in the tile
- [ ] TypeScript compiles

---

### D3: Pass setFactors to FactorsTab from MyProfileClient Props

**File**: `src/app/me/MyProfileClient.tsx` (around line 150)

Current code:
```typescript
{tab === "factors" && (
  <FactorsTab
    factors={initial.factors}
    error={initial.factorsError}
    raw={initial.factorsRaw}
  />
)}
```

Update to:
```typescript
{tab === "factors" && (
  <FactorsTab
    factors={factors}
    setFactors={setFactors}
    error={initial.factorsError}
    raw={initial.factorsRaw}
  />
)}
```

**Acceptance Criteria**:
- [ ] TypeScript compiles
- [ ] No runtime errors on tab switch

---

## Phase E: Smoke Test

### E1: Type Check

```bash
./node_modules/.bin/tsc --noEmit
```

**Acceptance Criteria**:
- [ ] Zero errors

---

### E2: TOTP Enrollment Happy Path

**Steps**:
1. Navigate to `/me`
2. Click **Factors** tab
3. Click **Add factor**
4. Select **Authenticator app**
5. Observe QR code render
6. Observe manual code render (JBSWY3DPEHPK3PXP)
7. Enter any 6-digit code (e.g., 123456)
8. Click **Verify**
9. Dialog closes
10. Success banner appears: "Authenticator app factor enrolled"
11. Factors grid updates: TOTP tile now shows "Enabled" badge

**Screenshots Expected**:
- Factor type picker with three tiles
- TOTP ceremony with QR code (SVG), manual code, and OTP input
- Success banner
- TOTP tile with "Enabled" badge

**Acceptance Criteria**:
- [ ] All steps complete without errors
- [ ] Screenshots match visual reference in system-design.md section D

---

### E3: Email Enrollment Happy Path

**Steps**:
1. Click **Add factor**
2. Select **Email**
3. Enter email: you@runnerworld.com
4. Click **Next**
5. Observe demo_otp callout: "Your code · 654321"
6. Enter code: 654321
7. Click **Verify**
8. Dialog closes, banner appears
9. Email tile shows "Enabled"

**Acceptance Criteria**:
- [ ] Email address input accepts valid emails
- [ ] demo_otp callout renders (DEMO_MODE only)
- [ ] Enrollment succeeds with code 654321
- [ ] Email tile updates to "Enabled"

---

### E4: Phone Enrollment Happy Path

**Steps**:
1. Click **Add factor**
2. Select **Phone**
3. Enter +15551234567
4. Select SMS channel
5. Click **Next**
6. Observe demo_otp callout
7. Enter 654321
8. Click **Verify**
9. Dialog closes, banner appears
10. Phone tile shows "Enabled"

**Acceptance Criteria**:
- [ ] Phone number input validates E.164 format
- [ ] Channel picker (SMS/voice) works
- [ ] Enrollment succeeds
- [ ] Phone tile updates to "Enabled"

---

### E5: Error Path (Wrong OTP for Email)

**Steps**:
1. Click **Add factor**
2. Select **Email**
3. Enter email, click **Next**
4. Enter code: 000000 (wrong)
5. Click **Verify**

**Expected**:
- Error tile appears with detail: "OTP code did not match"
- Dialog stays open
- User can re-enter OTP

**Acceptance Criteria**:
- [ ] Error tile renders with correct RFC 7807 detail
- [ ] Dialog does not close
- [ ] User can click "Resend" or re-enter code

---

### E6: Delete Enrolled Factor

**Steps**:
1. Enroll TOTP (complete E2)
2. Scroll down to "Authentication methods" section (in PasskeysTab or FactorsTab)
3. Find newly enrolled TOTP factor
4. Click delete (trash icon)
5. Confirm deletion

**Expected**:
- Factor disappears from list
- Factors tab: TOTP tile reverts to "Off"

**Acceptance Criteria**:
- [ ] Delete works
- [ ] Factors list refreshes
- [ ] UI reflects deletion

---

### E7: Page Refresh Persistence

**Steps**:
1. Enroll TOTP (complete E2)
2. Note TOTP tile shows "Enabled"
3. Refresh page (F5)
4. Navigate to **Factors** tab
5. Observe TOTP tile still shows "Enabled"

**Expected**:
- Session-enrolled factor persists across refresh

**Acceptance Criteria**:
- [ ] GET /api/me/authentication-methods returns session-enrolled factors
- [ ] TOTP tile remains "Enabled" after refresh

---

### E8: Server Restart Clears State

**Steps**:
1. Enroll TOTP
2. Restart dev server: `npm run dev`
3. Navigate to `/me` in same browser
4. Check Factors tab

**Expected**:
- TOTP tile reverts to "Off" (session-scoped store was cleared)

**Acceptance Criteria**:
- [ ] In-memory store resets on server restart
- [ ] Demo runs are independent

---

## Rollout Checklist

- [ ] All Phase A-E tasks completed
- [ ] `./node_modules/.bin/tsc --noEmit` returns zero errors
- [ ] All smoke tests pass (E1-E8)
- [ ] Code review passed
- [ ] Demo runs cleanly end-to-end (TOTP, email, phone enrollments)
- [ ] No console errors in browser DevTools
- [ ] Success banner messages are correct (no em dashes, semi-formal tone)
- [ ] Error messages are user-friendly and translate Auth0 RFC 7807 detail
- [ ] Commit message references this ADR and implementation plan

