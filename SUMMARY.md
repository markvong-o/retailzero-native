# RetailZero Native, Architecture Summary

> A B2C agentic commerce experience where Auth0's Native Passkeys and
> Passwordless APIs ship inside the agent conversation. No Universal Login
> redirect. No context switch. No drop-off. Every integration investment
> compounds across new agent channels.

## 1. Why this project exists

`retailzero-mcp` showed the *server* side of agentic commerce: how RetailZero
exposes MCP and UCP so third-party agents (ChatGPT, Gemini) can transact on
behalf of customers.

`retailzero-native` flips the surface. Here the **end user** is the agent's
counterparty. The buyer has a conversation with a shopping agent, and when
authority is required, the agent authenticates the buyer **without leaving
the conversation**. This is the inflection point that decides whether
agentic commerce converts or bounces.

The business thesis: every redirect out of an agent surface costs conversion
and every custom identity build adds OpEx. Auth0's Native Passkeys API
removes the redirect and keeps the identity layer as managed infrastructure.
The result is faster time-to-market for new agent channels and lower ongoing
engineering spend on authentication.

## 2. Architecture at a glance

```
┌────────────────────────────────────────────────────────────────────────────┐
│ Browser                                                                    │
│                                                                            │
│   ┌────────────────────┐                                                   │
│   │  ChatShell         │  Messages + attachments (products, cart, auth)   │
│   │   └─ Message       │                                                   │
│   │   └─ InlineAuthGate│ ◄────── agent emits auth_gate attachment          │
│   │   └─ ProductCard   │                                                   │
│   │   └─ CartCard      │                                                   │
│   └────────┬───────────┘                                                   │
└────────────┼───────────────────────────────────────────────────────────────┘
             │   fetch('/api/auth/passkey/...'),  fetch('/api/agent/chat')
             ▼
┌────────────────────────────────────────────────────────────────────────────┐
│ Next.js route handlers (src/app/api)                                       │
│                                                                            │
│   /api/auth/passkey/register     ──► lib/auth0/passkeys.passkeyRegister    │
│   /api/auth/passkey/challenge    ──► lib/auth0/passkeys.passkeyChallenge   │
│   /api/auth/passkey/verify       ──► lib/auth0/passkeys.passkeyVerify      │
│   /api/auth/passwordless/start   ──► lib/auth0/passwordless.start          │
│   /api/auth/passwordless/verify  ──► lib/auth0/passwordless.verify         │
│   /api/auth/session              ──► jose HS256 cookie                     │
│                                                                            │
│   /api/agent/chat                ──► lib/agent/engine (scripted)           │
│   /api/commerce/{catalog,cart,checkout}                                    │
└────────────┬───────────────────────────────────────────────────────────────┘
             │   HTTPS
             ▼
┌────────────────────────────────────────────────────────────────────────────┐
│ Auth0 tenant (Authentication API)                                          │
│                                                                            │
│   POST /passkey/register                                                   │
│   POST /passkey/challenge                                                  │
│   POST /oauth/token  grant_type=urn:okta:params:oauth:grant-type:webauthn  │
│   POST /passwordless/start                                                 │
│   POST /oauth/token  grant_type=http://auth0.com/oauth/grant-type/...      │
└────────────────────────────────────────────────────────────────────────────┘
```

`NEXT_PUBLIC_DEMO_MODE=true` short-circuits the last hop so the app runs
offline and emits realistic Auth0-shaped responses. Flipping the flag routes
the exact same client calls to a real tenant.

## 3. Directory layout

```
retailzero-native/
├── package.json                # Next 16 · React 19 · Tailwind 4 · shadcn · jose
├── components.json             # shadcn config (new-york, neutral)
├── .env.local.example          # Auth0 tenant + RP ID + demo flag
├── src/
│   ├── app/
│   │   ├── layout.tsx          # Root layout (Inter, metadata)
│   │   ├── page.tsx            # TopBar + ChatShell + SideRail composition
│   │   ├── icon.svg            # RetailZero mark
│   │   ├── globals.css         # Tailwind 4 theme, Auth0 purple, glass, bubble anim
│   │   └── api/
│   │       ├── auth/
│   │       │   ├── passkey/{register,challenge,verify}/route.ts
│   │       │   ├── passwordless/{start,verify}/route.ts
│   │       │   ├── session/route.ts
│   │       │   └── logout/route.ts
│   │       ├── agent/chat/route.ts        # scripted agent turn
│   │       └── commerce/{catalog,cart,checkout}/route.ts
│   ├── components/
│   │   ├── ui/                 # shadcn primitives (button, input, card, …)
│   │   ├── layout/
│   │   │   ├── TopBar.tsx
│   │   │   └── SideRail.tsx
│   │   ├── agent/
│   │   │   ├── ChatShell.tsx   # state machine + message stream
│   │   │   ├── Message.tsx     # renders text + attachment polymorphically
│   │   │   ├── Composer.tsx    # textarea + quick suggestions
│   │   │   ├── ProductCard.tsx
│   │   │   ├── CartCard.tsx
│   │   │   └── OrderConfirmation.tsx
│   │   └── auth/
│   │       └── InlineAuthGate.tsx          # ★ the differentiator
│   ├── lib/
│   │   ├── auth0/
│   │   │   ├── config.ts       # env vars, grant constants
│   │   │   ├── session.ts      # jose JWT cookie
│   │   │   ├── passkeys.ts     # Native Passkeys API client
│   │   │   └── passwordless.ts # Passwordless API client
│   │   ├── agent/
│   │   │   ├── engine.ts       # intent classifier + state machine
│   │   │   └── client-webauthn.ts   # browser-side ceremony orchestration
│   │   ├── commerce/store.ts   # in-memory cart / orders, keyed by session.sub
│   │   ├── types.ts            # chat message, product, attachments
│   │   └── utils.ts            # cn, formatCurrency, nano
│   └── data/catalog.ts         # six curated RetailZero SKUs
└── SUMMARY.md (this file)
```

## 4. Component map

| Component                     | Role                                                                 |
|-------------------------------|----------------------------------------------------------------------|
| `app/page.tsx`                | Wires TopBar + ChatShell + SideRail; hydrates session on mount.      |
| `TopBar`                      | Brand mark, Auth0 Native Passkeys badge, avatar + method indicator.  |
| `SideRail`                    | Editorial rail explaining the session, scopes, and value props.      |
| `ChatShell`                   | Streams messages, tracks `lastGridIds` + `pendingAction`, resumes.   |
| `Message`                     | Renders text bubble + polymorphic attachment (product / cart / gate).|
| `Composer`                    | Textarea + shortcut suggestion pills.                                |
| `ProductCard`                 | Editorial product tile with SVG silhouette keyed to palette.         |
| `CartCard`                    | Inline cart summary with subtotal, shipping, total, and checkout.    |
| `OrderConfirmation`           | Post-checkout receipt chip.                                          |
| **`InlineAuthGate`**          | **The differentiator.** Lets the buyer pick passkey or email OTP and completes the ceremony without leaving the chat. |
| `lib/auth0/passkeys.ts`       | `passkeyRegister`, `passkeyChallenge`, `passkeyVerify`. Shape-for-shape match of Auth0's Native Passkeys API. |
| `lib/auth0/passwordless.ts`   | `passwordlessStart`, `passwordlessVerify`. Email and SMS OTP.        |
| `lib/auth0/session.ts`        | HS256-signed httpOnly cookie (`rz_session`). 12h TTL.                |
| `lib/agent/engine.ts`         | Intent classifier, commerce tool call, message stream. Issues `auth_gate` whenever an action requires a verified `sub`. |
| `lib/agent/client-webauthn.ts`| Orchestrates `/passkey/challenge`, `navigator.credentials.get()`, and `/passkey/verify`. Falls back to a synthetic response in demo mode. |

## 5. Flow: "Add to cart" with inline passkey verification

```
Buyer                ChatShell             /api/agent/chat          /api/auth/passkey/*           Auth0
  │                       │                        │                         │                        │
  │── "Tempo runs" ─────►│                        │                         │                        │
  │                       │── POST /agent/chat ──►│                         │                        │
  │                       │                        │── handle()              │                        │
  │                       │◄── product_grid ──────│                         │                        │
  │                       │                        │                         │                        │
  │── Tap "Add to cart" ─►│                        │                         │                        │
  │                       │── POST /agent/chat ──►│                         │                        │
  │                       │                        │ No session -> auth_gate │                        │
  │                       │◄── auth_gate ─────────│                         │                        │
  │                       │                        │                         │                        │
  │── Pick "Passkey" ────►│── POST /passkey/challenge ───────────────────►  │── POST /passkey/challenge ─►│
  │                       │                        │                         │◄── options + auth_session ─│
  │                       │ navigator.credentials.get()                       │                        │
  │◄──── Face ID ────────│                        │                         │                        │
  │                       │── POST /passkey/verify ──────────────────────►  │── POST /oauth/token ───────►│
  │                       │                        │                         │◄── access_token ───────────│
  │                       │◄── { user, tokens } ─────────────────────────── │                        │
  │                       │                        │                         │                        │
  │                       │── POST /agent/chat mode=resume ──►             │                        │
  │                       │◄── cart_card ─────────│                         │                        │
  │◄── "Added to cart" ──│                        │                         │                        │
```

## 6. Auth0 API surface, exactly as called

### Native Passkeys
```
POST /passkey/challenge               → { authn_params_public_key, auth_session }
POST /passkey/register (signup)       → { authn_params_public_key, auth_session }
POST /oauth/token                     → { access_token, id_token, refresh_token, ... }
  grant_type = urn:okta:params:oauth:grant-type:webauthn
  client_id, realm, auth_session, authn_response, audience?, scope?
```

### Passwordless
```
POST /passwordless/start              → { _id, email|phone_number }
  client_id, connection(email|sms), email|phone_number, send="code"
POST /oauth/token                     → { access_token, id_token, refresh_token, ... }
  grant_type = http://auth0.com/oauth/grant-type/passwordless/otp
  client_id, username, otp, realm, scope?, audience?
```

### Session binding
The verify routes mint a short-lived HS256 cookie (`rz_session`) so the agent
can act on the buyer's behalf for subsequent turns. The access token preview
is returned to the client for the "Under the hood" rail. The full token
never leaves the server.

## 7. State machine

```
           ┌──────────────┐
           │    guest     │  (no rz_session cookie)
           └──────┬───────┘
                  │ user asks for cart / checkout / add-to-cart
                  ▼
           ┌──────────────┐          auth_gate
           │   pending    │  ◄─── agent emits attachment
           └──────┬───────┘
                  │
     ┌────────────┴────────────┐
     │                         │
  passkey                 passwordless
     │                         │
     │ /passkey/challenge      │ /passwordless/start
     │ navigator.credentials   │ (email OTP delivered)
     │ /passkey/verify         │ /passwordless/verify
     ▼                         ▼
           ┌──────────────┐
           │  verified    │  (rz_session set; method noted)
           └──────┬───────┘
                  │ engine.resume(pendingAction)
                  ▼
           ┌──────────────┐
           │   acted      │  (cart updated / order placed)
           └──────────────┘
```

## 8. Extension points

- **LLM agent.** Swap `lib/agent/engine.ts` for a real model backend. Keep
  the same `ChatMessage` and `Attachment` shapes and the UI requires no
  changes.
- **Real WebAuthn.** Set `NEXT_PUBLIC_DEMO_MODE=false`. The ceremony already
  calls `navigator.credentials.get()` and `.create()` with correctly decoded
  public-key options, and the verify route forwards `authn_response` as-is.
- **Step-up auth.** Add ACR-based escalation (CIBA push on high-value
  orders) alongside the existing gate. The attachment type `AuthGate`
  already carries an `allowMethods` list that can include more channels.
- **AP2 payments.** `placeOrder` is the integration point for the Agent
  Payments Protocol tokenized credential handoff.

## 9. Business framing

Every commerce brand running an AI agent faces the same conversion cliff:
the moment the shopper has to authenticate, the agent stops being the
destination and becomes a doorway. The buyer is pushed to a hosted login
page, loses context, and drops out. At the same time, every custom identity
build adds ongoing OpEx: a login page to brand and host, a WebAuthn
relying-party server to operate, and an audit surface to maintain.

Auth0's Native Passkeys API closes both gaps. The brand keeps the agent UI,
Auth0 keeps running the identity layer as managed infrastructure, and the
buyer never notices a handoff. This project is a reference for that pattern.
It compresses the authentication step from a full page navigation into a
single inline bubble, and it does so with APIs the brand is already paying
for.

The compounding advantage: once the Native Passkeys flow is wired into one
agent channel, every new agent surface (a storefront widget, a voice
channel, a messaging bot) inherits the same zero-redirect posture at nearly
zero marginal engineering cost. The integration investment compounds across
channels. Conversion at the auth step stays high. Time-to-market for new
agent surfaces drops from weeks of custom identity work to days of surface
work on top of a stable foundation.
