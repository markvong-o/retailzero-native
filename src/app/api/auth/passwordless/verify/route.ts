import { NextResponse } from "next/server";
import { z } from "zod";
import { passwordlessVerify } from "@/lib/auth0/passwordless";
import { createSession } from "@/lib/auth0/session";
import { clearGuestId, readGuestId } from "@/lib/commerce/guest";
import { mergeCart } from "@/lib/commerce/store";
import { nano } from "@/lib/utils";

const schema = z.object({
  channel: z.enum(["email", "sms"]),
  to: z.string().min(3),
  otp: z.string().min(4).max(10),
  name: z.string().optional(),
});

export async function POST(req: Request) {
  const parsed = schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }
  try {
    const tokens = await passwordlessVerify({
      channel: parsed.data.channel,
      to: parsed.data.to,
      otp: parsed.data.otp,
      scope: "openid profile email",
    });
    const sub = `auth0|${nano("pwl")}`;
    // Merge any guest cart built before sign-in into the new sub, then drop
    // the guest cookie so future requests key cart ops directly to the user.
    const guestId = await readGuestId();
    if (guestId) {
      mergeCart(guestId, sub);
      await clearGuestId();
    }
    await createSession({
      sub,
      email: parsed.data.channel === "email" ? parsed.data.to : undefined,
      name: parsed.data.name,
      method: "passwordless",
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
        email: parsed.data.channel === "email" ? parsed.data.to : undefined,
        name: parsed.data.name,
        method: "passwordless",
      },
    });
  } catch (e: unknown) {
    return NextResponse.json(
      { error: "verify_failed", message: (e as Error).message },
      { status: 401 }
    );
  }
}
