"use client";
import { useEffect, useRef, useState } from "react";
import type { PanelImperativeHandle } from "react-resizable-panels";
import { TopBar } from "@/components/layout/TopBar";
import { SideRail } from "@/components/layout/SideRail";
import { ChatShell } from "@/components/agent/ChatShell";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable";
import { LogProvider, useEventLog } from "@/lib/eventlog";
import { formatCurrency } from "@/lib/utils";
import type { Cart, Product } from "@/lib/types";

type SessionLite = {
  sub: string;
  email?: string;
  name?: string;
  picture?: string;
  method: "passkey" | "passwordless";
};

export default function Home() {
  return (
    <LogProvider>
      <HomeInner />
    </LogProvider>
  );
}

function HomeInner() {
  const { log } = useEventLog();
  const [session, setSession] = useState<SessionLite | null>(null);

  // The right rail's visibility is controlled imperatively from a button in
  // the TopBar. Defaults to ~22%, capped to 25%.
  const railRef = useRef<PanelImperativeHandle | null>(null);
  const [railCollapsed, setRailCollapsed] = useState(false);

  // Hydrate session on mount
  useEffect(() => {
    fetch("/api/auth/session")
      .then((r) => r.json())
      .then((j) => {
        if (j.authenticated) {
          setSession(j.user);
          log(
            "session.start",
            `${j.user.method} \u00b7 ${j.user.email ?? j.user.sub}`,
            true,
            {
              source: "hydrate",
              sub: j.user.sub,
              email: j.user.email,
              name: j.user.name,
              method: j.user.method,
            }
          );
        }
      });
  }, [log]);

  function handleSessionChange(s: SessionLite | null) {
    setSession(s);
    if (s) {
      log(
        "session.start",
        `${s.method} \u00b7 ${s.email ?? s.sub}`,
        true,
        {
          source: "ceremony",
          sub: s.sub,
          email: s.email,
          name: s.name,
          method: s.method,
        }
      );
    }
  }

  function handleLastProduct(p: Product | null) {
    if (p) {
      log("agent.focus", p.name, undefined, {
        productId: p.id,
        name: p.name,
        category: p.category,
        brand: p.brand,
        priceCents: p.priceCents,
      });
    }
  }

  function handleCartChange(c: Cart | null, products: Product[]) {
    if (c == null) {
      log("cart.clear");
      return;
    }
    const itemCount = c.items.reduce((acc, it) => acc + it.qty, 0);
    log(
      "cart.update",
      `${itemCount} item${itemCount === 1 ? "" : "s"} \u00b7 ${formatCurrency(c.totalCents)}`,
      undefined,
      {
        itemCount,
        subtotalCents: c.subtotalCents,
        shippingCents: c.shippingCents,
        totalCents: c.totalCents,
        items: c.items.map((it) => ({
          productId: it.productId,
          productName:
            products.find((p) => p.id === it.productId)?.name ?? null,
          qty: it.qty,
          sizeUS: it.sizeUS,
        })),
      }
    );
  }

  async function logout() {
    const previousSub = session?.sub;
    await fetch("/api/auth/logout", { method: "POST" });
    setSession(null);
    log("session.end", undefined, undefined, { sub: previousSub });
  }

  function toggleRail() {
    if (!railRef.current) return;
    if (railRef.current.isCollapsed()) {
      railRef.current.expand();
    } else {
      railRef.current.collapse();
    }
  }

  return (
    <div className="flex h-screen flex-col">
      <TopBar
        session={session}
        onLogout={logout}
        onToggleSidebar={toggleRail}
        sidebarCollapsed={railCollapsed}
      />
      <div className="relative flex flex-1 overflow-hidden">
        <ResizablePanelGroup direction="horizontal" className="flex-1">
          <ResizablePanel defaultSize="78%" minSize="50%">
            <ChatShell
              onSessionChange={handleSessionChange}
              onLastProductChange={handleLastProduct}
              onCartChange={handleCartChange}
            />
          </ResizablePanel>
          <ResizableHandle withHandle className="hidden lg:flex" />
          <ResizablePanel
            panelRef={railRef}
            defaultSize="22%"
            minSize="15%"
            maxSize="25%"
            collapsible
            collapsedSize="0%"
            onResize={(size) => {
              setRailCollapsed(size.asPercentage <= 0.5);
            }}
            className="hidden lg:block"
          >
            <SideRail />
          </ResizablePanel>
        </ResizablePanelGroup>
      </div>
    </div>
  );
}
