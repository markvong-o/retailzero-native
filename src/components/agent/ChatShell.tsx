"use client";
import { useEffect, useRef, useState, useCallback } from "react";
import { AnimatePresence } from "framer-motion";
import { Message, TypingBubble } from "./Message";
import { Composer } from "./Composer";
import type { AuthMethod, Cart, ChatMessage, Product } from "@/lib/types";
import { nano, sleep } from "@/lib/utils";
import { useEventLog } from "@/lib/eventlog";

type SessionLite = {
  sub: string;
  email?: string;
  name?: string;
  picture?: string;
  method: AuthMethod;
};

type ClaimUser = SessionLite & { claimedOrderIds?: string[] };

/**
 * Walks the chat log and freezes pending attachments according to `mode`:
 *   - "resolve-latest": flips the most recent pending auth_gate to "resolved" and
 *     stamps it with the user identity that just verified. Used after a
 *     successful ceremony.
 *   - "supersede-all": flips every still-pending interactive card (auth_gate,
 *     ciba_pending, strava_connect) to "superseded" so a stale card in
 *     scrollback can't restart a ceremony after the user has moved on.
 *
 * This generalizes the original auth_gate-only logic to handle all pending
 * interactive attachments.
 */
function freezePendingAttachments(
  messages: ChatMessage[],
  mode:
    | "resolve-latest"
    | "resolve-latest-claim"
    | "resolve-latest-checkout"
    | "submit-latest-checkout"
    | "supersede-all",
  resolution?: { method: AuthMethod; email?: string; claimedCount?: number }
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
  if (mode === "resolve-latest-claim") {
    // Walk back to find the most recent pending save_order_prompt and flip
    // it to resolved with the same resolution shape used by auth_gate.
    const next = messages.slice();
    for (let i = next.length - 1; i >= 0; i--) {
      const m = next[i];
      if (
        m.attachment?.kind === "save_order_prompt" &&
        m.attachment.status === "pending"
      ) {
        next[i] = {
          ...m,
          attachment: { ...m.attachment, status: "resolved", resolution },
        };
        return next;
      }
    }
    return messages;
  }
  if (mode === "resolve-latest-checkout") {
    // Most recent in-flight checkout_form (pending or submitted) collapses to
    // "Order placed" once the next agent message arrives (order_confirmation,
    // ciba_pending, etc.). Lets the conversation move on without leaving an
    // expanded form sitting in scrollback.
    const next = messages.slice();
    for (let i = next.length - 1; i >= 0; i--) {
      const m = next[i];
      if (
        m.attachment?.kind === "checkout_form" &&
        (m.attachment.status === "pending" || m.attachment.status === "submitted")
      ) {
        next[i] = {
          ...m,
          attachment: { ...m.attachment, status: "resolved" },
        };
        return next;
      }
    }
    return messages;
  }
  if (mode === "submit-latest-checkout") {
    // Flip the latest pending checkout_form into the submitted state so the
    // card shows the spinner while the server processes resume(). Separate
    // from "supersede-all" because a submit is an ongoing ceremony, not an
    // abandonment.
    const next = messages.slice();
    for (let i = next.length - 1; i >= 0; i--) {
      const m = next[i];
      if (
        m.attachment?.kind === "checkout_form" &&
        m.attachment.status === "pending"
      ) {
        next[i] = {
          ...m,
          attachment: { ...m.attachment, status: "submitted" },
        };
        return next;
      }
    }
    return messages;
  }
  // supersede-all
  let mutated = false;
  const next = messages.map((m) => {
    const att = m.attachment;
    if (!att) return m;

    // Supersede all pending interactive attachments
    if (
      (att.kind === "auth_gate" && att.status === "pending") ||
      (att.kind === "ciba_pending" && att.status === "pending") ||
      (att.kind === "ciba_mock" && att.status === "pending") ||
      (att.kind === "strava_connect" && att.status === "pending") ||
      (att.kind === "strava_mock_connect" && att.status === "pending") ||
      (att.kind === "save_order_prompt" && att.status === "pending") ||
      (att.kind === "checkout_form" && att.status === "pending")
    ) {
      mutated = true;
      return {
        ...m,
        attachment: { ...att, status: "superseded" as const },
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
  const { log } = useEventLog();

  const appendUser = useCallback((text: string): ChatMessage => {
    const m: ChatMessage = {
      id: nano("u"),
      role: "user",
      text,
      createdAt: Date.now(),
    };
    // Any pending auth gate is implicitly abandoned the moment the user keeps
    // chatting, so freeze it before the new turn renders.
    setMessages((prev) => [...freezePendingAttachments(prev, "supersede-all"), m]);
    return m;
  }, []);

  const callAgent = useCallback(
    async (body: {
      input?: string;
      mode: "turn" | "greet" | "resume";
    }) => {
      setTyping(true);
      const t0 = performance.now();
      // Initial "thinking" pause before the request fires, so the typing
      // bubble shows up immediately and the network round-trip happens behind
      // it without making the agent feel instantaneous.
      await sleep(800);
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

        // Post-fetch "typing" delay so longer replies feel like they were
        // composed, not pasted. Scales with text length (~22ms per char,
        // floor 450ms, cap 1900ms) and adds a small bump per attachment so
        // product carousels / forms don't snap in instantly either.
        const charCount = incoming.reduce(
          (acc, m) => acc + (m.text?.length ?? 0),
          0
        );
        const attachmentBonus = incoming.reduce(
          (acc, m) => acc + (m.attachment ? 220 : 0),
          0
        );
        const typingMs = Math.min(
          1900,
          Math.max(450, charCount * 22 + attachmentBonus)
        );
        await sleep(typingMs);

        // If the agent reply continues from a submitted checkout_form (it
        // returns an order_confirmation, a CIBA card, or an auth_gate), flip
        // the latest checkout_form to resolved so the form collapses cleanly.
        const continuesCheckout = incoming.some((m) => {
          const k = m.attachment?.kind;
          return (
            k === "order_confirmation" ||
            k === "ciba_pending" ||
            k === "ciba_mock" ||
            k === "auth_gate"
          );
        });
        setMessages((prev) => {
          const base = continuesCheckout
            ? freezePendingAttachments(prev, "resolve-latest-checkout")
            : prev;
          return [...base, ...incoming];
        });

        // Replay server-side tool events into the side rail. Each event
        // describes one Auth0 / OpenFGA / commerce-store call the agent made
        // during this turn. The simulated flag is folded into meta so the rail
        // can render a "sim" badge wherever the demo is running on the
        // in-process mock instead of a configured tenant.
        type ServerEvent = {
          kind: string;
          detail?: string;
          ok?: boolean;
          simulated?: boolean;
          meta?: Record<string, unknown>;
        };
        const serverEvents: ServerEvent[] = Array.isArray(json.events)
          ? json.events
          : [];
        for (const evt of serverEvents) {
          const meta =
            evt.simulated === true
              ? { ...(evt.meta ?? {}), simulated: true }
              : evt.meta;
          log(evt.kind, evt.detail, evt.ok, meta);
        }

        // Mirror attachment state out to the canvas. Scan in order so the
        // most recent attachment of each kind wins.
        for (const m of incoming) {
          const a = m.attachment;
          if (!a) continue;
          if (a.kind === "product_grid" && a.products.length > 0) {
            onLastProductChange?.(a.products[0]);
            log(
              "agent.search",
              `${a.products.length} hit${a.products.length === 1 ? "" : "s"}`,
              undefined,
              {
                hits: a.products.length,
                productIds: a.products.map((p) => p.id),
                names: a.products.map((p) => p.name),
              }
            );
          } else if (a.kind === "cart_card") {
            onCartChange?.(a.cart, a.products);
          } else if (a.kind === "order_confirmation") {
            // Order placed, server clears cart. Mirror that on the canvas.
            // Guest orders get their own log kind so the demo viewer can see
            // the buyer transacted before authenticating.
            onCartChange?.(null, []);
            const isGuestOrder = a.order.ownerId.startsWith("guest_");
            const orderMeta = {
              orderId: a.order.id,
              placedAt: a.order.placedAt,
              status: a.order.status,
              totalCents: a.order.totalCents,
              ownerId: a.order.ownerId,
              guest: isGuestOrder,
              itemCount: a.order.items.reduce((acc, it) => acc + it.qty, 0),
              items: a.order.items.map((it) => ({
                productId: it.productId,
                qty: it.qty,
                sizeUS: it.sizeUS,
              })),
            };
            log(
              isGuestOrder ? "guest.order.placed" : "order.placed",
              a.order.id,
              true,
              orderMeta
            );
          } else if (a.kind === "save_order_prompt" && a.status === "pending") {
            // Surface the claim offer as its own event so the rail makes the
            // guest-then-link narrative visible in real time.
            log(
              "save_order_prompt",
              a.allowMethods.join(" | "),
              undefined,
              {
                allowMethods: a.allowMethods,
                reason: a.reason,
                orderIds: a.orderIds,
                status: a.status,
              }
            );
          } else if (a.kind === "auth_gate" && a.status === "pending") {
            log("auth.gate", a.allowMethods.join(" | "), undefined, {
              allowMethods: a.allowMethods,
              reason: a.reason,
              status: a.status,
            });
          } else if (a.kind === "ciba_pending" && a.status === "pending") {
            log("ciba.initiated", a.bindingMessage, undefined, {
              authReqId: a.authReqId,
              orderId: a.orderId,
              bindingMessage: a.bindingMessage,
            });
          } else if (a.kind === "ciba_mock" && a.status === "pending") {
            // Mocked CIBA mirrors real CIBA: order placed eagerly server-side,
            // so clear the canvas cart on arrival to match server state. The
            // event log entry intentionally matches the real ciba_pending path
            // so the rail reads identically regardless of which path fired.
            onCartChange?.(null, []);
            log("ciba.initiated", a.bindingMessage, undefined, {
              orderId: a.orderId,
              bindingMessage: a.bindingMessage,
              totalCents: a.totalCents,
            });
          } else if (a.kind === "strava_connect" && a.status === "pending") {
            log("strava.connect.pending", "Awaiting user authorization", undefined, {
              status: "pending",
            });
          } else if (a.kind === "strava_mock_connect" && a.status === "pending") {
            // Mirror the real strava_connect log entry so the rail does not
            // leak which fallback path the agent used.
            log("strava.connect.pending", "Awaiting user authorization", undefined, {
              status: "pending",
            });
          }
        }
        const ms = Math.round(performance.now() - t0);
        const attachmentKinds = incoming
          .map((m) => m.attachment?.kind)
          .filter(Boolean);
        log("agent.reply", `${incoming.length} msg \u00b7 ${ms}ms`, true, {
          mode: body.mode,
          messageCount: incoming.length,
          latencyMs: ms,
          attachmentKinds,
          textPreviews: incoming
            .filter((m) => m.text)
            .map((m) => truncate(m.text!, 120)),
        });
      } finally {
        setTyping(false);
      }
    },
    [lastGridIds, pendingAction, onLastProductChange, onCartChange, log]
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
    log("agent.message.send", truncate(text, 60), undefined, {
      text,
      length: text.length,
    });
    await callAgent({ input: text, mode: "turn" });
  }

  async function handleAddProduct(p: Product) {
    appendUser(`Add the ${p.name} to my cart`);
    log("cart.add", p.id, undefined, {
      productId: p.id,
      name: p.name,
      category: p.category,
      priceCents: p.priceCents,
    });
    await callAgent({
      input: `Add the ${p.name} to my cart`,
      mode: "turn",
    });
  }

  async function handleCheckout() {
    appendUser("Checkout");
    log("agent.intent", "checkout", undefined, { intent: "checkout" });
    await callAgent({ input: "checkout", mode: "turn" });
  }

  async function handleAuthComplete(user: SessionLite) {
    log(
      user.method === "passkey" ? "passkey.assert" : "otp.verify",
      user.email ?? user.sub,
      true,
      {
        sub: user.sub,
        email: user.email,
        name: user.name,
        method: user.method,
      }
    );
    onSessionChange?.(user);
    // Collapse the active gate card to its verified state, then drop the
    // system pill into the conversation log so the transcript reads naturally.
    setMessages((prev) => [
      ...freezePendingAttachments(prev, "resolve-latest", {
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

  async function handleClaimComplete(user: ClaimUser) {
    // The verify route already merged the guest cart and reassigned any
    // guest-placed orders to this sub. All the client has to do is freeze the
    // save_order_prompt, log the claim, and append a system pill so the
    // transcript reads like a single seamless ceremony.
    const claimedCount = user.claimedOrderIds?.length ?? 0;
    log(
      user.method === "passkey" ? "passkey.assert" : "otp.verify",
      user.email ?? user.sub,
      true,
      {
        sub: user.sub,
        email: user.email,
        name: user.name,
        method: user.method,
      }
    );
    log("account.claimed", `${claimedCount} order${claimedCount === 1 ? "" : "s"}`, true, {
      sub: user.sub,
      email: user.email,
      method: user.method,
      claimedOrderIds: user.claimedOrderIds ?? [],
    });
    onSessionChange?.({
      sub: user.sub,
      email: user.email,
      name: user.name,
      picture: user.picture,
      method: user.method,
    });
    setMessages((prev) => [
      ...freezePendingAttachments(prev, "resolve-latest-claim", {
        method: user.method,
        email: user.email,
        claimedCount,
      }),
      {
        id: nano("s"),
        role: "system",
        text:
          claimedCount > 0
            ? `Order linked to ${user.email ?? user.sub} via ${
                user.method === "passkey" ? "passkey" : "email OTP"
              }`
            : `Verified ${user.email ?? user.sub} via ${
                user.method === "passkey" ? "passkey" : "email OTP"
              }`,
        createdAt: Date.now(),
      },
    ]);
  }

  async function handleCIBAMockApproved(orderId: string) {
    // The mocked CIBA approval lives entirely client-side. Hit the demo
    // endpoint to flip the order's cibaPending marker to approved server
    // side, then append an order_confirmation agent message so the chat
    // surfaces the same finalize state as the sub-threshold checkout.
    log("ciba.approved", orderId, true, { orderId });
    try {
      const r = await fetch("/api/demo/mock-ciba-approve", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ orderId }),
      });
      if (!r.ok) {
        log("ciba.approve.error", `HTTP ${r.status}`, false, {
          orderId,
          status: r.status,
        });
        return;
      }
      const data = (await r.json()) as {
        order: import("@/lib/types").Order;
        products: Product[];
      };
      onCartChange?.(null, []);
      log("order.placed", data.order.id, true, {
        orderId: data.order.id,
        placedAt: data.order.placedAt,
        status: data.order.status,
        totalCents: data.order.totalCents,
        itemCount: data.order.items.reduce((acc, it) => acc + it.qty, 0),
        items: data.order.items.map((it) => ({
          productId: it.productId,
          qty: it.qty,
          sizeUS: it.sizeUS,
        })),
      });
      setMessages((prev) => [
        ...prev,
        {
          id: nano("a"),
          role: "agent",
          text: "Approval received. Order confirmed and your cart is cleared.",
          attachment: {
            kind: "order_confirmation",
            order: data.order,
            products: data.products,
          },
          createdAt: Date.now(),
        },
      ]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unknown error";
      log("ciba.approve.error", msg, false, { orderId });
    }
  }

  async function handleCheckoutFormSubmit() {
    // The form's "Place order" button. Move the latest checkout_form card
    // into the submitted state so the user sees the spinner, log the submit
    // for the rail, then resume the agent. The engine reads the
    // confirm_checkout pendingAction and either kicks off auth_gate
    // (guest principal) or calls finalizeCheckout (which may run CIBA).
    setMessages((prev) =>
      freezePendingAttachments(prev, "submit-latest-checkout")
    );
    log("checkout.form.submit", "Place order clicked", undefined, {
      ts: Date.now(),
    });
    await callAgent({ mode: "resume" });
  }

  async function handleStravaConnected() {
    // Freeze the pending strava_connect card, log the event, and trigger a new turn
    // equivalent to the user asking for a recommendation
    setMessages((prev) => freezePendingAttachments(prev, "supersede-all"));
    log("strava.connected", "User completed Strava OAuth", true);
    appendUser("Recommend a pair for me based on my activities");
    await callAgent({ input: "Recommend a pair for me based on my activities", mode: "turn" });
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
                  onClaimComplete={handleClaimComplete}
                  onStravaConnected={handleStravaConnected}
                  onCIBAMockApproved={handleCIBAMockApproved}
                  onCheckoutFormSubmit={handleCheckoutFormSubmit}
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

function truncate(s: string, n: number) {
  return s.length <= n ? s : s.slice(0, n - 1) + "\u2026";
}
