import { z } from "zod";
import { NextResponse } from "next/server";
import { withMyAccount } from "@/lib/auth0/my-account-route";
import { DEMO_MODE } from "@/lib/auth0/config";
import { getOrCreateDemoSession } from "@/lib/auth0/my-account";

const renameSchema = z.object({
  name: z.string().min(1).max(64),
});

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, ctx: RouteContext) {
  const { id } = await ctx.params;
  const body = await req.json().catch(() => ({}));
  const parsed = renameSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid_request", details: parsed.error.flatten() },
      { status: 400 }
    );
  }
  return withMyAccount(async (client) => {
    const method = await client.renameAuthenticationMethod(id, parsed.data.name);
    return { method };
  });
}

export async function DELETE(_req: Request, ctx: RouteContext) {
  const { id } = await ctx.params;

  return withMyAccount(async (client, session) => {
    // In DEMO_MODE, check if this is a session-enrolled factor
    if (DEMO_MODE && session.sub && id.includes("|")) {
      const demoSession = getOrCreateDemoSession(session.sub);
      demoSession.enrolled = demoSession.enrolled.filter(m => m.id !== id);
      return { ok: true };
    }

    // Real tenant or passkey/legacy factors: delete via Auth0
    await client.deleteAuthenticationMethod(id);
    return { ok: true };
  });
}
