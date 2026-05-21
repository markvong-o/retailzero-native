import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth0/session";
import { readGuestId } from "@/lib/commerce/guest";
import { getCart, orderProducts } from "@/lib/commerce/store";

export async function GET() {
  const s = await readSession();
  const owner = s?.sub ?? (await readGuestId());
  if (!owner) {
    // No session and no guest cart yet, return an empty cart shape so the
    // client canvas can render its empty state without branching on 401s.
    return NextResponse.json({
      cart: { items: [], subtotalCents: 0, shippingCents: 0, totalCents: 0 },
      products: [],
      owner: "none",
    });
  }
  const cart = getCart(owner);
  return NextResponse.json({
    cart,
    products: orderProducts(cart.items),
    owner: s ? "user" : "guest",
  });
}
