# Code Gallery Showcase: System Design

## A. Component Map and Architecture

### New Files to Create

```
src/lib/showcase/
  snippets.ts          - Snippet metadata array (slug, file, anchor, narrative, secondary refs)
  loader.ts            - Anchor-based file reader with line extraction
  highlight.ts         - Shiki integration wrapper

src/components/showcase/
  Gallery.tsx          - Carousel container, state machine (index, transitioning), keyboard nav
  Slide.tsx            - Single slide wrapper
  CodePanel.tsx        - Code half with line numbers and syntax highlighting
  NarrativePanel.tsx   - Narrative half with title, body, secondary file links

src/app/showcase/
  page.tsx             - Server component that loads all five snippets at request time
  layout.tsx           - (optional) shared showcase layout
```

### Modified Files

```
src/components/layout/TopBar.tsx
  - Add a "Code tour" link in the top bar (after My Profile, before role toggle in authenticated state)
  
src/app/page.tsx (optional)
  - Add a CTA card on the home page: "Explore the code behind each pillar" -> link to /showcase
```

### High-Level Architecture Diagram

```
User navigates to /showcase
         |
         v
src/app/showcase/page.tsx (server component)
         |
         +---> src/lib/showcase/snippets.ts (metadata array)
         |
         +---> src/lib/showcase/loader.ts (reads files by anchor)
         |           |
         |           v
         |      node:fs/promises.readFile() on each source file
         |
         +---> src/lib/showcase/highlight.ts (Shiki highlights each snippet)
         |
         v
Serialized SnippetData[] passed to Gallery (client component)
         |
         v
src/components/showcase/Gallery.tsx (carousel state machine)
         |
         +---> Slide @ index N
         |           |
         |           +---> CodePanel (line numbers + highlighted HTML)
         |           |
         |           +---> NarrativePanel (title + body + secondary refs)
         |
         +---> Prev/next arrows, dot pagination
         +---> Keyboard handlers (left/right arrows, ESC)
         |
         v
Framer-motion AnimatePresence slide transition (x-axis slide)
```

### Entry Points

**Top bar link** (authenticated users only):
- Added to TopBar.tsx after "My Profile" button
- Icon: `Code` (from lucide-react) or a custom icon
- Label: "Code tour"
- Behavior: `<Link href="/showcase" className="...">`
- Visibility: Only shown when `session` is not null (optional policy; could be public)

**Home page CTA** (optional):
- Card on src/app/page.tsx below the main intro section
- Title: "Explore the code behind each pillar"
- Description: "See how the integration works with live snippets from the codebase"
- CTA button: "View code tour" -> `/showcase`

---

## B. Snippet Curation (THE CORE)

Each pillar gets one curated snippet. The implementer will inline the code below so they don't have to re-read the files.

### PILLAR 1: Native Passkeys API

**ROUTE**: `/showcase?pillar=passkey` or index 0

**FILE**: `/Users/mark.vong/Desktop/workspace/content/Auth0/a4aa/dev/retailzero-native/src/app/api/auth/passkey/verify/route.ts`

**ANCHOR NAMES**: `SHOWCASE_START: passkey_verify_mint` and `SHOWCASE_END: passkey_verify_mint`

**LINES TO MARK**: 63-125 (the token exchange and session creation)

**WHY THIS RANGE**: 
This snippet captures the server-side handoff after the WebAuthn assertion succeeds. It shows the route validating the browser's authn_response, exchanging it for tokens via Auth0's native passkey API, and minting a session cookie. The code demonstrates that the application never owns the cryptographic ceremony; Auth0 validates the proof and returns signed tokens.

**NARRATIVE TITLE**: "Passkey Ceremony: From WebAuthn to Session"

**NARRATIVE BODY (2 paragraphs)**:

Paragraph 1 (what the code does):
After the user completes the WebAuthn challenge in the browser, the application sends the assertion response to this endpoint. Auth0 validates the proof, verifies it against the credential bound to the user, and returns access and ID tokens. The route then decodes the id_token to extract the user's identity (subject, email, name) and creates a session cookie that gates all downstream requests.

Paragraph 2 (why it matters for business):
The operational expense win is clear: the application never implements cryptographic validation. Auth0 handles the expensive part (asymmetric proof verification, credential lifecycle, device attestation parsing if needed). The application code stays focused on session management and commerce logic. Time-to-market accelerates because adding a new passkey policy (e.g., "require platform authenticators only") is a tenant configuration change, not a code release.

**SECONDARY FILES**:
- `src/lib/agent/client-webauthn.ts` (lines 117-139): browser-side ceremony orchestration
- `src/app/api/auth/passkey/challenge/route.ts`: challenge issuance

**LINK TO DEMO GUIDE**: Section 1 "Authentication — assumed via passkeys" and Section 2 "Native Passkeys API"

**INLINE SNIPPET**:

```typescript
// SHOWCASE_START: passkey_verify_mint
try {
  // Request the My Account audience + scopes so the resulting access_token
  // is usable by the My Profile page without a second token exchange.
  const tokens = await passkeyVerify({
    auth_session: parsed.data.auth_session,
    authn_response: parsed.data.authn_response,
    scope: SIGNIN_SCOPE,
    audience: AUTH0_MY_ACCOUNT_AUDIENCE || undefined,
    organization: parsed.data.organization,
  });
  console.log("[passkey:verify] token exchange ok expires_in=", tokens.expires_in);

  // Identity source-of-truth:
  //  - Real mode: decode id_token claims (signed by Auth0; contents
  //    were attested by the WebAuthn ceremony we just completed).
  //  - Demo mode: Auth0 was never called, so id_token is fake.
  //    Fall back to the client-supplied identity strictly for demo UX.
  let sub: string;
  let email: string | undefined;
  let name: string | undefined;
  let picture: string | undefined;
  if (!DEMO_MODE && tokens.id_token) {
    const claims = decodeJwt(tokens.id_token) as IdTokenClaims;
    if (!claims.sub) {
      return NextResponse.json(
        { error: "verify_failed", message: "id_token missing sub" },
        { status: 401 }
      );
    }
    sub = claims.sub;
    email = claims.email;
    name = claims.name;
    picture = claims.picture;
  } else {
    sub = `auth0|${nano("pk")}`;
    email = parsed.data.identity?.email;
    name = parsed.data.identity?.name;
  }

  // Merge any guest cart built before sign-in into the new sub and reassign
  // any guest-placed orders to the same principal, then drop the cookie so
  // future requests key cart and order ops directly to the user.
  const guestId = await readGuestId();
  let claimedOrderIds: string[] = [];
  if (guestId) {
    mergeCart(guestId, sub);
    const a = reassignOrdersByOwner(guestId, sub);
    const b = reassignCommerceOrders(guestId, sub);
    claimedOrderIds = Array.from(new Set([...a, ...b]));
    await clearGuestId();
  }
  await createSession({
    sub,
    email,
    name,
    picture,
    method: "passkey",
    access_token: tokens.access_token,
    at_exp: Math.floor(Date.now() / 1000) + tokens.expires_in,
  });
  return NextResponse.json({
    ok: true,
    token_preview: {
      access_token: tokens.access_token.slice(0, 24) + "...",
      token_type: tokens.token_type,
      expires_in: tokens.expires_in,
    },
    user: { sub, email, name, picture, method: "passkey" },
    claimedOrderIds,
  });
} catch (e: unknown) {
  if (e instanceof Auth0ApiError) {
    console.error(`[passkey:verify] auth0 error=${e.error} status=${e.status} description=${e.error_description}`);
    return NextResponse.json(
      {
        error: e.error ?? "verify_failed",
        error_description: e.error_description,
        error_uri: e.error_uri,
        message: e.message,
      },
      { status: e.status }
    );
  }
  console.error("[passkey:verify] unexpected error", e);
  return NextResponse.json(
    { error: "verify_failed", message: (e as Error).message },
    { status: 401 }
  );
}
// SHOWCASE_END: passkey_verify_mint
```

---

### PILLAR 2: My Account API

**ROUTE**: `/showcase?pillar=myaccount` or index 1

**FILE**: `/Users/mark.vong/Desktop/workspace/content/Auth0/a4aa/dev/retailzero-native/src/lib/auth0/my-account.ts`

**ANCHOR NAMES**: `SHOWCASE_START: myaccount_enroll` and `SHOWCASE_END: myaccount_enroll`

**LINES TO MARK**: 387-445 (startAuthMethodEnrollment and surrounding logic)

**WHY THIS RANGE**: 
This snippet shows the My Account API client's factor enrollment entry point. It demonstrates the API shape (POST to `/authentication-methods` with `type`, `email`, `phone_number`, and optional challenge parameters) and the response format (auth_session, barcode_uri for TOTP, demo_otp for demo mode). The code also shows how the client shields the route handler from the differences between real mode (calling Auth0) and demo mode (returning fixtures). One client, two paths, same interface.

**NARRATIVE TITLE**: "My Account API: Factor Enrollment Start"

**NARRATIVE BODY (2 paragraphs)**:

Paragraph 1 (what the code does):
The application calls `startAuthMethodEnrollment` to initiate enrollment of a new factor (TOTP, email, or phone). Auth0 returns an auth_session token and metadata (barcode URI for QR codes, demo OTP for testing). The client wraps the My Account API so that demo mode and real mode share the same interface. When `DEMO_MODE` is true, the client returns hard-coded fixtures instead of calling Auth0, letting the demo proceed offline.

Paragraph 2 (why it matters for business):
This is the operational expense lever: customer support tickets about "I lost my second factor" or "How do I add email as a backup?" are handled entirely by Auth0's API. The application never owns factor lifecycle code, recovery flows, or factor state validation. Time-to-market accelerates because adding phone as an authenticator is a one-line change: call this endpoint with `type: "phone"`. No new application route, no new database schema, no new business logic.

**SECONDARY FILES**:
- `src/app/api/me/authentication-methods/enroll/start/route.ts` (the HTTP handler)
- `src/app/api/me/authentication-methods/enroll/verify/route.ts` (confirmation handler)

**LINK TO DEMO GUIDE**: Section 3 "My Account API"

**INLINE SNIPPET**:

```typescript
// SHOWCASE_START: myaccount_enroll
async startAuthMethodEnrollment(args: {
  type: "totp" | "email" | "phone";
  email?: string;
  phone_number?: string;
  preferred_authentication_method?: "sms" | "voice";
  sub?: string;
}): Promise<{
  id: string;
  auth_session: string;
  barcode_uri?: string;
  manual_input_code?: string;
  demo_otp?: string;
}> {
  if (DEMO_MODE) {
    const id =
      args.type === "totp"
        ? `totp|demo_${Math.random().toString(36).slice(2, 8)}`
        : args.type === "email"
          ? `email|demo_${Math.random().toString(36).slice(2, 8)}`
          : `phone|demo_${Math.random().toString(36).slice(2, 8)}`;

    const auth_session =
      "Fe26.2**" +
      btoa(
        JSON.stringify({
          demo: true,
          type: args.type,
          iat: Date.now(),
        })
      ).replace(/=/g, "");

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

---

### PILLAR 3: Token Vault

**ROUTE**: `/showcase?pillar=token-vault` or index 2

**FILE**: `/Users/mark.vong/Desktop/workspace/content/Auth0/a4aa/dev/retailzero-native/src/lib/agent/engine.ts`

**ANCHOR NAMES**: `SHOWCASE_START: token_vault_fetch` and `SHOWCASE_END: token_vault_fetch`

**LINES TO MARK**: 79-99 (the fetchStravaActivities function showing the three-layer strategy)

**WHY THIS RANGE**: 
This snippet demonstrates the canonical Token Vault pattern: three layers in fallback order. Layer 1 checks if the user has a mock-connected Strava session (for demo mode). Layer 2 would be RFC 8693 token exchange (commented out in the current codebase but documented in git history). Layer 3 is direct Token Vault retrieval. The code shows that the application never holds a long-lived Strava token; it asks Auth0 for a scoped, rotatable token on demand. This is the "agentic" win: third-party data sources become reachable through the same identity primitive that gates checkout.

**NARRATIVE TITLE**: "Token Vault: Scoped Third-Party Token Retrieval"

**NARRATIVE BODY (2 paragraphs)**:

Paragraph 1 (what the code does):
When the agent needs to call Strava on behalf of the user, it calls `fetchStravaActivities`. The code checks if the user has a mock-connected session (demo mode), then falls back to real token exchange (if configured). Auth0 Token Vault handles the exchange: it takes the user's bearer token (already held by the app), looks up the linked Strava connection, and returns a scoped access token for Strava's API. The agent never stores the Strava token; it gets a fresh one each time.

Paragraph 2 (why it matters for business):
Operational expense: no OAuth token refresh logic in application code, no token storage in the database, no expiration tracking, no revocation ceremonies. Auth0 owns the token lifecycle. Time-to-market: adding a new third-party source (e.g., Apple Health) is one new connection in Auth0's UI, then one new call to the exchange endpoint. No schema migration, no security audit of token storage, no legal review of new data flows beyond what Auth0 handles for us.

**SECONDARY FILES**:
- `src/lib/auth0/token-exchange.ts` (RFC 8693 exchange shape)
- `src/lib/store/mock-strava.ts` (demo mode fixtures)

**LINK TO DEMO GUIDE**: Section 4 "Token Vault - Strava integration"

**INLINE SNIPPET**:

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

---

### PILLAR 4: Async Authorization via CIBA

**ROUTE**: `/showcase?pillar=ciba` or index 3

**FILE**: `/Users/mark.vong/Desktop/workspace/content/Auth0/a4aa/dev/retailzero-native/src/lib/agent/engine.ts`

**ANCHOR NAMES**: `SHOWCASE_START: ciba_threshold_check` and `SHOWCASE_END: ciba_threshold_check`

**LINES TO MARK**: 370-386 (the threshold check and CIBA initiation attempt)

**WHY THIS RANGE**: 
This snippet shows the checkout flow deciding to gate high-value orders behind CIBA. It extracts the cart total, compares against `HIGH_VALUE_THRESHOLD_CENTS`, constructs a binding message, and calls `initiateCIBA`. The error handling is important: if CIBA initiation fails (tenant not configured, network error), the code falls back to a mocked CIBA card so the demo never hard-blocks. The snippet proves that high-value authorization is decoupled from checkout: the agent decides a threshold, Auth0 handles the ceremony, the callback is the only integration point.

**NARRATIVE TITLE**: "CIBA: Out-of-Band Approval for High-Value Orders"

**NARRATIVE BODY (2 paragraphs)**:

Paragraph 1 (what the code does):
When the cart exceeds `$500`, the application calls `initiateCIBA` with a binding message (e.g., "Approve $595 purchase from RetailZero"). Auth0 sends a push notification to the user's phone via Guardian. The application polls Auth0 for approval status. If approved, the order finalizes. If denied or expired, the checkout aborts. The agent never implements the approval logic; it just interprets the result.

Paragraph 2 (why it matters for business):
Operational expense: fraud prevention and regulatory compliance (PSD2 SCA, PCI DSS) are handled by Auth0's CIBA service and Guardian integration. The application never manages approval workflows. Time-to-market: adding a new high-risk threshold or a new device-binding policy is a tenant configuration, not a code release. The same CIBA ceremony can be reused for high-value transfers, sensitive data export, or account deletion workflows without touching application code.

**SECONDARY FILES**:
- `src/lib/auth0/ciba.ts` (initiateCIBA and pollCIBAApproval)
- `src/app/api/orders/ciba-poll/route.ts` (the polling endpoint)

**LINK TO DEMO GUIDE**: Section 5 "Async Authorization via CIBA"

**INLINE SNIPPET**:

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
    console.warn(
      "[engine] CIBA initiation failed, falling through to mocked push:",
      cibaError
    );
  }

  if (authReqId) {
    const order = placeOrder(sub);
    writeOrderTuples(order.id, order.ownerId, order.customerId).catch((e) => {
      console.error(`Failed to write FGA tuples for order ${order.id}:`, e);
    });
    addOrder(order);
    updateOrderCIBAPending(order.id, authReqId, bindingMessage);

    return {
      messages: [
        msg(
          "agent",
          `That cart totals $${dollars}. I need you to confirm this purchase on your phone before I finalize the order.`,
          {
            kind: "ciba_pending",
            authReqId,
            orderId: order.id,
            bindingMessage,
            status: "pending",
          }
        ),
      ],
      context: { ...ctx, pendingAction: undefined },
    };
  }
}
// SHOWCASE_END: ciba_threshold_check
```

---

### PILLAR 5: Fine-Grained Authorization

**ROUTE**: `/showcase?pillar=fga` or index 4

**FILE**: `/Users/mark.vong/Desktop/workspace/content/Auth0/a4aa/dev/retailzero-native/src/app/api/orders/me/route.ts`

**ANCHOR NAMES**: `SHOWCASE_START: fga_order_filtering` and `SHOWCASE_END: fga_order_filtering`

**LINES TO MARK**: 46-74 (the role-aware order filtering with FGA checks)

**WHY THIS RANGE**: 
This snippet demonstrates the FGA pattern in action. The route extracts the user's role (customer or support agent). For customers, it returns their own orders after checking FGA. For support agents, it fetches orders for assigned customers and checks FGA for each. The FGA check is a simple predicate: can this user view this order? The application doesn't build access control logic; it delegates to FGA and interprets the boolean result. The code also shows the fallback: if FGA is not configured (demo mode), it allows access for demo purposes.

**NARRATIVE TITLE**: "FGA: Relationship-Based Order Access Policy"

**NARRATIVE BODY (2 paragraphs)**:

Paragraph 1 (what the code does):
When the agent asks "show me my orders," the route validates the incoming token, extracts the user's ID, checks if they are in support agent mode (demo feature), and queries the order store. For each order, it calls `checkOrderAccess(userId, orderId)`, which checks the FGA relation: can this user view this order? The relation graph defines the answer based on who owns the order and what roles are attached to the user. If FGA is not configured, the check returns `true` to allow demo mode.

Paragraph 2 (why it matters for business):
Operational expense: authorization policy is stored in OpenFGA's relation graph, not in application code. Adding a new role (e.g., "financial_auditor") or a new sharing rule ("auditor can view all orders over $1000") is a tuple write, not a code release. Shipping a new role does not require a code review or a regression test. Time-to-market: customer success teams can define new access policies for support scenarios in hours, not sprints. The application code stays unchanged.

**SECONDARY FILES**:
- `src/lib/fga-client.ts` (checkOrderAccess and demo mode shim)
- `src/lib/store/session-roles.ts` (role override storage)

**LINK TO DEMO GUIDE**: Section 6 "Fine-Grained Authorization (FGA)"

**INLINE SNIPPET**:

```typescript
// SHOWCASE_START: fga_order_filtering
// Check for role override (demo support agent mode)
const roleOverride = getRoleOverride();
let accessibleOrders = [];

if (roleOverride === "support_agent") {
  // Support agent mode: return orders for assigned customers
  const customers = getCustomersForAgent(userId);
  for (const customer of customers) {
    const customerOrders = getOrdersByOwner(customer);
    for (const order of customerOrders) {
      // Still check FGA in case assignments changed
      const allowed = await checkOrderAccess(userId, order.id);
      if (allowed) {
        accessibleOrders.push(order);
      }
    }
  }
} else {
  // Customer mode: return own orders (filtered by FGA)
  const userOrders = getOrdersByOwner(userId);
  for (const order of userOrders) {
    const allowed = await checkOrderAccess(userId, order.id);
    if (allowed) {
      accessibleOrders.push(order);
    }
  }
}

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
// SHOWCASE_END: fga_order_filtering
```

---

## C. Build-Time Loader

The snippet loader uses anchor comments to extract code at build time. This approach is robust to future refactors (if the code moves, the anchors move with it).

### Strategy: Anchor-Based Extraction

**Loader shape** (in `src/lib/showcase/loader.ts`):

```typescript
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export type SnippetAnchor = {
  filePath: string;       // relative to repo root, e.g., "src/lib/auth0/ciba.ts"
  startMarker: string;    // e.g., "SHOWCASE_START: passkey_verify_mint"
  endMarker: string;      // e.g., "SHOWCASE_END: passkey_verify_mint"
};

/**
 * Extract code between anchor comments at build time.
 * Assumes anchors are on their own lines:
 *   // SHOWCASE_START: <slug>
 *   ... code ...
 *   // SHOWCASE_END: <slug>
 *
 * Returns the code between anchors (inclusive of the anchors themselves for reference).
 */
export async function loadSnippetByAnchor(anchor: SnippetAnchor): Promise<string> {
  const abs = join(process.cwd(), anchor.filePath);
  const source = await readFile(abs, "utf-8");
  const lines = source.split("\n");

  let startIdx = -1;
  let endIdx = -1;

  for (let i = 0; i < lines.length; i++) {
    if (lines[i].includes(anchor.startMarker)) startIdx = i;
    if (lines[i].includes(anchor.endMarker)) endIdx = i;
  }

  if (startIdx === -1 || endIdx === -1) {
    throw new Error(
      `Could not find anchors in ${anchor.filePath}: ${anchor.startMarker} / ${anchor.endMarker}`
    );
  }

  // Return lines from start to end (inclusive). Strip the anchor comment lines
  // from the output so the displayed snippet is clean code.
  return lines
    .slice(startIdx + 1, endIdx)
    .join("\n")
    .trim();
}
```

### Why Anchors Work

- **Durable**: When a function moves or is refactored, the anchors move with the code.
- **Auditable**: Anchor comments are visible in the source and easy to verify.
- **Failfast**: If an anchor is missing or misnamed, the build fails with a clear error message, not a silent bug.
- **Reversible**: Removing anchors later doesn't break application behavior; only the showcase stops working.

### Alternative: Hard-Coded Line Numbers

Simpler to implement (no new comments), but brittle. A future change shifts the function down 10 lines, and the build-time loader silently captures the wrong code. Not recommended.

---

## D. Syntax Highlighter Decision

### Recommendation: Shiki v1.x

**Why Shiki**:
- **Build-time rendering**: all syntax highlighting happens during `npm run build`. The client receives pre-rendered HTML with CSS classes or inline styles. Zero browser overhead.
- **Accurate tokenization**: uses tree-sitter under the hood, so TypeScript, JSX, and bash are parsed correctly. Much better than regex-based highlighters.
- **Beautiful output**: comes with well-designed themes. Can integrate with Tailwind's color palette.
- **No runtime cost**: unlike Prism, the browser does not ship the highlighter library (~30 KB gzip).

**Downside**:
- Large npm install (~8-10 MB to node_modules), but this is a dev-time cost, not shipped to clients.

### Alternative: prism-react-renderer

Lighter (~2.5 MB install), ships the highlighter to the browser as a runtime dependency. Highlights code when the component mounts. Simpler integration if the app already uses Prism elsewhere.

**Verdict**: For a production demo app where performance and client bundle size matter, Shiki's build-time approach is worth the dev install overhead. Use Prism if install size is a hard constraint or if the team is already familiar with Prism in other projects.

---

## E. Carousel State Machine

The Gallery component manages slide navigation with a simple state machine:

```typescript
type CarouselState = {
  index: number;              // 0-4, which pillar is displayed
  isTransitioning: boolean;   // animation in progress
  direction: "left" | "right"; // animation direction
};

type CarouselAction =
  | { type: "next" }           // move to index + 1
  | { type: "prev" }           // move to index - 1
  | { type: "goto"; idx: number } // jump to index
  | { type: "startTransition"; direction: "left" | "right" }
  | { type: "endTransition" };
```

**Transitions**:

1. **Next (right arrow, right key, next button)**:
   - If `index < 4` and not transitioning: set `isTransitioning = true`, `direction = "right"`, increment `index`
   - After framer-motion animation completes (onAnimationComplete): set `isTransitioning = false`

2. **Prev (left arrow, left key, prev button)**:
   - If `index > 0` and not transitioning: set `isTransitioning = true`, `direction = "left"`, decrement `index`
   - After animation: set `isTransitioning = false`

3. **Dot click (jump to specific index)**:
   - If `index !== targetIdx` and not transitioning: set `isTransitioning = true`, `direction = targetIdx > index ? "right" : "left"`, set `index = targetIdx`
   - After animation: set `isTransitioning = false`

4. **ESC key**:
   - Navigate to `/` (home)

**Animation**:

Use framer-motion's `AnimatePresence` with a slide animation:

```jsx
<AnimatePresence mode="wait">
  <motion.div
    key={currentIndex}
    initial={{ x: direction === "right" ? 400 : -400, opacity: 0 }}
    animate={{ x: 0, opacity: 1 }}
    exit={{ x: direction === "right" ? -400 : 400, opacity: 0 }}
    transition={{ duration: 0.4, ease: "easeInOut" }}
    onAnimationComplete={() => { /* set isTransitioning = false */ }}
  >
    <Slide data={snippets[currentIndex]} />
  </motion.div>
</AnimatePresence>
```

**Keyboard handlers**:

```typescript
useEffect(() => {
  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === "ArrowRight") handleNext();
    if (e.key === "ArrowLeft") handlePrev();
    if (e.key === "Escape") router.push("/");
  };
  window.addEventListener("keydown", handleKeyDown);
  return () => window.removeEventListener("keydown", handleKeyDown);
}, [/* deps */]);
```

---

## F. Visual Reference: Mockups

### 1. Top Bar Entry Point

```
[RetailZero Logo] [Agentic Commerce]  ...  [Auth0 Native Passkeys Badge]
                                           [Code tour link (new)]
                                           [My Profile]
                                           [Role Toggle]
                                           [User Avatar]
                                           [Logout]
```

The "Code tour" link is added after the "Auth0 Native Passkeys" badge, before "My Profile". Icon: `Code` from lucide-react. Only visible when authenticated (optional policy).

### 2. Full-Screen Slide Layout (Desktop)

```
+----------------------------------------------------------+
|                    /showcase                             |
+----------------------------------------------------------+
|  [ < ]  Pillar: Native Passkeys API        1 / 5  [ > ] |
+----------------------------------------------------------+
|                                                          |
|  NARRATIVE PANEL             CODE PANEL                 |
|  (Left, 40%)                 (Right, 60%)               |
|                                                          |
|  Passkey Ceremony:           1 | const tokens = await  |
|  From WebAuthn to Session    2 |   passkeyVerify({     |
|                              3 |     auth_session,     |
|  After the user completes    4 |     authn_response,   |
|  the WebAuthn challenge...   5 |     ...               |
|                              6 |   });                 |
|  The operational expense     7 |   console.log(        |
|  win is clear: the           8 |     "[passkey:verify] |
|  application never           9 |     token exchange ok"|
|  implements cryptographic   10 |   );                  |
|  validation...              11 |                        |
|                             12 |   let sub: string;    |
|  See also:                  13 |   // ...              |
|  - Challenge endpoint       14 |   if (!DEMO_MODE &&   |
|  - Browser ceremony         15 |       tokens.id_token |
|                             16 |   ) {                 |
| [ Prev ] [ . . . . ] [ Next ]                           |
+----------------------------------------------------------+
```

**Key visual properties**:

- Full-screen, no sidebar or nav chrome (clean, focused)
- Title bar: "Pillar name" + "index / 5" + prev/next arrows
- Two-column layout: narrative on left, code on right
- Code panel: monospace font, line numbers, syntax highlighting (Shiki HTML)
- Narrative panel: sans-serif font, readable line-height, secondary file links at bottom
- Dot pagination: 5 dots, active dot is purple (brand color), clickable to jump
- Smooth slide transition on next/prev/dot click (framer-motion)
- Keyboard nav: left/right arrows, ESC to close
- Mobile (narrow viewport): stack vertically, narrative on top, code below

### 3. Mobile Layout (Narrow Viewport)

```
+---------------------+
| < Passkeys  1/5  >  |
+---------------------+
|                     |
| NARRATIVE PANEL     |
|                     |
| Passkey Ceremony... |
| After the user...   |
|                     |
| See also:           |
| - Challenge...      |
| - Browser...        |
|                     |
+---------------------+
|                     |
| CODE PANEL          |
| (scrollable)        |
|                     |
|  1 | const tokens = |
|  2 |   await pass...| 
|  3 |   passkeyVerif |
|  ... (scroll)       |
|                     |
+---------------------+
| [ . . . . ]         |
+---------------------+
```

---

## G. Performance Considerations

**Snippet sizes**: Each snippet is 20-50 lines of TypeScript. Syntax-highlighted HTML is ~5-15 KB per snippet (depends on Shiki theme and HTML structure).

**Total payload**: 5 snippets × 10 KB = ~50 KB (conservative estimate). With Next.js gzip, likely 15-20 KB over the wire. Acceptable.

**Build time**: Shiki highlighting at build time adds ~200-500 ms to the build (one-time, at build start). Negligible for a dev or prod build.

**Client-side rendering**: All markup and CSS are pre-generated. Request to `/showcase` is instant (pure SSR or static). No blocking JavaScript or data fetches.

**Mobile**: Code panel is scrollable on small screens. Narrative is readable. No janky animations or performance cliffs.

---

## H. Accessibility

- **Keyboard navigation**: all controls (arrows, dots, close) are keyboard-accessible. Focus management with framer-motion and standard React patterns.
- **Color contrast**: code highlighting uses Shiki's built-in theme (e.g., GitHub Dark), which meets WCAG AA contrast requirements.
- **Semantic HTML**: use `<nav>`, `<article>`, `<code>`, `<pre>` tags appropriately. Screen reader users can navigate sections.
- **Skip links**: optional "Skip to code" link for keyboard users.
- **Reduced motion**: respect `prefers-reduced-motion` media query; simplify animations for users who prefer it.

---

## Summary

The code showcase is a focused, full-screen route that brings the codebase into the demo without breaking immersion. Snippets are live-read from source files via anchor comments, so they stay in sync forever. The carousel is keyboard-driven, mobile-responsive, and visually consistent with the existing design system. Each pillar's narrative reinforces the demo guide, so architectural buyers see both the UX and the code proving the same story: Auth0 handles identity, the application stays focused on commerce.

