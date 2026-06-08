/**
 * Browser-side WebAuthn ceremony helpers.
 *
 * Real flow (when DEMO_MODE is off in your Auth0 tenant):
 *   1. POST /api/auth/passkey/challenge  -> server calls /passkey/challenge
 *   2. navigator.credentials.get(...)    -> user taps Face ID / Touch ID
 *   3. POST /api/auth/passkey/verify     -> server exchanges for tokens
 *
 * Demo flow: we never call navigator.credentials (not all dev machines have
 * an authenticator bound to the dev origin), so we fabricate a realistic
 * authn_response that the demo route accepts.
 */
export async function runPasskeyCeremony(opts: {
  mode: "login" | "register";
  email?: string;
  name?: string;
}) {
  // Mirrors DEMO_MODE in lib/auth0/config.ts: default OFF so an unconfigured
  // build never substitutes a synthetic credential for a real ceremony.
  const isDemo = process.env.NEXT_PUBLIC_DEMO_MODE === "true";

  // 1. Challenge or registration options
  const chlRes =
    opts.mode === "register"
      ? await fetch("/api/auth/passkey/register", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ email: opts.email, name: opts.name }),
        })
      : await fetch("/api/auth/passkey/challenge", { method: "POST" });

  if (!chlRes.ok) throw await readErrorBody(chlRes, "Could not start passkey ceremony");
  const chl = await chlRes.json();
  const auth_session: string = chl.auth_session;

  // 2. authn_response. In real mode, call navigator.credentials here.
  let authn_response;
  if (!isDemo && typeof navigator !== "undefined" && navigator.credentials) {
    if (opts.mode === "register") {
      const pkOpts = chl.authn_params_public_key;
      const publicKey: PublicKeyCredentialCreationOptions = {
        ...pkOpts,
        challenge: b64urlToBuf(pkOpts.challenge),
        user: {
          ...pkOpts.user,
          id: b64urlToBuf(pkOpts.user.id),
        },
      } as PublicKeyCredentialCreationOptions;
      // Auth0 may include excludeCredentials when the user already has
      // passkeys bound to this RP. Each id arrives as base64url and must
      // be converted to ArrayBuffer for the WebAuthn API.
      if (Array.isArray(pkOpts.excludeCredentials)) {
        publicKey.excludeCredentials = pkOpts.excludeCredentials.map(
          (c: { id: string; type: "public-key"; transports?: AuthenticatorTransport[] }) => ({
            ...c,
            id: b64urlToBuf(c.id),
          })
        );
      }
      const cred = (await navigator.credentials.create({ publicKey })) as
        | PublicKeyCredential
        | null;
      if (!cred) throw new Error("Passkey create cancelled");
      authn_response = serializeCredential(cred);
    } else {
      const pkOpts = chl.authn_params_public_key;
      const publicKey: PublicKeyCredentialRequestOptions = {
        challenge: b64urlToBuf(pkOpts.challenge),
        timeout: pkOpts.timeout,
        rpId: pkOpts.rpId,
        userVerification: pkOpts.userVerification,
      } as PublicKeyCredentialRequestOptions;
      // Auth0 may scope the assertion to specific credentials for this user.
      if (Array.isArray(pkOpts.allowCredentials)) {
        publicKey.allowCredentials = pkOpts.allowCredentials.map(
          (c: { id: string; type: "public-key"; transports?: AuthenticatorTransport[] }) => ({
            ...c,
            id: b64urlToBuf(c.id),
          })
        );
      }
      if (pkOpts.extensions) publicKey.extensions = pkOpts.extensions;
      const cred = (await navigator.credentials.get({ publicKey })) as
        | PublicKeyCredential
        | null;
      if (!cred) throw new Error("Passkey assertion cancelled");
      authn_response = serializeCredential(cred);
    }
  } else {
    // Demo synthetic response: exact shape Auth0 expects
    authn_response = {
      id: "demo_cred_" + Math.random().toString(36).slice(2),
      rawId: "demo_cred_" + Math.random().toString(36).slice(2),
      type: "public-key" as const,
      authenticatorAttachment: "platform" as const,
      response: {
        clientDataJSON: btoa(
          JSON.stringify({
            type:
              opts.mode === "register" ? "webauthn.create" : "webauthn.get",
            challenge: chl.authn_params_public_key.challenge,
            origin:
              typeof window !== "undefined"
                ? window.location.origin
                : "http://localhost:3000",
          })
        ),
        attestationObject:
          opts.mode === "register" ? "demo_attestation" : undefined,
        authenticatorData:
          opts.mode === "login" ? "demo_authenticator_data" : undefined,
        signature: opts.mode === "login" ? "demo_signature" : undefined,
      },
    };
  }

  // 3. Verify and mint session
  const verifyRes = await fetch("/api/auth/passkey/verify", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      auth_session,
      authn_response,
      identity: { email: opts.email, name: opts.name },
    }),
  });
  if (!verifyRes.ok) throw await readErrorBody(verifyRes, "Verification failed");
  return (await verifyRes.json()) as {
    ok: true;
    user: { sub: string; email?: string; name?: string; method: "passkey" };
    token_preview: { access_token: string; expires_in: number };
    /**
     * Order IDs the verify route reassigned from the buyer's pre-auth guest
     * principal. Empty for users who never built a guest cart, populated when
     * the user authenticated via a save_order_prompt.
     */
    claimedOrderIds?: string[];
  };
}

/**
 * In-profile passkey enrollment. Used by the My Profile page to add a new
 * passkey to the already-authenticated user. Differs from runPasskeyCeremony()
 * in that it does NOT mint a new session; it only registers a credential
 * against the current bearer token (held server-side in the session cookie).
 *
 *   POST /api/me/authentication-methods/passkey/start  -> options
 *   navigator.credentials.create(...)                  -> user verifies
 *   POST /api/me/authentication-methods/passkey/finish -> server confirms
 */
export async function enrollPasskeyForCurrentUser() {
  const isDemo = process.env.NEXT_PUBLIC_DEMO_MODE === "true";

  const startRes = await fetch("/api/me/authentication-methods/passkey/start", {
    method: "POST",
  });
  if (!startRes.ok) throw await readErrorBody(startRes, "Could not start passkey enrollment");
  const start = await startRes.json();
  const auth_session: string = start.auth_session;
  const pkOpts = start.authn_params_public_key;

  let authn_response;
  if (!isDemo && typeof navigator !== "undefined" && navigator.credentials) {
    const publicKey: PublicKeyCredentialCreationOptions = {
      ...pkOpts,
      challenge: b64urlToBuf(pkOpts.challenge),
      user: {
        ...pkOpts.user,
        id: b64urlToBuf(pkOpts.user.id),
      },
    } as PublicKeyCredentialCreationOptions;
    if (Array.isArray(pkOpts.excludeCredentials)) {
      publicKey.excludeCredentials = pkOpts.excludeCredentials.map(
        (c: { id: string; type: "public-key"; transports?: AuthenticatorTransport[] }) => ({
          ...c,
          id: b64urlToBuf(c.id),
        })
      );
    }
    const cred = (await navigator.credentials.create({ publicKey })) as
      | PublicKeyCredential
      | null;
    if (!cred) throw new Error("Passkey create cancelled");
    authn_response = serializeCredential(cred);
  } else {
    authn_response = {
      id: "demo_cred_" + Math.random().toString(36).slice(2),
      rawId: "demo_cred_" + Math.random().toString(36).slice(2),
      type: "public-key" as const,
      authenticatorAttachment: "platform" as const,
      response: {
        clientDataJSON: btoa(
          JSON.stringify({
            type: "webauthn.create",
            challenge: pkOpts.challenge,
            origin:
              typeof window !== "undefined"
                ? window.location.origin
                : "http://localhost:3000",
          })
        ),
        attestationObject: "demo_attestation",
      },
    };
  }

  const finishRes = await fetch("/api/me/authentication-methods/passkey/finish", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ auth_session, authn_response }),
  });
  if (!finishRes.ok) throw await readErrorBody(finishRes, "Could not finish passkey enrollment");
  return (await finishRes.json()) as { method: { id: string; type: string; name?: string } };
}

/**
 * Reads the JSON body off a non-ok Response (which our route handlers return
 * with `error_description` when Auth0 surfaced one). Returns an object so
 * downstream catches can prefer the structured fields over a generic string.
 */
async function readErrorBody(res: Response, fallback: string): Promise<unknown> {
  try {
    const json = await res.json();
    if (json && typeof json === "object") return { ...json, message: (json as { message?: string }).message ?? fallback };
  } catch {
    // fall through
  }
  return new Error(`${fallback} (${res.status})`);
}

function b64urlToBuf(s: string): ArrayBuffer {
  const pad = "=".repeat((4 - (s.length % 4)) % 4);
  const b64 = (s + pad).replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64);
  const buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  return buf.buffer;
}

function bufToB64url(b: ArrayBuffer): string {
  const bytes = new Uint8Array(b);
  let s = "";
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function serializeCredential(cred: PublicKeyCredential) {
  const resp = cred.response as
    | AuthenticatorAttestationResponse
    | AuthenticatorAssertionResponse;
  const out: Record<string, unknown> = {
    id: cred.id,
    rawId: bufToB64url(cred.rawId),
    type: "public-key",
    authenticatorAttachment: cred.authenticatorAttachment ?? undefined,
    response: {
      clientDataJSON: bufToB64url(resp.clientDataJSON),
    },
  };
  if ("attestationObject" in resp) {
    (out.response as Record<string, unknown>).attestationObject = bufToB64url(
      (resp as AuthenticatorAttestationResponse).attestationObject
    );
  }
  if ("authenticatorData" in resp) {
    const asserted = resp as AuthenticatorAssertionResponse;
    (out.response as Record<string, unknown>).authenticatorData = bufToB64url(
      asserted.authenticatorData
    );
    (out.response as Record<string, unknown>).signature = bufToB64url(
      asserted.signature
    );
    if (asserted.userHandle)
      (out.response as Record<string, unknown>).userHandle = bufToB64url(
        asserted.userHandle
      );
  }
  const ext = cred.getClientExtensionResults();
  if (ext && Object.keys(ext).length > 0) {
    out.clientExtensionResults = ext;
  }
  return out;
}
