import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth0/session";
import { placeOrder, orderProducts } from "@/lib/commerce/store";

export async function POST() {
  const s = await readSession();
  if (!s) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const order = placeOrder(s.sub);
  return NextResponse.json({ order, products: orderProducts(order.items) });
}
