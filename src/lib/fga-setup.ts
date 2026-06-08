import { writeOrderTuples } from "@/lib/fga-client";
import { getAllOrders } from "@/lib/store/orders";
import { getAllAssignments } from "@/lib/store/support-agents";

/**
 * Seed FGA store with tuples for demo data.
 * Called once at app startup via a route handler or initialization hook.
 * Idempotent: safe to call multiple times (FGA deduplicates writes).
 * Demo mode: gracefully handles missing FGA configuration.
 */
export async function seedFGADemo(): Promise<void> {
  try {
    // Skip if FGA not configured (demo mode)
    if (!process.env.FGA_STORE_ID || !process.env.FGA_API_URL) {
      console.log(
        "[FGA] Store not configured (missing FGA_STORE_ID or FGA_API_URL), skipping seed"
      );
      return;
    }

    console.log("[FGA] Seeding demo tuples...");

    const orders = getAllOrders();
    const assignments = getAllAssignments();

    // Write tuples for each order
    for (const order of orders) {
      await writeOrderTuples(order.id, order.ownerId, order.customerId);
    }

    console.log(`[FGA] Seeded ${orders.length} order tuples`);
    console.log(
      `[FGA] Support agent assignments: ${Array.from(assignments.entries()).length}`
    );

    // Note: Support agent to customer mappings are configured in the FGA model itself
    // as a relation. The demo assumes the FGA model already has the rule:
    // define can_view: owner or customer->support_agent
    // which means: a user can view an order if they own it OR
    // if they are a support_agent for the customer associated with the order.
  } catch (err) {
    console.error("[FGA] Seeding failed:", err);
    // Don't throw; let app continue without FGA
  }
}
