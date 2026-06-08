import { NextResponse } from "next/server";
import { validateAgentToken } from "@/lib/auth0/token-validation";
import { checkOrderAccess } from "@/lib/fga-client";
import { getOrdersByOwner } from "@/lib/store/orders";
import { getRoleOverride } from "@/lib/store/session-roles";
import { getCustomersForAgent } from "@/lib/store/support-agents";

/**
 * GET /api/orders/me
 *
 * Backend API called by the agent after exchanging user token.
 * Returns only orders the authenticated user can view, filtered by FGA.
 *
 * Headers:
 *   Authorization: Bearer <exchanged-token>
 *
 * Response:
 *   200: { orders: Order[] }
 *   401: Unauthorized (invalid token)
 *   403: Forbidden (user has no accessible orders)
 */
export async function GET(req: Request) {
  try {
    // Extract authorization header
    const authHeader = req.headers.get("authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return NextResponse.json(
        { error: "missing_authorization" },
        { status: 401 }
      );
    }

    const token = authHeader.slice(7);

    // Validate and extract user ID from token
    let userId: string;
    try {
      const claims = await validateAgentToken(token);
      userId = claims.sub;
    } catch (err) {
      console.error("[orders/me] Token validation failed:", err);
      return NextResponse.json(
        { error: "invalid_token" },
        { status: 401 }
      );
    }

    // Check for role override (demo support agent mode)
    const roleOverride = getRoleOverride();
    let accessibleOrders = [];

    if (roleOverride === "support_agent") {
      // Support agent mode: return orders for assigned customers
      const customers = getCustomersForAgent(userId);
      for (const customer of customers) {
        const customerOrders = getOrdersByOwner(customer);
        for (const order of customerOrders) {
          // Still check FGA in case assignments changed
          const allowed = await checkOrderAccess(userId, order.id);
          if (allowed) {
            accessibleOrders.push(order);
          }
        }
      }
    } else {
      // Customer mode: return own orders (filtered by FGA)
      const userOrders = getOrdersByOwner(userId);
      for (const order of userOrders) {
        const allowed = await checkOrderAccess(userId, order.id);
        if (allowed) {
          accessibleOrders.push(order);
        }
      }
    }

    if (accessibleOrders.length === 0) {
      return NextResponse.json(
        { error: "no_orders_found" },
        { status: 403 }
      );
    }

    return NextResponse.json(
      { orders: accessibleOrders },
      { status: 200 }
    );
  } catch (err) {
    console.error("[orders/me] Unexpected error:", err);
    return NextResponse.json(
      { error: "internal_server_error" },
      { status: 500 }
    );
  }
}
