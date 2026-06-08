"use client";
import { motion } from "framer-motion";
import { CheckCircle, Package, Truck } from "lucide-react";
import type { Order, Product } from "@/lib/types";

type Props = {
  orders: Order[];
  products: Record<string, Product[]>;
};

function getStatusIcon(status: string) {
  switch (status) {
    case "placed":
      return <CheckCircle className="h-4 w-4 text-blue-500" />;
    case "fulfilling":
      return <Package className="h-4 w-4 text-amber-500" />;
    case "shipped":
      return <Truck className="h-4 w-4 text-emerald-500" />;
    default:
      return null;
  }
}

function getStatusLabel(status: string) {
  switch (status) {
    case "placed":
      return "Placed";
    case "fulfilling":
      return "Fulfilling";
    case "shipped":
      return "Shipped";
    default:
      return status;
  }
}

function getStatusColor(status: string) {
  switch (status) {
    case "placed":
      return "text-blue-600 bg-blue-50";
    case "fulfilling":
      return "text-amber-600 bg-amber-50";
    case "shipped":
      return "text-emerald-600 bg-emerald-50";
    default:
      return "text-slate-600 bg-slate-50";
  }
}

function formatTime(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays === 0) {
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    if (diffHours < 1) return "Less than an hour ago";
    return `${diffHours} hour${diffHours === 1 ? "" : "s"} ago`;
  } else if (diffDays === 1) {
    return "Yesterday";
  } else if (diffDays < 7) {
    return `${diffDays} days ago`;
  } else {
    return date.toLocaleDateString();
  }
}

function formatPrice(cents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(cents / 100);
}

export function OrderList({ orders, products }: Props) {
  // Sort by most recent first
  const sorted = [...orders].sort(
    (a, b) =>
      new Date(b.placedAt).getTime() - new Date(a.placedAt).getTime()
  );

  return (
    <motion.div layout className="space-y-2 rounded-lg border border-[color:var(--border)] bg-white p-4 max-w-md">
      {sorted.map((order, idx) => {
        const orderProducts = products[order.id] ?? [];
        const itemCount = order.items.reduce((sum, it) => sum + it.qty, 0);
        const firstProductName =
          orderProducts[0]?.name ?? "Product";
        const orderId = order.id.slice(-8).toUpperCase();

        return (
          <motion.div
            key={order.id}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: idx * 0.05 }}
            className="rounded border border-[color:var(--border)] p-3 space-y-2"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex-1">
                <div className="text-xs font-medium text-muted-foreground">
                  Order {orderId}
                </div>
                <div className="text-sm font-medium text-foreground mt-0.5">
                  {firstProductName}
                  {itemCount > 1 && ` +${itemCount - 1} more`}
                </div>
              </div>
              <div className="text-right">
                <div className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium ${getStatusColor(order.status)}`}>
                  {getStatusIcon(order.status)}
                  {getStatusLabel(order.status)}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>{formatPrice(order.totalCents)}</span>
              <span>{formatTime(order.placedAt)}</span>
            </div>
          </motion.div>
        );
      })}
    </motion.div>
  );
}
