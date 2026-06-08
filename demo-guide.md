# RetailZero Demo Guide

A walkthrough for demonstrating Auth0's identity surface inside an AI-agent-driven retail experience. Each section covers what the demo proves, the exact trigger to fire it, what the viewer sees, and the fallbacks that keep the story coherent when a tenant or env is unavailable.

The narrative thread is consistent across every pillar: ship identity-aware agent experiences without rebuilding auth plumbing for every new flow. The business return is two-fold. First, operational expense drops because the agent inherits user identity, consent, and policy from a single platform instead of stitching each ceremony into application code. Second, time-to-market accelerates because the same primitives serve consumer flows, agent flows, and back-office support flows without forking the implementation.

---

## Before you start

| Pillar | Real-tenant env vars | What unset means |
|---|---|---|
| Passkeys / Authentication | `AUTH0_DOMAIN`, `AUTH0_CLIENT_ID`, `AUTH0_CLIENT_SECRET` | Required. The login ceremony is the foundation for every other demo. |
| My Account API | Same as above plus an Auth0 access token issued to the My Account API audience | Profile page surfaces tenant connectivity warnings in the diagnostics panel. |
| Token Vault (Strava) | `AUTH0_MGMT_API_CLIENT_ID`, `AUTH0_MGMT_API_CLIENT_SECRET`, plus a Strava custom social connection on the tenant | Engine routes to the inline simulated OAuth ceremony. The chat does not advertise the fallback. |
| CIBA | `AUTH0_CIBA_CLIENT_ID`, `AUTH0_CIBA_CLIENT_SECRET`, plus Guardian configured for a real device | Engine renders the in-page iPhone push modal. The chat does not advertise the fallback. |
| FGA | `FGA_API_URL`, `FGA_STORE_ID`, `FGA_MODEL_ID` | Order filtering runs against an in-memory tuple store seeded for the demo. |

The CIBA threshold is `$500.00` (`HIGH_VALUE_THRESHOLD_CENTS = 50000`, `src/lib/agent/engine.ts:45`). Products in the catalog range from `$120` to `$195`, so adding three of any premium item or four of a mid-tier item will cross the line.

---

## 1. Authentication — assumed via passkeys

### What this proves
An AI agent can require verified identity at exactly the moment it matters, without redirecting the user out of the conversation. The auth ceremony is rendered inline as a chat attachment, the same surface the agent uses for product cards and checkout. From a business perspective, this removes the seam between "browsing" and "transacting" that traditionally drives conversion drop-off.

### Trigger
1. Open the demo as a guest. Browse the catalog. Add an item to cart.
2. Type **"checkout"** in the chat composer.

The agent classifies `checkout`, sees no session, and returns an `auth_gate` attachment with the reason "Confirming your identity to place this order."

### What the viewer sees
1. Inline auth gate appears as the next agent message. Two affordances: **Use a passkey** and **Email me a code**.
2. Passkey path: click the fingerprint button, the OS biometric prompt fires, the gate collapses to a "Verified · passkey" pill.
3. The chat fires a system pill in the transcript ("Verified user@example.com via passkey") so the audit trail is visible to the demo viewer.
4. The agent automatically resumes the original intent. The checkout flow continues into either order confirmation or CIBA, depending on cart total.

### Fallback
The OTP path always works. When passkey ceremonies fail or the device lacks a credential, the OTP code is rendered next to the email field as **"Your code · 123456"** so the demo never stalls waiting for an inbox.

### Files
- `src/components/auth/InlineAuthGate.tsx` — gate UI and ceremony orchestration
- `src/app/api/auth/passkey/{challenge,verify,register}/route.ts` — WebAuthn endpoints
- `src/app/api/auth/passwordless/{start,verify}/route.ts` — OTP fallback
- `src/lib/agent/engine.ts` — `requireAuth` helper and gate emission

---

## 2. Native Passkeys API

### What this proves
WebAuthn registration and assertion run on Auth0's native passkey API without any third-party SDK. For a product team, this means one less vendor relationship, one less library to keep current with platform-level changes (passkey ceremony semantics shift quickly), and a single source of truth for credential state across web, mobile, and back-office.

### Trigger
1. After signing in, click your avatar in the top bar and choose **My Profile** (or navigate directly to `/me`).
2. On the profile page, open the **Passkeys** section.
3. Click **Add a passkey**.

### What the viewer sees
1. The OS passkey picker appears. The demo viewer can enroll a Touch ID, Face ID, or hardware key.
2. On success, the new credential appears in the passkey list with its device name, creation date, and last-used timestamp. All values come from Auth0, not from local state.
3. Deletion runs through `DELETE /api/me/authentication-methods/{id}` which proxies to the Auth0 My Account API.
4. The diagnostics panel at the bottom of the profile page shows the live API response so the audience can see what Auth0 returned.

### Fallback
None required. If credential registration fails (browser cancellation, unsupported authenticator) the failure is surfaced in the same panel using the `translateMyAccountError` helper, so the audience sees a real error state rather than a silent no-op.

### Files
- `src/app/me/page.tsx` and `src/app/me/MyProfileClient.tsx` — profile UI
- `src/app/api/me/authentication-methods/passkey/start/route.ts` — registration challenge
- `src/app/api/me/authentication-methods/passkey/finish/route.ts` — registration completion
- `src/app/api/me/authentication-methods/[id]/route.ts` — credential delete

---

## 3. My Account API

### What this proves
End-users self-manage their factors, passkeys, and connected social accounts against Auth0 directly, with no application-side cache or schema. This is where the operational expense story is loudest. Customer support tickets about "I lost my second factor" are absorbed by the platform. Product engineering does not own the management UI's correctness.

### Trigger
Navigate to `/me` (or click the avatar dropdown in the top bar).

### What the viewer sees
1. The profile page renders four panels: **Profile**, **Authentication methods**, **Connected accounts**, **Diagnostics**.
2. **Authentication methods** lists every enrolled factor: passkeys, TOTP authenticators, email, phone. Each row supports delete.
3. **Connected accounts** lists linked social identities pulled from `GET /api/me/connected-accounts`. New connections can be initiated from this panel.
4. **Diagnostics** prints the raw response payloads so the audience sees the live tenant data.

### Talking points
- The same My Account API powers password reset, MFA enrollment, and account deletion in production.
- Branded with the application's design system but backed entirely by Auth0. A team can spin up an equivalent portal in a different product without re-implementing factor lifecycle logic.

### Files
- `src/app/me/MyProfileClient.tsx` — panel orchestration
- `src/app/api/me/authentication-methods/route.ts` — list factors
- `src/app/api/me/connected-accounts/route.ts` — list and start social link
- `src/app/api/me/connected-accounts/complete/route.ts` — callback completion

---

## 4. Token Vault — Strava integration

### What this proves
The agent can act on the user's behalf against a third-party API (Strava) using a token issued by Auth0 Token Vault. The user grants consent once. The agent retrieves a scoped, rotatable token whenever it needs to call out, without ever holding a long-lived refresh token in application memory. This is the "agentic" win: a third-party data source becomes reachable to the agent through the same identity primitive that gates checkout, with no bespoke OAuth implementation.

### Trigger
After signing in, type any recommendation prompt:
- **"Recommend a pair for me based on my recent runs"**
- **"Suggest a shoe based on my activities"**
- **"What pair should I get for my training"**
- **"Connect Strava and recommend a pair based on my activities"**

The literal phrase "connect to strava" alone does not trigger the flow. The classifier routes on `recommend`, `suggest`, `pick for me`, `based on my`, or `for my`.

### What the viewer sees
1. Engine calls `fetchStravaActivities()` which evaluates three layers in order: mock-connected check, RFC 8693 token exchange against Auth0, direct Token Vault retrieval.
2. If the user has not yet authorized Strava, the chat renders a `strava_connect` attachment with a Strava-branded **Authorize** button. The button opens a real OAuth consent popup against `https://www.strava.com/oauth/authorize`.
3. After authorization completes, the chat collapses the connect card to a "Strava connected" pill and automatically re-fires the recommendation turn.
4. The engine reads the activity feed (Saturday Long Run, Tempo Workout, Trail Loop, Recovery Shakeout in the seeded data), determines the dominant activity type, and returns a 3-product grid tailored to it. Trail-leaning activity returns trail shoes, high-mileage road activity returns race-ready trainers, and so on.

### Fallback
With Token Vault env vars unset, layer 1 still works for any user marked mock-connected. If the user is not connected, the chat renders the `strava_mock_connect` attachment, which is visually identical to the real Strava OAuth consent screen (browser chrome, scope list, Authorize/Cancel). The viewer cannot tell the difference. On Authorize, the chat resumes the same recommendation flow against a deterministic seeded activity feed.

### Files
- `src/lib/agent/engine.ts` — `fetchStravaActivities` (lines 76 onward) and the `recommend_product` handler
- `src/lib/store/mock-strava.ts` — seeded activities and connection state
- `src/components/agent/StravaConnectCard.tsx` — real OAuth popup
- `src/components/agent/StravaMockConnectCard.tsx` — inline simulated OAuth ceremony
- `src/app/api/demo/mock-strava-connect/route.ts` — mock connection flip

---

## 5. Async Authorization via CIBA

### What this proves
Out-of-band approval for high-risk actions, decoupled from the device the action originates on. CIBA (Client-Initiated Backchannel Authentication) is the formal pattern for "I am asking on this channel, please confirm on your trusted device." The agent kicks off the authorization, the user's phone receives a Guardian push, the agent waits, the action either commits or aborts based on the response. Business value: high-ticket fraud prevention, regulator-friendly transaction approval, and zero new application logic to maintain a separate approval lane.

### Trigger
1. Sign in.
2. Add three pairs of the **Volt SuperLift Trainer** ($195 each) to your cart, or any combination that exceeds **$500**.
3. Type **"checkout"**.

### What the viewer sees
1. The agent classifies checkout, sees the cart is over the threshold, and calls `initiateCIBA`.
2. The chat renders a `ciba_pending` attachment that says "Confirm this purchase. Check your phone for a Guardian notification..."
3. The user looks at their phone, taps Approve in the Guardian app.
4. The chat poll detects approval, the pending card collapses to "Approved at HH:MM", an `order_confirmation` card slides in with the line items and the order total.

### Fallback
With CIBA env vars unset, the engine places the order eagerly server-side and renders `ciba_mock`. The chat-side card is identical to the real `ciba_pending` card ("Confirm this purchase... Check your phone..."). Outside the chat, an iPhone modal portals into a dimmed full-screen overlay, complete with status bar, Dynamic Island, lock screen, and an Auth0 Guardian notification. The viewer taps Approve on the in-page phone, the modal collapses, and the chat surfaces the same order confirmation as the real path.

The mocked CIBA flow is intentionally indistinguishable from the real flow at the chat surface. The narrative copy and event-log entries are identical. The only path-aware code is the attachment kind, which is invisible to the viewer.

### Files
- `src/lib/agent/engine.ts` — `finalizeCheckout` (lines 393 onward), threshold constant
- `src/lib/auth0/ciba.ts` — `initiateCIBA` and `pollCIBAApproval`
- `src/components/agent/CIBAPendingCard.tsx` — real CIBA card with polling
- `src/components/agent/CIBAMockCard.tsx` — fallback card with portaled iPhone modal
- `src/app/api/orders/ciba-poll/route.ts` — poll endpoint
- `src/app/api/demo/mock-ciba-approve/route.ts` — mock approval endpoint

---

## 6. Guest checkout, then link with a passkey

### What this proves

The buyer can transact without an account, and the same identity primitives that gate high-value purchases also cleanly link the guest order back to a real account after the fact. This is the conversion lever: every page in the funnel that requires a sign-in is a measurable drop-off, and identity that fires *after* the sale is a sign-in the buyer is already motivated to complete. From a build-vs-buy lens, the auth ceremony, cart merge, and order claim all reuse the same Auth0 surface that powers the rest of the demo. There is no second authentication path to maintain just because the buyer started anonymous.

### Trigger

1. Open the demo as a guest. Browse the catalog.
2. Add any single pair under `$500` to the cart.
3. Type **"checkout"**.

The agent classifies the intent, sees no session, and confirms the cart is sub-threshold for CIBA, so it places the order under a stable guest principal stored in an `httpOnly` cookie (`rz_guest`). High-value carts (>= $500) still gate to auth before the order is placed because the CIBA approval ceremony requires a real principal on the device.

### What the viewer sees

1. The agent returns an `order_confirmation` card immediately. The order's `ownerId` is `guest_<id>`, visible in the activity log under the `guest.order.placed` event.
2. A second agent message follows with the `save_order_prompt` card. Copy reads "Want to save this order to your account? Sign in and I'll link it so you can track and reorder later."
3. The card offers the same two affordances the inline auth gate uses elsewhere: **Use a passkey** and **Email me a code**.
4. Completing either ceremony hits the same `/api/auth/*/verify` endpoint that mints a regular session. After token issuance, the route reassigns every order owned by the guest principal to the new sub and clears the guest cookie.
5. The chat surfaces a system pill: "Order linked to user@example.com via passkey."
6. Asking **"show me my orders"** afterwards now returns the order the buyer placed before signing in.

### Fallback

The save_order_prompt is optional. If the buyer keeps chatting before completing it, the prompt freezes alongside every other pending interactive card (auth_gate, ciba_pending, strava_connect). The order remains addressable via the original guest cookie until it is cleared or expires (30 days). Cleared cookies orphan the order; the demo treats this as acceptable because the application code never had to track the guest principal beyond the cookie itself.

### Files

- `src/lib/commerce/guest.ts` — guest cookie helpers
- `src/lib/agent/engine.ts` — `finalizeCheckout` accepts `{ isGuest }`, emits `save_order_prompt`
- `src/lib/store/orders.ts` — `reassignOrdersByOwner` re-keys the FGA-aware mirror
- `src/lib/commerce/store.ts` — `reassignCommerceOrders` re-keys the per-sub bucket
- `src/app/api/auth/passkey/verify/route.ts` and passwordless verify — claim hook returns `claimedOrderIds`
- `src/components/agent/Message.tsx` — renders `save_order_prompt` via `InlineAuthGate`
- `src/components/agent/ChatShell.tsx` — `handleClaimComplete` distinguishes claim auth from gate auth

---

## 7. Fine-Grained Authorization (FGA)

### What this proves
The agent's tool calls return different data for different roles, governed by relationship-based access policy in OpenFGA. The application code is identical across roles. The data set widens or narrows because the relation graph evaluates differently for each principal. This is the cleanest demonstration of policy-as-data: shipping a new role or a new sharing relationship is a tuple write, not a code release.

### Trigger
1. Sign in.
2. Note the role pill in the top bar. It defaults to **Customer** with a single-person icon.
3. Ask **"show me my orders"**. Customer-mode users see only their own orders, which for a fresh demo session is empty.
4. Click the role pill. It flips to **Support Agent** with a multi-person icon.
5. Ask **"show me my orders"** again.

### What the viewer sees
1. As Customer, the agent returns "I don't see any orders on your account yet."
2. After the role flip, the agent returns the seeded demo orders: `demo_order_1` and `demo_order_2` (owned by `demo_cust_1`), and `demo_order_3` (owned by `demo_cust_2`). All three are visible because the support agent is mapped to both customers.
3. The order list card renders with status badges (Placed, Fulfilling, Shipped) and totals.
4. The chat narration and the agent code path are identical between the two queries. Only the data filtering at `/api/orders/me` changed, driven by the FGA relation `can_view: owner or customer->support_agent`.

### Fallback
With FGA env vars unset, the order filtering runs against an in-memory tuple store seeded for the demo. The behavior is identical to a real FGA tenant for the seeded demo customers. Real FGA can be turned on without any application change.

### Files
- `src/components/layout/RoleToggle.tsx` — role pill UI
- `src/lib/store/session-roles.ts` — role storage
- `src/app/api/demo/toggle-role/route.ts` — toggle endpoint
- `src/app/api/orders/me/route.ts` — role-aware filtering and FGA check
- `src/lib/fga-client.ts` — FGA client and demo-mode shim
- `src/lib/store/support-agents.ts` — support agent assignment map
- `src/lib/store/orders.ts` — seeded orders for `demo_cust_1` and `demo_cust_2`

---

## Suggested demo flow

A 14-minute end-to-end run that exercises every pillar:

1. **(00:00) Guest checkout, then link.** Land as a guest. Browse the catalog. Add a single pair under $500. Type "checkout." Watch the order confirmation appear instantly without any sign-in, then complete the save_order_prompt with a passkey. Show the system pill confirming the order was linked. Pillar covered: Guest checkout, Authentication, Native Passkeys API.
2. **(02:30) My Account API.** Click the avatar, jump to `/me`. Add a second passkey. Show the diagnostics panel proving the My Account API is the source of truth. Pillar covered: My Account API.
3. **(05:00) Token Vault.** Back to the chat. Ask "Recommend a pair based on my activities." Walk through the Strava OAuth consent. Show the recommendation tailored to the activity feed. Pillar covered: Token Vault.
4. **(07:30) FGA.** Type "show me my orders." Confirm the linked guest order is visible. Click the role pill to Support Agent. Re-ask. Walk through the relation-based authorization that just widened the result set. Pillar covered: FGA.
5. **(10:30) CIBA.** Add three Volt SuperLift Trainers (or any combination over $500). Type "checkout". Walk through the iPhone push, approve on phone (or in-page if running fallback), confirm the order card. Pillar covered: Async Authorization via CIBA.
6. **(13:30) Wrap.** Open the right-rail activity log. Every ceremony emits a structured event with payload, including `guest.order.placed` and `account.claimed`. The audit trail is end-to-end without any application-side logging code.

Total time: 14 minutes. Every primitive comes from Auth0. Application code stayed focused on the retail experience.
