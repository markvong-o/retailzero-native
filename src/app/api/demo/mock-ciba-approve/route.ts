import { NextResponse } from "next/server";
import { z } from "zod";
import { readSession } from "@/lib/auth0/session";
import { getOrder, updateOrderCIBAApproved } from "@/lib/store/orders";
import { orderProducts } from "@/lib/commerce/store";

/**
 * POST /api/demo/mock-ciba-approve
 *
 * Inline approval endpoint for the mocked CIBA push. The real CIBA flow
 * polls Auth0 and the user approves on their device; here the user clicks
 * Approve in the in-page iPhone modal and we flip the order's cibaPending
 * marker server-side. Returns the order plus its products so the chat can
 * append an order_confirmation card identical to the sub-threshold path.
 */
const schema = z.object({
  orderId: z.string(),
});

export async function POST(req: Request) {
  const session = await readSession();
  if (!session) {
    return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  }

  const parsed = schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }

  const { orderId } = parsed.data;
  const existing = getOrder(orderId);
  if (!existing) {
    return NextResponse.json({ error: "order_not_found" }, { status: 404 });
  }

  // Defense in depth: only the customer who placed the order can approve it.
  if (existing.customerId !== session.sub) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const order = updateOrderCIBAApproved(orderId) ?? existing;
  const products = orderProducts(order.items);

  return NextResponse.json({ order, products }, { status: 200 });
}
