import { NextResponse } from "next/server";
import { z } from "zod";
import { handle, resume, greet, type AgentContext, type AgentReply } from "@/lib/agent/engine";
import { readSession } from "@/lib/auth0/session";
import { getOrCreateGuestId } from "@/lib/commerce/guest";
import { findProduct } from "@/data/catalog";

const schema = z.object({
  input: z.string().optional(),
  mode: z.enum(["turn", "greet", "resume"]).default("turn"),
  context: z
    .object({
      lastGridIds: z.array(z.string()).optional(),
      pendingAction: z
        .union([
          z.object({ kind: z.literal("add_to_cart"), productId: z.string() }),
          z.object({ kind: z.literal("checkout") }),
          z.object({ kind: z.literal("confirm_checkout") }),
          z.object({ kind: z.literal("recommend") }),
        ])
        .optional(),
    })
    .optional(),
});

export async function POST(req: Request) {
  const parsed = schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }
  const session = await readSession();
  // Guest cart owner: issue/reuse a stable guest ID so anonymous buyers can
  // build a cart. When the buyer authenticates, the verify route merges this
  // cart into the new sub and clears the cookie.
  const cartOwner = session?.sub ?? (await getOrCreateGuestId());

  const ctx: AgentContext = {
    session,
    cartOwner,
    lastGrid:
      parsed.data.context?.lastGridIds
        ?.map((id) => findProduct(id))
        .filter((p): p is NonNullable<ReturnType<typeof findProduct>> => Boolean(p)),
    pendingAction: parsed.data.context?.pendingAction,
  };

  if (parsed.data.mode === "greet") {
    const r = greet(ctx);
    return NextResponse.json(serialize(r));
  }

  if (parsed.data.mode === "resume") {
    const r = await resume(ctx);
    return NextResponse.json(serialize(r));
  }

  if (!parsed.data.input)
    return NextResponse.json({ error: "input_required" }, { status: 400 });

  const r = await handle(parsed.data.input, ctx);
  return NextResponse.json(serialize(r));
}

function serialize(r: AgentReply) {
  return {
    messages: r.messages,
    context: {
      lastGridIds: r.context.lastGrid?.map((p) => p.id) ?? [],
      pendingAction: r.context.pendingAction,
    },
    events: r.events ?? [],
  };
}
