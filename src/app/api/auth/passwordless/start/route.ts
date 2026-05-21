import { NextResponse } from "next/server";
import { z } from "zod";
import { passwordlessStart } from "@/lib/auth0/passwordless";

const schema = z.object({
  channel: z.enum(["email", "sms"]),
  to: z.string().min(3),
});

export async function POST(req: Request) {
  const parsed = schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }
  try {
    const data = await passwordlessStart(parsed.data);
    return NextResponse.json({ ok: true, data });
  } catch (e: unknown) {
    return NextResponse.json(
      { error: "upstream_error", message: (e as Error).message },
      { status: 502 }
    );
  }
}
