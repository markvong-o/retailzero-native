import type { Order, CartItem } from "@/lib/types";
import { nano } from "@/lib/utils";

const orders = new Map<string, Order>();

// Seed with demo data so support agents have something to view
function seedDemo() {
  const now = new Date().toISOString();
  const demoOrders: Order[] = [
    {
      id: "demo_order_1",
      customerId: "demo_cust_1",
      ownerId: "auth0|demo_customer_1",
      placedAt: now,
      items: [{ productId: "rz-pulse-05", qty: 1, sizeUS: 10 }],
      totalCents: 12000,
      status: "shipped",
    },
    {
      id: "demo_order_2",
      customerId: "demo_cust_1",
      ownerId: "auth0|demo_customer_1",
      placedAt: now,
      items: [{ productId: "rz-aero-01", qty: 1, sizeUS: 10 }],
      totalCents: 13500,
      status: "fulfilling",
    },
    {
      id: "demo_order_3",
      customerId: "demo_cust_2",
      ownerId: "auth0|demo_customer_2",
      placedAt: now,
      items: [{ productId: "rz-grove-06", qty: 2, sizeUS: 9 }],
      totalCents: 24000,
      status: "placed",
    },
  ];
  demoOrders.forEach((order) => orders.set(order.id, order));
}

// Call once on startup
seedDemo();

export function createOrder(
  ownerId: string,
  customerId: string,
  items: CartItem[],
  totalCents: number
): Order {
  const order: Order = {
    id: nano("order"),
    customerId,
    ownerId,
    placedAt: new Date().toISOString(),
    items,
    totalCents,
    status: "placed",
  };
  orders.set(order.id, order);
  return order;
}

/**
 * Insert a fully-formed order. Used to mirror orders created by
 * `commerce/store.ts` into this FGA-aware store so the CIBA polling endpoint
 * can update them by ID.
 */
export function addOrder(order: Order): void {
  orders.set(order.id, { ...order });
}

export function getOrder(orderId: string): Order | undefined {
  return orders.get(orderId);
}

export function getOrdersByOwner(ownerId: string): Order[] {
  return Array.from(orders.values()).filter((o) => o.ownerId === ownerId);
}

export function getOrdersByCustomer(customerId: string): Order[] {
  return Array.from(orders.values()).filter((o) => o.customerId === customerId);
}

export function getAllOrders(): Order[] {
  return Array.from(orders.values());
}

export function updateOrderCIBAPending(
  orderId: string,
  authReqId: string,
  bindingMessage: string
): Order | undefined {
  const order = orders.get(orderId);
  if (!order) return undefined;
  const updated = {
    ...order,
    cibaPending: {
      authReqId,
      bindingMessage,
      initiatedAt: Date.now(),
    },
  };
  orders.set(orderId, updated);
  return updated;
}

/**
 * Re-key every order owned by `fromOwnerId` (typically a guest ID) so that
 * `ownerId` and `customerId` both point to `toOwnerId`. Used by the post-
 * purchase claim flow so a guest order can be linked to the buyer's real
 * account after they sign in.
 *
 * Returns the order IDs that were updated. A return value of `[]` means the
 * caller had no orders to claim, which is the steady state for users who
 * never built a guest cart.
 */
export function reassignOrdersByOwner(
  fromOwnerId: string,
  toOwnerId: string
): string[] {
  if (fromOwnerId === toOwnerId) return [];
  const claimed: string[] = [];
  for (const [id, order] of orders.entries()) {
    if (order.ownerId === fromOwnerId || order.customerId === fromOwnerId) {
      orders.set(id, {
        ...order,
        ownerId: toOwnerId,
        customerId: toOwnerId,
      });
      claimed.push(id);
    }
  }
  return claimed;
}

export function updateOrderCIBAApproved(orderId: string): Order | undefined {
  const order = orders.get(orderId);
  if (!order || !order.cibaPending) return undefined;
  const updated = {
    ...order,
    cibaPending: {
      ...order.cibaPending,
      approvedAt: Date.now(),
    },
  };
  orders.set(orderId, updated);
  return updated;
}
