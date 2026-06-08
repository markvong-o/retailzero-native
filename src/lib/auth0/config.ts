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

/**
 * My Account API audience. Defaults to `https://${AUTH0_DOMAIN}/me/` per the
 * Early Access docs. Override only if your tenant exposes the API on a custom
 * domain. Tokens minted with this audience scope to the calling user's own
 * resources, so they're safe to surface to the user's browser session.
 */
export const AUTH0_MY_ACCOUNT_AUDIENCE =
  process.env.AUTH0_MY_ACCOUNT_AUDIENCE ??
  (AUTH0_DOMAIN ? `https://${AUTH0_DOMAIN}/me/` : "");

/**
 * Scopes requested at sign-in to power the My Profile page. Each maps to a
 * single capability on the My Account API:
 *   - read/update/delete/create:me:authentication_methods drive the Passkeys tab
 *   - read:me:factors drives the Factors tab (MFA enrollment view)
 *   - read/create/delete:me:connected_accounts drive the Connected Accounts tab
 * Granting only the minimum scopes the UI needs keeps the access token blast
 * radius tight even though it lives in the browser-signed JWT.
 */
export const MY_ACCOUNT_SCOPES = [
  "read:me:authentication_methods",
  "update:me:authentication_methods",
  "delete:me:authentication_methods",
  "create:me:authentication_methods",
  "read:me:factors",
  "read:me:connected_accounts",
  "create:me:connected_accounts",
  "delete:me:connected_accounts",
] as const;

/**
 * Scope string sent on /oauth/token. Includes OIDC scopes for id_token claims
 * (sub, email, name, picture) plus all My Account capabilities listed above.
 */
export const SIGNIN_SCOPE = `openid profile email ${MY_ACCOUNT_SCOPES.join(" ")}`;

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
