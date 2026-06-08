/**
 * Native Passkeys API client.
 *
 * Real mode shape (maps 1:1 to Auth0 Authentication API):
 *   POST /passkey/register  -> { authn_params_public_key, auth_session }
 *   POST /passkey/challenge -> { authn_params_public_key, auth_session }
 *   POST /oauth/token       -> { access_token, id_token, ... }
 *
 * All challenge ceremonies happen in-app. The agent chat calls this module
 * through our Next.js route handlers: the browser never redirects to
 * Universal Login.
 */
import {
  AUTH0_CLIENT_ID,
  AUTH0_CLIENT_HEADER,
  AUTH0_PASSKEY_REALM,
  AUTH0_AUDIENCE,
  GRANT_WEBAUTHN,
  RP_ID,
  RP_NAME,
  DEMO_MODE,
  auth0Url,
} from "./config";

export type PublicKeyRegisterOptions = {
  challenge: string;
  timeout: number;
  rp: { id: string; name: string };
  pubKeyCredParams: { type: "public-key"; alg: number }[];
  authenticatorSelection: {
    residentKey: "required" | "preferred";
    userVerification: "preferred" | "required" | "discouraged";
  };
  user: { id: string; name: string; displayName: string };
};

export type PublicKeyChallengeOptions = {
  challenge: string;
  timeout: number;
  rpId: string;
  userVerification: "preferred" | "required" | "discouraged";
};

export type AuthnResponse = {
  id: string;
  rawId: string;
  type: "public-key";
  authenticatorAttachment?: "platform" | "cross-platform";
  response: {
    clientDataJSON: string;
    attestationObject?: string;
    authenticatorData?: string;
    signature?: string;
    userHandle?: string;
  };
  clientExtensionResults?: Record<string, unknown>;
};

export type TokenResponse = {
  access_token: string;
  id_token?: string;
  refresh_token?: string;
  token_type: "Bearer";
  expires_in: number;
};

// -------------------- DEMO MODE helpers --------------------
function b64url(bytes: Uint8Array) {
  return Buffer.from(bytes).toString("base64url");
}
function randBytes(n: number) {
  const a = new Uint8Array(n);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(a);
  } else {
    for (let i = 0; i < n; i++) a[i] = Math.floor(Math.random() * 256);
  }
  return a;
}

// -------------------- Error contract --------------------
/**
 * Surfaces the JSON body Auth0 returns on 4xx (`error`, `error_description`,
 * `error_uri`) so callers and the chat UI can show the real reason instead of
 * a bare HTTP status.
 */
export class Auth0ApiError extends Error {
  readonly status: number;
  readonly error?: string;
  readonly error_description?: string;
  readonly error_uri?: string;
  constructor(args: {
    status: number;
    error?: string;
    error_description?: string;
    error_uri?: string;
    fallback: string;
  }) {
    super(args.error_description ?? args.error ?? args.fallback);
    this.name = "Auth0ApiError";
    this.status = args.status;
    this.error = args.error;
    this.error_description = args.error_description;
    this.error_uri = args.error_uri;
  }
}

async function postAuth0Json<T>(path: string, body: unknown, fallback: string): Promise<T> {
  const url = auth0Url(path);
  // Mask the WebAuthn assertion blob from logs (huge + noisy), but keep
  // every other field — including client_id, realm, audience, scope — so
  // misconfigurations like "invalid_client" are immediately diagnosable.
  const loggedBody = redactForLog(body);
  console.log(`[auth0:request] POST ${url}`, JSON.stringify(loggedBody));

  const r = await fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "Auth0-Client": AUTH0_CLIENT_HEADER,
    },
    body: JSON.stringify(body),
  });
  const text = await r.text();
  const json = text ? safeJson(text) : null;
  console.log(
    `[auth0:response] ${r.status} ${r.statusText} ${url}`,
    text.length > 800 ? text.slice(0, 800) + "...(truncated)" : text
  );
  if (!r.ok) {
    const err = (json ?? {}) as {
      error?: string;
      error_description?: string;
      error_uri?: string;
    };
    console.error(
      `[auth0:error] ${path} -> error="${err.error}" description="${err.error_description}" status=${r.status}`
    );
    throw new Auth0ApiError({
      status: r.status,
      error: err.error,
      error_description: err.error_description,
      error_uri: err.error_uri,
      fallback: `${fallback}: ${r.status}`,
    });
  }
  return json as T;
}

/**
 * Redacts large or sensitive payload fields from log output. Keeps everything
 * a developer needs to debug "invalid_client" / "invalid_request" issues
 * (client_id, realm, audience, scope, grant_type, organization) but trims the
 * full WebAuthn assertion which is unreadable in a terminal.
 */
function redactForLog(body: unknown): unknown {
  if (!body || typeof body !== "object") return body;
  const b = { ...(body as Record<string, unknown>) };
  if (b.authn_response && typeof b.authn_response === "object") {
    b.authn_response = "[webauthn-assertion-redacted]";
  }
  if (typeof b.auth_session === "string" && b.auth_session.length > 24) {
    b.auth_session = b.auth_session.slice(0, 24) + "...";
  }
  return b;
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

// -------------------- Register --------------------
export async function passkeyRegister(user: {
  email: string;
  name?: string;
  organization?: string;
}) {
  if (DEMO_MODE) {
    const authn_params_public_key: PublicKeyRegisterOptions = {
      challenge: b64url(randBytes(32)),
      timeout: 60_000,
      rp: { id: RP_ID, name: RP_NAME },
      pubKeyCredParams: [
        { type: "public-key", alg: -8 }, // EdDSA
        { type: "public-key", alg: -7 }, // ES256
        { type: "public-key", alg: -257 }, // RS256
      ],
      authenticatorSelection: {
        residentKey: "required",
        userVerification: "preferred",
      },
      user: {
        id: b64url(randBytes(16)),
        name: user.email,
        displayName: user.name ?? user.email,
      },
    };
    return {
      authn_params_public_key,
      auth_session: `demo.reg.${b64url(randBytes(12))}`,
    };
  }
  const body: Record<string, unknown> = {
    client_id: AUTH0_CLIENT_ID,
    realm: AUTH0_PASSKEY_REALM,
    user_profile: { email: user.email, name: user.name ?? user.email },
  };
  if (user.organization) body.organization = user.organization;
  return await postAuth0Json<{
    authn_params_public_key: PublicKeyRegisterOptions;
    auth_session: string;
  }>("/passkey/register", body, "passkey/register failed");
}

// -------------------- Challenge --------------------
// SHOWCASE_START: passkey_native_api_call
/**
 * Native Passkeys API: request a sign-in challenge.
 *
 * POST https://{tenant}/passkey/challenge is the Native Passkeys API endpoint.
 * Auth0 returns a fresh WebAuthn assertion challenge (`authn_params_public_key`)
 * plus an `auth_session` token that binds this challenge to the upcoming
 * /oauth/token redemption. The browser hands authn_params_public_key directly
 * to navigator.credentials.get(); the auth_session is opaque application state
 * carried through to verify.
 *
 * No Universal Login redirect, no third-party WebAuthn library: the application
 * owns the ceremony end to end and Auth0 owns credential storage and policy.
 */
export async function passkeyChallenge(args?: { organization?: string }) {
  if (DEMO_MODE) {
    const authn_params_public_key: PublicKeyChallengeOptions = {
      challenge: b64url(randBytes(32)),
      timeout: 60_000,
      rpId: RP_ID,
      userVerification: "preferred",
    };
    return {
      authn_params_public_key,
      auth_session: `demo.chl.${b64url(randBytes(12))}`,
    };
  }
  // POST https://{tenant}/passkey/challenge. The realm scopes the credential
  // store, organization narrows it to a tenant-of-tenants (B2B), and the
  // returned auth_session is what /oauth/token will require alongside the
  // signed authn_response from the browser to mint the session.
  const body: Record<string, unknown> = {
    client_id: AUTH0_CLIENT_ID,
    realm: AUTH0_PASSKEY_REALM,
  };
  if (args?.organization) body.organization = args.organization;
  return await postAuth0Json<{
    authn_params_public_key: PublicKeyChallengeOptions;
    auth_session: string;
  }>("/passkey/challenge", body, "passkey/challenge failed");
}
// SHOWCASE_END: passkey_native_api_call

// -------------------- Verify (token exchange) --------------------
export async function passkeyVerify(args: {
  auth_session: string;
  authn_response: AuthnResponse;
  scope?: string;
  audience?: string;
  organization?: string;
}): Promise<TokenResponse> {
  if (DEMO_MODE) {
    return {
      access_token: `demo.at.${b64url(randBytes(18))}`,
      id_token: `demo.idt.${b64url(randBytes(18))}`,
      refresh_token: `demo.rt.${b64url(randBytes(18))}`,
      token_type: "Bearer",
      expires_in: 3600,
    };
  }
  // POST https://{tenant}/oauth/token with the WebAuthn grant. Auth0 verifies
  // the assertion against the credential bound to auth_session, mints an
  // access_token (and id_token if openid is requested), and returns them here.
  const body: Record<string, unknown> = {
    grant_type: GRANT_WEBAUTHN,
    client_id: AUTH0_CLIENT_ID,
    realm: AUTH0_PASSKEY_REALM,
    auth_session: args.auth_session,
    authn_response: args.authn_response,
  };
  const audience = args.audience ?? (AUTH0_AUDIENCE || undefined);
  if (audience) body.audience = audience;
  if (args.scope) body.scope = args.scope;
  if (args.organization) body.organization = args.organization;

  return await postAuth0Json<TokenResponse>(
    "/oauth/token",
    body,
    "oauth/token (webauthn) failed"
  );
}
