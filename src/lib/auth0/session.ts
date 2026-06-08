import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";

const SESSION_COOKIE = "rz_session";
const SESSION_SECRET = new TextEncoder().encode(
  process.env.SESSION_SECRET ?? "dev-insecure-secret-rotate-me-rotate-me-rotate-me"
);

/**
 * Authenticated session payload, signed with HS256 and stored in an httpOnly
 * cookie. We persist the access_token so the My Profile page can call the
 * Auth0 My Account API on behalf of the user without round-tripping back
 * through Universal Login or another /oauth/token grant.
 *
 * `picture` mirrors the OIDC standard claim for profile avatars. `name` and
 * `email` come from the same id_token. None of these fields ever leave the
 * server unless `publicView()` is used, which strips the access_token before
 * sending the session to the browser.
 */
export type Session = {
  sub: string;
  email?: string;
  name?: string;
  picture?: string;
  method: "passkey" | "passwordless";
  /** Access token minted with the My Account audience + scopes. Server-only. */
  access_token: string;
  /** Mirrors access_token expiry (Unix seconds). */
  at_exp: number;
};

export type PublicSession = Omit<Session, "access_token">;

export async function createSession(s: Session) {
  const jwt = await new SignJWT(s as unknown as Record<string, unknown>)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("12h")
    .sign(SESSION_SECRET);
  const jar = await cookies();
  jar.set(SESSION_COOKIE, jwt, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 12,
  });
}

export async function readSession(): Promise<Session | null> {
  const jar = await cookies();
  const raw = jar.get(SESSION_COOKIE)?.value;
  if (!raw) return null;
  try {
    const { payload } = await jwtVerify(raw, SESSION_SECRET);
    return payload as unknown as Session;
  } catch {
    return null;
  }
}

/**
 * Strip the access_token before exposing a session to the browser. The cookie
 * itself stays httpOnly, but anything we serialize through /api/auth/session
 * goes into client-side React state — the access token must never ride along.
 */
export function publicView(s: Session): PublicSession {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { access_token, ...rest } = s;
  return rest;
}

export async function clearSession() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}
