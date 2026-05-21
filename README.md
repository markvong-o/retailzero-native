# RetailZero Native · Agentic Commerce, Built for Speed

RetailZero Native is a B2C agentic commerce reference that cuts integration
OpEx and accelerates go-to-market for AI-native commerce surfaces. The buyer
never leaves the agent chat to authenticate. When the shopper adds to cart,
checks their account, or completes checkout, the agent runs an inline auth
ceremony against Auth0's **Native Passkeys API** and **Passwordless API**,
then resumes the conversation without a page redirect.

This project is an extension of `retailzero-mcp`. Where `retailzero-mcp`
shows how first- and third-party AI clients (ChatGPT MCP, Gemini UCP) connect
to a RetailZero storefront, this project is purely the end-user surface: the
buyer IS the user, the agent IS the storefront, and Auth0 is the
always-present identity layer.

## Why this matters

- **Zero-redirect auth.** No Universal Login, no hosted page. Every auth
  ceremony runs inline in the chat via `POST /passkey/challenge`, `POST
  /passwordless/start`, and the `urn:okta:params:oauth:grant-type:webauthn`
  and passwordless OTP grants. This removes the largest conversion cliff in
  agentic commerce.
- **Inline auth gate.** When the agent needs authority to act, it emits an
  `auth_gate` attachment in the chat. The buyer picks passkey or email OTP,
  completes the ceremony, and the agent resumes the pending action (add to
  cart, checkout) automatically.
- **Preserves buyer context.** The buyer keeps the product they were looking
  at, the size they selected, and the conversation they were having.
  Conversion does not drop at the auth step.
- **Lower integration OpEx.** Auth0 runs the identity layer as managed
  infrastructure. No Universal Login page to brand, host, or maintain. No
  custom WebAuthn server to ship. Engineering spend on authentication
  reduces to wiring the APIs already paid for.
- **Faster time-to-market for new agent channels.** Once Native Passkeys is
  wired into one agent surface, every additional surface (widget, voice,
  messaging) inherits the zero-redirect posture for the cost of its UI alone.

## Stack

- Next.js 16 (App Router), React 19, TypeScript 5
- Tailwind v4 + shadcn/ui (New York style), lucide-react, framer-motion
- `jose` for HS256 session cookies
- Auth0 Authentication API (direct HTTPS calls, no SDK)

## Run it

```bash
npm install
cp .env.local.example .env.local
npm run dev
```

Open http://localhost:3000.

By default the app runs with `NEXT_PUBLIC_DEMO_MODE=true`, which simulates
the Auth0 round-trips so the demo works end-to-end without a tenant. To run
against a real Auth0 tenant:

1. Set `NEXT_PUBLIC_DEMO_MODE=false` in `.env.local`.
2. Provision a Native (public) application in Auth0 with the WebAuthn and
   Passwordless OTP grant types enabled.
3. Supply `AUTH0_DOMAIN`, `AUTH0_CLIENT_ID`, `AUTH0_PASSKEY_REALM`,
   `AUTH0_PASSWORDLESS_CONNECTION`, and optionally `AUTH0_AUDIENCE`.

## Demo flow

1. Agent greets, offers four shortcut suggestions.
2. Buyer asks for a category (for example, "something for tempo runs").
3. Agent returns a product grid.
4. Buyer taps **Add to cart** on any product.
5. Because the session is unauthenticated, the agent emits an **auth_gate**
   attachment in the chat. Buyer chooses passkey or email OTP.
6. Verification completes inline. Agent resumes and adds the product to the
   cart.
7. Buyer says "checkout". Order is placed with the session from step 6.

Architecture details, flow diagrams, and component map are in
[`SUMMARY.md`](./SUMMARY.md).
