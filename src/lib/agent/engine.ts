/**
 * Scripted shopping agent.
 *
 * The agent is deterministic: it reads a user message, classifies intent,
 * calls commerce tools, and emits a sequence of chat messages. This avoids
 * a hard dependency on an LLM provider while still producing a believable
 * conversation for the demo. The same message shape (role + text + attachment)
 * is what an LLM-backed version would emit, so swapping in a real model is a
 * drop-in change.
 */
import { CATALOG, findProduct } from "@/data/catalog";
import type {
  ChatMessage,
  Intent,
  Product,
  CartItem,
  Attachment,
  CheckoutForm,
} from "@/lib/types";
import {
  addToCart,
  clearCart,
  computeCart,
  getCart,
  orderProducts,
  placeOrder,
} from "@/lib/commerce/store";
import type { Session } from "@/lib/auth0/session";
import { nano } from "@/lib/utils";
import { writeOrderTuples } from "@/lib/fga-client";
import { initiateCIBA } from "@/lib/auth0/ciba";
import { addOrder, updateOrderCIBAPending, getOrdersByOwner } from "@/lib/store/orders";
import { exchangeUserTokenForAgentToken } from "@/lib/auth0/token-exchange";
import { getStravaToken } from "@/lib/auth0/strava-token";
import { getRecentActivities } from "@/lib/strava/client";
import {
  isMockStravaConnected,
  getMockStravaActivities,
} from "@/lib/store/mock-strava";

/**
 * Cart totals at or above this many cents trigger a CIBA approval ceremony
 * before the order is finalized. Set to $500 USD for the demo so a couple
 * pairs of premium runners trip the threshold.
 */
const HIGH_VALUE_THRESHOLD_CENTS = 50000;

type StravaActivitySummary = {
  name: string;
  distance: number;
  type: string;
};

/**
 * Result kinds for the Strava activity fetch:
 *   - "ok"                  : real or mocked activities returned
 *   - "not_connected"       : tenant reachable, but the user has not linked Strava
 *   - "tenant_unavailable"  : Auth0 Management API or Strava endpoint is offline,
 *                             so Token Vault cannot be exercised. Caller should
 *                             render the simulated OAuth card.
 */
type StravaFetchResult =
  | { kind: "ok"; activities: StravaActivitySummary[] }
  | { kind: "not_connected" }
  | { kind: "tenant_unavailable"; reason: string };

/**
 * Fetch Strava activities for a user.
 *
 * Strava integration is intentionally simulated end-to-end. The demo never
 * reaches the live Strava API; both the chat surface and My Profile Connections
 * share a single session-scoped connection state. Users link Strava via a popup
 * that simulates OAuth consent, and the connection toggles the recommendation
 * flow from "connect Strava" card to product grid.
 *
 * If a future maintainer needs to switch to real Strava integration, the
 * three-layer strategy (RFC 8693 token exchange, direct Token Vault fallback)
 * is documented in git history.
 */
async function fetchStravaActivities(
  ctx: AgentContext,
  events: AgentEvent[]
): Promise<StravaFetchResult> {
  if (!ctx.session) return { kind: "not_connected" };

  // Simulated flow: check if user linked Strava during this session.
  if (isMockStravaConnected(ctx.session.sub)) {
    const mock = getMockStravaActivities();
    events.push({
      kind: "tool.token_vault.read",
      detail: `${mock.length} activities · sub=${ctx.session.sub.slice(0, 12)}`,
      ok: true,
      simulated: true,
      meta: {
        endpoint: "GET /api/v2/users/{sub} (simulated)",
        connection: "strava",
        activityCount: mock.length,
        reason: tokenVaultConfigured()
          ? "demo always uses session-scoped mock connection"
          : "AUTH0_MGMT_API_* env vars not set",
      },
    });
    return {
      kind: "ok",
      activities: mock.map((a) => ({
        name: a.name,
        distance: a.distance,
        type: a.type,
      })),
    };
  }

  // Not connected; render the inline Strava OAuth simulation card.
  events.push({
    kind: "tool.token_vault.read",
    detail: "user not connected to strava",
    ok: false,
    simulated: true,
    meta: {
      endpoint: "GET /api/v2/users/{sub} (simulated)",
      connection: "strava",
      reason: "no mock connection in this session",
    },
  });
  return { kind: "tenant_unavailable", reason: "demo_simulation" };
}

/**
 * Fetch user's orders by exchanging token and calling /api/orders/me.
 * Falls back to direct store query if exchange/API call fails, to keep the
 * demo working without configured tenant.
 */
async function fetchUserOrders(ctx: AgentContext, events: AgentEvent[]) {
  if (!ctx.session) return [];

  try {
    // Exchange user token for agent-scoped token
    const { access_token: agentToken } = await exchangeUserTokenForAgentToken(
      ctx.session.access_token,
      "read:user_orders"
    );

    // Call /api/orders/me with exchanged token
    const response = await fetch("/api/orders/me", {
      headers: { Authorization: `Bearer ${agentToken}` },
    });

    if (response.status === 403) {
      // No orders found
      events.push({
        kind: "tool.fga.list_orders",
        detail: "0 orders allowed by relation graph",
        ok: true,
        simulated: !fgaConfigured(),
        meta: {
          endpoint: "GET /api/orders/me",
          relation: "can_view",
          status: 403,
        },
      });
      return [];
    }

    if (!response.ok) {
      throw new Error(`Orders API returned ${response.status}`);
    }

    const data = (await response.json()) as { orders?: unknown[] };
    const count = data.orders?.length ?? 0;
    events.push({
      kind: "tool.fga.list_orders",
      detail: `${count} order${count === 1 ? "" : "s"} allowed by relation graph`,
      ok: true,
      simulated: !fgaConfigured(),
      meta: {
        endpoint: "GET /api/orders/me",
        relation: "can_view",
        count,
      },
    });
    return data.orders ?? [];
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : "Unknown error";
    console.warn(
      "[engine] Orders API call failed, falling back to direct store query:",
      errMsg
    );
    // Fallback: call the store directly
    const fallback = getOrdersByOwner(ctx.session.sub);
    events.push({
      kind: "tool.fga.list_orders",
      detail: `${fallback.length} order${fallback.length === 1 ? "" : "s"} via direct store fallback`,
      ok: true,
      simulated: true,
      meta: {
        endpoint: "GET /api/orders/me (fallback to in-memory store)",
        reason: errMsg,
        count: fallback.length,
      },
    });
    return fallback;
  }
}

function msg(
  role: ChatMessage["role"],
  text?: string,
  attachment?: Attachment
): ChatMessage {
  return { id: nano("m"), role, text, attachment, createdAt: Date.now() };
}

function classify(input: string): Intent {
  const t = input.toLowerCase().trim();
  if (/^(hi|hey|hello|yo|sup)\b/.test(t)) return "greet";
  if (/\b(checkout|place order|buy now|complete)\b/.test(t)) return "checkout";
  // add-to-cart must beat view_cart, because "add ... to my cart" contains
  // "cart" and would otherwise be swallowed by the view_cart matcher.
  if (/\b(add|grab|get|put)\b.*\b(cart|bag)\b/.test(t) || /^add\b/.test(t))
    return "add_to_cart";
  if (/\b(view|show|open|see|what'?s in)\b.*\b(cart|bag)\b/.test(t))
    return "view_cart";
  if (/^(cart|my cart|my bag)\b/.test(t)) return "view_cart";
  if (/\b(orders?|track|shipments?|deliver(y|ies))\b/.test(t)) return "track_order";
  if (/^(the )?(first|second|third|\d)\b/.test(t)) return "pick";
  // Recommend intent must come before broad browse because "recommend" is
  // already in the browse keywords. Triggers: "recommend", "what shoe",
  // "suggest", "pick for me", "based on my", etc.
  if (
    /\b(recommend|recommendation|suggest|suggestion)\b/.test(t) ||
    /\b(what shoe|what (pair|sneaker)|pick for me|based on my|for my)\b/.test(t)
  )
    return "recommend_product";
  // Broad browse trigger: any general search verb, "all/everything",
  // catalog/category/spec keywords, or a name token from the catalog.
  if (
    /\b(search|find|show|see|browse|explore|view|look|list|catalog|catalogue)\b/.test(t) ||
    /\b(all|everything|every|anything|options?|picks?|recommend(ation)?s?)\b/.test(t) ||
    /\b(run(ning)?|trail|lifestyle|sneakers?|shoes?|footwear|recovery|carbon|race|racing|tempo|knit|suede|cushioned|sustainable|new|editor|limited|low\s*stock|road)\b/.test(t) ||
    matchesCatalogToken(t)
  )
    return "browse";
  return "fallback";
}

/**
 * Returns true if the input contains any token that maps to a real product
 * in the catalog (name word, brand, category, badge, or surface). This lets
 * users type product names directly and land on browse without listing every
 * keyword in the regex above.
 */
function matchesCatalogToken(t: string): boolean {
  for (const p of CATALOG) {
    const tokens = [
      p.brand.toLowerCase(),
      p.category.toLowerCase(),
      p.specs.surface.toLowerCase(),
      ...(p.badge ? [p.badge.toLowerCase().replace(/_/g, " ")] : []),
      ...p.name.toLowerCase().split(/\s+/),
    ];
    for (const tok of tokens) {
      if (tok.length >= 3 && t.includes(tok)) return true;
    }
  }
  return false;
}

/**
 * Search across the full catalog. Each query token is scored against the
 * product name, description, brand, category, badge, and spec surface.
 * Returns every matching product (sorted by relevance), or the entire
 * catalog when the query is broad ("all", "everything") or empty.
 */
function filterByText(input: string): Product[] {
  const t = input.toLowerCase().trim();

  // Broad-match queries return the entire catalog so users can browse all.
  if (!t || /\b(all|everything|every|catalog|catalogue|full|complete)\b/.test(t)) {
    return CATALOG.slice();
  }

  // Tokenize on non-word chars; drop very short words so "a", "to" don't match.
  const tokens = t.split(/[^a-z0-9]+/).filter((w) => w.length >= 2);
  if (tokens.length === 0) return CATALOG.slice();

  const scored = CATALOG.map((p) => {
    const haystack = [
      p.name,
      p.brand,
      p.category,
      p.description,
      p.badge ?? "",
      p.specs.surface,
      p.specs.weight,
      p.specs.drop,
    ]
      .join(" ")
      .toLowerCase();

    let score = 0;
    for (const tok of tokens) {
      if (p.name.toLowerCase().includes(tok)) score += 6;
      if (p.category.toLowerCase() === tok) score += 5;
      if (p.category.toLowerCase().includes(tok)) score += 3;
      if ((p.badge ?? "").toLowerCase().includes(tok)) score += 3;
      if (p.specs.surface.toLowerCase().includes(tok)) score += 3;
      if (p.description.toLowerCase().includes(tok)) score += 2;
      if (p.brand.toLowerCase().includes(tok)) score += 1;
      // Synonym boosts so common shopper language still hits the right shelf.
      // Keyed by SKU so renaming a product doesn't break scoring.
      if (tok === "race" || tok === "racing" || tok === "tempo" || tok === "carbon") {
        if (p.id === "rz-pulse-05" || p.id === "rz-aero-01") score += 4;
      }
      if (tok === "sustainable" && p.id === "rz-grove-06") score += 4;
      if (tok === "shoe" || tok === "shoes" || tok === "footwear" || tok === "sneaker" || tok === "sneakers") {
        if (haystack.length > 0) score += 1;
      }
    }
    return { p, score };
  });

  const hits = scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((s) => s.p);

  // No keyword matched, but the user clearly wanted to browse. Show the
  // whole catalog rather than a narrow slice so nothing stays hidden.
  return hits.length > 0 ? hits : CATALOG.slice();
}

function pickFromLastGrid(
  input: string,
  lastGrid: Product[]
): Product | undefined {
  const t = input.toLowerCase();
  if (!lastGrid.length) return undefined;
  if (/\bfirst\b|\bone\b|\b1st\b/.test(t)) return lastGrid[0];
  if (/\bsecond\b|\btwo\b|\b2nd\b/.test(t)) return lastGrid[1];
  if (/\bthird\b|\bthree\b|\b3rd\b/.test(t)) return lastGrid[2];
  if (/\bfourth\b|\bfour\b|\b4th\b/.test(t)) return lastGrid[3];
  const byName = lastGrid.find((p) =>
    t.includes(p.name.split(" ")[0].toLowerCase())
  );
  return byName;
}

export type AgentContext = {
  session: Session | null;
  /**
   * Cart owner key. Set to the authenticated `session.sub` if the buyer is
   * signed in, otherwise a guest ID. Lets anonymous buyers build carts and
   * view them before the checkout auth gate fires.
   */
  cartOwner: string;
  lastGrid?: Product[];
  pendingAction?: PendingAction;
};

export type PendingAction =
  | { kind: "add_to_cart"; productId: string }
  | { kind: "checkout" }
  | { kind: "confirm_checkout" }
  | { kind: "recommend" };

/**
 * Structured telemetry for the side rail. Every "tool" the agent invokes
 * (catalog search, commerce store writes, CIBA initiation, Token Vault reads,
 * FGA tuple writes/checks) emits one of these so the rail can show what the
 * agent did, not just what was rendered. `simulated` is true when the demo
 * is running on the in-process mock instead of a configured Auth0 / OpenFGA
 * tenant; this is what makes the fallback paths visible to the demo viewer.
 */
export type AgentEvent = {
  kind: string;
  detail?: string;
  ok?: boolean;
  simulated?: boolean;
  meta?: Record<string, unknown>;
};

export type AgentReply = {
  messages: ChatMessage[];
  context: AgentContext;
  events?: AgentEvent[];
};

// ---- Simulated-mode detection (env-driven) ----
function cibaConfigured(): boolean {
  return !!(
    process.env.AUTH0_DOMAIN &&
    process.env.AUTH0_AGENT_CLIENT_ID &&
    process.env.AUTH0_AGENT_CLIENT_SECRET
  );
}

function fgaConfigured(): boolean {
  return !!(
    process.env.FGA_API_URL &&
    process.env.FGA_STORE_ID &&
    process.env.FGA_AUTH_MODEL_ID
  );
}

function tokenVaultConfigured(): boolean {
  return !!(
    process.env.AUTH0_DOMAIN &&
    process.env.AUTH0_MGMT_API_CLIENT_ID &&
    process.env.AUTH0_MGMT_API_CLIENT_SECRET
  );
}

function requireAuth(
  ctx: AgentContext,
  reason: string,
  pending: PendingAction
): AgentReply {
  return {
    messages: [
      msg(
        "agent",
        "Before I can do that, I need to confirm it's you. Pick your verification method:",
        {
          kind: "auth_gate",
          reason,
          allowMethods: ["passkey", "passwordless"],
          status: "pending",
        }
      ),
    ],
    context: { ...ctx, pendingAction: pending },
  };
}

export function greet(ctx?: AgentContext): AgentReply {
  return {
    messages: [
      msg(
        "agent",
        "Welcome to RetailZero. I'm your shopping agent. Tell me what you're training for, the surface you run on, or the kind of day you want to be on your feet."
      ),
    ],
    context: ctx ?? { session: null, cartOwner: "guest" },
  };
}

/**
 * Build the checkout form prefill. Name and email come from the session when
 * the buyer is signed in, otherwise from static demo defaults so guests still
 * see a populated form. Address and card values are demo data; the card is a
 * Stripe test number that never reaches a real PSP.
 */
function buildCheckoutPrefill(ctx: AgentContext): CheckoutForm["prefill"] {
  const fullName = ctx.session?.name?.trim() || "Alex Demo";
  const email = ctx.session?.email?.trim() || "demo@retailzero.test";
  return {
    fullName,
    email,
    address1: "123 Market St",
    address2: "Suite 400",
    city: "San Francisco",
    state: "CA",
    zip: "94103",
    country: "United States",
    cardNumberMasked: "4242 4242 4242 4242",
    cardExpMonth: "12",
    cardExpYear: "30",
    cardCvc: "123",
  };
}

/**
 * Finalize a checkout. The principal can be either an authenticated session
 * sub or a guest ID; the chosen principal owns the placed order and (for
 * authenticated sessions) drives the FGA tuple writes.
 *
 * Authenticated principals: carts at or above HIGH_VALUE_THRESHOLD_CENTS are
 * gated behind CIBA. The order is placed eagerly with a `cibaPending` marker
 * and a `ciba_pending` attachment is returned so the chat shell can poll for
 * phone-based approval. Sub-threshold carts go straight to an
 * order_confirmation.
 *
 * Guest principals: only sub-threshold carts can finalize here; the caller
 * is expected to short-circuit high-value guest checkouts into an auth gate
 * before reaching this helper. After placing the order the agent surfaces a
 * `save_order_prompt` so the buyer can link the order to a real account.
 *
 * If CIBA initiation fails (env vars missing or tenant not configured) the
 * helper falls through to direct checkout so the demo never hard-blocks on
 * tenant setup.
 */
async function finalizeCheckout(
  ctx: AgentContext,
  sub: string,
  events: AgentEvent[],
  opts: { isGuest?: boolean } = {}
): Promise<AgentReply> {
  const cart = getCart(sub);
  const isGuest = opts.isGuest === true;
  const fgaSimulated = !fgaConfigured();

  let cibaError: string | null = null;
  if (!isGuest && cart.totalCents >= HIGH_VALUE_THRESHOLD_CENTS) {
    const dollars = (cart.totalCents / 100).toFixed(2);
    const bindingMessage = `Approve $${dollars} purchase from RetailZero`;
    const cibaSimulated = !cibaConfigured();

    let authReqId: string | null = null;
    try {
      authReqId = await initiateCIBA(sub, bindingMessage, "openid");
    } catch (err) {
      cibaError = err instanceof Error ? err.message : String(err);
      console.warn(
        "[engine] CIBA initiation failed, falling through to mocked push:",
        cibaError
      );
    }

    if (authReqId) {
      events.push({
        kind: "tool.ciba.initiate",
        detail: bindingMessage,
        ok: true,
        simulated: cibaSimulated,
        meta: {
          endpoint: "POST /oauth/bc-authorize",
          grant_type: "urn:openid:params:grant-type:ciba",
          authReqId,
          bindingMessage,
          totalCents: cart.totalCents,
        },
      });
      const order = placeOrder(sub);
      events.push({
        kind: "tool.commerce.place_order",
        detail: order.id,
        ok: true,
        meta: { orderId: order.id, totalCents: order.totalCents, items: order.items.length },
      });
      writeOrderTuples(order.id, order.ownerId, order.customerId).catch((e) => {
        console.error(`Failed to write FGA tuples for order ${order.id}:`, e);
      });
      events.push({
        kind: "tool.fga.write_tuples",
        detail: `order:${order.id} owner=user:${order.ownerId.slice(0, 12)}`,
        ok: true,
        simulated: fgaSimulated,
        meta: {
          orderId: order.id,
          tuples: [
            { object: `order:${order.id}`, relation: "owner", user: `user:${order.ownerId}` },
            { object: `order:${order.id}`, relation: "customer", user: `customer:${order.customerId}` },
          ],
        },
      });
      // Mirror the order into the FGA-aware store so the CIBA polling endpoint
      // can update its `cibaPending` field by ID.
      addOrder(order);
      updateOrderCIBAPending(order.id, authReqId, bindingMessage);

      return {
        messages: [
          msg(
            "agent",
            `That cart totals $${dollars}. I need you to confirm this purchase on your phone before I finalize the order.`,
            {
              kind: "ciba_pending",
              authReqId,
              orderId: order.id,
              bindingMessage,
              status: "pending",
            }
          ),
        ],
        context: { ...ctx, pendingAction: undefined },
      };
    }

    // CIBA could not reach Auth0. Place the order eagerly to mirror the real
    // CIBA semantics, then return a mocked push attachment so the demo viewer
    // still walks through the same approval ceremony locally.
    events.push({
      kind: "tool.ciba.initiate",
      detail: cibaError ?? "CIBA endpoint unreachable; using simulated push",
      ok: false,
      simulated: true,
      meta: {
        endpoint: "POST /oauth/bc-authorize (simulated)",
        grant_type: "urn:openid:params:grant-type:ciba",
        bindingMessage,
        totalCents: cart.totalCents,
        reason:
          cibaError ??
          (cibaSimulated
            ? "AUTH0_AGENT_CLIENT_* env vars not set"
            : "CIBA endpoint unreachable"),
      },
    });
    const order = placeOrder(sub);
    events.push({
      kind: "tool.commerce.place_order",
      detail: order.id,
      ok: true,
      meta: { orderId: order.id, totalCents: order.totalCents, items: order.items.length },
    });
    writeOrderTuples(order.id, order.ownerId, order.customerId).catch((e) => {
      console.error(`Failed to write FGA tuples for order ${order.id}:`, e);
    });
    events.push({
      kind: "tool.fga.write_tuples",
      detail: `order:${order.id} owner=user:${order.ownerId.slice(0, 12)}`,
      ok: true,
      simulated: fgaSimulated,
      meta: {
        orderId: order.id,
        tuples: [
          { object: `order:${order.id}`, relation: "owner", user: `user:${order.ownerId}` },
          { object: `order:${order.id}`, relation: "customer", user: `customer:${order.customerId}` },
        ],
      },
    });
    addOrder(order);
    const mockAuthReqId = `mock_${nano("ciba")}`;
    updateOrderCIBAPending(order.id, mockAuthReqId, bindingMessage);

    return {
      messages: [
        msg(
          "agent",
          `That cart totals $${dollars}. I need you to confirm this purchase on your phone before I finalize the order.`,
          {
            kind: "ciba_mock",
            orderId: order.id,
            bindingMessage,
            totalCents: cart.totalCents,
            reason: cibaError ?? "CIBA endpoint unreachable",
            status: "pending",
          }
        ),
      ],
      context: { ...ctx, pendingAction: undefined },
    };
  }

  const order = placeOrder(sub);
  events.push({
    kind: "tool.commerce.place_order",
    detail: order.id,
    ok: true,
    meta: { orderId: order.id, totalCents: order.totalCents, items: order.items.length, guest: isGuest },
  });
  // Mirror the order into the FGA-aware store too so support agents and the
  // order-list endpoint can find it. For guest principals we skip the FGA
  // tuple writes; they don't map to a `user:` principal in the relation graph
  // and would create dangling tuples that have to be reaped on claim.
  addOrder(order);
  if (!isGuest) {
    writeOrderTuples(order.id, order.ownerId, order.customerId).catch((err) => {
      console.error(`Failed to write FGA tuples for order ${order.id}:`, err);
    });
    events.push({
      kind: "tool.fga.write_tuples",
      detail: `order:${order.id} owner=user:${order.ownerId.slice(0, 12)}`,
      ok: true,
      simulated: fgaSimulated,
      meta: {
        orderId: order.id,
        tuples: [
          { object: `order:${order.id}`, relation: "owner", user: `user:${order.ownerId}` },
          { object: `order:${order.id}`, relation: "customer", user: `customer:${order.customerId}` },
        ],
      },
    });
  }

  // Authenticated path: a single confirmation card is enough.
  if (!isGuest) {
    return {
      messages: [
        msg(
          "agent",
          "Order confirmed. Confirmation is on its way and your cart is cleared.",
          {
            kind: "order_confirmation",
            order,
            products: orderProducts(order.items),
          }
        ),
      ],
      context: { ...ctx, pendingAction: undefined },
    };
  }

  // Guest path: confirm the order, then offer to claim it. Claim is optional;
  // if the buyer keeps chatting the prompt freezes alongside the existing
  // pending-attachment lifecycle. The same passkey/passwordless ceremony the
  // agent uses elsewhere powers the claim, so the demo viewer sees the
  // identity surface again on the way out.
  return {
    messages: [
      msg(
        "agent",
        "Order confirmed. Confirmation is on its way and your cart is cleared.",
        {
          kind: "order_confirmation",
          order,
          products: orderProducts(order.items),
        }
      ),
      msg(
        "agent",
        "Want to save this order to your account? Sign in and I'll link it so you can track and reorder later.",
        {
          kind: "save_order_prompt",
          reason: "Save this order to your account so you can track and reorder",
          allowMethods: ["passkey", "passwordless"],
          orderIds: [order.id],
          status: "pending",
        }
      ),
    ],
    context: { ...ctx, pendingAction: undefined },
  };
}

export async function handle(
  input: string,
  ctx: AgentContext
): Promise<AgentReply> {
  const events: AgentEvent[] = [];
  const intent = classify(input);
  events.push({
    kind: "agent.classify",
    detail: intent,
    meta: { input, intent },
  });

  if (intent === "greet") {
    return {
      messages: [
        msg(
          "agent",
          "Ready to find your next pair? Try 'show me running shoes', 'cross-training picks', or 'lifestyle silhouettes'."
        ),
      ],
      context: ctx,
      events,
    };
  }

  if (intent === "browse") {
    const products = filterByText(input);
    events.push({
      kind: "tool.catalog.search",
      detail: `${products.length} hit${products.length === 1 ? "" : "s"} for "${input.trim().slice(0, 40)}"`,
      ok: true,
      meta: {
        query: input,
        hits: products.length,
        productIds: products.map((p) => p.id),
      },
    });
    const text =
      products.length === CATALOG.length
        ? `Here is the full RetailZero lineup, ${products.length} pairs in total. Say a name or category to narrow in.`
        : products.length === 1
          ? `One match: ${products[0].name}. Want the full spec or shall I add it to your cart?`
          : `${products.length} matches for "${input.trim()}". Tap any pair for details, or say the name.`;
    return {
      messages: [
        msg("agent", text, { kind: "product_grid", products }),
      ],
      context: { ...ctx, lastGrid: products },
      events,
    };
  }

  if (intent === "pick") {
    const product = pickFromLastGrid(input, ctx.lastGrid ?? []);
    if (!product) {
      return {
        messages: [
          msg(
            "agent",
            "Which one do you mean? Tell me the name or say 'the first one'."
          ),
        ],
        context: ctx,
        events,
      };
    }
    return {
      messages: [
        msg(
          "agent",
          `${product.name}. ${product.description} Add this to your cart?`,
          { kind: "product_grid", products: [product] }
        ),
      ],
      context: { ...ctx, lastGrid: [product] },
      events,
    };
  }

  if (intent === "add_to_cart") {
    const product =
      (ctx.lastGrid && pickFromLastGrid(input, ctx.lastGrid)) ??
      ctx.lastGrid?.[0];
    if (!product) {
      return {
        messages: [
          msg(
            "agent",
            "Let's pick the pair first. What kind of running or surface do you have in mind?"
          ),
        ],
        context: ctx,
        events,
      };
    }
    const cart = addToCart(ctx.cartOwner, {
      productId: product.id,
      qty: 1,
      sizeUS: 10,
    });
    events.push({
      kind: "tool.commerce.add_to_cart",
      detail: `${product.name} · US 10`,
      ok: true,
      meta: { productId: product.id, qty: 1, sizeUS: 10, cartTotalCents: cart.totalCents },
    });
    const guestNote = ctx.session
      ? ""
      : " You can keep building this cart as a guest. I'll verify you when you're ready to place the order.";
    return {
      messages: [
        msg(
          "agent",
          `Added ${product.name} in US 10 to your cart. Total with shipping is ${fmt(
            cart.totalCents
          )}.${guestNote} Keep browsing or ready to check out?`,
          { kind: "cart_card", cart, products: orderProducts(cart.items) }
        ),
      ],
      context: { ...ctx, pendingAction: undefined },
      events,
    };
  }

  if (intent === "view_cart") {
    const cart = getCart(ctx.cartOwner);
    if (cart.items.length === 0) {
      return {
        messages: [
          msg(
            "agent",
            "Your cart is empty. Want me to suggest a few pairs based on your training style?"
          ),
        ],
        context: ctx,
        events,
      };
    }
    return {
      messages: [
        msg(
          "agent",
          ctx.session
            ? "Here's what's in your cart."
            : "Here's your guest cart. It travels with you until you sign in at checkout.",
          {
            kind: "cart_card",
            cart,
            products: orderProducts(cart.items),
          }
        ),
      ],
      context: ctx,
      events,
    };
  }

  if (intent === "checkout") {
    const cart = getCart(ctx.cartOwner);
    if (cart.items.length === 0) {
      return {
        messages: [
          msg(
            "agent",
            "Nothing in the cart yet. Pick a pair and we'll move to checkout."
          ),
        ],
        context: ctx,
        events,
      };
    }
    // The form is the new checkout entry point for both guests and authenticated
    // buyers. Submitting it transitions to the existing finalize path: guests
    // first hit an auth_gate, authenticated buyers either see an
    // order_confirmation or the CIBA ceremony depending on cart total. CIBA
    // only fires when there is a real principal on the device, so the
    // willTriggerCiba flag is gated on session presence.
    const willTriggerAuth = !ctx.session;
    const willTriggerCiba =
      !!ctx.session && cart.totalCents >= HIGH_VALUE_THRESHOLD_CENTS;
    events.push({
      kind: "tool.checkout.form_render",
      detail: `${cart.items.length} item${cart.items.length === 1 ? "" : "s"} · ${fmt(cart.totalCents)}`,
      ok: true,
      meta: {
        totalCents: cart.totalCents,
        itemCount: cart.items.length,
        willTriggerAuth,
        willTriggerCiba,
        guest: !ctx.session,
      },
    });
    return {
      messages: [
        msg(
          "agent",
          "Here is your checkout. I have prefilled shipping and payment with demo data. Place the order whenever you are ready.",
          {
            kind: "checkout_form",
            cart,
            products: orderProducts(cart.items),
            prefill: buildCheckoutPrefill(ctx),
            willTriggerCiba,
            willTriggerAuth,
            status: "pending",
          }
        ),
      ],
      context: { ...ctx, pendingAction: { kind: "confirm_checkout" } },
      events,
    };
  }

  if (intent === "track_order") {
    if (!ctx.session) {
      return { ...requireAuth(
        ctx,
        "Pulling your order history needs verified identity",
        { kind: "checkout" }
      ), events };
    }

    return (await (async () => {
      const orders = await fetchUserOrders(ctx, events);
      if (orders.length === 0) {
        return {
          messages: [
            msg(
              "agent",
              "I don't see any orders on your account yet. Pick a pair and I'll get one started."
            ),
          ],
          context: ctx,
          events,
        };
      }

      // Build productsByOrderId map
      const productsByOrderId: Record<string, Product[]> = {};
      for (const order of orders) {
        const products: Product[] = [];
        for (const item of (order as any).items) {
          const product = findProduct(item.productId);
          if (product) products.push(product);
        }
        productsByOrderId[(order as any).id] = products;
      }

      return {
        messages: [
          msg("agent", "Here are your recent orders.", {
            kind: "order_list",
            orders: orders as any,
            productsByOrderId,
          }),
        ],
        context: ctx,
        events,
      };
    })());
  }

  if (intent === "recommend_product") {
    if (!ctx.session) {
      return { ...requireAuth(
        ctx,
        "Connecting your training data needs verified identity",
        { kind: "recommend" }
      ), events };
    }

    return (await (async () => {
      const result = await fetchStravaActivities(ctx, events);

      if (result.kind === "tenant_unavailable") {
        // Token Vault offline. Render the inline OAuth ceremony. The reason
        // string is preserved on the attachment for the event log so that
        // operators tailing the dev console can still see the underlying
        // failure, while the chat surface stays neutral for the viewer.
        return {
          messages: [
            msg(
              "agent",
              "To pick the right pair I need a peek at how you've been moving. Connect Strava and I'll recommend based on your last few sessions.",
              {
                kind: "strava_mock_connect",
                reason: result.reason,
                status: "pending",
              }
            ),
          ],
          context: { ...ctx, pendingAction: { kind: "recommend" } },
          events,
        };
      }

      const activities =
        result.kind === "ok" ? result.activities : [];

      if (activities.length === 0) {
        // User not connected, or connected but no activities available.
        return {
          messages: [
            msg(
              "agent",
              "To pick the right pair I need a peek at how you've been moving. Connect Strava and I'll recommend based on your last few sessions.",
              {
                kind: "strava_connect",
                status: "pending",
              }
            ),
          ],
          context: { ...ctx, pendingAction: { kind: "recommend" } },
          events,
        };
      }

      // Determine dominant activity type
      const typeCounts = new Map<string, number>();
      for (const a of activities) {
        const type = a.type;
        typeCounts.set(type, (typeCounts.get(type) ?? 0) + 1);
      }
      const dominantType = Array.from(typeCounts.entries()).sort(
        (a, b) => b[1] - a[1]
      )[0]?.[0];

      // Map activity type to product category/selection
      let recommendedProducts: Product[] = [];
      let narration = "";

      if (!dominantType) {
        recommendedProducts = CATALOG.slice(0, 3);
        narration = "Here are three solid pairs to rotate through your training.";
      } else if (
        dominantType === "TrailRun" ||
        dominantType === "Hike"
      ) {
        recommendedProducts = CATALOG.filter((p) => p.category === "trail");
        if (recommendedProducts.length === 0) {
          recommendedProducts = CATALOG.filter((p) => p.category === "running");
        }
        narration =
          "Saw you've been logging trail runs. Here are three pairs that hold up off-road.";
      } else if (dominantType === "Run") {
        // Check if mostly distance runs (avg distance > 15km)
        const avgDistance =
          activities.reduce((sum, a) => sum + a.distance, 0) /
          activities.length;
        if (avgDistance > 15000) {
          // Race-leaning models
          recommendedProducts = CATALOG.filter(
            (p) => p.id === "rz-pulse-05" || p.id === "rz-aero-01"
          );
          narration =
            "Your recent runs show solid mileage. These race-ready trainers will support your pace.";
        } else {
          recommendedProducts = CATALOG.filter((p) => p.category === "running");
          narration =
            "Based on your running style, here are three reliable day-to-day trainers.";
        }
      } else if (dominantType === "Ride") {
        recommendedProducts = CATALOG.filter(
          (p) =>
            p.category === "training" ||
            p.category === "lifestyle"
        );
        narration =
          "Saw you cycling regularly. These trainers bridge gym and casual wear.";
      } else {
        recommendedProducts = CATALOG.slice(0, 3);
        narration = "Here are three solid pairs to rotate through your training.";
      }

      // Ensure we have at least 3 recommendations
      if (recommendedProducts.length === 0) {
        recommendedProducts = CATALOG.slice(0, 3);
      } else if (recommendedProducts.length < 3) {
        const topIds = new Set(recommendedProducts.map((p) => p.id));
        recommendedProducts = [
          ...recommendedProducts,
          ...CATALOG.filter((p) => !topIds.has(p.id)),
        ].slice(0, 3);
      } else {
        recommendedProducts = recommendedProducts.slice(0, 3);
      }

      events.push({
        kind: "tool.recommend.compose",
        detail: `${recommendedProducts.length} pair${recommendedProducts.length === 1 ? "" : "s"} · ${dominantType ?? "mixed"}`,
        ok: true,
        meta: {
          dominantType: dominantType ?? null,
          activityCount: activities.length,
          productIds: recommendedProducts.map((p) => p.id),
        },
      });
      return {
        messages: [
          msg("agent", narration, {
            kind: "product_grid",
            products: recommendedProducts,
          }),
        ],
        context: { ...ctx, lastGrid: recommendedProducts },
        events,
      };
    })());
  }

  // Fallback
  return {
    messages: [
      msg(
        "agent",
        "What are you looking for? Say 'tempo', 'cross-train', 'lifestyle', 'all-black runner', or 'show me everything'."
      ),
    ],
    context: ctx,
    events,
  };
}

// Called after inline auth completes, to resume the pending action.
export async function resume(ctx: AgentContext): Promise<AgentReply> {
  const events: AgentEvent[] = [];
  const pending = ctx.pendingAction;
  events.push({
    kind: "agent.resume",
    detail: pending?.kind ?? "no_pending",
    meta: { pending: pending?.kind ?? null, hasSession: !!ctx.session },
  });

  // Guest submitted the checkout form. True guest checkout: place the order
  // against the guest cartOwner with no auth wall in front. finalizeCheckout
  // (isGuest: true) skips CIBA, skips FGA tuple writes, places the order, and
  // emits both an order_confirmation card and a save_order_prompt so the
  // buyer can claim the order with a passkey post-purchase. The passkey
  // signup is the on-ramp into an account, not a barrier to the purchase.
  if (pending?.kind === "confirm_checkout" && !ctx.session) {
    const cart = getCart(ctx.cartOwner);
    if (cart.items.length === 0) {
      return {
        messages: [
          msg(
            "agent",
            "Your cart is empty. Pick a pair and we'll move to checkout."
          ),
        ],
        context: { ...ctx, pendingAction: undefined },
        events,
      };
    }
    const reply = await finalizeCheckout(ctx, ctx.cartOwner, events, {
      isGuest: true,
    });
    return { ...reply, events };
  }

  if (!pending || !ctx.session)
    return {
      messages: [
        msg(
          "agent",
          `You're verified via ${ctx.session?.method ?? "Auth0"}. What would you like to do next?`
        ),
      ],
      context: { ...ctx, pendingAction: undefined },
      events,
    };

  if (pending.kind === "checkout") {
    // Auth gate fired before the form (typical for guest + high-value path
    // gated by confirm_checkout submit). Now that the buyer is verified, walk
    // back into the checkout intent so the agent renders the prefilled form.
    // The form's submit will set confirm_checkout and the next resume() call
    // routes through finalizeCheckout.
    const reply = await handle("checkout", ctx);
    return {
      ...reply,
      events: [...events, ...(reply.events ?? [])],
    };
  }

  if (pending.kind === "confirm_checkout") {
    // Form has been submitted. Two cases:
    //   - Guest principal: gate to auth_gate first; verifying sets pending
    //     to { kind: "checkout" } so the next resume re-renders the form
    //     (see branch above).
    //   - Authenticated principal: hand to finalizeCheckout, which decides
    //     between order_confirmation and the CIBA approval ceremony based on
    //     cart total.
    const cart = getCart(ctx.session.sub);
    if (cart.items.length === 0) {
      return {
        messages: [
          msg(
            "agent",
            "Your cart is empty. Pick a pair and we'll move to checkout."
          ),
        ],
        context: { ...ctx, pendingAction: undefined },
        events,
      };
    }
    const reply = await finalizeCheckout(ctx, ctx.session.sub, events);
    return { ...reply, events };
  }

  if (pending.kind === "recommend") {
    // Resume recommendation flow after user has authenticated
    const reply = await handle("recommend a pair for me", ctx);
    return {
      ...reply,
      events: [...events, ...(reply.events ?? [])],
    };
  }

  return { messages: [], context: ctx, events };
}

function fmt(cents: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(cents / 100);
}

export { clearCart, computeCart };
