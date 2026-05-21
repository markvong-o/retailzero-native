"use client";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/lib/utils";
import type { Cart, Product } from "@/lib/types";
import { ArrowRight } from "lucide-react";

export function CartCard({
  cart,
  products,
  onCheckout,
}: {
  cart: Cart;
  products: Product[];
  onCheckout?: () => void;
}) {
  return (
    <div className="card-editorial overflow-hidden">
      <div className="flex items-center justify-between border-b border-[color:var(--border)] px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="text-[11px] uppercase tracking-wider text-muted-foreground">
            Cart
          </span>
          <span className="pill">{cart.items.length} item{cart.items.length === 1 ? "" : "s"}</span>
        </div>
        <div className="text-sm font-semibold">
          {formatCurrency(cart.totalCents)}
        </div>
      </div>
      <ul className="divide-y divide-[color:var(--border)]">
        {cart.items.map((item, idx) => {
          const p = products.find((pp) => pp.id === item.productId);
          if (!p) return null;
          return (
            <li key={idx} className="flex items-center gap-3 px-4 py-3">
              <div
                className="relative h-10 w-14 shrink-0 overflow-hidden rounded-md"
                style={{
                  background: `linear-gradient(140deg, ${p.palette.from} 0%, ${p.palette.to} 100%)`,
                }}
              >
                <Image
                  src={p.imageUrl}
                  alt={p.name}
                  fill
                  sizes="56px"
                  className="object-cover"
                />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-[13px] font-medium leading-tight truncate">
                  {p.name}
                </div>
                <div className="text-[11px] text-muted-foreground">
                  US {item.sizeUS} · Qty {item.qty}
                </div>
              </div>
              <div className="text-[13px] font-semibold">
                {formatCurrency(p.priceCents * item.qty)}
              </div>
            </li>
          );
        })}
      </ul>
      <div className="px-4 py-3 space-y-1 text-[12px]">
        <Row label="Subtotal" value={formatCurrency(cart.subtotalCents)} />
        <Row label="Shipping" value={formatCurrency(cart.shippingCents)} muted />
        <Row label="Total" value={formatCurrency(cart.totalCents)} strong />
      </div>
      {onCheckout && (
        <div className="px-4 pb-4">
          <Button variant="brand" className="w-full" onClick={onCheckout}>
            Checkout <ArrowRight className="size-4" />
          </Button>
        </div>
      )}
    </div>
  );
}

function Row({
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
