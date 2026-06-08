import { withMyAccount } from "@/lib/auth0/my-account-route";

type RouteContext = { params: Promise<{ id: string }> };

export async function DELETE(_req: Request, ctx: RouteContext) {
  const { id } = await ctx.params;
  return withMyAccount(async (client, session) => {
    await client.deleteConnectedAccount(id, session.sub);
    return { ok: true };
  });
}
