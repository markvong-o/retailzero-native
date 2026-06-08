let fgaClient: any = null;
let fgaAvailable = false;

// Try to load the OpenFGA SDK; if not available, gracefully degrade to demo mode
try {
  const { OpenFgaClient } = require("@openfga/sdk");
  fgaAvailable = true;
  // Store the constructor for lazy init
  const OpenFgaClientCtor = OpenFgaClient;

  // Overwrite function below after this assignment
  fgaClient = null;
} catch {
  console.warn(
    "[FGA] @openfga/sdk not installed; FGA features will use demo/mock mode"
  );
  fgaAvailable = false;
}

const fgaCache = new Map<string, { result: boolean; timestamp: number }>();
const FGA_CACHE_TTL = 30_000; // 30 seconds

/**
 * Get or initialize the FGA client singleton.
 * Lazily initialized on first call. Falls back to demo mode if SDK unavailable.
 */
function getClient(): any {
  if (!fgaAvailable) {
    throw new Error(
      "[FGA] SDK not available; enable FGA by installing @openfga/sdk"
    );
  }

  if (!fgaClient) {
    const { OpenFgaClient } = require("@openfga/sdk");
    const apiUrl = process.env.FGA_API_URL;
    const storeId = process.env.FGA_STORE_ID;
    const authModelId = process.env.FGA_AUTH_MODEL_ID;

    if (!apiUrl || !storeId || !authModelId) {
      console.warn(
        "[FGA] Not configured (missing env vars); using demo/mock mode"
      );
      return null;
    }

    fgaClient = new OpenFgaClient({
      apiUrl,
      storeId,
      authorizationModelId: authModelId,
    });
  }
  return fgaClient;
}

// SHOWCASE_START: fga_check_call
/**
 * Check if a user can access an order.
 * Uses caching (TTL 30s) to reduce FGA API calls.
 * Demo mode: allows all access if FGA not configured.
 *
 * The OpenFGA SDK call below evaluates the relation graph: given the tuple
 * (user, relation, object), does any path through the model resolve to allow?
 * The decision is data, not code: roles and sharing rules live as tuples in
 * the OpenFGA store and can be added without redeploying the application.
 */
export async function checkOrderAccess(
  userId: string,
  orderId: string
): Promise<boolean> {
  const cacheKey = `check:${userId}:${orderId}`;
  const cached = fgaCache.get(cacheKey);

  if (cached && Date.now() - cached.timestamp < FGA_CACHE_TTL) {
    return cached.result;
  }

  try {
    const client = getClient();

    // Demo mode: FGA not available, allow all access for demo purposes
    if (!client) {
      return true;
    }

    // OpenFGA evaluates can_view against the relation graph. The model defines
    // it as `owner or customer->support_agent`, so support agents inherit
    // visibility through the customer assignment relation without any code
    // change in this call site.
    const response = await client.check({
      user: `user:${userId}`,
      relation: "can_view",
      object: `order:${orderId}`,
    });

    const result = response.allowed ?? false;
    fgaCache.set(cacheKey, { result, timestamp: Date.now() });
    return result;
  } catch (err) {
    console.error(`FGA check failed for user:${userId} order:${orderId}`, err);
    // Demo mode: allow on error
    return true;
  }
}
// SHOWCASE_END: fga_check_call

/**
 * Write tuples to establish relationships for an order.
 * Called when a new order is placed.
 * Demo mode: silently succeeds if FGA not configured.
 */
export async function writeOrderTuples(
  orderId: string,
  ownerId: string,
  customerId: string
): Promise<void> {
  try {
    const client = getClient();

    // Demo mode: no-op if FGA not available
    if (!client) {
      return;
    }

    await client.write({
      writes: [
        {
          object: `order:${orderId}`,
          relation: "owner",
          user: `user:${ownerId}`,
        },
        {
          object: `order:${orderId}`,
          relation: "customer",
          user: `customer:${customerId}`,
        },
      ],
    });
    // Invalidate cache for this order
    for (const [key] of fgaCache.entries()) {
      if (key.includes(orderId)) {
        fgaCache.delete(key);
      }
    }
  } catch (err) {
    console.error(`FGA write failed for order:${orderId}`, err);
    // Don't throw in demo mode
  }
}

/**
 * List all order IDs a user can view.
 * Falls back to checking individual orders if listObjects is not available.
 * Demo mode: returns empty list (orders fetched by other means).
 */
export async function listOrdersUserCanView(userId: string): Promise<string[]> {
  try {
    const client = getClient();

    // Demo mode: return empty
    if (!client) {
      return [];
    }

    // Attempt to use listObjects if available
    const response = await (client as any).listObjects?.({
      user: `user:${userId}`,
      relation: "can_view",
      type: "order",
    });

    if (response?.objects) {
      return response.objects.map((obj: string) => obj.replace("order:", ""));
    }
  } catch (err) {
    console.warn("FGA listObjects not available or failed, falling back", err);
  }

  // Fallback: return empty for now. In production, would query database for orders
  // and check each one. For demo, support agents query via a different endpoint.
  return [];
}

/**
 * Clear the in-memory cache (useful for testing or after mutations).
 */
export function clearFGACache(): void {
  fgaCache.clear();
}
