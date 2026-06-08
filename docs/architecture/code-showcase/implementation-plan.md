# Code Showcase Implementation Plan

## Overview

This plan breaks the code showcase into five phases, each with concrete, ordered tasks. Every task includes the file path, what to add or modify, the contract it fulfills, and acceptance criteria.

**Total estimated effort**: 16-20 hours for a senior React/Next.js engineer familiar with the codebase.

---

## Phase A: Snippet Anchors

Insert anchor comments into source files to mark snippet boundaries. These comments are durable markers that the build-time loader will scan for.

### A1: Add Passkeys Verify Anchors

**File**: `/Users/mark.vong/Desktop/workspace/content/Auth0/a4aa/dev/retailzero-native/src/app/api/auth/passkey/verify/route.ts`

**Task**: Insert two comment lines to mark the token exchange and session mint logic.

**Location**: Around line 63, before `try {`, insert a comment. Around line 125, after the `catch` block, insert another comment.

**Exact text to insert**:

```typescript
// After line 62 (the line with "export async function POST(req: Request) {"):
// Insert before line 63 (the "const parsed = ..." line):
  // SHOWCASE_START: passkey_verify_mint

// After line 125 (the closing "}" of the catch block):
  // SHOWCASE_END: passkey_verify_mint
```

**What the implementer sees in the file after editing**:

```typescript
export async function POST(req: Request) {
  const parsed = schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    console.error("[passkey:verify] schema validation failed", parsed.error.flatten());
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }
  console.log(
    "[passkey:verify] inbound",
    {
      auth_session: parsed.data.auth_session.slice(0, 16) + "...",
      credential_id: parsed.data.authn_response.id,
      attachment: parsed.data.authn_response.authenticatorAttachment,
      identity: parsed.data.identity,
      organization: parsed.data.organization,
    }
  );
  // SHOWCASE_START: passkey_verify_mint
  try {
    // Request the My Account audience + scopes...
    // [continues to line 125]
  }
  // SHOWCASE_END: passkey_verify_mint
}
```

**Acceptance criteria**:
- Comments are on their own lines (not appended to code).
- They use the exact anchor name: `passkey_verify_mint`.
- The span from start to end capture lines 64-125 (the token exchange + identity extraction + session creation + error handling).

---

### A2: Add My Account Enroll Anchors

**File**: `/Users/mark.vong/Desktop/workspace/content/Auth0/a4aa/dev/retailzero-native/src/lib/auth0/my-account.ts`

**Task**: Insert anchors around the `startAuthMethodEnrollment` method.

**Location**: Line 387 (start of the method signature). Line 445 (end of the method, the closing brace).

**Exact text to insert**:

```typescript
// Before line 387 (the line with "async startAuthMethodEnrollment"):
  // SHOWCASE_START: myaccount_enroll

// After line 445 (the closing "}" of the method):
  // SHOWCASE_END: myaccount_enroll
```

**What the implementer sees**:

```typescript
  // SHOWCASE_START: myaccount_enroll
  async startAuthMethodEnrollment(args: {
    type: "totp" | "email" | "phone";
    // ... (full method body)
  }): Promise<{
    // ... return type
  }> {
    // ... method implementation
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
  // SHOWCASE_END: myaccount_enroll
```

**Acceptance criteria**:
- Anchors surround the entire `startAuthMethodEnrollment` method (both demo mode and real mode branches).
- Anchor names are exact: `myaccount_enroll`.

---

### A3: Add Token Vault Fetch Anchors

**File**: `/Users/mark.vong/Desktop/workspace/content/Auth0/a4aa/dev/retailzero-native/src/lib/agent/engine.ts`

**Task**: Insert anchors around the `fetchStravaActivities` function.

**Location**: Line 79 (function signature start). Line 99 (end of function).

**Exact text to insert**:

```typescript
// Before line 79 (the line with "async function fetchStravaActivities"):
// SHOWCASE_START: token_vault_fetch

// After line 99 (the closing "}" of fetchStravaActivities):
// SHOWCASE_END: token_vault_fetch
```

**What the implementer sees**:

```typescript
// SHOWCASE_START: token_vault_fetch
async function fetchStravaActivities(
  ctx: AgentContext
): Promise<StravaFetchResult> {
  if (!ctx.session) return { kind: "not_connected" };

  // Simulated flow: check if user linked Strava during this session.
  if (isMockStravaConnected(ctx.session.sub)) {
    const mock = getMockStravaActivities();
    return {
      kind: "ok",
      activities: mock.map((a) => ({
        name: a.name,
        distance: a.distance,
        type: a.type,
      })),
    };
  }

  // Not connected; render the inline Strava OAuth simulation card.
  return { kind: "tenant_unavailable", reason: "demo_simulation" };
}
// SHOWCASE_END: token_vault_fetch
```

**Acceptance criteria**:
- Anchors surround the entire function body.
- Anchor names are exact: `token_vault_fetch`.

---

### A4: Add CIBA Threshold Check Anchors

**File**: `/Users/mark.vong/Desktop/workspace/content/Auth0/a4aa/dev/retailzero-native/src/lib/agent/engine.ts`

**Task**: Insert anchors around the CIBA threshold check and initiation logic in `finalizeCheckout`.

**Location**: Line 370 (start of the `if (!isGuest && cart.totalCents >= HIGH_VALUE_THRESHOLD_CENTS)` block). Line 413 (end of the closing brace for the initiation fallback).

**Exact text to insert**:

```typescript
// Before line 371 (the line with "let cibaError"):
// SHOWCASE_START: ciba_threshold_check

// After line 412 (the closing "}" after the "CIBA could not reach Auth0" comment):
// SHOWCASE_END: ciba_threshold_check
```

**What the implementer sees**:

```typescript
  // SHOWCASE_START: ciba_threshold_check
  let cibaError: string | null = null;
  if (!isGuest && cart.totalCents >= HIGH_VALUE_THRESHOLD_CENTS) {
    const dollars = (cart.totalCents / 100).toFixed(2);
    const bindingMessage = `Approve $${dollars} purchase from RetailZero`;

    let authReqId: string | null = null;
    try {
      authReqId = await initiateCIBA(sub, bindingMessage, "openid");
    } catch (err) {
      cibaError = err instanceof Error ? err.message : String(err);
      // ...
    }

    if (authReqId) {
      // ... handle success
    }

    // CIBA could not reach Auth0. Place the order eagerly...
    // ... fallback logic
  }
  // SHOWCASE_END: ciba_threshold_check
```

**Acceptance criteria**:
- Anchors surround the threshold check, CIBA initiation, success path, and fallback path.
- Anchor names are exact: `ciba_threshold_check`.

---

### A5: Add FGA Order Filtering Anchors

**File**: `/Users/mark.vong/Desktop/workspace/content/Auth0/a4aa/dev/retailzero-native/src/app/api/orders/me/route.ts`

**Task**: Insert anchors around the role-aware order filtering with FGA checks.

**Location**: Line 48 (before `const roleOverride = getRoleOverride();`). Line 74 (after the closing brace of the `if (roleOverride === "support_agent")` block).

**Exact text to insert**:

```typescript
// Before line 48:
    // SHOWCASE_START: fga_order_filtering

// After line 74 (the closing "}" after the "else" block):
    // SHOWCASE_END: fga_order_filtering
```

**What the implementer sees**:

```typescript
    // SHOWCASE_START: fga_order_filtering
    // Check for role override (demo support agent mode)
    const roleOverride = getRoleOverride();
    let accessibleOrders = [];

    if (roleOverride === "support_agent") {
      // Support agent mode: return orders for assigned customers
      // ... (implementation)
    } else {
      // Customer mode: return own orders (filtered by FGA)
      // ... (implementation)
    }
    // SHOWCASE_END: fga_order_filtering

    if (accessibleOrders.length === 0) {
      return NextResponse.json(
        { error: "no_orders_found" },
        { status: 403 }
      );
    }

    return NextResponse.json(
      { orders: accessibleOrders },
      { status: 200 }
    );
```

**Acceptance criteria**:
- Anchors surround the role override check, both the support agent and customer branches.
- Anchor names are exact: `fga_order_filtering`.

---

### A6: Verify Anchors Don't Break Runtime

**Task**: Type-check and smoke test.

**Steps**:
1. Run `./node_modules/.bin/tsc --noEmit` to ensure no TypeScript errors from adding comments.
2. Run `npm run dev` locally.
3. Navigate to the main chat page and verify it loads.
4. Make a test request to each endpoint that now has anchors (e.g., POST `/api/auth/passkey/verify`, GET `/api/orders/me`).
5. Confirm the responses are normal; comments don't affect behavior.

**Acceptance criteria**:
- TypeScript passes without errors.
- Dev server starts successfully.
- Endpoints return expected responses.
- No console errors related to comments.

---

## Phase B: Showcase Loader

Create the loader infrastructure that reads files by anchor at build time.

### B1: Create Snippet Metadata Array

**File to create**: `/Users/mark.vong/Desktop/workspace/content/Auth0/a4aa/dev/retailzero-native/src/lib/showcase/snippets.ts`

**What to create**:

```typescript
/**
 * Metadata for each code showcase snippet.
 * Used by the server component to load code and pass to the client carousel.
 */

export type SnippetMetadata = {
  slug: string;           // "passkey", "myaccount", "token_vault", "ciba", "fga"
  order: number;          // 0-4, display order
  filePath: string;       // relative to repo root
  startMarker: string;    // e.g., "SHOWCASE_START: passkey_verify_mint"
  endMarker: string;      // e.g., "SHOWCASE_END: passkey_verify_mint"
  narrativeTitle: string; // shown in the side panel
  narrativeBody: string;  // 2-paragraph markdown-style body
  secondaryFiles?: Array<{ path: string; description: string }>;
  demoGuideSectionLink?: string; // e.g., "Section 2 (Native Passkeys API)"
};

export const SHOWCASE_SNIPPETS: SnippetMetadata[] = [
  {
    slug: "passkey",
    order: 0,
    filePath: "src/app/api/auth/passkey/verify/route.ts",
    startMarker: "SHOWCASE_START: passkey_verify_mint",
    endMarker: "SHOWCASE_END: passkey_verify_mint",
    narrativeTitle: "Passkey Ceremony: From WebAuthn to Session",
    narrativeBody: `After the user completes the WebAuthn challenge in the browser, the application sends the assertion response to this endpoint. Auth0 validates the proof, verifies it against the credential bound to the user, and returns access and ID tokens. The route then decodes the id_token to extract the user's identity (subject, email, name) and creates a session cookie that gates all downstream requests.

The operational expense win is clear: the application never implements cryptographic validation. Auth0 handles the expensive part (asymmetric proof verification, credential lifecycle, device attestation parsing if needed). The application code stays focused on session management and commerce logic. Time-to-market accelerates because adding a new passkey policy is a tenant configuration change, not a code release.`,
    secondaryFiles: [
      {
        path: "src/lib/agent/client-webauthn.ts",
        description: "browser-side ceremony orchestration",
      },
      {
        path: "src/app/api/auth/passkey/challenge/route.ts",
        description: "challenge issuance",
      },
    ],
    demoGuideSectionLink: "Section 2: Native Passkeys API",
  },
  {
    slug: "myaccount",
    order: 1,
    filePath: "src/lib/auth0/my-account.ts",
    startMarker: "SHOWCASE_START: myaccount_enroll",
    endMarker: "SHOWCASE_END: myaccount_enroll",
    narrativeTitle: "My Account API: Factor Enrollment Start",
    narrativeBody: `The application calls startAuthMethodEnrollment to initiate enrollment of a new factor (TOTP, email, or phone). Auth0 returns an auth_session token and metadata (barcode URI for QR codes, demo OTP for testing). The client wraps the My Account API so that demo mode and real mode share the same interface. When DEMO_MODE is true, the client returns hard-coded fixtures instead of calling Auth0, letting the demo proceed offline.

This is the operational expense lever: customer support tickets about "I lost my second factor" or "How do I add email as a backup?" are handled entirely by Auth0's API. The application never owns factor lifecycle code, recovery flows, or factor state validation. Time-to-market accelerates because adding phone as an authenticator is a one-line change: call this endpoint with type: "phone". No new application route, no new database schema, no new business logic.`,
    secondaryFiles: [
      {
        path: "src/app/api/me/authentication-methods/enroll/start/route.ts",
        description: "HTTP handler",
      },
      {
        path: "src/app/api/me/authentication-methods/enroll/verify/route.ts",
        description: "confirmation handler",
      },
    ],
    demoGuideSectionLink: "Section 3: My Account API",
  },
  {
    slug: "token_vault",
    order: 2,
    filePath: "src/lib/agent/engine.ts",
    startMarker: "SHOWCASE_START: token_vault_fetch",
    endMarker: "SHOWCASE_END: token_vault_fetch",
    narrativeTitle: "Token Vault: Scoped Third-Party Token Retrieval",
    narrativeBody: `When the agent needs to call Strava on behalf of the user, it calls fetchStravaActivities. The code checks if the user has a mock-connected session (demo mode), then falls back to real token exchange (if configured). Auth0 Token Vault handles the exchange: it takes the user's bearer token (already held by the app), looks up the linked Strava connection, and returns a scoped access token for Strava's API. The agent never stores the Strava token; it gets a fresh one each time.

Operational expense: no OAuth token refresh logic in application code, no token storage in the database, no expiration tracking, no revocation ceremonies. Auth0 owns the token lifecycle. Time-to-market: adding a new third-party source (e.g., Apple Health) is one new connection in Auth0's UI, then one new call to the exchange endpoint. No schema migration, no security audit of token storage, no legal review of new data flows beyond what Auth0 handles for us.`,
    secondaryFiles: [
      {
        path: "src/lib/auth0/token-exchange.ts",
        description: "RFC 8693 exchange shape",
      },
      {
        path: "src/lib/store/mock-strava.ts",
        description: "demo mode fixtures",
      },
    ],
    demoGuideSectionLink: "Section 4: Token Vault - Strava integration",
  },
  {
    slug: "ciba",
    order: 3,
    filePath: "src/lib/agent/engine.ts",
    startMarker: "SHOWCASE_START: ciba_threshold_check",
    endMarker: "SHOWCASE_END: ciba_threshold_check",
    narrativeTitle: "CIBA: Out-of-Band Approval for High-Value Orders",
    narrativeBody: `When the cart exceeds $500, the application calls initiateCIBA with a binding message (e.g., "Approve $595 purchase from RetailZero"). Auth0 sends a push notification to the user's phone via Guardian. The application polls Auth0 for approval status. If approved, the order finalizes. If denied or expired, the checkout aborts. The agent never implements the approval logic; it just interprets the result.

Operational expense: fraud prevention and regulatory compliance (PSD2 SCA, PCI DSS) are handled by Auth0's CIBA service and Guardian integration. The application never manages approval workflows. Time-to-market: adding a new high-risk threshold or a new device-binding policy is a tenant configuration, not a code release. The same CIBA ceremony can be reused for high-value transfers, sensitive data export, or account deletion workflows without touching application code.`,
    secondaryFiles: [
      {
        path: "src/lib/auth0/ciba.ts",
        description: "initiateCIBA and pollCIBAApproval",
      },
      {
        path: "src/app/api/orders/ciba-poll/route.ts",
        description: "polling endpoint",
      },
    ],
    demoGuideSectionLink: "Section 5: Async Authorization via CIBA",
  },
  {
    slug: "fga",
    order: 4,
    filePath: "src/app/api/orders/me/route.ts",
    startMarker: "SHOWCASE_START: fga_order_filtering",
    endMarker: "SHOWCASE_END: fga_order_filtering",
    narrativeTitle: "FGA: Relationship-Based Order Access Policy",
    narrativeBody: `When the agent asks "show me my orders," the route validates the incoming token, extracts the user's ID, checks if they are in support agent mode (demo feature), and queries the order store. For each order, it calls checkOrderAccess(userId, orderId), which checks the FGA relation: can this user view this order? The relation graph defines the answer based on who owns the order and what roles are attached to the user. If FGA is not configured, the check returns true to allow demo mode.

Operational expense: authorization policy is stored in OpenFGA's relation graph, not in application code. Adding a new role (e.g., "financial_auditor") or a new sharing rule is a tuple write, not a code release. Shipping a new role does not require a code review or a regression test. Time-to-market: customer success teams can define new access policies for support scenarios in hours, not sprints. The application code stays unchanged.`,
    secondaryFiles: [
      {
        path: "src/lib/fga-client.ts",
        description: "checkOrderAccess and demo mode shim",
      },
      {
        path: "src/lib/store/session-roles.ts",
        description: "role override storage",
      },
    ],
    demoGuideSectionLink: "Section 6: Fine-Grained Authorization (FGA)",
  },
];
```

**Contract**: Export `SHOWCASE_SNIPPETS: SnippetMetadata[]` array with exactly 5 entries, in order 0-4. Each has all required fields.

**Acceptance criteria**:
- Array has exactly 5 entries.
- Each entry has a unique `slug` and `order`.
- All required fields are present and typed correctly.
- Anchor markers match the comments added in Phase A.

---

### B2: Create Anchor-Based File Loader

**File to create**: `/Users/mark.vong/Desktop/workspace/content/Auth0/a4aa/dev/retailzero-native/src/lib/showcase/loader.ts`

**What to create**:

```typescript
import { readFile } from "node:fs/promises";
import { join } from "node:path";

/**
 * Load a code snippet from a source file by scanning for anchor comments.
 *
 * Anchors are expected to be on their own lines:
 *   // SHOWCASE_START: <slug>
 *   ... code ...
 *   // SHOWCASE_END: <slug>
 *
 * Returns the code between anchors (exclusive of the anchor lines themselves).
 * Trims leading/trailing whitespace.
 */
export async function loadSnippetByAnchor(args: {
  filePath: string;       // relative to repo root, e.g., "src/lib/auth0/ciba.ts"
  startMarker: string;    // e.g., "SHOWCASE_START: passkey_verify_mint"
  endMarker: string;      // e.g., "SHOWCASE_END: passkey_verify_mint"
}): Promise<string> {
  const abs = join(process.cwd(), args.filePath);

  let source: string;
  try {
    source = await readFile(abs, "utf-8");
  } catch (err) {
    throw new Error(
      `Failed to read snippet file ${args.filePath}: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  const lines = source.split("\n");
  let startIdx = -1;
  let endIdx = -1;

  for (let i = 0; i < lines.length; i++) {
    if (lines[i].includes(args.startMarker)) startIdx = i;
    if (lines[i].includes(args.endMarker)) endIdx = i;
  }

  if (startIdx === -1 || endIdx === -1) {
    throw new Error(
      `Could not find anchors in ${args.filePath}. Expected to find "${args.startMarker}" and "${args.endMarker}". ` +
      `Found start=${startIdx === -1 ? "not found" : "found"}, end=${endIdx === -1 ? "not found" : "found"}.`
    );
  }

  if (startIdx >= endIdx) {
    throw new Error(
      `Anchors in wrong order in ${args.filePath}: start at line ${startIdx + 1}, end at line ${endIdx + 1}`
    );
  }

  // Extract lines between anchors (exclusive of anchor lines).
  // Trim leading/trailing blank lines to clean up the output.
  const snippet = lines
    .slice(startIdx + 1, endIdx)
    .join("\n")
    .trim();

  if (!snippet) {
    throw new Error(
      `Snippet is empty after extracting anchors from ${args.filePath}`
    );
  }

  return snippet;
}

/**
 * Load and return metadata for a snippet, including the code content and language.
 */
export async function loadSnippet(args: {
  filePath: string;
  startMarker: string;
  endMarker: string;
}): Promise<{
  code: string;
  language: string; // detected from file extension, e.g., "typescript", "json"
  lineCount: number;
}> {
  const code = await loadSnippetByAnchor(args);
  const language = detectLanguage(args.filePath);
  const lineCount = code.split("\n").length;

  return { code, language, lineCount };
}

function detectLanguage(filePath: string): string {
  if (filePath.endsWith(".ts") || filePath.endsWith(".tsx")) return "typescript";
  if (filePath.endsWith(".js") || filePath.endsWith(".jsx")) return "javascript";
  if (filePath.endsWith(".json")) return "json";
  if (filePath.endsWith(".bash") || filePath.endsWith(".sh")) return "bash";
  return "plaintext";
}
```

**Contract**: Export `loadSnippetByAnchor` and `loadSnippet` functions that read from disk and return code strings.

**Acceptance criteria**:
- Loader throws clear errors if anchors are missing or in wrong order.
- Returns code (exclusive of anchor comment lines).
- Correctly detects language from file extension.

---

## Phase C: Syntax Highlighting

Integrate Shiki for build-time code highlighting.

### C1: Install Shiki

**Command to run**:

```bash
npm install --save-dev shiki@latest
```

(Or `./node_modules/.bin/npm install --save-dev shiki@latest` per project conventions.)

**What this does**: Adds Shiki (v1.x) to `devDependencies` in `package.json`.

**Acceptance criteria**:
- `package.json` has `"shiki": "^1.x"` in devDependencies.
- `npm run build` completes without errors.

---

### C2: Create Shiki Highlighter Wrapper

**File to create**: `/Users/mark.vong/Desktop/workspace/content/Auth0/a4aa/dev/retailzero-native/src/lib/showcase/highlight.ts`

**What to create**:

```typescript
import { codeToHtml } from "shiki";

/**
 * Highlight code using Shiki.
 * Runs at build time (server-side only).
 * Returns HTML string with syntax-highlighted markup.
 */
export async function highlightCode(args: {
  code: string;
  language: string;
  theme?: string; // default: "github-dark"
}): Promise<string> {
  const theme = args.theme ?? "github-dark";

  try {
    const html = await codeToHtml(args.code, {
      lang: args.language,
      theme: theme as any,
      transformers: [
        {
          // Add line numbers to the output by transforming the HTML.
          // Shiki's built-in line number support varies; we'll add a custom transformer.
          code(node) {
            // Count lines in the code block.
            const lines = args.code.split("\n").length;
            // Prepend line number container if needed. For now, rely on CSS/JS to add line numbers.
            return node;
          },
        },
      ],
    });

    return html;
  } catch (err) {
    throw new Error(
      `Failed to highlight code (language: ${args.language}): ${err instanceof Error ? err.message : String(err)}`
    );
  }
}

/**
 * Alternative: return a JSX-compatible object if using Shiki's tree and custom rendering.
 * For now, we just return HTML to keep it simple.
 */
export type HighlightedCode = {
  html: string;
  language: string;
  lineCount: number;
};
```

**Contract**: Export `highlightCode` function that returns HTML string.

**Acceptance criteria**:
- Function compiles and runs at build time without errors.
- Returns valid HTML (starts with `<pre>`, contains `<code>` with highlighted spans).
- Handles TypeScript and JavaScript correctly.

---

## Phase D: Route and Components

Create the `/showcase` route and the carousel UI.

### D1: Create Showcase Page Route

**File to create**: `/Users/mark.vong/Desktop/workspace/content/Auth0/a4aa/dev/retailzero-native/src/app/showcase/page.tsx`

**What to create**:

```typescript
import { SHOWCASE_SNIPPETS } from "@/lib/showcase/snippets";
import { loadSnippet } from "@/lib/showcase/loader";
import { highlightCode } from "@/lib/showcase/highlight";
import { Gallery } from "@/components/showcase/Gallery";

export const metadata = {
  title: "Code Tour - RetailZero",
  description: "Explore the code behind Auth0's pillars in RetailZero.",
};

type SnippetData = {
  slug: string;
  narrativeTitle: string;
  narrativeBody: string;
  secondaryFiles?: Array<{ path: string; description: string }>;
  demoGuideSectionLink?: string;
  code: string;
  highlightedHtml: string;
  language: string;
  lineCount: number;
};

export default async function ShowcasePage() {
  const snippets: SnippetData[] = [];

  for (const meta of SHOWCASE_SNIPPETS) {
    try {
      // Load the raw code
      const { code, language, lineCount } = await loadSnippet({
        filePath: meta.filePath,
        startMarker: meta.startMarker,
        endMarker: meta.endMarker,
      });

      // Highlight it
      const highlightedHtml = await highlightCode({
        code,
        language,
        theme: "github-dark",
      });

      snippets.push({
        slug: meta.slug,
        narrativeTitle: meta.narrativeTitle,
        narrativeBody: meta.narrativeBody,
        secondaryFiles: meta.secondaryFiles,
        demoGuideSectionLink: meta.demoGuideSectionLink,
        code,
        highlightedHtml,
        language,
        lineCount,
      });
    } catch (err) {
      console.error(`Failed to load snippet for ${meta.slug}:`, err);
      throw err; // Fail the build if any snippet can't be loaded
    }
  }

  return (
    <div className="h-screen w-screen bg-background">
      <Gallery snippets={snippets} />
    </div>
  );
}
```

**Contract**: Server component that loads all 5 snippets at request time and passes to Gallery client component.

**Acceptance criteria**:
- Route builds and renders without errors.
- All 5 snippets are loaded and highlighted.
- Gallery component receives correct data shape.

---

### D2: Create Gallery Client Component

**File to create**: `/Users/mark.vong/Desktop/workspace/content/Auth0/a4aa/dev/retailzero-native/src/components/showcase/Gallery.tsx`

**What to create** (skeleton; see full implementation below):

```typescript
"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { Slide } from "./Slide";
import { Button } from "@/components/ui/button";

type GalleryProps = {
  snippets: Array<{
    slug: string;
    narrativeTitle: string;
    narrativeBody: string;
    secondaryFiles?: Array<{ path: string; description: string }>;
    demoGuideSectionLink?: string;
    code: string;
    highlightedHtml: string;
    language: string;
    lineCount: number;
  }>;
};

export function Gallery({ snippets }: GalleryProps) {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [direction, setDirection] = useState<"left" | "right">("right");

  const goNext = useCallback(() => {
    if (index < snippets.length - 1 && !isTransitioning) {
      setDirection("right");
      setIsTransitioning(true);
      setIndex((i) => i + 1);
    }
  }, [index, isTransitioning, snippets.length]);

  const goPrev = useCallback(() => {
    if (index > 0 && !isTransitioning) {
      setDirection("left");
      setIsTransitioning(true);
      setIndex((i) => i - 1);
    }
  }, [index, isTransitioning]);

  const goToIndex = useCallback(
    (targetIdx: number) => {
      if (targetIdx !== index && !isTransitioning) {
        setDirection(targetIdx > index ? "right" : "left");
        setIsTransitioning(true);
        setIndex(targetIdx);
      }
    },
    [index, isTransitioning]
  );

  const handleClose = useCallback(() => {
    router.push("/");
  }, [router]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") goNext();
      if (e.key === "ArrowLeft") goPrev();
      if (e.key === "Escape") handleClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [goNext, goPrev, handleClose]);

  const current = snippets[index];
  if (!current) return null;

  return (
    <div className="flex h-screen flex-col bg-background text-foreground">
      {/* Header */}
      <div className="border-b border-border px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <h1 className="text-lg font-semibold">
            {current.narrativeTitle}
          </h1>
          <span className="text-sm text-muted-foreground">
            {index + 1} / {snippets.length}
          </span>
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={handleClose}
          aria-label="Close code tour"
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      {/* Carousel */}
      <div className="flex-1 overflow-hidden">
        <AnimatePresence mode="wait">
          <motion.div
            key={index}
            initial={{ x: direction === "right" ? 400 : -400, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: direction === "right" ? -400 : 400, opacity: 0 }}
            transition={{ duration: 0.4, ease: "easeInOut" }}
            onAnimationComplete={() => setIsTransitioning(false)}
            className="h-full"
          >
            <Slide data={current} />
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Footer: navigation */}
      <div className="border-t border-border px-6 py-4 flex items-center justify-between">
        <Button
          variant="outline"
          size="icon"
          onClick={goPrev}
          disabled={index === 0}
          aria-label="Previous snippet"
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>

        <div className="flex gap-1.5">
          {snippets.map((_, i) => (
            <button
              key={i}
              onClick={() => goToIndex(i)}
              aria-label={`Go to snippet ${i + 1}`}
              className={`h-2 rounded-full transition-all ${
                i === index
                  ? "w-6 bg-[color:var(--brand)]"
                  : "w-2 bg-border hover:bg-muted-foreground"
              }`}
            />
          ))}
        </div>

        <Button
          variant="outline"
          size="icon"
          onClick={goNext}
          disabled={index === snippets.length - 1}
          aria-label="Next snippet"
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
```

**Contract**: Client component that renders the carousel state machine, handles keyboard/button navigation, and displays the current slide.

**Acceptance criteria**:
- Prev/next buttons are disabled at boundaries.
- Dot pagination is interactive.
- Keyboard navigation works (left/right arrows, ESC).
- Slide transitions with framer-motion.

---

### D3: Create Slide Component

**File to create**: `/Users/mark.vong/Desktop/workspace/content/Auth0/a4aa/dev/retailzero-native/src/components/showcase/Slide.tsx`

**What to create**:

```typescript
import { CodePanel } from "./CodePanel";
import { NarrativePanel } from "./NarrativePanel";

type SlideProps = {
  data: {
    slug: string;
    narrativeTitle: string;
    narrativeBody: string;
    secondaryFiles?: Array<{ path: string; description: string }>;
    demoGuideSectionLink?: string;
    code: string;
    highlightedHtml: string;
    language: string;
    lineCount: number;
  };
};

export function Slide({ data }: SlideProps) {
  return (
    <div className="grid h-full grid-cols-2 gap-8 p-8 md:grid-cols-1 md:gap-4">
      <NarrativePanel
        title={data.narrativeTitle}
        body={data.narrativeBody}
        secondaryFiles={data.secondaryFiles}
        demoGuideSectionLink={data.demoGuideSectionLink}
      />
      <CodePanel
        code={data.code}
        highlightedHtml={data.highlightedHtml}
        language={data.language}
        lineCount={data.lineCount}
      />
    </div>
  );
}
```

**Contract**: Layout component that arranges narrative and code panels side-by-side (or stacked on mobile).

**Acceptance criteria**:
- Renders narrative and code panels.
- Grid layout responds to viewport width.

---

### D4: Create CodePanel Component

**File to create**: `/Users/mark.vong/Desktop/workspace/content/Auth0/a4aa/dev/retailzero-native/src/components/showcase/CodePanel.tsx`

**What to create**:

```typescript
export function CodePanel({
  code,
  highlightedHtml,
  language,
  lineCount,
}: {
  code: string;
  highlightedHtml: string;
  language: string;
  lineCount: number;
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="text-xs font-mono text-muted-foreground">
        {language.toUpperCase()} {lineCount} lines
      </div>
      <div className="flex-1 overflow-auto rounded-lg border border-border bg-card p-4">
        {/* Render pre-rendered Shiki HTML */}
        <div
          className="font-mono text-sm leading-relaxed"
          dangerouslySetInnerHTML={{ __html: highlightedHtml }}
        />
      </div>
    </div>
  );
}
```

**Contract**: Renders highlighted code with language label and line count. Outputs Shiki's HTML without further processing.

**Acceptance criteria**:
- Shows language and line count.
- Code is scrollable if it exceeds panel height.
- Syntax highlighting is visible and readable.

---

### D5: Create NarrativePanel Component

**File to create**: `/Users/mark.vong/Desktop/workspace/content/Auth0/a4aa/dev/retailzero-native/src/components/showcase/NarrativePanel.tsx`

**What to create**:

```typescript
export function NarrativePanel({
  title,
  body,
  secondaryFiles,
  demoGuideSectionLink,
}: {
  title: string;
  body: string;
  secondaryFiles?: Array<{ path: string; description: string }>;
  demoGuideSectionLink?: string;
}) {
  const paragraphs = body.split("\n\n");

  return (
    <div className="flex flex-col gap-6 overflow-y-auto pr-4">
      <div>
        <h2 className="text-2xl font-semibold leading-tight">{title}</h2>
      </div>

      <div className="space-y-4 text-sm leading-relaxed text-foreground/80">
        {paragraphs.map((p, i) => (
          <p key={i}>{p}</p>
        ))}
      </div>

      {secondaryFiles && secondaryFiles.length > 0 && (
        <div className="border-t border-border pt-4">
          <div className="text-xs font-semibold uppercase text-muted-foreground mb-2">
            See also
          </div>
          <ul className="space-y-1">
            {secondaryFiles.map((file, i) => (
              <li key={i} className="text-xs text-muted-foreground">
                <code className="font-mono">{file.path}</code>
                {file.description && (
                  <span className="ml-1 text-foreground/60">
                    - {file.description}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {demoGuideSectionLink && (
        <div className="border-t border-border pt-4">
          <div className="text-xs font-semibold uppercase text-muted-foreground mb-2">
            Related in demo guide
          </div>
          <div className="text-xs text-muted-foreground">
            {demoGuideSectionLink}
          </div>
        </div>
      )}
    </div>
  );
}
```

**Contract**: Renders narrative title, body (2 paragraphs), and optional secondary file links and demo guide reference.

**Acceptance criteria**:
- Title is prominent.
- Body text is readable with good line height.
- Secondary files are listed with descriptions.
- Panel is scrollable if content overflows.

---

## Phase E: Navigation and Entry Points

Add links to access the showcase from the main UI.

### E1: Add Code Tour Link to Top Bar

**File to modify**: `/Users/mark.vong/Desktop/workspace/content/Auth0/a4aa/dev/retailzero-native/src/components/layout/TopBar.tsx`

**What to modify**:

After the "My Profile" link and before the RoleToggle, add a new link:

```typescript
{session ? (
  <div className="flex items-center gap-4">
    <RoleToggle />
    <Link
      href="/showcase"
      className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-[color:var(--border)] bg-card px-3 py-1.5 text-[12px] font-medium text-foreground hover:bg-[color:var(--accent)] btn-press"
    >
      <Code className="size-3.5" />
      Code tour
    </Link>
    <Link
      href="/me"
      className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-[color:var(--border)] bg-card px-3 py-1.5 text-[12px] font-medium text-foreground hover:bg-[color:var(--accent)] btn-press"
    >
      <UserRound className="size-3.5" />
      My Profile
    </Link>
    {/* ... rest of the authenticated nav ... */}
  </div>
) : null}
```

Also import the `Code` icon from lucide-react at the top:

```typescript
import { Code, Fingerprint, LogOut, ... } from "lucide-react";
```

**Acceptance criteria**:
- "Code tour" link appears in the top bar when authenticated.
- Link navigates to `/showcase`.
- Icon and text are styled consistently with "My Profile" button.

---

### E2: Add Optional CTA Card to Home Page

**File to modify**: `/Users/mark.vong/Desktop/workspace/content/Auth0/a4aa/dev/retailzero-native/src/app/page.tsx`

**What to modify** (optional):

Add a CTA card below the main chat area (or in a sidebar section):

```typescript
<div className="space-y-4">
  {/* existing content */}
  
  {/* Optional: Code tour CTA */}
  <div className="rounded-lg border border-border bg-card-editorial p-6">
    <h3 className="text-base font-semibold mb-2">Explore the code</h3>
    <p className="text-sm text-foreground/70 mb-4">
      See how each Auth0 pillar is integrated with live code snippets.
    </p>
    <Link
      href="/showcase"
      className="inline-flex items-center gap-1.5 rounded-full border border-[color:var(--brand)] bg-[color:var(--brand)] px-4 py-2 text-[12px] font-medium text-white hover:bg-[color:var(--brand)]/90"
    >
      <Code className="size-3.5" />
      View code tour
    </Link>
  </div>
</div>
```

**Acceptance criteria**:
- Card is visually distinct (use brand colors, editorial styling).
- CTA button navigates to `/showcase`.
- Card is optional; home page works fine without it.

---

## Phase F: Type-Check and Smoke Test

### F1: Type-Check All TypeScript

**Command to run**:

```bash
./node_modules/.bin/tsc --noEmit
```

**What to verify**:
- No TypeScript errors.
- All imports resolve.
- Component props are correctly typed.

**Acceptance criteria**:
- `tsc` exits with code 0 (no errors).

---

### F2: Full Smoke Test Walkthrough

**Steps**:

1. **Start dev server**: `npm run dev`
2. **Sign in**: Navigate to home (`/`), use the inline auth gate to sign in with a passkey (demo mode).
3. **Navigate to `/showcase`**: Click the "Code tour" link in the top bar (if implemented) or manually navigate to `/showcase`.
4. **Verify slide 1 loads**: Passkeys pillar should display with narrative and code.
5. **Right arrow (or right key)**: Verify slide transitions to pillar 2 (My Account).
6. **Dot pagination**: Click the dot for pillar 4 (CIBA). Verify slide transitions.
7. **Left arrow (or left key)**: Verify slide transitions backward.
8. **ESC key**: Verify it returns to home.
9. **Mobile test** (resize browser): Panels should stack vertically. Narrative on top, code below. Code should be scrollable.
10. **Check browser console**: No errors or warnings related to missing anchors or loader failures.

**Acceptance criteria**:
- All 5 slides load without errors.
- Navigation (arrows, dots, ESC) works smoothly.
- Transitions are fluid (framer-motion animations).
- Mobile layout is readable and functional.
- Browser console is clean (no failed asset loads or runtime errors).

---

## Summary

| Phase | Tasks | Estimated Effort |
|-------|-------|-----------------|
| **A: Snippets** | A1-A6: Add anchors to 5 files, verify runtime | 1.5 hours |
| **B: Loader** | B1-B2: Metadata array + anchor-based loader | 2 hours |
| **C: Highlighting** | C1-C2: Install Shiki + wrapper | 1 hour |
| **D: Route + Components** | D1-D5: Server route + 4 client components | 8 hours |
| **E: Navigation** | E1-E2: Top bar + home page CTA | 1 hour |
| **F: Testing** | F1-F2: Type-check + smoke test | 1.5 hours |
| **Total** | | **15-16 hours** |

For a senior engineer, this work should be completable in 2-3 focused days, with most of the time spent on component design (Phase D). Phases A-C are straightforward setup work. Phase F is manual QA.

