import { z } from "zod";
import { NextResponse } from "next/server";
import { withMyAccount } from "@/lib/auth0/my-account-route";

const schema = z.object({
  connection: z.string().min(1),
  scopes: z.array(z.string()).optional(),
  redirect_uri: z.string().url(),
});

/** GET returns the list of currently linked connections (alias for the
 *  /accounts endpoint, kept here so the client has a single base path). */
export async function GET() {
  return withMyAccount(async (client, session) => {
    const result = await client.listConnectedAccounts(session.sub);
    return { items: result.items };
  });
}

export async function POST(req: Request) {
  const parsed = schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid_request", details: parsed.error.flatten() },
      { status: 400 }
    );
  }
  return withMyAccount(async (client) => {
    const ticket = await client.createConnectedAccountRequest(parsed.data);
    return ticket;
  });
}
