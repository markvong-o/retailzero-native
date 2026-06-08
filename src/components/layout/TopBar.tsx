"use client";
import Link from "next/link";
import {
  Code,
  Fingerprint,
  LogOut,
  PanelRightClose,
  PanelRightOpen,
  Shield,
  UserRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { RoleToggle } from "./RoleToggle";

export function TopBar({
  session,
  onLogout,
  onToggleSidebar,
  sidebarCollapsed,
}: {
  session: {
    email?: string;
    name?: string;
    picture?: string;
    method: "passkey" | "passwordless";
  } | null;
  onLogout: () => void;
  onToggleSidebar?: () => void;
  sidebarCollapsed?: boolean;
}) {
  return (
    <header className="sticky top-0 z-30 border-b border-[color:var(--border)] bg-[color:var(--background)]/80 backdrop-blur">
      <div className="mx-auto flex h-14 items-center justify-between px-4 sm:px-8">
        <div className="flex items-center gap-3">
          <Mark />
          <div>
            <div className="text-[15px] font-semibold tracking-tight leading-none">
              RetailZero
            </div>
            <div className="text-[11px] uppercase tracking-widest text-muted-foreground leading-tight">
              Agentic Commerce
            </div>
          </div>
        </div>
        <div className="flex items-center gap-5">
          <Badge variant="brand" className="hidden sm:inline-flex">
            <Shield className="size-3" /> Auth0 Native Passkeys
          </Badge>
          {session ? (
            <div className="flex items-center gap-4">
              <RoleToggle />
              <Link
                href="/showcase"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-[color:var(--border)] bg-card px-3 py-1.5 text-[12px] font-medium text-foreground hover:bg-[color:var(--accent)] btn-press"
              >
                <Code className="size-3.5" />
                Code tour
              </Link>
              <Link
                href="/me"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-[color:var(--border)] bg-card px-3 py-1.5 text-[12px] font-medium text-foreground hover:bg-[color:var(--accent)] btn-press"
              >
                <UserRound className="size-3.5" />
                My Profile
              </Link>
              <div className="hidden text-right sm:block">
                <div className="text-[12px] font-medium leading-none">
                  {session.name ?? session.email ?? "Verified"}
                </div>
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground leading-tight">
                  {session.method === "passkey" ? "Passkey" : "Email OTP"}
                </div>
              </div>
              <Link href="/me" aria-label="Open my profile">
                {session.picture ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={session.picture}
                    alt={session.name ?? session.email ?? "Avatar"}
                    width={32}
                    height={32}
                    className="h-8 w-8 rounded-full object-cover ring-2 ring-[color:var(--brand-tint)] btn-press"
                  />
                ) : (
                  <Avatar className="h-8 w-8 ring-2 ring-[color:var(--brand-tint)] btn-press">
                    <AvatarFallback className="bg-[color:var(--brand-tint)] text-[color:var(--brand-ink)] text-[11px]">
                      {initials(session.name ?? session.email ?? "U")}
                    </AvatarFallback>
                  </Avatar>
                )}
              </Link>
              <Button variant="ghost" size="icon" onClick={onLogout} aria-label="Sign out">
                <LogOut className="size-4" />
              </Button>
            </div>
          ) : (
            <Badge variant="outline">
              <Fingerprint className="size-3" /> Guest
            </Badge>
          )}
          {onToggleSidebar && (
            <>
              <span
                aria-hidden
                className="hidden h-6 w-px bg-[color:var(--border)] lg:inline-block"
              />
              <Button
                variant="ghost"
                size="icon"
                onClick={onToggleSidebar}
                aria-label={
                  sidebarCollapsed ? "Show side panel" : "Hide side panel"
                }
                aria-pressed={!sidebarCollapsed}
                className="hidden lg:inline-flex"
              >
                {sidebarCollapsed ? (
                  <PanelRightOpen className="size-4" />
                ) : (
                  <PanelRightClose className="size-4" />
                )}
              </Button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

function Mark() {
  return (
    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[color:var(--brand)] text-white shadow-[0_6px_20px_-8px_rgba(153,33,254,0.6)]">
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2">
        <path d="M4 18 L12 4 L20 18" />
        <path d="M8 18 L12 10 L16 18" opacity="0.55" />
      </svg>
    </div>
  );
}

function initials(s: string) {
  const parts = s.replace(/@.*$/, "").split(/[\s._-]+/).filter(Boolean);
  return (parts[0]?.[0] ?? "").toUpperCase() + (parts[1]?.[0] ?? "").toUpperCase();
}
