"use client";
import { motion } from "framer-motion";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { ProductCard } from "./ProductCard";
import { ProductCarousel } from "./ProductCarousel";
import { CartCard } from "./CartCard";
import { OrderConfirmation } from "./OrderConfirmation";
import { CIBAPendingCard } from "./CIBAPendingCard";
import { CIBAMockCard } from "./CIBAMockCard";
import { StravaConnectCard } from "./StravaConnectCard";
import { StravaMockConnectCard } from "./StravaMockConnectCard";
import { OrderList } from "./OrderList";
import { CheckoutFormCard } from "./CheckoutFormCard";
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
    picture?: string;
    method: "passkey" | "passwordless";
    claimedOrderIds?: string[];
  }) => void;
  onClaimComplete?: (user: {
    sub: string;
    email?: string;
    name?: string;
    picture?: string;
    method: "passkey" | "passwordless";
    claimedOrderIds?: string[];
  }) => void;
  onStravaConnected?: () => void;
  onCIBAMockApproved?: (orderId: string) => void;
  onCheckoutFormSubmit?: () => void;
};

export function Message({
  message,
  onAddProduct,
  onCheckout,
  onAuthComplete,
  onClaimComplete,
  onStravaConnected,
  onCIBAMockApproved,
  onCheckoutFormSubmit,
}: Props) {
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
                : "bubble-in inline-block rounded-2xl rounded-br-md bg-[color:var(--brand)] px-4 py-2.5 text-[14px] leading-snug text-white shadow-[0_6px_22px_-12px_rgba(153,33,254,0.55)]"
            }
          >
            {message.text}
          </div>
        )}

        {message.attachment?.kind === "product_grid" && (
          message.attachment.products.length === 1 ? (
            <div className="max-w-md">
              <ProductCard
                product={message.attachment.products[0]}
                onAdd={onAddProduct}
              />
            </div>
          ) : (
            <ProductCarousel
              products={message.attachment.products}
              onAdd={onAddProduct}
            />
          )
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

        {message.attachment?.kind === "ciba_pending" && (
          <div className="max-w-xl">
            <CIBAPendingCard {...message.attachment} />
          </div>
        )}

        {message.attachment?.kind === "ciba_mock" && (
          <div className="max-w-xl">
            <CIBAMockCard
              {...message.attachment}
              onApproved={onCIBAMockApproved}
            />
          </div>
        )}

        {message.attachment?.kind === "strava_connect" && (
          <div className="max-w-xl">
            <StravaConnectCard {...message.attachment} onConnected={onStravaConnected} />
          </div>
        )}

        {message.attachment?.kind === "strava_mock_connect" && (
          <div className="max-w-xl">
            <StravaMockConnectCard
              {...message.attachment}
              onAuthorized={onStravaConnected}
            />
          </div>
        )}

        {message.attachment?.kind === "order_list" && (
          <div className="max-w-md">
            <OrderList orders={message.attachment.orders} products={message.attachment.productsByOrderId} />
          </div>
        )}

        {message.attachment?.kind === "save_order_prompt" && onClaimComplete && (
          <div className="max-w-xl">
            <InlineAuthGate
              reason={message.attachment.reason}
              allow={message.attachment.allowMethods}
              status={message.attachment.status}
              resolution={message.attachment.resolution}
              onComplete={onClaimComplete}
            />
          </div>
        )}

        {message.attachment?.kind === "checkout_form" && (
          <div className="max-w-xl">
            <CheckoutFormCard
              {...message.attachment}
              onSubmit={onCheckoutFormSubmit}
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
