/**
 * Guest cart identity.
 *
 * Anonymous buyers can build a cart without authenticating. We key the cart
 * on a stable guest ID stored in an httpOnly cookie. On successful auth, the
 * verify route merges the guest cart into the new authenticated sub and
 * clears this cookie, so the cart survives the auth step without leaking
 * identity state to the client.
 */
import { cookies } from "next/headers";
import { nano } from "@/lib/utils";

const GUEST_COOKIE = "rz_guest";

function guestCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 30, // 30 days
  };
}

export async function readGuestId(): Promise<string | null> {
  const jar = await cookies();
  return jar.get(GUEST_COOKIE)?.value ?? null;
}

export async function getOrCreateGuestId(): Promise<string> {
  const jar = await cookies();
  const existing = jar.get(GUEST_COOKIE)?.value;
  if (existing) return existing;
  const id = "guest_" + nano("g");
  jar.set(GUEST_COOKIE, id, guestCookieOptions());
  return id;
}

export async function clearGuestId(): Promise<void> {
  const jar = await cookies();
  jar.delete(GUEST_COOKIE);
}
