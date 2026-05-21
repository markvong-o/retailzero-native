"use client";
import { useEffect, useRef, useState, useCallback } from "react";
import { AnimatePresence } from "framer-motion";
import { Message, TypingBubble } from "./Message";
import { Composer } from "./Composer";
import type { AuthMethod, Cart, ChatMessage, Product } from "@/lib/types";
import { nano, sleep } from "@/lib/utils";

type SessionLite = {
  sub: string;
  email?: string;
  name?: string;
  method: AuthMethod;
};

/**
 * Walks the chat log and freezes auth_gate attachments according to `mode`:
 *   - "resolve-latest": flips the most recent pending gate to "resolved" and
 *     stamps it with the user identity that just verified. Used after a
 *     successful ceremony.
 *   - "supersede-all": flips every still-pending gate to "superseded" so a
 *     stale card in scrollback can't restart a ceremony after the user has
 *     moved on (sent another message, added to cart, started checkout).
 */
function freezeAuthGates(
  messages: ChatMessage[],
  mode: "resolve-latest" | "supersede-all",
  resolution?: { method: AuthMethod; email?: string }
): ChatMessage[] {
  if (mode === "resolve-latest") {
    const next = messages.slice();
    for (let i = next.length - 1; i >= 0; i--) {
      const m = next[i];
      if (m.attachment?.kind === "auth_gate" && m.attachment.status === "pending") {
        next[i] = {
          ...m,
          attachment: { ...m.attachment, status: "resolved", resolution },
        };
        return next;
      }
    }
    return messages;
  }
  // supersede-all
  let mutated = false;
  const next = messages.map((m) => {
    if (m.attachment?.kind === "auth_gate" && m.attachment.status === "pending") {
      mutated = true;
      return {
        ...m,
        attachment: { ...m.attachment, status: "superseded" as const },
      };
    }
    return m;
  });
  return mutated ? next : messages;
}

export function ChatShell({
  onSessionChange,
  onLastProductChange,
  onCartChange,
}: {
  onSessionChange?: (s: SessionLite | null) => void;
  onLastProductChange?: (p: Product | null) => void;
  onCartChange?: (cart: Cart | null, products: Product[]) => void;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [typing, setTyping] = useState(false);
  const [lastGridIds, setLastGridIds] = useState<string[]>([]);
  const [pendingAction, setPendingAction] = useState<unknown>(undefined);
  const scrollRef = useRef<HTMLDivElement>(null);

  const appendUser = useCallback((text: string): ChatMessage => {
    const m: ChatMessage = {
      id: nano("u"),
      role: "user",
      text,
      createdAt: Date.now(),
    };
    // Any pending auth gate is implicitly abandoned the moment the user keeps
    // chatting, so freeze it before the new turn renders.
    setMessages((prev) => [...freezeAuthGates(prev, "supersede-all"), m]);
    return m;
  }, []);

  const callAgent = useCallback(
    async (body: {
      input?: string;
      mode: "turn" | "greet" | "resume";
    }) => {
      setTyping(true);
      await sleep(550);
      try {
        const r = await fetch("/api/agent/chat", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            ...body,
            context: { lastGridIds, pendingAction },
          }),
        });
        const json = await r.json();
        setLastGridIds(json.context?.lastGridIds ?? []);
        setPendingAction(json.context?.pendingAction);
        const incoming: ChatMessage[] = json.messages ?? [];
        setMessages((prev) => [...prev, ...incoming]);

        // Mirror attachment state out to the canvas. Scan in order so the
        // most recent attachment of each kind wins.
        for (const m of incoming) {
          const a = m.attachment;
          if (!a) continue;
          if (a.kind === "product_grid" && a.products.length > 0) {
            onLastProductChange?.(a.products[0]);
          } else if (a.kind === "cart_card") {
            onCartChange?.(a.cart, a.products);
          } else if (a.kind === "order_confirmation") {
            // Order placed, server clears cart. Mirror that on the canvas.
            onCartChange?.(null, []);
          }
        }
      } finally {
        setTyping(false);
      }
    },
    [lastGridIds, pendingAction, onLastProductChange, onCartChange]
  );

  // Greet once on mount
  useEffect(() => {
    callAgent({ mode: "greet" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-scroll on new messages
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages.length, typing]);

  async function handleSend(text: string) {
    appendUser(text);
    await callAgent({ input: text, mode: "turn" });
  }

  async function handleAddProduct(p: Product) {
    appendUser(`Add the ${p.name} to my cart`);
    await callAgent({
      input: `Add the ${p.name} to my cart`,
      mode: "turn",
    });
  }

  async function handleCheckout() {
    appendUser("Checkout");
    await callAgent({ input: "checkout", mode: "turn" });
  }

  async function handleAuthComplete(user: SessionLite) {
    onSessionChange?.(user);
    // Collapse the active gate card to its verified state, then drop the
    // system pill into the conversation log so the transcript reads naturally.
    setMessages((prev) => [
      ...freezeAuthGates(prev, "resolve-latest", {
        method: user.method,
        email: user.email,
      }),
      {
        id: nano("s"),
        role: "system",
        text: `Verified ${user.email ?? user.sub} via ${
          user.method === "passkey" ? "passkey" : "email OTP"
        }`,
        createdAt: Date.now(),
      },
    ]);
    await callAgent({ mode: "resume" });
  }

  const showSuggestions = messages.filter((m) => m.role === "user").length === 0;

  return (
    <div className="flex h-full flex-col">
      <div
        ref={scrollRef}
        className="scroll-slim flex-1 overflow-y-auto px-4 py-6 sm:px-8"
      >
        <div className="mx-auto flex max-w-3xl flex-col gap-5">
          <AnimatePresence initial={false}>
            {messages.map((m) =>
              m.role === "system" ? (
                <div
                  key={m.id}
                  className="mx-auto flex items-center gap-2 rounded-full border border-dashed border-[color:var(--border)] bg-white/60 px-3 py-1 text-[11px] text-muted-foreground"
                >
                  <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  {m.text}
                </div>
              ) : (
                <Message
                  key={m.id}
                  message={m}
                  onAddProduct={handleAddProduct}
                  onCheckout={handleCheckout}
                  onAuthComplete={handleAuthComplete}
                />
              )
            )}
          </AnimatePresence>
          {typing && <TypingBubble />}
        </div>
      </div>
      <div className="border-t border-[color:var(--border)] bg-[color:var(--background)]/80 backdrop-blur px-4 py-4 sm:px-8">
        <div className="mx-auto max-w-3xl">
          <Composer
            onSend={handleSend}
            disabled={typing}
            showSuggestions={showSuggestions}
          />
        </div>
      </div>
    </div>
  );
}
