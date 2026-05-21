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
import { CATALOG } from "@/data/catalog";
import type {
  ChatMessage,
  Intent,
  Product,
  CartItem,
  Attachment,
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
  if (/\b(order|track|shipment|delivery)\b/.test(t)) return "track_order";
  if (/^(the )?(first|second|third|\d)\b/.test(t)) return "pick";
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
      if (tok === "race" || tok === "racing" || tok === "tempo" || tok === "carbon") {
        if (/pulse|aero/i.test(p.name)) score += 4;
      }
      if (tok === "sustainable" && /grove/i.test(p.name)) score += 4;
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
  | { kind: "checkout" };

export type AgentReply = {
  messages: ChatMessage[];
  context: AgentContext;
};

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

export function handle(
  input: string,
  ctx: AgentContext
): AgentReply {
  const intent = classify(input);

  if (intent === "greet") {
    return {
      messages: [
        msg(
          "agent",
          "Ready to find your next pair? Try 'show me trail shoes', 'something for tempo runs', or 'recovery pick'."
        ),
      ],
      context: ctx,
    };
  }

  if (intent === "browse") {
    const products = filterByText(input);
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
      };
    }
    const cart = addToCart(ctx.cartOwner, {
      productId: product.id,
      qty: 1,
      sizeUS: 10,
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
      };
    }
    if (!ctx.session) {
      return requireAuth(
        ctx,
        "Confirming your identity to place this order on your account",
        { kind: "checkout" }
      );
    }
    const order = placeOrder(ctx.session.sub);
    return {
      messages: [
        msg(
          "agent",
          `Order confirmed. Confirmation is on its way and your cart is cleared.`,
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

  if (intent === "track_order") {
    return {
      messages: [
        msg(
          "agent",
          "Tracking will appear here once the carrier picks up your order."
        ),
      ],
      context: ctx,
    };
  }

  // Fallback
  return {
    messages: [
      msg(
        "agent",
        "What are you looking for? Say 'tempo', 'trail', 'recovery', 'sustainable', or 'show me everything'."
      ),
    ],
    context: ctx,
  };
}

// Called after inline auth completes, to resume the pending action.
export function resume(ctx: AgentContext): AgentReply {
  const pending = ctx.pendingAction;
  if (!pending || !ctx.session)
    return {
      messages: [
        msg(
          "agent",
          `You're verified via ${ctx.session?.method ?? "Auth0"}. What would you like to do next?`
        ),
      ],
      context: { ...ctx, pendingAction: undefined },
    };

  if (pending.kind === "checkout") {
    // Guest cart has already been merged into the authenticated sub at the
    // verify step, so placeOrder operates on the combined cart.
    const cart = getCart(ctx.session.sub);
    if (cart.items.length === 0) {
      return {
        messages: [
          msg(
            "agent",
            "You're verified. Your cart is empty though. Pick a pair and we'll move to checkout."
          ),
        ],
        context: { ...ctx, pendingAction: undefined },
      };
    }
    const order = placeOrder(ctx.session.sub);
    return {
      messages: [
        msg("agent", "Verified and order placed. Confirmation on its way.", {
          kind: "order_confirmation",
          order,
          products: orderProducts(order.items),
        }),
      ],
      context: { ...ctx, pendingAction: undefined },
    };
  }

  return { messages: [], context: ctx };
}

function fmt(cents: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(cents / 100);
}

export { clearCart, computeCart };
