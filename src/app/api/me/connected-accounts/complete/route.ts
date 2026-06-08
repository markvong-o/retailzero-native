import { z } from "zod";
import { NextResponse } from "next/server";
import { withMyAccount } from "@/lib/auth0/my-account-route";

const schema = z.object({
  auth_session: z.string(),
  code: z.string().optional(),
  state: z.string().optional(),
  connection: z.string().optional(),
});

export async function POST(req: Request) {
  const parsed = schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid_request", details: parsed.error.flatten() },
      { status: 400 }
    );
  }
  return withMyAccount(async (client, session) => {
    const account = await client.completeConnectedAccountRequest({
      ...parsed.data,
      sub: session.sub,
    });
    return { account };
  });
}
