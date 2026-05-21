"use client";
import { motion } from "framer-motion";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { ProductCard } from "./ProductCard";
import { CartCard } from "./CartCard";
import { OrderConfirmation } from "./OrderConfirmation";
import { InlineAuthGate } from "@/components/auth/InlineAuthGate";
import type { ChatMessage, Product } from "@/lib/types";
import { Sparkles } from "lucide-react";

type Props = {
  message: ChatMessage;
  onAddProduct?: (p: Product) => void;
  onCheckout?: () => void;
  onAuthComplete?: (user: {
    sub: string;
    email?: string;
    name?: string;
    method: "passkey" | "passwordless";
  }) => void;
};

export function Message({ message, onAddProduct, onCheckout, onAuthComplete }: Props) {
  const isAgent = message.role === "agent";

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.2, 0.8, 0.2, 1] }}
      className={isAgent ? "flex gap-3" : "flex justify-end"}
    >
      {isAgent && (
        <Avatar className="h-8 w-8 shrink-0 bg-[color:var(--brand-tint)]">
          <AvatarFallback className="bg-[color:var(--brand-tint)] text-[color:var(--brand-ink)]">
            <Sparkles className="size-3.5" />
          </AvatarFallback>
        </Avatar>
      )}
      <div className={isAgent ? "flex-1 space-y-3" : "max-w-[80%] space-y-3"}>
        {message.text && (
          <div
            className={
              isAgent
                ? "bubble-in max-w-2xl text-[14.5px] leading-[1.55] text-foreground"
                : "bubble-in inline-block rounded-2xl rounded-br-md bg-[color:var(--brand)] px-4 py-2.5 text-[14px] leading-snug text-white shadow-[0_6px_22px_-12px_rgba(64,22,160,0.55)]"
            }
          >
            {message.text}
          </div>
        )}

        {message.attachment?.kind === "product_grid" && (
          <div
            className={
              message.attachment.products.length === 1
                ? "grid max-w-md grid-cols-1"
                : "grid max-w-2xl grid-cols-1 gap-3 sm:grid-cols-2"
            }
          >
            {message.attachment.products.map((p) => (
              <ProductCard key={p.id} product={p} onAdd={onAddProduct} />
            ))}
          </div>
        )}

        {message.attachment?.kind === "cart_card" && (
          <div className="max-w-md">
            <CartCard
              cart={message.attachment.cart}
              products={message.attachment.products}
              onCheckout={onCheckout}
            />
          </div>
        )}

        {message.attachment?.kind === "order_confirmation" && (
          <div className="max-w-md">
            <OrderConfirmation
              order={message.attachment.order}
              products={message.attachment.products}
            />
          </div>
        )}

        {message.attachment?.kind === "auth_gate" && onAuthComplete && (
          <div className="max-w-xl">
            <InlineAuthGate
              reason={message.attachment.reason}
              allow={message.attachment.allowMethods}
              status={message.attachment.status}
              resolution={message.attachment.resolution}
              onComplete={onAuthComplete}
            />
          </div>
        )}
      </div>
    </motion.div>
  );
}

export function TypingBubble() {
  return (
    <div className="flex gap-3">
      <Avatar className="h-8 w-8 shrink-0">
        <AvatarFallback className="bg-[color:var(--brand-tint)] text-[color:var(--brand-ink)]">
          <Sparkles className="size-3.5" />
        </AvatarFallback>
      </Avatar>
      <div className="inline-flex items-center gap-1 rounded-full bg-card px-3 py-2 shadow-[0_2px_10px_-6px_rgba(22,19,31,0.15)]">
        <Dot delay={0} />
        <Dot delay={0.15} />
        <Dot delay={0.3} />
      </div>
    </div>
  );
}

function Dot({ delay }: { delay: number }) {
  return (
    <span
      className="type-dot inline-block h-1.5 w-1.5 rounded-full bg-[color:var(--muted-foreground)]"
      style={{ animationDelay: `${delay}s` }}
    />
  );
}
