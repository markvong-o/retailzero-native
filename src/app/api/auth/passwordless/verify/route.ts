import { NextResponse } from "next/server";
import { decodeJwt } from "jose";
import { z } from "zod";
import { passwordlessVerify } from "@/lib/auth0/passwordless";
import {
  AUTH0_MY_ACCOUNT_AUDIENCE,
  DEMO_MODE,
  SIGNIN_SCOPE,
} from "@/lib/auth0/config";
import { createSession } from "@/lib/auth0/session";
import { clearGuestId, readGuestId } from "@/lib/commerce/guest";
import { mergeCart, reassignCommerceOrders } from "@/lib/commerce/store";
import { reassignOrdersByOwner } from "@/lib/store/orders";
import { nano } from "@/lib/utils";

const schema = z.object({
  channel: z.enum(["email", "sms"]),
  to: z.string().min(3),
  otp: z.string().min(4).max(10),
  name: z.string().optional(),
});

type IdTokenClaims = {
  sub?: string;
  email?: string;
  name?: string;
  picture?: string;
};

export async function POST(req: Request) {
  const parsed = schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }
  try {
    // Same audience + scopes as the passkey path, so the My Profile page works
    // identically regardless of which method was used to sign in.
    const tokens = await passwordlessVerify({
      channel: parsed.data.channel,
      to: parsed.data.to,
      otp: parsed.data.otp,
      scope: SIGNIN_SCOPE,
      audience: AUTH0_MY_ACCOUNT_AUDIENCE || undefined,
    });

    let sub: string;
    let email: string | undefined;
    let name: string | undefined;
    let picture: string | undefined;
    if (!DEMO_MODE && tokens.id_token) {
      const claims = decodeJwt(tokens.id_token) as IdTokenClaims;
      if (!claims.sub) {
        return NextResponse.json(
          { error: "verify_failed", message: "id_token missing sub" },
          { status: 401 }
        );
      }
      sub = claims.sub;
      email = claims.email;
      name = claims.name;
      picture = claims.picture;
    } else {
      sub = `auth0|${nano("pwl")}`;
      email = parsed.data.channel === "email" ? parsed.data.to : undefined;
      name = parsed.data.name;
    }

    // Merge any guest cart built before sign-in into the new sub and reassign
    // any guest-placed orders to the same principal, then drop the cookie so
    // future requests key cart and order ops directly to the user.
    const guestId = await readGuestId();
    let claimedOrderIds: string[] = [];
    if (guestId) {
      mergeCart(guestId, sub);
      const a = reassignOrdersByOwner(guestId, sub);
      const b = reassignCommerceOrders(guestId, sub);
      claimedOrderIds = Array.from(new Set([...a, ...b]));
      await clearGuestId();
    }
    await createSession({
      sub,
      email,
      name,
      picture,
      method: "passwordless",
      access_token: tokens.access_token,
      at_exp: Math.floor(Date.now() / 1000) + tokens.expires_in,
    });
    return NextResponse.json({
      ok: true,
      token_preview: {
        access_token: tokens.access_token.slice(0, 24) + "...",
        token_type: tokens.token_type,
        expires_in: tokens.expires_in,
      },
      user: {
        sub,
        email,
        name,
        picture,
        method: "passwordless",
      },
      claimedOrderIds,
    });
  } catch (e: unknown) {
    return NextResponse.json(
      { error: "verify_failed", message: (e as Error).message },
      { status: 401 }
    );
  }
}
