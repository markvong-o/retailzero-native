"use client";
import { useEffect, useState } from "react";
import { TopBar } from "@/components/layout/TopBar";
import { SideRail } from "@/components/layout/SideRail";
import { ChatShell } from "@/components/agent/ChatShell";
import type { Cart, Product } from "@/lib/types";

type SessionLite = {
  sub: string;
  email?: string;
  name?: string;
  method: "passkey" | "passwordless";
};

export default function Home() {
  const [session, setSession] = useState<SessionLite | null>(null);
  const [lastProduct, setLastProduct] = useState<Product | null>(null);
  const [cart, setCart] = useState<Cart | null>(null);
  const [cartProducts, setCartProducts] = useState<Product[]>([]);

  // Hydrate session on mount
  useEffect(() => {
    fetch("/api/auth/session")
      .then((r) => r.json())
      .then((j) => {
        if (j.authenticated) setSession(j.user);
      });
  }, []);

  // Hydrate cart on mount and whenever session changes. Guests get a cart too
  // (keyed to a server-issued guest cookie), so the canvas reflects state
  // across refreshes before and after sign-in.
  useEffect(() => {
    fetch("/api/commerce/cart")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!j) return;
        setCart(j.cart);
        setCartProducts(j.products ?? []);
      })
      .catch(() => {});
  }, [session]);

  function handleCartUpdate(c: Cart | null, products: Product[]) {
    setCart(c);
    setCartProducts(products);
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setSession(null);
    setCart(null);
    setCartProducts([]);
    setLastProduct(null);
  }

  return (
    <div className="flex h-screen flex-col">
      <TopBar session={session} onLogout={logout} />
      <div className="flex flex-1 overflow-hidden">
        <main className="flex-1 overflow-hidden">
          <ChatShell
            onSessionChange={setSession}
            onLastProductChange={setLastProduct}
            onCartChange={handleCartUpdate}
          />
        </main>
        <SideRail
          session={session}
          lastProduct={lastProduct}
          cart={cart}
          cartProducts={cartProducts}
        />
      </div>
    </div>
  );
}
