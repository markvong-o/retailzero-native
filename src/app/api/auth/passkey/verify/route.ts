import { NextResponse } from "next/server";
import { decodeJwt } from "jose";
import { z } from "zod";
import { Auth0ApiError, passkeyVerify } from "@/lib/auth0/passkeys";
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
  auth_session: z.string(),
  authn_response: z.object({
    id: z.string(),
    rawId: z.string(),
    type: z.literal("public-key"),
    authenticatorAttachment: z.enum(["platform", "cross-platform"]).optional(),
    response: z.object({
      clientDataJSON: z.string(),
      attestationObject: z.string().optional(),
      authenticatorData: z.string().optional(),
      signature: z.string().optional(),
      userHandle: z.string().optional(),
    }),
    clientExtensionResults: z.record(z.string(), z.unknown()).optional(),
  }),
  // Demo mode only: lets the offline UI label the session with whatever the
  // user typed. In real mode, identity is taken from the verified id_token.
  identity: z
    .object({ email: z.string().email().optional(), name: z.string().optional() })
    .optional(),
  organization: z.string().optional(),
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
    console.error("[passkey:verify] schema validation failed", parsed.error.flatten());
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }
  console.log(
    "[passkey:verify] inbound",
    {
      auth_session: parsed.data.auth_session.slice(0, 16) + "...",
      credential_id: parsed.data.authn_response.id,
      attachment: parsed.data.authn_response.authenticatorAttachment,
      identity: parsed.data.identity,
      organization: parsed.data.organization,
    }
  );
  try {
    // Request the My Account audience + scopes so the resulting access_token
    // is usable by the My Profile page without a second token exchange.
    const tokens = await passkeyVerify({
      auth_session: parsed.data.auth_session,
      authn_response: parsed.data.authn_response,
      scope: SIGNIN_SCOPE,
      audience: AUTH0_MY_ACCOUNT_AUDIENCE || undefined,
      organization: parsed.data.organization,
    });
    console.log("[passkey:verify] token exchange ok expires_in=", tokens.expires_in);

    // Identity source-of-truth:
    //  - Real mode: decode id_token claims (signed by Auth0; contents
    //    were attested by the WebAuthn ceremony we just completed).
    //  - Demo mode: Auth0 was never called, so id_token is fake.
    //    Fall back to the client-supplied identity strictly for demo UX.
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
      sub = `auth0|${nano("pk")}`;
      email = parsed.data.identity?.email;
      name = parsed.data.identity?.name;
    }

    // Merge any guest cart built before sign-in into the new sub and reassign
    // any guest-placed orders to the same principal, then drop the cookie so
    // future requests key cart and order ops directly to the user. The two
    // claim helpers operate on the FGA mirror and the commerce-store bucket
    // independently; both run unconditionally so a user who never built a
    // guest cart simply gets a no-op.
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
      method: "passkey",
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
      user: { sub, email, name, picture, method: "passkey" },
      claimedOrderIds,
    });
  } catch (e: unknown) {
    if (e instanceof Auth0ApiError) {
      console.error(`[passkey:verify] auth0 error=${e.error} status=${e.status} description=${e.error_description}`);
      return NextResponse.json(
        {
          error: e.error ?? "verify_failed",
          error_description: e.error_description,
          error_uri: e.error_uri,
          message: e.message,
        },
        { status: e.status }
      );
    }
    console.error("[passkey:verify] unexpected error", e);
    return NextResponse.json(
      { error: "verify_failed", message: (e as Error).message },
      { status: 401 }
    );
  }
}
