export type Product = {
  id: string;
  name: string;
  brand: string;
  category: "running" | "lifestyle" | "trail" | "recovery";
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
  placedAt: string;
  items: CartItem[];
  totalCents: number;
  status: "placed" | "fulfilling" | "shipped";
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

export type Attachment = AuthGate | ProductGrid | CartCard | OrderConfirmation;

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
  | "fallback";
