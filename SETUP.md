# Auth0 AI Agents Setup Guide

This guide covers the Auth0 tenant configuration required to run the Auth0 AI Agents features in RetailZero Native.

---

## Overview

RetailZero Native implements Auth0's four AI Agent pillars:

1. **Authentication for AI Agents** (Token Exchange - RFC 8693)
2. **Async Authorization via CIBA** (Client-Initiated Backchannel Authentication)
3. **Token Vault** (Strava Integration)
4. **Fine-Grained Authorization (FGA)**

Each pillar requires specific Auth0 configuration. Follow the steps below.

---

## Prerequisites

- Auth0 tenant access as Organization Admin
- Strava developer account (for pillar 3)
- (Optional) Verify your tenant plan supports CIBA and FGA

---

## 1. Machine-to-Machine (M2M) Application for Agent

The agent calls backend APIs on behalf of the user using token exchange. Create an M2M app:

### Steps

1. Go to **Auth0 Dashboard** > **Applications** > **Applications**
2. Click **Create Application**
3. Select **Machine-to-Machine**
4. Name: `RetailZero Agent`
5. Click **Create**

### Configure Grant Types

1. In the app, go to the **Settings** tab
2. Scroll to **Grant Types**
3. Enable:
   - `Client Credentials`
   - `Token Exchange` (or `urn:ietf:params:oauth:grant-type:token-exchange`)
   - `CIBA` (if available on your plan; required for pillar 2)
4. Save

### Create Authorized Scopes

1. In the app, go to the **API Scopes** tab
2. Ensure the following scopes are granted:
   - `openid`
   - `profile`
   - `email`

### Store Credentials

From the **Settings** tab, copy:
- **Client ID** → `AUTH0_AGENT_CLIENT_ID`
- **Client Secret** → `AUTH0_AGENT_CLIENT_SECRET`

---

## 2. Custom OAuth 2.0 Connection for Strava

RetailZero uses a custom OAuth connection to Strava so tokens are stored in Auth0's Token Vault.

### Prerequisites

1. Create a Strava developer account at https://www.strava.com/settings/api
2. Create a Strava OAuth application
3. Get your Strava:
   - **Client ID**
   - **Client Secret**

### Configure Auth0 Connection

1. Go to **Auth0 Dashboard** > **Connections** > **Social**
2. Find or create a custom OAuth 2.0 connection:
   - Name: `strava`
   - Type: `OAuth 2.0`
3. Configure OAuth URLs:
   - **Authorization URL**: `https://www.strava.com/oauth/authorize`
   - **Token URL**: `https://www.strava.com/oauth/token`
   - **Scopes**: `activity:read activity:read_all profile:read_all`
   - **Client ID**: (Strava Client ID)
   - **Client Secret**: (Strava Client Secret)
   - **Callback URL**: Auth0 will auto-populate (usually `https://<your-tenant>.auth0.com/login/callback`)

### Map to Application

1. Go to your **RetailZero** app settings
2. **Connections** tab
3. Find `strava` and enable the toggle

### Enable Token Vault

Token Vault automatically refreshes Strava tokens. This should be enabled by default on Enterprise plans.

Check in your custom Strava connection settings for **Token Storage** or **Token Vault** option. If available, ensure it's enabled.

---

## 3. Guardian Push Setup (for CIBA)

CIBA requires a push notification service. Guardian handles this.

### Enable Guardian

1. Go to **Dashboard** > **Multi-Factor Authentication** > **Guardian**
2. Toggle **ON**

### Configure Push Notifications

1. Go to **Guardian** > **Push Notification Settings**
2. Choose a provider:
   - **SNS (AWS)**: Most reliable (requires AWS account)
   - **SMS/Email**: Slower but simpler (no external account needed)
3. Configure based on your choice

### Enrollment (Demo)

For the demo to work, your test user must have Guardian enrolled:

1. Authenticate as your test user in RetailZero
2. Complete Guardian enrollment (add your phone or email)
3. Now CIBA approvals will be pushed to your device/inbox

---

## 4. Machine-to-Machine App for Management API

Needed to retrieve Strava tokens from user identities.

### Create M2M App

1. Go to **Auth0 Dashboard** > **Applications** > **Applications**
2. Click **Create Application**
3. Select **Machine-to-Machine**
4. Name: `RetailZero Management`
5. Click **Create**

### Authorize Management API

1. In the app, go to **API Scopes**
2. Select **Auth0 Management API**
3. Expand and grant these scopes:
   - `read:users`
   - `read:users_app_metadata`
4. Save

### Store Credentials

From **Settings** tab, copy:
- **Client ID** → `AUTH0_MGMT_API_CLIENT_ID`
- **Client Secret** → `AUTH0_MGMT_API_CLIENT_SECRET`

---

## 5. Fine-Grained Authorization (FGA) Store

FGA enforces order ownership and support agent access.

### Create FGA Store

1. Go to **Auth0 Dashboard** > **Fine-Grained Authorization** (or **Product** > **FGA**)
2. Click **Create Store**
3. Name: `RetailZero`
4. Region: `US` (or appropriate)
5. Create

### Define Authorization Model

1. In your FGA store, open the **Model Editor**
2. Replace the default model with:

```fga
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

3. Click **Save & Deploy**

### Note Model ID

After deploy, Auth0 assigns an `authorizationModelId`. Copy it → `FGA_AUTH_MODEL_ID`

### Get Store ID

In the store list, copy:
- **Store ID** → `FGA_STORE_ID`

### Get API URL

The FGA API endpoint depends on your setup:
- **Auth0 Hosted FGA**: `https://<your-tenant>.fga.auth0.com` → `FGA_API_URL`
- **OpenFGA.dev**: `https://api.us1.openfga.dev` → `FGA_API_URL`

Verify which one by checking Auth0's FGA dashboard or contacting support.

---

## 6. Resource Server (Optional, for Clarity)

Define custom scopes for the agent.

### Create Resource Server

1. Go to **Auth0 Dashboard** > **Applications** > **APIs**
2. Click **Create API**
3. Name: `RetailZero Backend`
4. Identifier: `https://retailzero-backend.example.com` (or your domain)
5. Create

### Define Scopes

1. In the API, go to **Scopes**
2. Add:
   - `order:read`
   - `order:write`
   - `transaction:approve`
3. Save

### Use in Env

The Resource Identifier becomes → `AUTH0_RESOURCE`

---

## Environment Variables

Create `.env.local` (never commit this file) with:

```bash
# Core Auth0 Credentials
AUTH0_DOMAIN=your-tenant.us.auth0.com
AUTH0_CLIENT_ID=your_app_client_id
AUTH0_CLIENT_SECRET=your_app_client_secret

# M2M Agent (Token Exchange + CIBA)
AUTH0_AGENT_CLIENT_ID=your_m2m_agent_client_id
AUTH0_AGENT_CLIENT_SECRET=your_m2m_agent_client_secret

# M2M Management API (Token Vault, Strava retrieval)
AUTH0_MGMT_API_CLIENT_ID=your_m2m_mgmt_client_id
AUTH0_MGMT_API_CLIENT_SECRET=your_m2m_mgmt_client_secret

# Resource Identifier (for token exchange audience)
AUTH0_RESOURCE=https://retailzero-backend.example.com

# Session Encryption (generate a random 32+ char string)
SESSION_SECRET=your-long-random-secret-min-32-chars

# Fine-Grained Authorization
FGA_API_URL=https://your-tenant.fga.auth0.com
# or https://api.us1.openfga.dev (depending on your setup)

FGA_STORE_ID=your_fga_store_id
FGA_AUTH_MODEL_ID=your_fga_model_id
```

---

## FGA Seeding

When the app starts, it seeds the FGA store with demo tuples. This happens automatically via the `/api/admin/init` endpoint.

To manually trigger:

```bash
curl -X POST http://localhost:3000/api/admin/init
```

Response:
```json
{
  "ok": true,
  "message": "FGA demo seeding complete"
}
```

---

## Testing

### Test Token Exchange

1. Authenticate in RetailZero (via passkey/email)
2. In browser console, check the session is created
3. The agent calls `/api/orders/me` with an exchanged token (you'll see this in Network tab)

**Expected**: Orders load in the chat agent response.

### Test CIBA

1. Add items to cart totaling $500 or more
2. Say "checkout"
3. Agent initiates CIBA and shows a pending card
4. On your enrolled Guardian device/email, approve the request
5. The card collapses to green "Approved"
6. Order completes

**Expected**: CIBA flow succeeds within 3 minutes.

### Test Strava

1. Say "What shoe should I get?"
2. Agent asks to connect Strava
3. Click **Connect Strava** button
4. Authorize in Strava OAuth popup
5. Popup closes, card shows "Connected" with your recent activities
6. Agent recommends a shoe based on your activity

**Expected**: Recommendation appears based on your Strava activity.

### Test FGA

1. View your orders (as authenticated customer)
2. Click demo button to "Switch to Support Agent"
3. Chat says "Show me all orders for my customers"
4. You see different orders (assigned to you as support agent)
5. Switch back to customer → see only your orders

**Expected**: FGA enforces different access based on role.

---

## Troubleshooting

### "FGA not configured" error

- Verify `FGA_STORE_ID` and `FGA_API_URL` are set in `.env.local`
- Restart the dev server after updating `.env.local`

### "CIBA not available" or push not working

- Check your tenant plan includes CIBA (Enterprise or add-on)
- Verify Guardian is enabled and configured
- Test user must be enrolled in Guardian (add phone/email)

### "Strava token not found"

- Ensure Strava connection is enabled for your app (in Connections tab)
- Test user must have authorized Strava at least once
- Token Vault must be enabled on your tenant (ask support if unsure)

### "Token exchange failed"

- Verify `AUTH0_AGENT_CLIENT_ID` and `AUTH0_AGENT_CLIENT_SECRET` are correct
- Ensure Token Exchange grant type is enabled on the M2M app
- Check `AUTH0_RESOURCE` matches your Resource Server identifier

---

## What's Next

- Run `./node_modules/.bin/next dev` to start the dev server
- Visit `http://localhost:3000`
- Call `/api/admin/init` to seed FGA demo data
- Test each flow per the Testing section above

---

## Support

For issues or questions about Auth0 configuration, refer to:

- [Auth0 for AI Agents](https://auth0.com/ai)
- [OpenFGA Documentation](https://openfga.dev)
- [Auth0 Support](https://support.auth0.com)
