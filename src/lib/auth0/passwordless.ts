/**
 * Passwordless API client.
 *
 * Real mode shape:
 *   POST /passwordless/start  { client_id, connection, email|phone_number, send: "code" }
 *   POST /oauth/token         grant_type=http://auth0.com/oauth/grant-type/passwordless/otp
 *                             { client_id, username, otp, realm, scope? }
 *
 * Demo mode: returns a stable six-digit OTP (424242) so reviewers can run the
 * flow offline without an email/SMS provider wired up.
 */
import {
  AUTH0_CLIENT_ID,
  AUTH0_PASSWORDLESS_CONNECTION,
  AUTH0_AUDIENCE,
  GRANT_PASSWORDLESS_OTP,
  DEMO_MODE,
  auth0Url,
} from "./config";
import type { TokenResponse } from "./passkeys";

export async function passwordlessStart(args: {
  channel: "email" | "sms";
  to: string;
}) {
  if (DEMO_MODE) {
    return {
      _id: "demo.pwl.start",
      email: args.channel === "email" ? args.to : undefined,
      phone_number: args.channel === "sms" ? args.to : undefined,
      // NOTE: the real /passwordless/start does not return the OTP. This is
      // only surfaced for the local demo.
      demo_otp: "424242",
    };
  }
  const body: Record<string, unknown> = {
    client_id: AUTH0_CLIENT_ID,
    connection: args.channel === "email" ? "email" : "sms",
    send: "code",
  };
  if (args.channel === "email") body.email = args.to;
  else body.phone_number = args.to;

  const r = await fetch(auth0Url("/passwordless/start"), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`passwordless/start failed: ${r.status}`);
  return await r.json();
}

export async function passwordlessVerify(args: {
  channel: "email" | "sms";
  to: string;
  otp: string;
  scope?: string;
  audience?: string;
}): Promise<TokenResponse> {
  if (DEMO_MODE) {
    if (args.otp !== "424242") {
      throw new Error("Invalid code");
    }
    return {
      access_token: `demo.at.pwl.${Math.random().toString(36).slice(2)}`,
      id_token: `demo.idt.pwl.${Math.random().toString(36).slice(2)}`,
      refresh_token: `demo.rt.pwl.${Math.random().toString(36).slice(2)}`,
      token_type: "Bearer",
      expires_in: 3600,
    };
  }
  const body: Record<string, unknown> = {
    grant_type: GRANT_PASSWORDLESS_OTP,
    client_id: AUTH0_CLIENT_ID,
    username: args.to,
    otp: args.otp,
    realm: AUTH0_PASSWORDLESS_CONNECTION,
  };
  const audience = args.audience ?? (AUTH0_AUDIENCE || undefined);
  if (audience) body.audience = audience;
  if (args.scope) body.scope = args.scope;

  const r = await fetch(auth0Url("/oauth/token"), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`oauth/token (passwordless) failed: ${r.status}`);
  return (await r.json()) as TokenResponse;
}
