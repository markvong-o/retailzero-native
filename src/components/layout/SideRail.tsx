"use client";
import Image from "next/image";
import {
  Fingerprint,
  Mail,
  ShieldCheck,
  ArrowDownRight,
  Sparkles,
  ShoppingBag,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { formatCurrency } from "@/lib/utils";
import type { Cart, Product } from "@/lib/types";

type SessionLite = {
  email?: string;
  method: "passkey" | "passwordless";
};

export function SideRail({
  session,
  lastProduct,
  cart,
  cartProducts,
}: {
  session: SessionLite | null;
  lastProduct: Product | null;
  cart: Cart | null;
  cartProducts: Product[];
}) {
  const hasCart = cart && cart.items.length > 0;

  return (
    <aside className="hidden w-[340px] shrink-0 flex-col gap-5 border-l border-[color:var(--border)] bg-[color:var(--card)]/60 px-5 py-6 lg:flex overflow-y-auto scroll-slim">
      {/* ---------- Live canvas ---------- */}
      <section>
        <div className="flex items-center justify-between">
          <div className="text-[11px] uppercase tracking-widest text-muted-foreground">
            Live canvas
          </div>
          <span className="pill text-[10px]">Mirrors the chat</span>
        </div>

        {/* Focused product */}
        <div className="mt-3">
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1.5">
            In focus
          </div>
          {lastProduct ? (
            <FocusCard product={lastProduct} />
          ) : (
            <EmptyTile
              icon={<Sparkles className="size-3.5" />}
              text="Ask the agent for a category or a training style. The product you land on shows up here."
            />
          )}
        </div>

        {/* Cart summary */}
        <div className="mt-4">
          <div className="flex items-center justify-between mb-1.5">
            <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
              Cart
            </div>
            {hasCart && (
              <span className="pill text-[10px]">
                {cart!.items.length} item{cart!.items.length === 1 ? "" : "s"}
              </span>
            )}
          </div>
          {hasCart ? (
            <CartSummary cart={cart!} products={cartProducts} guest={!session} />
          ) : (
            <EmptyTile
              icon={<ShoppingBag className="size-3.5" />}
              text={
                session
                  ? "Empty. Pick a pair from the chat to start a cart."
                  : "Empty. Add items as a guest, then verify inline when you're ready to check out."
              }
            />
          )}
        </div>
      </section>

      <Separator />

      {/* ---------- Session trace ---------- */}
      <section>
        <div className="text-[11px] uppercase tracking-widest text-muted-foreground">
          Session trace
        </div>

        <div className="mt-3">
          {session ? (
            <div className="card-editorial p-3.5">
              <div className="flex items-center gap-2">
                {session.method === "passkey" ? (
                  <Fingerprint className="size-4 text-[color:var(--brand)]" />
                ) : (
                  <Mail className="size-4 text-[color:var(--brand)]" />
                )}
                <span className="text-[13px] font-medium">
                  {session.method === "passkey" ? "Passkey" : "Email OTP"}
                </span>
                <Badge variant="success" className="ml-auto">
                  Active
                </Badge>
              </div>
              {session.email && (
                <div className="mt-2 text-[12px] text-muted-foreground truncate">
                  {session.email}
                </div>
              )}
              <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
                <Metric label="Token binding" value="DPoP-ready" />
                <Metric label="Scopes" value="openid · email" />
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-[color:var(--border)] bg-white/50 p-3.5">
              <div className="text-[12px] text-muted-foreground leading-snug">
                Browsing as guest. The agent verifies inline the moment an
                action needs your account.
              </div>
            </div>
          )}
        </div>

        <div className="mt-4 space-y-2.5">
          <Row
            icon={<ShieldCheck className="size-3.5" />}
            title="Zero redirect"
            body="POST /passkey/challenge and /passwordless/start run inside the agent surface. No hosted login page."
          />
          <Row
            icon={<ArrowDownRight className="size-3.5" />}
            title="Scales across channels"
            body="Reuse one tenant for every new agent surface. Each channel inherits the zero-redirect posture."
          />
        </div>
      </section>
    </aside>
  );
}

/* ---------- Focus product tile ---------- */

function FocusCard({ product }: { product: Product }) {
  return (
    <div className="card-editorial overflow-hidden">
      <div
        className="relative h-24 w-full overflow-hidden"
        style={{
          background: `linear-gradient(140deg, ${product.palette.from} 0%, ${product.palette.to} 100%)`,
        }}
      >
        <Image
          src={product.imageUrl}
          alt={product.name}
          fill
          sizes="320px"
          className="object-cover"
        />
      </div>
      <div className="p-3">
        <div className="flex items-baseline justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
              {product.category}
            </div>
            <div className="font-display text-[13.5px] font-semibold tracking-tight truncate">
              {product.name}
            </div>
          </div>
          <div className="text-[13px] font-semibold">
            {formatCurrency(product.priceCents)}
          </div>
        </div>
        <div className="mt-2 flex items-center gap-1.5 text-[10.5px] text-muted-foreground">
          <span>{product.specs.weight}</span>
          <span className="opacity-40">•</span>
          <span>{product.specs.drop}</span>
          <span className="opacity-40">•</span>
          <span>{product.specs.surface}</span>
        </div>
      </div>
    </div>
  );
}

/* ---------- Cart summary (read-only mirror) ---------- */

function CartSummary({
  cart,
  products,
  guest,
}: {
  cart: Cart;
  products: Product[];
  guest?: boolean;
}) {
  return (
    <div className="card-editorial overflow-hidden">
      <ul className="divide-y divide-[color:var(--border)]">
        {cart.items.map((item, idx) => {
          const p = products.find((pp) => pp.id === item.productId);
          if (!p) return null;
          return (
            <li key={idx} className="flex items-center gap-2.5 px-3 py-2.5">
              <div
                className="relative h-8 w-11 shrink-0 overflow-hidden rounded"
                style={{
                  background: `linear-gradient(140deg, ${p.palette.from} 0%, ${p.palette.to} 100%)`,
                }}
              >
                <Image
                  src={p.imageUrl}
                  alt={p.name}
                  fill
                  sizes="44px"
                  className="object-cover"
                />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-[12px] font-medium leading-tight truncate">
                  {p.name}
                </div>
                <div className="text-[10.5px] text-muted-foreground">
                  US {item.sizeUS} · Qty {item.qty}
                </div>
              </div>
              <div className="text-[12px] font-semibold">
                {formatCurrency(p.priceCents * item.qty)}
              </div>
            </li>
          );
        })}
      </ul>
      <div className="border-t border-[color:var(--border)] px-3 py-2.5 space-y-0.5 text-[11.5px]">
        <SumRow label="Subtotal" value={formatCurrency(cart.subtotalCents)} />
        <SumRow
          label="Shipping"
          value={formatCurrency(cart.shippingCents)}
          muted
        />
        <SumRow
          label="Total"
          value={formatCurrency(cart.totalCents)}
          strong
        />
      </div>
      <div className="border-t border-dashed border-[color:var(--border)] px-3 py-2 text-[10.5px] text-muted-foreground">
        {guest
          ? "Guest cart. Say \u201ccheckout\u201d in the chat and the agent will verify you inline before placing the order."
          : "Say \u201ccheckout\u201d in the chat to place this order."}
      </div>
    </div>
  );
}

function SumRow({
  label,
  value,
  muted,
  strong,
}: {
  label: string;
  value: string;
  muted?: boolean;
  strong?: boolean;
}) {
  return (
    <div className="flex items-center justify-between">
      <span className={muted ? "text-muted-foreground" : "text-foreground/80"}>
        {label}
      </span>
      <span className={strong ? "font-semibold" : ""}>{value}</span>
    </div>
  );
}

/* ---------- Empty tile ---------- */

function EmptyTile({
  icon,
  text,
}: {
  icon: React.ReactNode;
  text: string;
}) {
  return (
    <div className="rounded-xl border border-dashed border-[color:var(--border)] bg-white/50 p-3">
      <div className="flex items-start gap-2">
        <div className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-[color:var(--brand-tint)] text-[color:var(--brand-ink)]">
          {icon}
        </div>
        <div className="text-[11.5px] leading-snug text-muted-foreground">
          {text}
        </div>
      </div>
    </div>
  );
}

/* ---------- Session trace atoms ---------- */

function Row({
  icon,
  title,
  body,
}: {
  icon: React.ReactNode;
  title: string;
  body: string;
}) {
  return (
    <div className="flex gap-2.5">
      <div className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-[color:var(--brand-tint)] text-[color:var(--brand-ink)]">
        {icon}
      </div>
      <div>
        <div className="text-[12.5px] font-medium leading-tight">{title}</div>
        <div className="text-[11px] leading-snug text-muted-foreground mt-0.5">
          {body}
        </div>
      </div>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md bg-[color:var(--secondary)] px-2 py-1.5">
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
        {label}
      </div>
      <div className="text-[11.5px] font-medium leading-tight">{value}</div>
    </div>
  );
}
