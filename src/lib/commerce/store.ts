/**
 * Cart + orders are intentionally stored in an in-memory map keyed by the
 * user's session `sub`. This keeps the demo self-contained (no DB). In a real
 * deployment, swap this for Postgres / KV / Durable Objects.
 */
import { CATALOG, findProduct } from "@/data/catalog";
import type { Cart, CartItem, Order, Product } from "@/lib/types";
import { nano } from "@/lib/utils";

type ServerState = {
  carts: Map<string, CartItem[]>;
  orders: Map<string, Order[]>;
};

declare global {
  // eslint-disable-next-line no-var
  var __rz_state: ServerState | undefined;
}

function state(): ServerState {
  if (!globalThis.__rz_state) {
    globalThis.__rz_state = { carts: new Map(), orders: new Map() };
  }
  return globalThis.__rz_state;
}

const SHIPPING_CENTS = 895;

export function computeCart(items: CartItem[]): Cart {
  const subtotalCents = items.reduce((acc, it) => {
    const p = findProduct(it.productId);
    return acc + (p?.priceCents ?? 0) * it.qty;
  }, 0);
  const shippingCents = subtotalCents > 0 ? SHIPPING_CENTS : 0;
  return {
    items,
    subtotalCents,
    shippingCents,
    totalCents: subtotalCents + shippingCents,
  };
}

export function getCart(sub: string): Cart {
  return computeCart(state().carts.get(sub) ?? []);
}

export function addToCart(sub: string, input: CartItem): Cart {
  const existing = state().carts.get(sub) ?? [];
  const idx = existing.findIndex(
    (i) => i.productId === input.productId && i.sizeUS === input.sizeUS
  );
  if (idx >= 0) existing[idx].qty += input.qty;
  else existing.push(input);
  state().carts.set(sub, existing);
  return computeCart(existing);
}

export function clearCart(sub: string) {
  state().carts.set(sub, []);
}

/**
 * Move items from `fromSub` (typically a guest ID) into `toSub` (authenticated
 * user). Items matching productId + sizeUS are merged by qty so a buyer who
 * added the same pair twice does not end up with duplicate lines. The source
 * cart is cleared after the merge. Returns the merged cart for the
 * authenticated user.
 */
export function mergeCart(fromSub: string, toSub: string): Cart {
  if (fromSub === toSub) return getCart(toSub);
  const src = state().carts.get(fromSub) ?? [];
  if (src.length === 0) return getCart(toSub);
  const dst = state().carts.get(toSub) ?? [];
  for (const item of src) {
    const idx = dst.findIndex(
      (i) => i.productId === item.productId && i.sizeUS === item.sizeUS
    );
    if (idx >= 0) dst[idx].qty += item.qty;
    else dst.push({ ...item });
  }
  state().carts.set(toSub, dst);
  state().carts.delete(fromSub);
  return computeCart(dst);
}

/**
 * Re-key the commerce-store orders bucket from `fromSub` (typically a guest
 * ID) onto `toSub`. Each order's `ownerId` and `customerId` are also updated
 * so support agent / FGA tooling sees a single principal. Returns the claimed
 * order IDs. Mirrors `reassignOrdersByOwner` in `lib/store/orders.ts`, which
 * owns the FGA-aware mirror used by the order list endpoint.
 */
export function reassignCommerceOrders(
  fromSub: string,
  toSub: string
): string[] {
  if (fromSub === toSub) return [];
  const src = state().orders.get(fromSub);
  if (!src || src.length === 0) return [];
  const dst = state().orders.get(toSub) ?? [];
  const reassigned = src.map((o) => ({
    ...o,
    ownerId: toSub,
    customerId: toSub,
  }));
  state().orders.set(toSub, [...reassigned, ...dst]);
  state().orders.delete(fromSub);
  return reassigned.map((o) => o.id);
}

export function placeOrder(sub: string): Order {
  const items = state().carts.get(sub) ?? [];
  const cart = computeCart(items);
  const order: Order = {
    id: nano("order"),
    customerId: sub, // Map to customer for support agent assignments
    ownerId: sub, // User who placed the order
    placedAt: new Date().toISOString(),
    items,
    totalCents: cart.totalCents,
    status: "placed",
  };
  const existing = state().orders.get(sub) ?? [];
  state().orders.set(sub, [order, ...existing]);
  clearCart(sub);
  return order;
}

export function orderProducts(items: CartItem[]): Product[] {
  return items
    .map((i) => findProduct(i.productId))
    .filter((p): p is Product => Boolean(p));
}

export { CATALOG };
