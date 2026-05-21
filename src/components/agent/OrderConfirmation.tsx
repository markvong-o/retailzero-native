"use client";
import Image from "next/image";
import type { Order, Product } from "@/lib/types";
import { formatCurrency } from "@/lib/utils";
import { Check } from "lucide-react";

export function OrderConfirmation({
  order,
  products,
}: {
  order: Order;
  products: Product[];
}) {
  return (
    <div className="card-editorial overflow-hidden">
      <div className="flex items-center gap-3 border-b border-[color:var(--border)] bg-[color:var(--brand-tint)] px-4 py-3">
        <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[color:var(--brand)] text-white">
          <Check className="size-4" />
        </div>
        <div className="flex-1">
          <div className="text-sm font-semibold text-[color:var(--brand-ink)]">
            Order confirmed
          </div>
          <div className="text-[11px] text-[color:var(--brand-ink)]/70">
            Reference · <span className="font-mono">{order.id}</span>
          </div>
        </div>
        <div className="text-sm font-semibold text-[color:var(--brand-ink)]">
          {formatCurrency(order.totalCents)}
        </div>
      </div>
      <ul className="divide-y divide-[color:var(--border)]">
        {order.items.map((item, idx) => {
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
                <div className="text-[13px] font-medium truncate">{p.name}</div>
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
    </div>
  );
}
