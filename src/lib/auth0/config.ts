/**
 * Auth0 tenant configuration for Native Passkeys + Passwordless.
 *
 * This project calls the Authentication API directly:
 *   - POST /passkey/register                  (signup challenge)
 *   - POST /passkey/challenge                 (login challenge)
 *   - POST /oauth/token                       grant_type=urn:okta:params:oauth:grant-type:webauthn
 *   - POST /passwordless/start                (email/SMS OTP delivery)
 *   - POST /oauth/token                       grant_type=http://auth0.com/oauth/grant-type/passwordless/otp
 *
 * Demo mode (NEXT_PUBLIC_DEMO_MODE=true) simulates the upstream calls so the
 * app runs end-to-end without an Auth0 tenant. It is OFF by default so an
 * unconfigured deployment fails loudly instead of silently issuing fake
 * sessions. Reviewers running offline must opt in explicitly.
 */

export const AUTH0_DOMAIN = process.env.AUTH0_DOMAIN ?? "";
export const AUTH0_CLIENT_ID = process.env.AUTH0_CLIENT_ID ?? "";
export const AUTH0_PASSKEY_REALM =
  process.env.AUTH0_PASSKEY_REALM ?? "Username-Password-Authentication";
export const AUTH0_PASSWORDLESS_CONNECTION =
  process.env.AUTH0_PASSWORDLESS_CONNECTION ?? "email";
export const AUTH0_AUDIENCE = process.env.AUTH0_AUDIENCE ?? "";

export const RP_ID = process.env.NEXT_PUBLIC_RP_ID ?? "localhost";
export const RP_NAME = process.env.NEXT_PUBLIC_RP_NAME ?? "RetailZero";
export const APP_ORIGIN =
  process.env.NEXT_PUBLIC_APP_ORIGIN ?? "http://localhost:3000";

// Default OFF: an unset flag means real Auth0. Combined with auth0Url's
// fail-loud check below, that means a deployment with no AUTH0_DOMAIN throws
// instead of minting fake sessions.
export const DEMO_MODE = process.env.NEXT_PUBLIC_DEMO_MODE === "true";

export const GRANT_WEBAUTHN = "urn:okta:params:oauth:grant-type:webauthn";
export const GRANT_PASSWORDLESS_OTP =
  "http://auth0.com/oauth/grant-type/passwordless/otp";

/**
 * Telemetry header sent on every Authentication API call. Auth0 uses this for
 * usage analytics and debugging. Safe to include even in demo mode (the real
 * fetch never fires there).
 */
export const AUTH0_CLIENT_HEADER = Buffer.from(
  JSON.stringify({ name: "retailzero-native", version: "0.1.0" })
).toString("base64");

export function auth0Url(path: string) {
  if (DEMO_MODE) return AUTH0_DOMAIN ? `https://${AUTH0_DOMAIN}${path}` : path;
  if (!AUTH0_DOMAIN) {
    throw new Error(
      "AUTH0_DOMAIN is required when NEXT_PUBLIC_DEMO_MODE is false"
    );
  }
  return `https://${AUTH0_DOMAIN}${path}`;
}
