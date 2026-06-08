# Auth0 AI Agents: RetailZero Implementation Architecture

**Date**: May 21, 2026  
**Project**: RetailZero Native (Next.js 15 + React 19)  
**Scope**: Integrating Auth0's four AI Agent pillars into existing chat agent demo  
**Target Users**: Tech leads executing the implementation; live demo viewers

---

## Table of Contents

1. Component Diagram
2. File-by-File Plan
3. Auth0 Tenant Setup Checklist
4. Environment Variables
5. Data Model Additions
6. UX Flow Walkthroughs
7. Reusing Existing Patterns
8. Order of Implementation
9. Open Questions & Risks

---

## 1. Component Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│ Browser (RetailZero Chat UI)                                    │
│ ┌──────────────────────────────────────────────────────────┐   │
│ │ ChatShell (React)                                        │   │
│ │  ├─ Message (renders attachments)                       │   │
│ │  │  ├─ ciba_pending (new: pending approval card)       │   │
│ │  │  ├─ strava_connect (new: OAuth inline)              │   │
│ │  │  └─ auth_gate (existing)                            │   │
│ │  └─ Composer (text input)                             │   │
│ └──────────────────────────────────────────────────────────┘   │
│                                    │ POST /api/agent/chat        │
└────────────────────────────────────┼────────────────────────────┘
                                     │
                    ┌────────────────┴────────────────┐
                    │ Next.js API Routes (Node.js)    │
                    │                                 │
     ┌──────────────┼──────────────────────────────┐  │
     │              │                              │  │
     │   ┌─────────┼────────────────┐   ┌────────┼──┼───────┐
     │   │ Agent   │ chat/route.ts  │   │ Orders │  │ CIBA  │
     │   │ Auth    │  - Calls       │   │ API    │  │ Poll  │
     │   │ Pilot   │    token       │   │        │  │ Mgr   │
     │   │         │    exchange    │   │        │  │       │
     │   │         │  - Calls FGA   │   │        │  │       │
     │   │         │    (check)     │   │        │  │       │
     │   └─────────┼────────────────┘   │        │  │       │
     │             │                    │        │  │       │
     └─────────────┼────────────────────┼────────┼──┼───────┘
                   │                    │        │  │
                   ├─ token-exchange    │        │  ├─ CIBA Init + Poll
                   ├─ fga-client        │        │  │ (RFC 8693 + Polling)
                   ├─ strava-client     │        │  │
                   ├─ session           │        │  │
                   └─ types             │        │  │
                                        │        │  │
          ┌─────────────────────────────┴────────┘  │
          │                                         │
          │ ┌──────────────────────────────────┐   │
          │ │ In-Memory Stores (demo)          │   │
          │ │  ├─ orders.ts (Order[])         │   │
          │ │  ├─ support-agents.ts           │   │
          │ │  │   (Map<customerId, agentId>)│   │
          │ │  └─ session-roles.ts (toggled) │   │
          │ └──────────────────────────────────┘   │
          │                                         │
          └─────────────────────────────────────────┘
                           │
      ┌────────────────────┼────────────────┬─────────────────┐
      │                    │                │                 │
      ▼                    ▼                ▼                 ▼
┌──────────────┐   ┌───────────────┐  ┌─────────────┐  ┌─────────────┐
│ Auth0        │   │ Auth0 FGA     │  │ Strava      │  │ Guardian    │
│ (/oauth/     │   │ (/check,      │  │ API         │  │ Push (CIBA) │
│  token,      │   │  /write)      │  │ (/athlete/  │  │             │
│  /bc-        │   │               │  │  activities)│  │             │
│  authorize)  │   │               │  │             │  │             │
└──────────────┘   └───────────────┘  └─────────────┘  └─────────────┘
```

**Flow Summary**:
- Browser sends user chat input → `/api/agent/chat` (POST)
- Agent route (Node.js) receives session from httpOnly cookie
- Agent performs token exchange: user token → agent-scoped token (RFC 8693)
- Agent calls FGA `.check()` before reading/modifying orders
- Agent calls Strava API (Vault auto-refreshes token if expired)
- For high-value orders (>= $500), agent initiates CIBA via `/oauth/bc-authorize`
- Agent polls `/oauth/token` with CIBA grant until user approves (Guardian push)
- Browser renders `ciba_pending` card with real-time approval status
- Upon approval, order finalizes using CIBA-exchanged token

---

## 2. File-by-File Plan

Organized by feature pillar. Group implementations accordingly so the implementer can tackle pillars sequentially.

### Foundational: Data Models & In-Memory Stores

#### `src/lib/store/orders.ts` (New)
**Purpose**: In-memory order store (demo only; production would use a database).

**Key Exports**:
- `createOrder(cartOwner: string, items: CartItem[], totalCents: number): Order`
- `getOrder(orderId: string): Order | undefined`
- `getOrdersByOwner(cartOwner: string): Order[]`
- `getAllOrders(): Order[]` (for support agent listing)

**Dependencies**: `@/lib/types.ts`

**Note**: Initialize with a few mock orders on startup so support agent demo has data to view.

---

#### `src/lib/store/support-agents.ts` (New)
**Purpose**: Demo support agent assignments (Map<customerId, supportAgentId>).

**Key Exports**:
- `assignSupportAgent(customerId: string, agentUserId: string): void`
- `getSupportAgent(customerId: string): string | undefined`
- `getCustomersForAgent(agentUserId: string): string[]`

**Dependencies**: None

**Note**: Pre-populate with a demo customer/agent pair so viewers can toggle into support role and see FGA in action.

---

#### `src/lib/store/session-roles.ts` (New)
**Purpose**: Session role override for demo (toggling between customer and support agent).

**Key Exports**:
- `setRoleOverride(role: "customer" | "support_agent" | null): void`
- `getRoleOverride(): "customer" | "support_agent" | null`

**Dependencies**: None

**Note**: Client-side state that the demo UI reads to simulate role switching without re-authentication. Simplifies live demo UX.

---

### Pillar 1: Authentication for AI Agents (Token Exchange)

#### `src/lib/auth0/token-exchange.ts` (New)
**Purpose**: RFC 8693 token exchange; agent calls this to swap user token for agent-scoped token.

**Key Exports**:
- `exchangeUserTokenForAgentToken(userToken: string, scope: string): Promise<{ access_token: string; expires_in: number }>`

**Dependencies**:
- `axios` (or built-in `fetch`)
- Uses `AUTH0_DOMAIN`, `AUTH0_AGENT_CLIENT_ID`, `AUTH0_AGENT_CLIENT_SECRET` env vars

**Implementation Notes**:
- Call Auth0's `/oauth/token` endpoint with `grant_type: "urn:ietf:params:oauth:grant-type:token-exchange"`
- Include `subject_token` (user token) and `resource` (agent API identifier)
- Return access token with `sub` claim intact (for backend API validation)
- Cache the result for the duration of `expires_in` to avoid hammering Auth0

**SDK Status**: Research doc says no dedicated SDK; use direct HTTP calls. However, check if `@auth0/ai-vercel` (announced May 2026) is available on npm and offers a cleaner helper. If so, use it; otherwise fall back to manual calls.

---

#### `src/lib/auth0/token-validation.ts` (New)
**Purpose**: Backend validates JWT exchanged tokens and extracts user identity.

**Key Exports**:
- `validateAgentToken(token: string): Promise<{ sub: string; scope: string[] }>`

**Dependencies**:
- `jose` (already in package.json)
- Auth0 JWKS endpoint (cached)

**Implementation Notes**:
- Verify JWT signature using JWKS from Auth0
- Extract `sub` claim (user's Auth0 ID)
- Parse `scope` claim into array
- Use cached JWKS to avoid network calls on every request

---

#### `src/app/api/orders/backend.ts` (New, Internal API)
**Purpose**: Internal endpoint that agent calls after exchanging token. Validates token and returns orders.

**Route**: `/api/orders/me` (GET)

**Key Exports**:
- Request handler: validates agent-exchanged token, calls FGA, returns user's orders

**Dependencies**:
- `@/lib/auth0/token-validation.ts`
- `@/lib/fga-client.ts`
- `@/lib/store/orders.ts`

**Implementation Notes**:
- Extract `Authorization: Bearer <token>` header
- Validate token and extract `sub`
- Call FGA `check()` for each order (or use `listObjects()` if available)
- Return only orders user can view
- Log all token validations for audit trail

---

### Pillar 2: Async Authorization via CIBA

#### `src/lib/auth0/ciba.ts` (New)
**Purpose**: CIBA polling loop; agent calls this when order total >= $500.

**Key Exports**:
- `initiateCIBA(userId: string, bindingMessage: string, scopes: string[]): Promise<string>` — returns `auth_req_id`
- `pollForCIBAApproval(authReqId: string, options?: { maxRetries?: number; initialBackoffMs?: number }): Promise<{ access_token: string; expires_in: number }>`

**Dependencies**:
- `axios` (or `fetch`)
- Uses `AUTH0_DOMAIN`, `AUTH0_M2M_CLIENT_ID`, `AUTH0_M2M_CLIENT_SECRET`

**Implementation Notes**:
- See research doc for polling logic (exponential backoff, error handling)
- Emit `ciba.polling` events to event log every 2–3 seconds (for demo transparency)
- Handle `authorization_pending`, `slow_down`, `expired_token`, `access_denied` states
- Timeout after 60 retries (~3 minutes for demo)

**SDK Status**: Same as token exchange; check `@auth0/ai-vercel` first. If not available, use manual HTTP + research code as template.

---

#### `src/app/api/orders/ciba-poll/route.ts` (New)
**Purpose**: Long-running endpoint that the browser polls to get CIBA status updates.

**Route**: `/api/orders/ciba-poll` (POST)

**Request Body**:
```json
{
  "auth_req_id": "eyJ...",
  "orderId": "order_abc",
  "userId": "user|123"
}
```

**Response** (200 OK on approval, 202 if still pending):
```json
{
  "status": "pending" | "approved" | "denied" | "expired",
  "access_token": "eyJ..." // Only if approved
}
```

**Dependencies**:
- `@/lib/auth0/ciba.ts`

**Implementation Notes**:
- Single poll; don't loop server-side (client polls repeatedly)
- Store pending CIBA requests in-memory Map keyed by `auth_req_id` to avoid re-polling Auth0 for the same request
- Return 202 Accepted if pending, 200 OK if approved, 400 if expired or denied
- This endpoint is called frequently by the browser; keep latency low

---

#### Update `src/lib/types.ts` (Extend)
Add new attachment kinds:
```typescript
export type CIBAPending = {
  kind: "ciba_pending";
  authReqId: string;
  orderId: string;
  bindingMessage: string;
  status: "pending" | "approved" | "denied" | "expired";
  approvedAt?: number; // Unix ms, if approved
};

export type StravaConnect = {
  kind: "strava_connect";
  status: "pending" | "connected" | "cancelled";
  userActivities?: Array<{
    name: string;
    distance: number;
    type: string;
  }>;
};

// Update the Attachment union:
export type Attachment = 
  | AuthGate 
  | ProductGrid 
  | CartCard 
  | OrderConfirmation
  | CIBAPending        // New
  | StravaConnect;     // New
```

---

### Pillar 3: Token Vault & Strava Integration

#### `src/lib/auth0/strava-token.ts` (New)
**Purpose**: Retrieve Strava access token from Auth0 Token Vault (or ID token if configured).

**Key Exports**:
- `getStravaToken(userId: string, mgmtAccessToken: string): Promise<string | null>` — fetch from Token Vault
- `isStravaConnected(userId: string, mgmtAccessToken: string): Promise<boolean>`

**Dependencies**:
- `axios`
- Uses `AUTH0_DOMAIN`, `AUTH0_MGMT_API_CLIENT_ID`, `AUTH0_MGMT_API_CLIENT_SECRET`

**Implementation Notes**:
- Call Auth0 Management API `/api/v2/users/{userId}` and inspect `identities` array
- Find the `strava` connection entry and extract `access_token`
- If Token Vault is enabled, Auth0 automatically refreshes expired tokens
- Return null if user hasn't connected Strava
- Handle 404 if user not found, cache failures briefly to avoid repeated misses

---

#### `src/lib/strava/client.ts` (New)
**Purpose**: Call Strava API to fetch athlete activities.

**Key Exports**:
- `getRecentActivities(stravaToken: string, limit?: number): Promise<StravaActivity[]>`
- Type: `StravaActivity = { id: number; name: string; distance: number; type: string; start_date: string }`

**Dependencies**:
- `axios`
- Uses Strava public API (no auth required beyond bearer token)

**Implementation Notes**:
- Call `GET https://www.strava.com/api/v3/athlete/activities?per_page=<limit>`
- Pass `Authorization: Bearer <stravaToken>`
- Parse response; extract activity name, distance (in meters), and type
- Handle 401 if token is invalid (user should re-connect)
- Cache results for 5 minutes to reduce Strava API calls during demo

---

#### `src/app/api/strava/connect/route.ts` (New)
**Purpose**: OAuth callback for Strava connection (or initiate if Auth0 Strava connection is not configured yet).

**Route**: `/api/strava/connect` (GET)

**Query Params**:
- `code`: OAuth code from Strava (if redirect back from Strava)
- `action`: "initiate" or "callback"

**Dependencies**:
- `@/lib/auth0/session.ts`
- `@/lib/auth0/strava-token.ts` (for verification)

**Implementation Notes**:
- If `action=initiate`: redirect browser to Strava OAuth URL (if not configured in Auth0)
- If `action=callback`: Strava redirects here with `code`; exchange for token and store (or confirm with Auth0)
- For this demo, assume Strava is already configured as a custom OAuth connection in Auth0
- Return simple success/error JSON

---

#### `src/app/api/agent/strava-activities/route.ts` (New, Internal)
**Purpose**: Agent calls this to get user's recent Strava activities (with token exchange).

**Route**: `/api/agent/strava-activities` (GET)

**Headers**:
- `Authorization: Bearer <agent-exchanged-token>`

**Response**:
```json
{
  "activities": [
    {
      "id": 123,
      "name": "Morning Run",
      "distance": 5000.5,
      "type": "Run",
      "start_date": "2026-05-21T06:30:00Z"
    }
  ]
}
```

**Dependencies**:
- `@/lib/auth0/token-validation.ts`
- `@/lib/auth0/strava-token.ts`
- `@/lib/strava/client.ts`

**Implementation Notes**:
- Validate agent token
- Fetch user's Auth0 ID from token (`sub`)
- Call `getStravaToken()` to retrieve from Vault
- If not connected, return 404 with message "Strava not connected"
- Fetch activities and return
- Handle 401 from Strava (token expired or revoked)

---

### Pillar 4: Fine-Grained Authorization (FGA)

#### `src/lib/fga-client.ts` (New)
**Purpose**: Singleton FGA client; all authorization checks go through this.

**Key Exports**:
- `checkOrderAccess(userId: string, orderId: string): Promise<boolean>`
- `writeOrderTuples(orderId: string, ownerId: string, customerId: string): Promise<void>`
- `listOrdersUserCanView(userId: string): Promise<string[]>` (returns order IDs)

**Dependencies**:
- `@openfga/sdk` (npm install)
- Uses `FGA_API_URL`, `FGA_STORE_ID`, `FGA_AUTH_MODEL_ID` env vars

**Implementation Notes**:
- Lazy-initialize FGA client on first call (singleton pattern)
- All `.check()` calls should be instrumented with latency logging
- Implement simple in-process caching (TTL 30s) for repeated checks (e.g., same user/order pair)
- Handle FGA errors gracefully (5xx → deny access, 4xx → log and deny)

---

#### `src/lib/fga-setup.ts` (New, Initialization)
**Purpose**: One-time script to seed FGA store with tuples for demo data.

**Key Exports**:
- `seedFGADemo(): Promise<void>` — called on app startup

**Dependencies**:
- `@/lib/fga-client.ts`
- `@/lib/store/orders.ts`
- `@/lib/store/support-agents.ts`

**Implementation Notes**:
- Called once from `/app/page.tsx` or a route handler (or in a background task)
- Create tuples for:
  - Each mock order: `order:<id>#owner@user:<ownerId>`
  - Support agent assignments: `customer:<id>#support_agent@user:<agentId>`
  - Customer-to-order relations: `order:<id>#customer@customer:<customerId>`
- Idempotent (OK to call multiple times; FGA deduplicates writes)
- Log success/failure for demo transparency

---

#### `src/app/api/orders/route.ts` (Update)
**Purpose**: Endpoint to list orders (apply FGA check).

**Route**: `/api/orders` (GET)

**Headers**:
- `Authorization: Bearer <agent-exchanged-token>` (from agent) OR session cookie (from browser)

**Response**:
```json
{
  "orders": [{ "id": "order_1", "totalCents": 8500, "status": "shipped" }]
}
```

**Dependencies**:
- `@/lib/fga-client.ts`
- `@/lib/auth0/token-validation.ts`
- `@/lib/store/orders.ts`

**Implementation Notes**:
- Extract user ID from token or session
- Apply role override if in support-agent mode
- Call FGA `listOrdersUserCanView()`
- Return only those orders
- Return 403 if user has no orders

---

#### Update `src/app/api/commerce/checkout/route.ts` (Extend)
**Purpose**: When order is confirmed, write FGA tuples.

**Dependencies**:
- `@/lib/fga-client.ts`
- `@/lib/store/orders.ts`

**Implementation Notes**:
- After order is created in `orders` store, call `writeOrderTuples()`
- User owns the order; customer is derived from order metadata
- Ensures FGA model is synchronized with data
- On demo startup, call `seedFGADemo()` to pre-populate tuples

---

### Agent Engine Updates

#### Update `src/lib/agent/engine.ts` (Extend)
**Purpose**: Agent decision logic; integrate new CIBA and Strava flows.

**Key Changes**:
- Detect intent "recommend_shoe": trigger Strava connection flow
- Detect intent "checkout" with cart >= $500: return `ciba_pending` attachment instead of inline approval
- For order lookups: validate agent token, call FGA before returning
- Emit new event types to event log: `ciba.initiated`, `ciba.approved`, `strava.connected`, etc.

**Dependencies**:
- `@/lib/types.ts` (new attachment kinds)
- `@/lib/auth0/token-exchange.ts`
- `@/lib/auth0/ciba.ts`
- `@/lib/fga-client.ts`
- `@/lib/strava/client.ts`

**Implementation Notes**:
- Logic should remain session-agnostic; all heavy lifting goes to new modules
- When user says "what shoe do I need", agent asks for Strava connect first (inline attachment)
- When checkout >= $500, emit `ciba_pending` with `authReqId`
- When asked "what's my order status", call `/api/orders/me` with agent-exchanged token

---

### Frontend Components

#### `src/components/agent/CIBAPendingCard.tsx` (New)
**Purpose**: Render the `ciba_pending` attachment (pending → approved pill).

**Props**:
```typescript
{
  authReqId: string;
  orderId: string;
  bindingMessage: string;
  status: "pending" | "approved" | "denied" | "expired";
  approvedAt?: number;
}
```

**Behavior**:
- **Pending state**: Show a card with binding message, animated spinner, "Awaiting your approval on your phone..."
- Client polls `/api/orders/ciba-poll` every 2 seconds
- **Approved state**: Card collapses to a green pill "Approved at HH:MM"
- **Denied state**: Red pill "You denied the request"
- **Expired state**: Orange pill "Request expired; ask agent to retry"
- Once resolved/denied/expired, buttons are disabled (read-only)

**Dependencies**:
- `framer-motion` (animations, already in package.json)
- React hooks for polling

---

#### `src/components/agent/StravaConnectCard.tsx` (New)
**Purpose**: Render the `strava_connect` attachment (inline OAuth).

**Props**:
```typescript
{
  status: "pending" | "connected" | "cancelled";
  userActivities?: StravaActivity[];
}
```

**Behavior**:
- **Pending state**: Show button "Connect Strava" → opens pop-up to `/api/strava/connect?action=initiate`
- Pop-up redirects to Strava; user grants permissions; Strava redirects to callback
- Callback closes pop-up and notifies parent via `postMessage`
- Parent updates attachment to `connected` and fetches activities
- **Connected state**: Display last activity (name, distance, type) with a shoe recommendation from agent

**Dependencies**:
- Browser `window.open()` for OAuth pop-up
- `postMessage` for cross-origin communication

---

#### Update `src/components/agent/Message.tsx` (Extend)
**Purpose**: Render new attachment kinds in the message.

**Changes**:
```typescript
{message.attachment?.kind === "ciba_pending" && (
  <div className="max-w-xl">
    <CIBAPendingCard {...message.attachment} />
  </div>
)}

{message.attachment?.kind === "strava_connect" && (
  <div className="max-w-xl">
    <StravaConnectCard {...message.attachment} />
  </div>
)}
```

---

#### Update `src/components/agent/ChatShell.tsx` (Extend)
**Purpose**: Add demo support agent role toggle (UX only).

**Changes**:
- Add a button in top-right corner: "Demo: Switch to Support Agent" / "Switch to Customer"
- Call `/api/demo/toggle-role` endpoint
- Upon toggle, re-fetch session and update event log
- Support agents can now see FGA in action (different order visibility)

---

#### `src/app/api/demo/toggle-role/route.ts` (New)
**Purpose**: Demo-only endpoint to simulate role switching (no re-auth needed).

**Route**: `/api/demo/toggle-role` (POST)

**Response**:
```json
{
  "role": "customer" | "support_agent",
  "message": "Switched to support agent role"
}
```

**Dependencies**:
- `@/lib/store/session-roles.ts`

**Implementation Notes**:
- Toggle role in session-roles store
- Return current role
- Browser updates UI (role pill in top bar)
- All subsequent `/api/orders` calls use new role for FGA checks

---

## 3. Auth0 Tenant Setup Checklist

**Prerequisite**: Viewer has access to Auth0 Dashboard as org admin.

### 3.1 Machine-to-Machine (M2M) Application for Agent

1. **Create M2M App** (if not already exist):
   - Dashboard → Applications → Create Application
   - Type: Machine-to-Machine
   - Name: "RetailZero Agent" (or similar)
   - Click Create
   
2. **Enable Grant Types**:
   - Go to app settings
   - Advanced → Grant Types → Enable:
     - ✅ Authorization Code
     - ✅ Client Credentials (for token exchange)
     - ✅ CIBA (Client-Initiated Backchannel Authentication)
   - Save

3. **Authorized Scopes** (in same app):
   - Click "API Scopes"
   - Add scopes: `order:read`, `order:write`, `transaction:approve`
   - (These are custom scopes defined in a Resource Server; create if needed)
   
4. **Outputs** (store in `.env.local`):
   - Client ID
   - Client Secret

---

### 3.2 Custom OAuth 2.0 Connection for Strava

1. **Create Custom OAuth Connection**:
   - Dashboard → Authentication → Social
   - Create Custom Connection
   - Name: "strava"
   - Type: OAuth 2.0 Generic
   
2. **Configure OAuth URLs**:
   - Authorization URL: `https://www.strava.com/oauth/authorize`
   - Token URL: `https://www.strava.com/oauth/token`
   - Scopes: `activity:read activity:read_all profile:read_all offline_access`
   - Client ID: (from Strava developer portal)
   - Client Secret: (from Strava developer portal)
   - Callback URL: `https://<your-tenant>.us.auth0.com/login/callback` (Auth0 will auto-populate)

3. **Map to Application**:
   - Go to your app settings
   - Connections tab
   - Enable "strava" toggle

4. **Enable Token Vault** (if available):
   - In the connection settings, look for "Token Vault" or "Store Token" option
   - Enable to persist Strava tokens

5. **Outputs**:
   - Strava Client ID and Secret (from Strava dev portal, not Auth0)

---

### 3.3 Guardian Push Setup (for CIBA)

1. **Enable Guardian**:
   - Dashboard → Settings → Multifactor Authentication
   - Enable Guardian
   
2. **Configure Push**:
   - Guardian → Push Notification Settings
   - Choose provider (SNS recommended; requires AWS account setup or use Auth0's SMS/Email)
   - For demo: Email is acceptable (slower, ~30s latency)

3. **Link Guardian to M2M App**:
   - CIBA requests will automatically send push to user's enrolled device
   - No explicit config needed (uses user's phone enrollment from login flow)

---

### 3.4 Fine-Grained Authorization (FGA) Store

1. **Create FGA Store**:
   - Dashboard → Fine-Grained Authorization (or Product → FGA)
   - Click "Create Store"
   - Name: "RetailZero"
   - Region: US (or appropriate)
   - Create

2. **Define Authorization Model** (DSL):
   - In store editor, paste:
   ```
   model
     schema 1.1

   type user

   type customer
     relations
       define support_agent: [user]

   type order
     relations
       define owner: [user]
       define customer: [customer]
       define can_view: owner or customer->support_agent
   ```
   - Save/Deploy

3. **Note Model ID**:
   - After deploy, the model is assigned an `authorizationModelId`
   - Save this to `.env.local`

4. **Seed Demo Tuples** (optional; done programmatically at startup):
   - Via FGA dashboard, manually create a few tuples for testing:
     ```
     order:demo_123#owner@user:demo_customer
     customer:demo_cust_1#support_agent@user:demo_support_1
     order:demo_123#customer@customer:demo_cust_1
     ```

---

### 3.5 Management API Credentials

1. **Create Dedicated M2M App** (for Management API calls):
   - Dashboard → Applications → Create Application
   - Type: Machine-to-Machine
   - Name: "RetailZero Management"
   
2. **Authorize Management API**:
   - In app, go to "API Scopes"
   - Select "Auth0 Management API"
   - Grant scopes:
     - `read:users`
     - `read:users_app_metadata`
   
3. **Outputs**:
   - Client ID
   - Client Secret

---

### 3.6 Resource Server (if not exists)

1. **Create Resource Server** (for custom scopes):
   - Dashboard → Applications → APIs
   - Create API
   - Name: "RetailZero Backend"
   - Identifier: `https://retailzero-backend.example.com` (or similar)
   
2. **Define Scopes**:
   - Add scopes: `order:read`, `order:write`, `transaction:approve`
   
3. **Outputs**:
   - Resource Identifier (use as `resource` in token exchange)

---

## 4. Environment Variables

Add to `.env.local` (do NOT commit; use `.env.example` for documentation).

### Auth0 Tenant

```bash
# Core Auth0 credentials
AUTH0_DOMAIN=your-tenant.us.auth0.com
AUTH0_CLIENT_ID=your_app_client_id
AUTH0_CLIENT_SECRET=your_app_client_secret

# M2M Agent credentials (token exchange, CIBA)
AUTH0_AGENT_CLIENT_ID=your_m2m_agent_client_id
AUTH0_AGENT_CLIENT_SECRET=your_m2m_agent_client_secret

# M2M Management API credentials (token vault, user lookups)
AUTH0_MGMT_API_CLIENT_ID=your_m2m_mgmt_client_id
AUTH0_MGMT_API_CLIENT_SECRET=your_m2m_mgmt_client_secret

# Resource identifier (for token exchange)
AUTH0_RESOURCE=https://retailzero-backend.example.com

# Session encryption (already exists, ensure present)
SESSION_SECRET=your-long-random-secret-min-32-chars
```

### Strava Integration

```bash
# Strava custom OAuth connection (from Strava dev portal)
STRAVA_CLIENT_ID=your_strava_client_id
STRAVA_CLIENT_SECRET=your_strava_client_secret

# Note: Actual token refresh is handled by Auth0 Token Vault
# No need to store Strava tokens in .env
```

### Fine-Grained Authorization

```bash
# FGA store configuration
FGA_API_URL=https://api.us1.openfga.dev
# Or if using Auth0's hosted FGA:
# FGA_API_URL=https://your-tenant.fga.auth0.com

FGA_STORE_ID=your_fga_store_id
FGA_AUTH_MODEL_ID=your_fga_model_id

# M2M credentials for FGA API calls (reuse MGMT if needed)
FGA_CLIENT_ID=${AUTH0_AGENT_CLIENT_ID}
FGA_CLIENT_SECRET=${AUTH0_AGENT_CLIENT_SECRET}
```

### Demo Toggles

```bash
# Enable/disable A4AA features (optional; always-on if not set)
ENABLE_AGENT_AUTH=true
ENABLE_CIBA=true
ENABLE_STRAVA=true
ENABLE_FGA=true
```

---

## 5. Data Model Additions

### Order Model (Persistent)

Extend `Order` type in `src/lib/types.ts`:
```typescript
export type Order = {
  id: string;
  customerId: string;           // NEW: maps to support agent assignments
  ownerId: string;              // NEW: user who placed order
  placedAt: string;
  items: CartItem[];
  totalCents: number;
  status: "placed" | "fulfilling" | "shipped" | "cancelled";
  cibaPending?: {               // NEW: CIBA metadata
    authReqId: string;
    bindingMessage: string;
    initiatedAt: number;
    approvedAt?: number;
  };
};
```

### In-Memory Stores

#### `orders` store:
```typescript
// Key: orderId, Value: Order
const orders = new Map<string, Order>();

// Seed with demo data:
orders.set('demo_order_1', {
  id: 'demo_order_1',
  customerId: 'demo_cust_1',
  ownerId: 'auth0|demo_customer',
  placedAt: new Date().toISOString(),
  items: [{ productId: 'shoe_1', qty: 1, sizeUS: 10 }],
  totalCents: 12000,
  status: 'shipped',
});
```

#### `support_agent_assignments` store:
```typescript
// Key: customerId, Value: supportAgentId
const supportAgentMap = new Map<string, string>();

// Seed:
supportAgentMap.set('demo_cust_1', 'auth0|demo_support_agent');
```

#### `session_role_override` store:
```typescript
// Session role (not persisted; demo only)
let currentRoleOverride: "customer" | "support_agent" | null = null;
```

### Strava Activity Cache

```typescript
type StravaActivityCache = {
  activities: StravaActivity[];
  fetchedAt: number;
  userId: string;
};

const stravaCache = new Map<string, StravaActivityCache>();
// TTL: 5 minutes
```

---

## 6. UX Flow Walkthroughs

Each flow is a demo script for the live walkthrough. The implementer should test these paths end-to-end before the demo.

### Flow 1: Agent Auth (Token Exchange)

**Setup**:
- User is authenticated (passkey login completed)
- User has an existing order in the demo store

**Demo Script**:
1. User types: "What's the status of my last order?"
2. Agent calls `/api/agent/chat` with user input
3. Backend:
   - Extracts user token from session
   - Calls `exchangeUserTokenForAgentToken()` → RFC 8693 exchange → gets agent-scoped token
   - Calls `/api/orders/me` with agent token
   - Backend validates token, extracts `sub` (user ID)
   - Calls FGA `check()` for order access
   - Returns order details
4. Agent generates response: "You have order #demo_order_1 for $120 (shoes), status: shipped"
5. **Event log shows**: `token.exchange` event with latency, `fga.check` passed

**Validation**:
- No new ceremony; seamless integration with existing chat
- Order info is fetched via agent-exchanged token (not user's direct session)
- FGA access check is logged

---

### Flow 2: CIBA (High-Value Order Approval)

**Setup**:
- User is authenticated
- Cart contains items totaling $850 (exceeds $500 threshold)
- User has Guardian enrolled (or email fallback)

**Demo Script**:
1. User types: "Let me checkout with this cart"
2. Cart total: $8.50 (8500 cents) ≥ $500
3. Agent recognizes high-value purchase
4. Backend:
   - Initiates CIBA: `initiateCIBA(userId, "Approve $8.50 purchase from RetailZero...", ["order:write"])`
   - Returns `auth_req_id`
   - Emits `ciba_pending` attachment to chat
5. Browser renders **CIBAPendingCard**:
   - Shows binding message: "Approve $8.50 purchase from RetailZero for Order #<uuid>"
   - Spinner animates
   - Text: "Check your phone for a Guardian push notification..."
6. Browser polls `/api/orders/ciba-poll` every 2 seconds with `auth_req_id`
7. **Presenter approves on phone** (Guardian app or email link):
   - Sees binding message on device
   - Taps "Approve"
   - Auth0 marks CIBA as approved
8. Next browser poll receives approval:
   - `/api/orders/ciba-poll` returns `{ status: "approved", access_token: "..." }`
9. Agent uses CIBA access token to finalize order:
   - Calls `/api/commerce/checkout` with CIBA token
   - Backend validates CIBA token
   - FGA writes tuples for new order
   - Returns `order_confirmation` attachment
10. **CIBAPendingCard collapses** to green pill: "✓ Approved at 14:32"
11. Agent says: "Order confirmed! Shipping to your address..."
12. **Event log shows**: `ciba.initiated`, `ciba.approved`, `order.placed`

**Validation**:
- CIBA message is readable (binding message, not hashed)
- Polling doesn't hammer server (use exponential backoff)
- Approval is tied to specific order (no token reuse for different orders)

---

### Flow 3: Token Vault & Strava Recommendation

**Setup**:
- User is authenticated
- User's Strava account is already connected (via Auth0 custom OAuth connection)
- Strava has recent activities for the user

**Demo Script**:
1. User types: "What shoe should I get?"
2. Agent responds: "I can recommend a shoe based on your recent running activity. Let me check Strava..."
3. Backend:
   - Calls `getStravaToken(userId)` → retrieves from Auth0 Token Vault
   - Auth0 checks if token is expired; if so, silently refreshes using stored refresh token
   - Returns fresh access token
4. Agent calls `/api/agent/strava-activities` with agent-exchanged token
5. Backend:
   - Fetches user's Strava activities via API
   - Parses most recent run: "Morning Trail Run, 10.5 km"
   - Returns activities to agent
6. Agent generates recommendation: "I see you love trail running! Based on your 10.5km run yesterday, I'd recommend the **Hoka One One Speedgoat 5** — perfect for technical terrain."
7. Shows product card for recommended shoe
8. **Event log shows**: `strava.token.fetched`, `strava.activities.fetched`, `agent.recommendation`

**Alternative (if user not yet connected)**:
1. User types: "What shoe should I get?"
2. Agent responds: "To give you a personalized recommendation, I'd like to see your recent running activity. Can I access your Strava?"
3. Browser renders **StravaConnectCard** with button: "Connect Strava"
4. User clicks button → pop-up opens to Strava OAuth
5. User grants `activity:read` permission
6. Strava redirects to `/api/strava/connect?action=callback&code=...`
7. Auth0 exchanges code for tokens; refresh token stored in Vault
8. Pop-up closes; card updates to "Connected"
9. Agent fetches activities and generates recommendation
10. **Event log shows**: `strava.connect.initiated`, `strava.connected`, then same as above

**Validation**:
- Token refresh is automatic (no manual refresh logic)
- Token never exposed to browser (server-side only)
- Recommendation is personalized based on real Strava data

---

### Flow 4: FGA (Order Ownership & Support Agent Access)

**Setup**:
- Multiple orders exist in demo store (pre-seeded)
- Support agent is assigned to at least one customer
- FGA store is seeded with tuples

**Demo Script Part A: Customer View**

1. User (customer) is authenticated as `auth0|demo_customer`
2. User types: "Show me my orders"
3. Agent calls `/api/orders` with agent-exchanged token
4. Backend:
   - Extracts user ID from token: `demo_customer`
   - Calls FGA `listOrdersUserCanView(demo_customer)`
   - FGA checks model:
     - `order:<id>#can_view = owner or customer->support_agent`
     - User is owner of orders they placed → returns those orders
5. Agent displays 2 orders owned by customer
6. **Event log shows**: `fga.check` (x2 orders), latency ~50-100ms

**Demo Script Part B: Support Agent View**

1. Presenter clicks demo button: "Switch to Support Agent"
2. Frontend calls `/api/demo/toggle-role` → role set to "support_agent"
3. Session role override is now "support_agent"
4. Presenter types: "Show all orders for my customers"
5. Agent calls `/api/orders` with same token, but role override applies
6. Backend:
   - Reads role override: "support_agent"
   - Calls FGA with user ID, but queries customer-to-support-agent relations
   - FGA model: `customer:cust_1#support_agent = user:demo_support_agent`
   - Only returns orders for customers assigned to this support agent
7. Agent displays 1 order (the one for cust_1)
8. If support agent tries to access unassigned customer's order:
   - FGA `check()` returns false
   - Backend returns 403
   - Agent responds: "You don't have access to that order"
9. **Event log shows**: `fga.check` (support agent view), `role.switched`

**Validation**:
- Customers see only their own orders
- Support agents see assigned customers' orders only
- FGA denies unauthorized access (no data leakage)
- Role switching is demo-only (no re-auth)

---

## 7. Reusing Existing Patterns

### Auth Gate Pattern (Existing)

The codebase already has a strong pattern for inline ceremonies: `auth_gate` attachment with lifecycle states:
- `pending`: User can interact (tap button)
- `resolved`: Ceremony succeeded (collapses to verified pill)
- `superseded`: User moved on (card freezes, read-only)

The `ChatShell` component has `freezeAuthGates()` logic to manage this lifecycle.

**Apply this pattern to new ceremonies**:

1. **CIBAPendingCard** should follow the same lifecycle:
   - `pending` → interactive, shows spinner, polling
   - `approved` / `denied` / `expired` → read-only pills
   - No re-triggering after user moves on

2. **StravaConnectCard** should reuse frozen states:
   - `pending` → button clickable
   - `connected` → read-only, shows result
   - `cancelled` → frozen

3. **Implementation**:
   - Define `ciba_pending` and `strava_connect` as new attachment kinds (in types.ts)
   - In `ChatShell`, when user sends a new message, freeze any pending attachments (same `freezeAuthGates` logic, extended for new kinds)
   - In `Message.tsx`, add rendering for new attachment kinds
   - Implement client-side polling for CIBA (similar to how `InlineAuthGate` handles passkey verification)

**Why this matters**:
- Consistent UX across all ceremonies (user instantly recognizes the pattern)
- Prevents duplicate ceremony triggers (already frozen once user moves on)
- Minimal code duplication (reuse existing component patterns)

---

## 8. Order of Implementation

**Linear sequence**:

1. **Phase 1: Foundational Data & FGA** (3–4 hours)
   - Create in-memory stores: `orders.ts`, `support-agents.ts`, `session-roles.ts`
   - Create FGA client singleton: `fga-client.ts`
   - Create FGA seeding script: `fga-setup.ts`
   - **Why first**: FGA is foundational for all order-related operations. Seeding now ensures tuples are ready for subsequent phases.

2. **Phase 2: Agent Auth (Token Exchange)** (2–3 hours)
   - Implement `token-exchange.ts` (RFC 8693 call to Auth0)
   - Implement `token-validation.ts` (JWT verification)
   - Create `/api/orders/backend.ts` (agent-scoped order lookup)
   - Update `engine.ts` to detect order-status intent and call agent API
   - **Why here**: Agent auth is the foundational security layer for all subsequent agent calls.

3. **Phase 3: CIBA (High-Value Approval)** (3–4 hours)
   - Implement `ciba.ts` (polling loop)
   - Create `/api/orders/ciba-poll` (long-running poll from browser)
   - Create `CIBAPendingCard.tsx` (render pending → approved)
   - Update `engine.ts` to detect checkout >= $500 and emit `ciba_pending` attachment
   - Update `types.ts` with new attachment kinds
   - **Why here**: Builds on token exchange; uses agent-exchanged tokens to finalize orders.

4. **Phase 4: Token Vault & Strava** (2–3 hours)
   - Implement `strava-token.ts` (Token Vault retrieval)
   - Implement `strava/client.ts` (Strava API calls)
   - Create `/api/strava/connect` (OAuth callback)
   - Create `/api/agent/strava-activities` (agent-scoped Strava fetch)
   - Create `StravaConnectCard.tsx` (inline OAuth)
   - Update `engine.ts` to detect "recommend_shoe" intent and emit `strava_connect` or fetch activities
   - **Why here**: Can be parallel with CIBA, but depends on agent auth being solid.

5. **Phase 5: Frontend Components & Polish** (1–2 hours)
   - Update `Message.tsx` to render new attachment kinds
   - Update `ChatShell.tsx` to support role toggle
   - Create `/api/demo/toggle-role` endpoint
   - Wire up event logging for all new events
   - Test live demo flow end-to-end

6. **Phase 6: Auth0 Tenant Configuration** (1 hour, concurrent)
   - Create M2M apps, enable CIBA grant, FGA store, Strava connection
   - Populate `.env.local` with credentials
   - Seed FGA tuples (call `seedFGADemo()` at app startup)

---

## 9. Open Questions & Risks

### Questions for User

1. **CIBA on Demo Plan?**
   - Research doc says CIBA requires Enterprise plan or add-on.
   - Is your Auth0 tenant on Enterprise?
   - If not, do you have the add-on enabled?
   - **Action**: Verify in Auth0 Dashboard → Settings → Subscription before implementation.

2. **Token Vault Availability?**
   - Token Vault may be Enterprise-only or B2B Professional.
   - Does your tenant have it enabled?
   - **Action**: Check Auth0 Dashboard → Features → Token Vault or contact support.

3. **FGA Free Tier?**
   - Auth0 FGA is built on open-source OpenFGA (CNCF incubation).
   - Is there a free tier for demo, or does it require Enterprise/add-on?
   - **Action**: Check Auth0 billing page or reach out to sales.

4. **Strava Developer Account?**
   - Do you have a Strava developer account with an OAuth2 app created?
   - **Action**: If not, create one at https://www.strava.com/settings/api

5. **Guardian Enrollment?**
   - For CIBA demo, does the test user have Guardian enrolled (push notification)?
   - Email fallback is slower (~30s) but works if push not available.
   - **Action**: Test with yourself first; enroll in Guardian if needed.

---

### Risks & Mitigations

| Risk | Likelihood | Impact | Mitigation |
|------|------------|--------|-----------|
| **CIBA not available on tenant** | Medium | Blocks CIBA pillar (1 of 4 features down) | Check tenant tier early; pivot to email notification if push unavailable |
| **Token Vault not available** | Medium | Blocks Strava pillar | Use manual token storage in user metadata (less elegant but works) |
| **FGA store write quota exceeded** | Low (for demo scale) | Tuples can't be written | Monitor quota; delete old tuples if hitting limits; FGA auto-cleans, but may take hours |
| **Strava token expires during demo** | Medium | Recommendation fails mid-flow | Pre-test Strava connection day-of; token refresh should be automatic via Vault, but verify |
| **CIBA polling timeout** | Medium (network-dependent) | User approval doesn't come through in time | Increase polling timeout from 60 to 120 retries (~6 min); educate demo viewer on expected latency |
| **Role toggle breaks session** | Low | Support agent view doesn't apply FGA | Use in-memory role override, not session modification; easier to revert |
| **FGA latency > 500ms** | Low (FGA is fast) | Demo feels sluggish | Cache FGA checks (TTL 30s); demo has few orders so latency should be negligible |
| **Agent Token Exchange fails** | Low (if M2M app configured right) | Agent can't call backend APIs | Log all token exchange errors; validate M2M credentials in `.env.local` early |

---

### Pre-Demo Checklist

- [ ] Auth0 tenant supports CIBA (verify Enterprise or add-on)
- [ ] Token Vault enabled on tenant
- [ ] FGA store created and model deployed
- [ ] M2M apps created with correct grant types and scopes
- [ ] Strava custom OAuth connection configured
- [ ] Test user has Guardian enrolled (or email fallback ready)
- [ ] Strava test account has recent activities
- [ ] `.env.local` populated with all credentials
- [ ] In-memory stores seeded with demo data
- [ ] Token exchange working (test with simple order lookup)
- [ ] CIBA initiated → approval coming through on phone (5–10 min roundtrip)
- [ ] Strava token fetched and activities displayed
- [ ] FGA tuples written; customer vs. support agent access verified
- [ ] End-to-end chat flow works (greet → browse → add to cart → checkout with CIBA → order confirmation)
- [ ] Event log captures all new events (FGA checks, token exchanges, CIBA polls, etc.)

---

## Appendix: SDK & Library Reference

### Install Commands

```bash
npm install @openfga/sdk @auth0/ai-vercel axios jose
```

**Notes**:
- `@auth0/ai-vercel`: Check npm registry for availability; if not available (pre-May 2026), skip and use manual HTTP.
- `@openfga/sdk`: Required for FGA; JavaScript SDK is stable.
- `axios`: Alternative to fetch; codebase uses both.
- `jose`: Already in package.json; use for JWT verification.

### Key Documentation URLs

- **Auth0 for AI Agents**: https://auth0.com/ai.md
- **RFC 8693 Token Exchange**: https://tools.ietf.org/html/rfc8693
- **OpenID Connect CIBA**: https://openid.net/specs/openid-client-initiated-backchannel-authentication-core-1_0.html
- **OpenFGA Docs**: https://openfga.dev/docs
- **Strava API**: https://developers.strava.com/docs/reference
- **Auth0 Management API**: https://auth0.com/docs/api/management/v2

---

## Summary

This architecture document provides a file-by-file roadmap for integrating Auth0's four AI Agent pillars into RetailZero. The implementation proceeds in phases: foundational data/FGA → agent auth → CIBA → Token Vault/Strava. Each new feature reuses existing patterns (auth gates, event logging, session management) to minimize friction and ensure consistency.

Key design decisions:
- **In-memory stores for demo**: Orders, support agents, and role overrides stored in-process; no database required.
- **Server-side token handling**: All OAuth tokens (exchanged, CIBA, Strava) stay on the backend; browser never sees them.
- **FGA as gatekeeper**: Every order access is checked via FGA; role-based access (customer vs. support agent) is enforced through tuples, not code.
- **Async approval via CIBA**: High-value orders trigger a phone-based approval flow; browser polls for result without blocking.
- **Event log instrumentation**: Every new feature emits events for live demo transparency.

The tech lead can follow the phased order and implement incrementally, testing each pillar before moving to the next. Pre-implementation, verify Auth0 tenant supports CIBA and FGA; these are the main dependency risks.
