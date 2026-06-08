export type Product = {
  id: string;
  name: string;
  brand: string;
  category: "running" | "lifestyle" | "trail" | "recovery" | "training";
  description: string;
  priceCents: number;
  currency: "USD";
  badge?: "new" | "editor" | "low_stock" | "limited";
  imageUrl: string;
  palette: { from: string; to: string; ink: string };
  specs: { weight: string; drop: string; surface: string };
};

export type CartItem = {
  productId: string;
  qty: number;
  sizeUS: number;
};

export type Cart = {
  items: CartItem[];
  subtotalCents: number;
  shippingCents: number;
  totalCents: number;
};

export type Order = {
  id: string;
  customerId: string; // Maps to support agent assignments
  ownerId: string; // User who placed the order
  placedAt: string;
  items: CartItem[];
  totalCents: number;
  status: "placed" | "fulfilling" | "shipped";
  cibaPending?: {
    authReqId: string;
    bindingMessage: string;
    initiatedAt: number;
    approvedAt?: number;
  };
};

// ---- Chat ----

export type AuthMethod = "passkey" | "passwordless";

/**
 * An auth gate attachment renders the inline verification card. Its lifecycle
 * is owned by the chat shell on the client:
 *   - "pending"    : interactive, user can complete the ceremony
 *   - "resolved"   : ceremony succeeded; card collapses to a verified pill
 *   - "superseded" : user kept chatting before completing it; card freezes
 *
 * Buttons are only rendered while pending; the other states are read-only so
 * the gate can never be re-fired from a stale message.
 */
export type AuthGate = {
  kind: "auth_gate";
  reason: string;
  allowMethods: AuthMethod[];
  status: "pending" | "resolved" | "superseded";
  resolution?: { method: AuthMethod; email?: string };
};

export type ProductGrid = {
  kind: "product_grid";
  products: Product[];
};

export type CartCard = {
  kind: "cart_card";
  cart: Cart;
  products: Product[];
};

export type OrderConfirmation = {
  kind: "order_confirmation";
  order: Order;
  products: Product[];
};

export type CIBAPending = {
  kind: "ciba_pending";
  authReqId: string;
  orderId: string;
  bindingMessage: string;
  status: "pending" | "approved" | "denied" | "expired" | "superseded";
  approvedAt?: number;
};

/**
 * Local-only CIBA simulation. Returned when the agent could not reach Auth0
 * (missing env, tenant misconfigured, network failure). Renders an iPhone
 * push notification mockup so the demo viewer sees the same approval
 * ceremony shape without a real Guardian round trip.
 */
export type CIBAMock = {
  kind: "ciba_mock";
  orderId: string;
  bindingMessage: string;
  totalCents: number;
  reason: string;
  status: "pending" | "approved" | "denied" | "superseded";
  approvedAt?: number;
};

export type StravaConnect = {
  kind: "strava_connect";
  status: "pending" | "connected" | "cancelled" | "superseded";
  userActivities?: Array<{
    name: string;
    distance: number;
    type: string;
  }>;
};

/**
 * Local-only Strava OAuth simulation. Returned when the Auth0 Management
 * API cannot be reached, so Token Vault is unavailable. Renders an inline
 * Strava-styled authorization card with a faux account picker. On approve,
 * the agent re-runs the recommendation flow with a mocked activity feed.
 */
export type StravaMockConnect = {
  kind: "strava_mock_connect";
  reason: string;
  status: "pending" | "connected" | "denied" | "superseded";
  activities?: Array<{
    name: string;
    distance: number;
    type: string;
  }>;
};

export type OrderList = {
  kind: "order_list";
  orders: Order[];
  productsByOrderId: Record<string, Product[]>;
};

/**
 * Post-purchase claim card. Renders after a guest checkout so the buyer can
 * link the order they just placed to a real account using the same passkey or
 * passwordless ceremony the checkout gate uses for high-value purchases.
 *
 * Lifecycle mirrors `auth_gate`:
 *   - "pending"    : interactive, ceremony can complete
 *   - "resolved"   : claim succeeded, card collapses to a verified pill
 *   - "superseded" : user kept chatting, card freezes
 */
export type SaveOrderPrompt = {
  kind: "save_order_prompt";
  reason: string;
  allowMethods: AuthMethod[];
  /** Order IDs the auth ceremony will reassign from the guest principal. */
  orderIds: string[];
  status: "pending" | "resolved" | "superseded";
  resolution?: { method: AuthMethod; email?: string; claimedCount?: number };
};

/**
 * Inline checkout form. Renders the order summary alongside prefilled shipping
 * and payment fields. The values are demo data (Stripe test card, static
 * address) so the form is purely a UX layer; cart totals and order placement
 * still flow through the engine's existing finalizeCheckout path.
 *
 * Lifecycle:
 *   - "pending"    : interactive, the user can edit and submit
 *   - "submitted"  : Place order clicked, awaiting server response
 *   - "resolved"   : order placed (or moved to auth/CIBA), card collapses
 *   - "superseded" : user kept chatting; card freezes
 */
export type CheckoutForm = {
  kind: "checkout_form";
  cart: Cart;
  products: Product[];
  prefill: {
    fullName: string;
    email: string;
    address1: string;
    address2?: string;
    city: string;
    state: string;
    zip: string;
    country: string;
    cardNumberMasked: string;
    cardExpMonth: string;
    cardExpYear: string;
    cardCvc: string;
  };
  /** True when submit will trigger CIBA (authenticated + high-value cart). */
  willTriggerCiba: boolean;
  /** True when submit will trigger an auth_gate (guest principal). */
  willTriggerAuth: boolean;
  status: "pending" | "submitted" | "resolved" | "superseded";
};

export type Attachment =
  | AuthGate
  | ProductGrid
  | CartCard
  | OrderConfirmation
  | CIBAPending
  | CIBAMock
  | StravaConnect
  | StravaMockConnect
  | OrderList
  | SaveOrderPrompt
  | CheckoutForm;

export type Role = "agent" | "user" | "system";

export type ChatMessage = {
  id: string;
  role: Role;
  text?: string;
  attachment?: Attachment;
  createdAt: number;
};

export type AgentReplyPayload = {
  messages: ChatMessage[];
};

export type Intent =
  | "greet"
  | "browse"
  | "pick"
  | "add_to_cart"
  | "view_cart"
  | "checkout"
  | "track_order"
  | "recommend_product"
  | "fallback";
