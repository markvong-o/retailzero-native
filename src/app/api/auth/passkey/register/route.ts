import { NextResponse } from "next/server";
import { z } from "zod";
import { Auth0ApiError, passkeyRegister } from "@/lib/auth0/passkeys";

const schema = z.object({
  email: z.string().email(),
  name: z.string().min(1).optional(),
  organization: z.string().min(1).optional(),
});

export async function POST(req: Request) {
  const parsed = schema.safeParse(await req.json().catch(() => ({})));
  console.log("[passkey:register] inbound", parsed.success ? parsed.data : parsed.error.flatten());
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }
  try {
    const data = await passkeyRegister(parsed.data);
    console.log("[passkey:register] ok auth_session=", typeof data.auth_session === "string" ? data.auth_session.slice(0, 16) + "..." : "(none)");
    return NextResponse.json(data);
  } catch (e: unknown) {
    if (e instanceof Auth0ApiError) {
      console.error(`[passkey:register] auth0 error=${e.error} status=${e.status} description=${e.error_description}`);
      return NextResponse.json(
        {
          error: e.error ?? "upstream_error",
          error_description: e.error_description,
          error_uri: e.error_uri,
          message: e.message,
        },
        { status: e.status }
      );
    }
    console.error("[passkey:register] unexpected error", e);
    return NextResponse.json(
      { error: "upstream_error", message: (e as Error).message },
      { status: 502 }
    );
  }
}
