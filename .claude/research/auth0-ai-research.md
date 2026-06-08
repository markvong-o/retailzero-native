# Auth0 Four Pillars of AI Agents Research

Date: May 21, 2026  
Project: RetailZero Native  
Stack: Next.js 15 App Router, React 19, TypeScript

---

## Executive Summary

Auth0 for AI Agents ("Auth for GenAI" / "A4AA") is a GA product suite announced April 29, 2026 by Okta. It comprises four pillars: (1) Authentication for AI Agents, (2) Asynchronous Authorization via CIBA, (3) Token Vault for third-party APIs, and (4) Fine-Grained Authorization (FGA). This document consolidates authoritative documentation, code patterns, SDK references, and implementation gotchas for the RetailZero demo.

---

## 1. Authentication for AI Agents (Auth0 GenAI)

### What It Is

Auth0 distinguishes **user-facing authentication** (already implemented in RetailZero via Native Passkeys + OTP) from **agent authentication**, which enables an LLM-driven agent to call backend APIs **on behalf of the authenticated user**.

The key difference:
- **User Auth**: "Log me in" (client authenticates, receives user session token)
- **Agent Auth**: "Call this API as me" (agent receives scoped access token bound to user's identity)

### Recommended Pattern

Auth0's architecture uses **RFC 8693 Token Exchange** combined with **machine-to-machine (M2M) credentials** to enable secure agent-to-API calls while preserving user identity context.

**Flow:**
1. User logs in via Native Passkeys → receives user access token (standard OAuth 2.0 authorization code flow)
2. Agent backend receives this user token
3. Agent exchanges it with Auth0's token endpoint using grant type `urn:ietf:params:oauth:grant-type:token-exchange`
4. Auth0 returns a new access token scoped to the agent's intended resource (e.g., RetailZero backend API)
5. Agent calls backend API with the exchanged token; backend validates JWT and extracts user identity from `sub` claim

**Technical Specs:**
- Grant Type: RFC 8693 (Token Exchange)
- Resource Binding: RFC 8707 (Resource Indicators) — prevents token misuse
- Scope Enforcement: MCP scope model (e.g., `order:read`, `order:write`)

### SDKs & Libraries

**Official Auth0 SDKs (as of May 2026):**
- **@auth0/node**: Node.js SDK v5 (`npm install auth0@^5.6.0`)
  - Primary: `ManagementClient` for programmatic user/application management
  - For token exchange: Use `AuthenticationClient` directly against Auth0 endpoints
- **@auth0/auth0-python**: Python SDK for backend services
- **nextjs-auth0**: Specific to Next.js; manages session in HttpOnly cookies (matches RetailZero's existing pattern)

**Status:** No dedicated `@auth0/ai` or `@auth0/ai-vercel` package yet (as of May 2026). Auth0 integrates via existing SDKs + direct OAuth endpoint calls.

### Documentation URLs

1. **Auth0 for AI Agents (Main Product Page)**  
   https://auth0.com/ai.md  
   Covers: User auth, Token Vault, async authorization, fine-grained authorization for RAG, MCP auth

2. **Secure AI Agents (Solution Page)**  
   https://auth0.com/solutions/secure-ai-agents.md  
   Addresses: AI paradox, brand protection, transaction execution, use cases

3. **Auth0 Node.js SDK (npm)**  
   https://www.npmjs.com/package/auth0  
   Current: v5.6.0; requires Node.js ^20.19.0 || ^22.12.0 || ^24.0.0

4. **Auth0 MCP Server (Streamable HTTP + OAuth Integration)**  
   https://auth0.com/docs/customize/integrations/ai-tools/auth0-mcp-server  
   Details: RFC 9728 Protected Resource Metadata, scope enforcement, token validation

5. **Agent Skills Framework (AI-Assisted Auth Implementation)**  
   https://github.com/auth0/agent-skills  
   Coverage: 27+ frameworks; auto-detects Next.js and installs SDK correctly

### Key Gotchas

- **No dedicated SDK yet**: Use `AuthenticationClient` + direct HTTP calls to Auth0's `/oauth/token` endpoint for token exchange
- **User identity preservation**: Token exchange must include `sub` (user subject) in the exchanged token; verify this in your backend API validation
- **Scope binding**: Agent can only access resources/scopes granted to both the user AND the M2M app; intersection logic applies
- **Universal Login vs. Custom UI**: Works with both, but "Auth for GenAI" examples lean toward Universal Login for compliance auditability

---

## 2. Async Authorization via CIBA (Client-Initiated Backchannel Authentication)

### What It Is

CIBA is an OpenID Connect / OAuth 2.0 extension enabling decoupled authentication: an AI agent or backend service initiates an authorization request, and the **end user approves on a separate device** (typically smartphone via Guardian push notification or email link).

**Use Case for RetailZero:**  
"Approve $850 purchase from RetailZero" push notification on user's phone, user taps "Approve", agent receives authorization to proceed with transaction.

### End-to-End Flow

```
1. Agent POSTs to Auth0's /oauth/bc-authorize endpoint
   ├─ client_id (M2M app)
   ├─ client_secret
   ├─ binding_message ("Approve $850 purchase from RetailZero")
   └─ scope (order:write, etc.)

2. Auth0 responds with auth_req_id + expires_in
   └─ Example: auth_req_id = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."

3. Auth0 sends Guardian push notification OR email link to user

4. User reviews binding_message and taps "Approve" / "Deny"

5. Agent polls Auth0's /oauth/token endpoint
   ├─ grant_type = "urn:openid:params:grant-type:ciba"
   ├─ auth_req_id
   └─ client_id, client_secret

6. Polling responses:
   ├─ {"error": "authorization_pending"} — Keep polling (wait 2–5 seconds)
   ├─ {"error": "slow_down"} — Wait longer (increase backoff exponentially)
   ├─ {"error": "expired_token"} — Request expired; restart flow
   ├─ {"error": "access_denied"} — User rejected
   └─ {"access_token": "...", "expires_in": 3600} — Success!

7. Agent uses access token to call backend API
```

### Tenant Configuration Requirements

1. **Enterprise Plan or CIBA Add-on**  
   CIBA is not available on free/dev tiers; requires paid subscription

2. **Notification Provider**  
   - **Guardian (Recommended)**: Okta's push notification service, included in Enterprise plans
   - **Email**: Requires additional configuration; less secure (URL-clickable)

3. **M2M Application Setup** (in Auth0 Dashboard)
   ```
   Application Type: Machine-to-Machine (CIMD client)
   Grant Types: Enable "CIBA" (Client-Initiated Backchannel Authentication)
   Authorized Scopes: All required scopes (order:write, transaction:approve)
   Outputs: client_id, client_secret
   ```

4. **API/Resource Server**  
   Define scopes that CIBA requests will use (e.g., `order:write`)

### Binding Message & UX

The `binding_message` parameter is **critical for UX and security**:
- Displayed on user's phone/email before they approve
- Example: "Approve $850 purchase from RetailZero Order #12345"
- Must be **human-readable** (not hashed) so user can verify transaction details
- **Security note**: Prevents confused deputy attacks; user sees exactly what they're approving

### HTTP Status Codes & Error Handling

| Error | Meaning | Agent Action |
|-------|---------|--------------|
| `authorization_pending` | User hasn't approved yet | Retry polling in 2–5 seconds |
| `slow_down` | Auth0 rate-limited requests | Increase backoff (e.g., 10s → 15s) |
| `expired_token` | `auth_req_id` expired (default: ~10 min) | Restart CIBA request from `/bc-authorize` |
| `access_denied` | User rejected | Handle gracefully; ask user to retry |
| `invalid_request` | Malformed request | Check `client_id`, `auth_req_id` format |
| `invalid_client` | M2M app not found or disabled | Verify app exists; enable CIBA grant |
| `invalid_scope` | Scopes not granted to app | Grant scopes in Auth0 Dashboard |

### Polling Loop Code (Node.js / TypeScript)

**Minimal CIBA Implementation:**

```typescript
import axios from 'axios';

const AUTH0_DOMAIN = 'your-tenant.us.auth0.com';
const CLIENT_ID = 'your_m2m_client_id';
const CLIENT_SECRET = 'your_m2m_client_secret';

interface CIBAInitResponse {
  auth_req_id: string;
  expires_in: number;
  interval?: number; // Recommended polling interval in seconds
}

interface TokenResponse {
  access_token: string;
  expires_in: number;
  token_type: 'Bearer';
}

interface PollingError {
  error: string;
  error_description?: string;
}

async function initiateCIBA(
  userId: string,
  amount: number,
  scopes: string[]
): Promise<string> {
  const bindingMessage = `Approve $${amount} purchase from RetailZero for user ${userId}`;

  const response = await axios.post<CIBAInitResponse>(
    `https://${AUTH0_DOMAIN}/oauth/bc-authorize`,
    {
      client_id: CLIENT_ID,
      client_secret: CLIENT_SECRET,
      scope: scopes.join(' '),
      binding_message: bindingMessage,
      login_hint: userId, // Optional: pre-populate user on auth device
    },
    {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    }
  );

  return response.data.auth_req_id;
}

async function pollForAuthorization(
  authReqId: string,
  maxRetries: number = 60,
  initialBackoffMs: number = 2000
): Promise<TokenResponse> {
  let retries = 0;
  let backoffMs = initialBackoffMs;

  while (retries < maxRetries) {
    try {
      const response = await axios.post<TokenResponse | PollingError>(
        `https://${AUTH0_DOMAIN}/oauth/token`,
        {
          client_id: CLIENT_ID,
          client_secret: CLIENT_SECRET,
          grant_type: 'urn:openid:params:grant-type:ciba',
          auth_req_id: authReqId,
        },
        {
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        }
      );

      // Success: tokens received
      if ('access_token' in response.data) {
        return response.data as TokenResponse;
      }

      // Handle errors
      const error = response.data as PollingError;

      if (error.error === 'authorization_pending') {
        // User hasn't decided yet; wait and retry
        await new Promise((resolve) => setTimeout(resolve, backoffMs));
        retries++;
        continue;
      } else if (error.error === 'slow_down') {
        // Auth0 rate-limited; back off exponentially
        backoffMs = Math.min(backoffMs * 1.5, 30000); // Cap at 30s
        await new Promise((resolve) => setTimeout(resolve, backoffMs));
        retries++;
        continue;
      } else if (error.error === 'expired_token') {
        throw new Error('CIBA request expired; initiate a new one');
      } else if (error.error === 'access_denied') {
        throw new Error('User denied authorization');
      } else {
        throw new Error(`CIBA error: ${error.error} - ${error.error_description}`);
      }
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 400) {
        // Parse error response
        const errorData = err.response.data as PollingError;
        if (
          errorData.error === 'authorization_pending' ||
          errorData.error === 'slow_down'
        ) {
          // Handled above; continue polling
          continue;
        }
      }
      throw err;
    }
  }

  throw new Error(`CIBA polling timed out after ${maxRetries} retries`);
}

// Usage:
async function executeTransactionWithApproval(
  userId: string,
  amount: number
): Promise<string> {
  try {
    // 1. Initiate CIBA request
    const authReqId = await initiateCIBA(userId, amount, ['order:write']);
    console.log('CIBA initiated; user should receive push notification');

    // 2. Poll until user approves
    const tokens = await pollForAuthorization(authReqId);
    console.log(`Authorization approved! Access token: ${tokens.access_token}`);

    // 3. Use token to call backend API
    const orderResponse = await axios.post(
      'https://retailzero.example.com/api/orders',
      {
        amount,
        userId,
      },
      {
        headers: {
          Authorization: `Bearer ${tokens.access_token}`,
        },
      }
    );

    return orderResponse.data.orderId;
  } catch (error) {
    console.error('Transaction failed:', error);
    throw error;
  }
}
```

### Rate Limits & Constraints

- **500 CIBA requests per minute** per tenant
- **5,000 pending (unapproved) requests** max per tenant
- CIBA tokens do NOT create persistent consent grants; user may need to re-consent if they authenticate via other flows

### Documentation URLs

1. **Auth0 CIBA Flow Overview**  
   https://auth0.com/docs/get-started/authentication-and-authorization-flow/client-initiated-backchannel-authentication-flow

2. **OpenID Connect CIBA Spec** (Reference)  
   https://openid.net/specs/openid-client-initiated-backchannel-authentication-core-1_0.html

3. **Guardian Push Notifications**  
   Auth0 Dashboard → Settings → Multifactor Authentication → Guardian  
   (Ensure Guardian is enabled for Enterprise plan)

### Key Gotchas

- **CIBA ≠ persistent consent**: If user logs in later via a different flow (e.g., social login), Auth0 won't have a record of the CIBA consent they gave earlier
- **Binding message must be user-facing**: Never hash or encrypt it; users need to read it on their device
- **Enterprise plan required**: CIBA not available on free/starter tiers
- **Polling loop must handle backoff**: Don't hammer the token endpoint; respect `slow_down` errors and implement exponential backoff
- **No "@auth0/ciba" SDK**: Implement polling manually or wrap it in your own utility module
- **Email notifications are slower**: Guardian push is recommended; email adds 30–60s latency

---

## 3. Token Vault for Third-Party APIs (Strava Integration)

### What It Is

**Token Vault** is Auth0's secure credential storage and token refresh service. Instead of storing Strava OAuth tokens in your database or application code, Token Vault:

1. Stores the user's Strava refresh token (encrypted at rest)
2. Automatically refreshes expired access tokens
3. Issues short-lived tokens to your agent on-demand
4. Provides audit logs of token access for compliance

### Architecture

**Assumption:** Strava is connected as a **custom OAuth 2.0 social connection** in Auth0 (not a built-in Auth0 social connection like Google/GitHub).

**Steps:**
1. User signs in via Native Passkeys (Primary Auth)
2. Separately, user connects Strava account:
   - Auth0 redirects user to Strava OAuth consent screen
   - Strava returns authorization code
   - Auth0 exchanges code for Strava access + refresh tokens
   - **Token Vault stores the refresh token** (access token kept in user's profile, encrypted)
3. When agent needs Strava data:
   - Agent calls Auth0 Token Vault endpoint
   - Auth0 checks if Strava access token is expired
   - If expired, Auth0 silently refreshes using stored refresh token
   - Auth0 returns short-lived Strava access token to agent
4. Agent calls Strava API (`/api/v3/athlete/activities`) with the token

### Strava OAuth2 Setup

**Strava scopes** (relevant to RetailZero):
- `activity:read` — Read public + followers-only activities
- `activity:read_all` — Read all activities including private
- `activity:write` — Create manual activities
- `profile:read_all` — Read athlete profile data

**Strava `/api/v3/athlete/activities` Endpoint:**

```
GET https://www.strava.com/api/v3/athlete/activities

Query Parameters:
  - before: Unix timestamp; only return activities before this date
  - after: Unix timestamp; only return activities after this date
  - page: Pagination (default 1)
  - per_page: Items per page (default 30, max 200)

Response (200 OK):
[
  {
    id: 123456789,
    name: "Morning Run",
    distance: 5000.5,           // meters
    moving_time: 1800,           // seconds
    elapsed_time: 2100,
    total_elevation_gain: 120.0, // meters
    type: "Run",
    sport_type: "TrailRun",
    start_date: "2026-05-21T06:30:00Z",
    timezone: "America/Los_Angeles",
    location_city: "San Francisco",
    location_state: "California",
    location_country: "United States",
    achievement_count: 2,
    kudos_count: 5,
    comment_count: 1,
    athlete_count: 1,
    photo_count: 0,
    trainer: false,
    commute: false,
    manual: false,
    private: false,
    flagged: false,
    gear_id: "b12345678",
    from_accepted_tag: false,
    upload_id: null,
    external_id: null,
    heartrate_opt_out: false,
    display_hide_heartrate_option: false,
    average_speed: 4.65,        // m/s
    max_speed: 6.2,
    average_cadence: 180.0,     // rpm
    average_watts: 250.0,       // if power meter attached
    weighted_average_watts: 240.0,
    kilojoules: 450.0,
    device_watts: true,
    has_heartrate: true,
    average_heartrate: 145.0,   // bpm
    max_heartrate: 165.0,
    calories: 750.0,
    // ... additional fields
  }
]
```

### Token Vault Integration

**Auth0 Tenant Setup:**

1. **Create Strava as a Custom Social Connection** (not built-in)
   - Auth0 Dashboard → Authentication → Social
   - Create Custom Connection (OAuth 2.0 Generic)
   - Name: "Strava"
   - Client ID / Secret: From Strava developer portal
   - Authorization URL: `https://www.strava.com/oauth/authorize`
   - Token URL: `https://www.strava.com/oauth/token`
   - Scopes: `activity:read activity:read_all profile:read_all`

2. **Enable Token Vault for this Connection**
   - Auth0 Dashboard → Applications → Your App → Connections
   - Select Strava connection
   - Enable "Token Vault" (if available; may require Enterprise plan)

3. **Configure Scope Mapping** (if Auth0 supports OIDC Scope to Strava Scope mapping)
   - Ensure `activity:read` and `activity:read_all` are requested during Strava consent

### Retrieving Tokens from Token Vault

**Option 1: Via Auth0 Management API**

```typescript
import axios from 'axios';

const AUTH0_DOMAIN = 'your-tenant.us.auth0.com';
const MGMT_API_CLIENT_ID = 'your_mgmt_api_client_id';
const MGMT_API_CLIENT_SECRET = 'your_mgmt_api_client_secret';

async function getManagementAccessToken(): Promise<string> {
  const response = await axios.post(
    `https://${AUTH0_DOMAIN}/oauth/token`,
    {
      client_id: MGMT_API_CLIENT_ID,
      client_secret: MGMT_API_CLIENT_SECRET,
      grant_type: 'client_credentials',
      audience: `https://${AUTH0_DOMAIN}/api/v2/`,
    },
    { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }
  );
  return response.data.access_token;
}

async function getStravaTokenFromVault(userId: string): Promise<string> {
  const mgmtToken = await getManagementAccessToken();

  // Fetch user profile
  const userResponse = await axios.get(
    `https://${AUTH0_DOMAIN}/api/v2/users/${userId}`,
    { headers: { Authorization: `Bearer ${mgmtToken}` } }
  );

  const user = userResponse.data;

  // Extract Strava access token from identities
  const stravaIdentity = user.identities?.find(
    (id: any) => id.connection === 'strava'
  );

  if (!stravaIdentity) {
    throw new Error('User has not connected Strava');
  }

  // Token is stored in identities[].access_token
  // Auth0 automatically refreshes if expired
  return stravaIdentity.access_token;
}
```

**Option 2: Via ID Token / Access Token (if Token Vault exposes as claim)**

If Auth0 includes the Strava token in the user's ID token (depends on configuration):

```typescript
async function getStravaTokenFromIDToken(idToken: string): Promise<string> {
  const decoded = jwtDecode(idToken);
  const stravaToken = decoded['https://strava/access_token'];
  if (!stravaToken) {
    throw new Error('Strava token not in ID token');
  }
  return stravaToken;
}
```

### Using Token to Call Strava API

```typescript
async function fetchUserActivities(
  userId: string,
  limit: number = 10
): Promise<any[]> {
  const stravaToken = await getStravaTokenFromVault(userId);

  const response = await axios.get(
    'https://www.strava.com/api/v3/athlete/activities',
    {
      params: { per_page: limit },
      headers: { Authorization: `Bearer ${stravaToken}` },
    }
  );

  return response.data;
}
```

### Token Refresh Handling

**Auth0 handles refresh automatically:**
- If Strava access token is expired (checked on retrieval), Auth0 silently calls Strava's token endpoint
- Uses stored refresh token to obtain new access token
- Returns new access token to agent
- **No manual refresh logic needed in your code**

**Important:** Ensure `offline_access` scope is included during initial Strava OAuth flow so refresh token is issued.

### Documentation URLs

1. **Auth0 Token Vault Feature Overview**  
   https://auth0.com/features/token-vault.md

2. **Strava Developer API Documentation**  
   https://developers.strava.com/docs/reference  
   Reference: `/api/v3/athlete/activities`

3. **Strava OAuth 2.0 Flow**  
   https://developers.strava.com/docs/authentication

4. **Auth0 User Identity & Social Connections**  
   Search: `auth0.com/docs/manage-users/user-accounts`  
   (Covers storing & retrieving social provider tokens)

### Key Gotchas

- **Custom OAuth connection required**: Strava is not a built-in Auth0 social provider; must configure manually as OAuth 2.0 Generic
- **Token Vault may be Enterprise-only**: Check Auth0 pricing tier; some features require B2B Professional or higher
- **Refresh token rotation**: Strava may issue a new refresh token on each refresh; Auth0 should handle this, but verify in logs if token retrieval starts failing
- **Scope binding**: If you request `activity:read` but Strava user only has public activities visibility, you'll still get a token but API calls may return 403 Forbidden
- **No automatic re-consent**: If Strava scopes change and user's token is missing them, you must trigger a new Strava OAuth flow (re-connect)
- **Audit trail**: Token Vault logs all token accesses; ensure your compliance team is aware for SOC 2 / ISO 27001 audits

---

## 4. Fine-Grained Authorization (FGA) for Order Ownership + Support Agent Access

### What It Is

**Auth0 FGA** (built on open-source **OpenFGA**, CNCF incubation) is a relationship-based access control (ReBAC) engine. Instead of storing explicit role assignments in your database, FGA stores **tuples** (relationships) and answers **authorization checks** in milliseconds.

**Example Use Case for RetailZero:**
- User can view their own orders
- Support agent assigned to customer can view that customer's orders
- Admin can view all orders

### Authorization Model (DSL)

OpenFGA uses a domain-specific language (DSL) to define authorization rules:

```
model
  schema 1.1

type user

type order
  relations
    define owner: [user]
    define can_view: owner
    
type customer
  relations
    define support_agent: [user]
    define orders: [order]
    
type order
  relations
    define owner: [user]
    define customer: [customer]
    define can_view: owner or customer->support_agent
```

**Explanation:**
- `user` type: represents end users and support agents
- `order` type:
  - `owner` relation: the user who owns the order
  - `customer` relation: the customer who placed the order
  - `can_view` permission: you can view if you are the owner OR if you're a support agent of the customer
- `customer` type:
  - `support_agent` relation: user assigned to support this customer
  - `orders` relation: orders belonging to this customer

### Tuples (Relationship Data)

Tuples encode relationships. Format: `object#relation@subject`

**Examples:**

```
# Order #12345 is owned by user "alice"
order:12345#owner@user:alice

# Customer "cust_789" has support agent "support_bob"
customer:cust_789#support_agent@user:support_bob

# Order #12345 belongs to customer "cust_789"
order:12345#customer@customer:cust_789

# Order #54321 is owned by "charlie"
order:54321#owner@user:charlie
```

### JavaScript / TypeScript SDK

**Install:**
```bash
npm install @openfga/sdk
```

**Basic Operations:**

```typescript
import { OpenFgaClient } from '@openfga/sdk';

const fgaClient = new OpenFgaClient({
  apiUrl: 'https://your-fga-instance.example.com', // or Auth0's hosted FGA
  storeId: 'your-store-id', // From Auth0 FGA dashboard
  authorizationModelId: 'your-model-id', // ID of your authorization model
});

// --- 1. Check Permission ---
async function canUserViewOrder(
  userId: string,
  orderId: string
): Promise<boolean> {
  const response = await fgaClient.check({
    user: `user:${userId}`,
    relation: 'can_view',
    object: `order:${orderId}`,
  });

  return response.allowed;
}

// --- 2. Write a Tuple ---
async function assignSupportAgentToCustomer(
  customerId: string,
  agentUserId: string
): Promise<void> {
  await fgaClient.write({
    writes: [
      {
        object: `customer:${customerId}`,
        relation: 'support_agent',
        user: `user:${agentUserId}`,
      },
    ],
  });
}

// --- 3. Delete a Tuple ---
async function removeSupportAgentFromCustomer(
  customerId: string,
  agentUserId: string
): Promise<void> {
  await fgaClient.deleteRelationships([
    {
      object: `customer:${customerId}`,
      relation: 'support_agent',
      user: `user:${agentUserId}`,
    },
  ]);
}

// --- 4. List Objects (e.g., "Which orders can user:alice view?") ---
async function getOrdersUserCanView(userId: string): Promise<string[]> {
  const response = await fgaClient.listObjects({
    user: `user:${userId}`,
    relation: 'can_view',
    type: 'order',
  });

  return response.objects; // e.g., ["order:12345", "order:54321"]
}

// --- 5. List Relations (e.g., "Who are the support agents for customer:cust_789?") ---
async function getCustomerSupportAgents(
  customerId: string
): Promise<string[]> {
  const response = await fgaClient.listUsers({
    object: `customer:${customerId}`,
    relation: 'support_agent',
    userFilter: [{ type: 'user' }],
  });

  return response.users; // e.g., ["user:support_bob", "user:support_alice"]
}

// --- Usage ---
async function handleOrderViewRequest(
  userId: string,
  orderId: string
): Promise<void> {
  const allowed = await canUserViewOrder(userId, orderId);

  if (!allowed) {
    throw new Error(`User ${userId} is not allowed to view order ${orderId}`);
  }

  // Fetch order from database
  const order = await fetchOrder(orderId);
  console.log('Order:', order);
}
```

### Next.js Integration / Middleware Pattern

**Middleware Approach:**

```typescript
// middleware.ts (or pages/api/middleware.ts)

import { NextRequest, NextResponse } from 'next/server';
import { OpenFgaClient } from '@openfga/sdk';

const fgaClient = new OpenFgaClient({
  apiUrl: process.env.FGA_API_URL,
  storeId: process.env.FGA_STORE_ID,
  authorizationModelId: process.env.FGA_AUTH_MODEL_ID,
});

export async function middleware(request: NextRequest) {
  const userId = request.headers.get('x-user-id'); // From session
  const orderId = request.nextUrl.searchParams.get('orderId');

  if (!userId || !orderId) {
    return NextResponse.json({ error: 'Missing params' }, { status: 400 });
  }

  const allowed = await fgaClient.check({
    user: `user:${userId}`,
    relation: 'can_view',
    object: `order:${orderId}`,
  });

  if (!allowed.allowed) {
    return NextResponse.json(
      { error: 'Unauthorized' },
      { status: 403 }
    );
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/api/orders/:id'],
};
```

**Route Handler:**

```typescript
// app/api/orders/[id]/route.ts

import { NextRequest, NextResponse } from 'next/server';
import { OpenFgaClient } from '@openfga/sdk';
import { getSession } from '@/lib/auth'; // Your session library

const fgaClient = new OpenFgaClient({
  apiUrl: process.env.FGA_API_URL,
  storeId: process.env.FGA_STORE_ID,
  authorizationModelId: process.env.FGA_AUTH_MODEL_ID,
});

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await getSession();
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const orderId = params.id;
  const userId = session.user.id;

  // Check FGA permission
  const allowed = await fgaClient.check({
    user: `user:${userId}`,
    relation: 'can_view',
    object: `order:${orderId}`,
  });

  if (!allowed.allowed) {
    return NextResponse.json(
      { error: 'Forbidden: You do not have access to this order' },
      { status: 403 }
    );
  }

  // Fetch and return order
  const order = await db.order.findUnique({ where: { id: orderId } });

  if (!order) {
    return NextResponse.json({ error: 'Order not found' }, { status: 404 });
  }

  return NextResponse.json(order);
}
```

### Setting Up Auth0 FGA

**Auth0 Dashboard:**

1. **Purchase FGA** (if not included in plan)
   - Dashboard → Billing → Add-ons (or navigate to FGA in product menu)

2. **Create FGA Store**
   - Auth0 Dashboard → Fine-Grained Authorization → Create Store
   - Name: "RetailZero Orders"
   - Region: US (or appropriate region)

3. **Define Authorization Model**
   - Paste DSL from above into editor
   - Save model
   - Note: `authorizationModelId`

4. **Deploy Model**
   - Confirm and deploy to store

5. **Get Credentials**
   - Store ID: Shown in dashboard
   - API Token / Management API credentials: Use existing Auth0 M2M app

**Environment Variables:**

```bash
# .env.local
FGA_API_URL=https://api.us1.openfga.dev  # Or Auth0's FGA endpoint
FGA_STORE_ID=your-store-id
FGA_AUTH_MODEL_ID=your-model-id
FGA_CLIENT_ID=your_m2m_client_id
FGA_CLIENT_SECRET=your_m2m_client_secret
```

### Creating Tuples When Order is Placed

```typescript
// pages/api/orders/create.ts

import { OpenFgaClient } from '@openfga/sdk';
import { getSession } from '@/lib/auth';

const fgaClient = new OpenFgaClient({
  apiUrl: process.env.FGA_API_URL,
  storeId: process.env.FGA_STORE_ID,
  authorizationModelId: process.env.FGA_AUTH_MODEL_ID,
});

export async function POST(request: NextRequest) {
  const session = await getSession();
  const { orderId, customerId } = await request.json();

  // Create order in database
  const order = await db.order.create({
    data: {
      id: orderId,
      customerId,
      userId: session.user.id,
      amount: 850,
    },
  });

  // Write FGA tuples
  await fgaClient.write({
    writes: [
      {
        object: `order:${order.id}`,
        relation: 'owner',
        user: `user:${session.user.id}`,
      },
      {
        object: `order:${order.id}`,
        relation: 'customer',
        user: `customer:${customerId}`,
      },
    ],
  });

  return NextResponse.json(order);
}
```

### Documentation URLs

1. **Auth0 Fine-Grained Authorization Product Page**  
   https://auth0.com/features/fine-grained-authorization.md

2. **OpenFGA Official Docs** (Getting Started)  
   https://openfga.dev/docs/getting-started

3. **OpenFGA Authorization Model DSL**  
   https://openfga.dev/docs/modeling/authorization-model

4. **OpenFGA JavaScript SDK**  
   https://www.npmjs.com/package/@openfga/sdk

5. **OpenFGA Blog** (Tutorials & examples)  
   https://openfga.dev/blog  
   (CNCF Incubation status: Jan 2026; RAG system examples; Spring Boot integration)

### Key Gotchas

- **FGA is NOT RBAC**: No roles like "Admin" or "Support"; only tuples and computed relations
- **Tuple explosion**: Each order + user relationship is a separate tuple; at scale (millions of orders), storage and query latency increase; FGA handles this well, but test at your scale
- **DSL versioning**: DSL syntax has evolved; ensure you're using `schema 1.1` (latest as of May 2026)
- **Authorization model immutable**: Once deployed, you can't edit in-place; must create new model version and update `authorizationModelId` in your code
- **Check vs. List performance**: `check()` is fast (single relationship); `listObjects()` is slower (scans many tuples); cache results if possible
- **No built-in caching**: FGA doesn't cache authorization decisions; you should implement Redis/memcached caching on your side for hot paths (e.g., user-order checks on every API call)
- **Transactional consistency**: If you write a tuple, it's eventually consistent; 99.9% available but not strongly consistent. For critical paths, implement optimistic locking or re-check after write
- **Zanzibar Google Paper**: FGA is inspired by Google's Zanzibar; understanding the paper helps with complex models

---

## Product Status (GA, EA, Preview)

As of **May 21, 2026**:

| Feature | Status | Notes |
|---------|--------|-------|
| **Auth for GenAI (User auth pattern)** | **GA** | Announced April 29, 2026 via Okta for AI Agents |
| **CIBA (Client-Initiated Backchannel Auth)** | **GA** | Enterprise plan required |
| **Token Vault** | **GA** | Included in B2B Professional + Enterprise; may be add-on for lower tiers |
| **Auth0 FGA** | **GA** | Built on OpenFGA (CNCF incubation as of Jan 2026) |
| **@auth0/ai SDK** | **Not Available** | Use existing @auth0/node or @auth0/auth0-python SDKs + direct HTTP calls |
| **MCP Auth (Auth for MCP)** | **GA** | Part of broader A4AA suite |

---

## Quick Reference: Recommended Doc URLs per Feature

### Feature 1: Authentication for AI Agents
- https://auth0.com/ai.md
- https://auth0.com/solutions/secure-ai-agents.md
- https://github.com/auth0/agent-skills

### Feature 2: CIBA
- https://auth0.com/docs/get-started/authentication-and-authorization-flow/client-initiated-backchannel-authentication-flow
- https://openid.net/specs/openid-client-initiated-backchannel-authentication-core-1_0.html (OpenID spec)

### Feature 3: Token Vault
- https://auth0.com/features/token-vault.md
- https://developers.strava.com/docs/reference
- https://developers.strava.com/docs/authentication

### Feature 4: FGA
- https://auth0.com/features/fine-grained-authorization.md
- https://openfga.dev/docs/getting-started
- https://openfga.dev/blog (tutorials)
- https://www.npmjs.com/package/@openfga/sdk

---

## Code Snippets Summary

### Snippet 1: CIBA Polling Loop (Node.js)
**File:** `/lib/ciba.ts`  
See section "2. Async Authorization via CIBA" above for full implementation.

### Snippet 2: Token Vault Retrieval
**File:** `/lib/strava-token.ts`  
See section "3. Token Vault for Third-Party APIs" above.

### Snippet 3: FGA Check & Write
**File:** `/lib/fga-client.ts`  
See section "4. Fine-Grained Authorization" above.

### Snippet 4: Next.js FGA Middleware
**File:** `middleware.ts` or `app/api/orders/[id]/route.ts`  
See section "4. Fine-Grained Authorization > Next.js Integration" above.

---

## Implementation Roadmap for RetailZero

**Phase 1: Extend Agent Auth (Current Foundation)**
1. Agent backend calls Auth0 token endpoint with RFC 8693 token exchange
2. Backend API validates JWT and extracts user `sub`
3. Deploy M2M app with appropriate scopes

**Phase 2: Add CIBA for Transaction Approval**
1. Create M2M app with CIBA grant enabled
2. Implement polling loop in `/api/orders/checkout`
3. Bind `binding_message` to order amount + details
4. Test with Guardian push (Enterprise plan required)

**Phase 3: Connect Strava via Token Vault**
1. Set up Strava as custom OAuth 2.0 social connection
2. Verify Token Vault is enabled on tenant
3. Agent calls Strava `/api/v3/athlete/activities` endpoint
4. Test token refresh on expired tokens

**Phase 4: FGA for Order Access Control**
1. Define authorization model DSL (user owns order, support agent can view)
2. Create FGA store in Auth0 dashboard
3. Write tuples when orders are created
4. Add FGA checks to `/api/orders/[id]` route
5. Test support agent access scenarios

---

## Contacts & Support

- **Auth0 Support**: https://auth0.com/support
- **Auth0 Community**: Slack, GitHub Issues
- **OpenFGA Community**: https://openfga.dev (Slack, GitHub, RFC process)
- **Strava Developers**: https://developers.strava.com (API support, forum)

---

## Document Version

- **Created**: May 21, 2026
- **Scope**: RetailZero Native (Next.js 15 + Auth0 A4AA)
- **Responsibility**: Architect to review and refine implementation strategy
