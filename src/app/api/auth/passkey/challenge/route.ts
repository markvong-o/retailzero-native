import { NextResponse } from "next/server";
import { z } from "zod";
import { Auth0ApiError, passkeyChallenge } from "@/lib/auth0/passkeys";

const schema = z.object({
  organization: z.string().min(1).optional(),
});

export async function POST(req: Request) {
  // Body is optional; tolerate empty or malformed JSON since legacy callers
  // POST with no body at all.
  const raw = await req.json().catch(() => ({}));
  const parsed = schema.safeParse(raw ?? {});
  const args = parsed.success ? parsed.data : {};
  console.log("[passkey:challenge] inbound", args);
  try {
    const data = await passkeyChallenge(args);
    console.log("[passkey:challenge] ok auth_session=", typeof data.auth_session === "string" ? data.auth_session.slice(0, 16) + "..." : "(none)");
    return NextResponse.json(data);
  } catch (e: unknown) {
    if (e instanceof Auth0ApiError) {
      console.error(`[passkey:challenge] auth0 error=${e.error} status=${e.status} description=${e.error_description}`);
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
    console.error("[passkey:challenge] unexpected error", e);
    return NextResponse.json(
      { error: "upstream_error", message: (e as Error).message },
      { status: 502 }
    );
  }
}
