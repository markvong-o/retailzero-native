"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import {
  Fingerprint,
  Mail,
  ShieldCheck,
  KeyRound,
  Trash2,
  Pencil,
  Plus,
  Loader2,
  Check,
  X,
  AlertTriangle,
  Smartphone,
  Bell,
  Link as LinkIcon,
  Unlink,
  ArrowLeft,
  User,
  ChevronDown,
  ChevronRight,
  Info,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { enrollPasskeyForCurrentUser } from "@/lib/agent/client-webauthn";
import { FactorEnrollmentDialog } from "@/components/me/FactorEnrollmentDialog";
import type {
  AuthenticationMethod,
  ConnectedAccount,
  ConnectionDescriptor,
  Factor,
} from "@/lib/auth0/my-account";

type ProfileSummary = {
  sub: string;
  email?: string;
  name?: string;
  picture?: string;
  method: "passkey" | "passwordless";
};

type ApiErrorDetail = { message: string; status?: number; type?: string };

type Initial = {
  methods: AuthenticationMethod[];
  methodsRaw: unknown;
  methodsError?: ApiErrorDetail;
  factors: Factor[];
  factorsRaw: unknown;
  factorsError?: ApiErrorDetail;
  accounts: ConnectedAccount[];
  accountsRaw: unknown;
  accountsError?: ApiErrorDetail;
  connections: ConnectionDescriptor[];
  connectionsRaw: unknown;
  connectionsError?: ApiErrorDetail;
};

type Diagnostics = {
  tokenAudience: string[];
  tokenScopes: string[];
  tokenIssuer?: string;
  tokenExpUnix?: number;
  atExp: number;
};

type Tab = "profile" | "passkeys" | "factors" | "connections";

export function MyProfileClient({
  profile,
  diagnostics,
  initial,
}: {
  profile: ProfileSummary;
  diagnostics: Diagnostics;
  initial: Initial;
}) {
  const [tab, setTab] = useState<Tab>("profile");
  const [methods, setMethods] = useState(initial.methods);
  const [factors, setFactors] = useState(initial.factors);
  const [accounts, setAccounts] = useState(initial.accounts);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [globalSuccess, setGlobalSuccess] = useState<string | null>(null);

  function flashSuccess(msg: string) {
    setGlobalSuccess(msg);
    setGlobalError(null);
    setTimeout(() => setGlobalSuccess(null), 3500);
  }
  function flashError(msg: string) {
    setGlobalError(msg);
    setGlobalSuccess(null);
  }

  // Listen for completion messages from mock account link popups
  useEffect(() => {
    async function handleMessage(event: MessageEvent) {
      if (event.data?.kind === "rz_mock_account_link") {
        const { auth_session, connection, code } = event.data;
        try {
          const r = await fetch("/api/me/connected-accounts/complete", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              auth_session,
              code,
              connection,
            }),
          });
          if (!r.ok) {
            const body = await r.json().catch(() => ({}));
            throw body;
          }
          const { account } = await r.json();
          // Add the new account to the list
          setAccounts([...accounts, account]);
          flashSuccess(`Linked ${connection}.`);
        } catch (e) {
          const msg =
            e && typeof e === "object" && "detail" in e
              ? (e.detail as string)
              : "Could not complete account linking";
          flashError(msg);
        }
      }
    }

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [accounts]);

  return (
    <div className="min-h-screen">
      <header className="border-b border-[color:var(--border)] bg-[color:var(--background)]/80 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:px-8">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-[13px] text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-4" />
            Back to RetailZero
          </Link>
          <Badge variant="brand" className="hidden sm:inline-flex">
            <ShieldCheck className="size-3" />
            Auth0 My Account API
          </Badge>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-8">
        <ProfileHero profile={profile} />

        <TokenDiagnosticsPanel diagnostics={diagnostics} />

        {globalError && (
          <Banner kind="error" onClose={() => setGlobalError(null)}>
            {globalError}
          </Banner>
        )}
        {globalSuccess && (
          <Banner kind="success" onClose={() => setGlobalSuccess(null)}>
            {globalSuccess}
          </Banner>
        )}

        <div className="mt-8 grid gap-6 lg:grid-cols-[220px_1fr]">
          <Sidebar tab={tab} setTab={setTab} />
          <section className="min-w-0">
            {tab === "profile" && <ProfileTab profile={profile} />}
            {tab === "passkeys" && (
              <PasskeysTab
                methods={methods}
                setMethods={setMethods}
                error={initial.methodsError}
                raw={initial.methodsRaw}
                onSuccess={flashSuccess}
                onError={flashError}
              />
            )}
            {tab === "factors" && (
              <FactorsTab
                factors={factors}
                setFactors={setFactors}
                error={initial.factorsError}
                raw={initial.factorsRaw}
                onSuccess={flashSuccess}
                onError={flashError}
              />
            )}
            {tab === "connections" && (
              <ConnectionsTab
                accounts={accounts}
                setAccounts={setAccounts}
                connections={initial.connections}
                accountsError={initial.accountsError}
                connectionsError={initial.connectionsError}
                accountsRaw={initial.accountsRaw}
                connectionsRaw={initial.connectionsRaw}
                onSuccess={flashSuccess}
                onError={flashError}
              />
            )}
          </section>
        </div>
      </main>
    </div>
  );
}

/* ===================== Hero ===================== */

function ProfileHero({ profile }: { profile: ProfileSummary }) {
  return (
    <div className="card-editorial flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:gap-6">
      <Avatar profile={profile} large />
      <div className="min-w-0 flex-1">
        <div className="text-[11px] uppercase tracking-widest text-muted-foreground">
          My Profile
        </div>
        <div className="font-display text-[22px] font-semibold tracking-tight">
          {profile.name ?? profile.email ?? "Verified shopper"}
        </div>
        {profile.email && (
          <div className="text-[13px] text-muted-foreground">{profile.email}</div>
        )}
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Badge variant="brand">
            {profile.method === "passkey" ? (
              <Fingerprint className="size-3" />
            ) : (
              <Mail className="size-3" />
            )}
            Signed in via {profile.method === "passkey" ? "passkey" : "email OTP"}
          </Badge>
          <span className="pill">{profile.sub}</span>
        </div>
      </div>
    </div>
  );
}

function Avatar({ profile, large }: { profile: ProfileSummary; large?: boolean }) {
  const sz = large ? "h-16 w-16 text-[18px]" : "h-10 w-10 text-[12px]";
  if (profile.picture) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={profile.picture}
        alt={profile.name ?? profile.email ?? "Avatar"}
        width={large ? 64 : 40}
        height={large ? 64 : 40}
        className={`${sz} shrink-0 rounded-full object-cover ring-2 ring-[color:var(--brand-tint)]`}
      />
    );
  }
  return (
    <div
      className={`${sz} shrink-0 rounded-full bg-[color:var(--brand-tint)] text-[color:var(--brand-ink)] flex items-center justify-center font-semibold ring-2 ring-[color:var(--brand-tint)]`}
    >
      {initials(profile.name ?? profile.email ?? "U")}
    </div>
  );
}

function initials(s: string) {
  const parts = s.replace(/@.*$/, "").split(/[\s._-]+/).filter(Boolean);
  return (parts[0]?.[0] ?? "").toUpperCase() + (parts[1]?.[0] ?? "").toUpperCase();
}

/* ===================== Sidebar ===================== */

function Sidebar({ tab, setTab }: { tab: Tab; setTab: (t: Tab) => void }) {
  const items: { id: Tab; label: string; icon: React.ReactNode; hint: string }[] = [
    { id: "profile", label: "Profile", icon: <User className="size-3.5" />, hint: "Identity" },
    { id: "passkeys", label: "Passkeys", icon: <Fingerprint className="size-3.5" />, hint: "Sign-in methods" },
    { id: "factors", label: "Factors", icon: <ShieldCheck className="size-3.5" />, hint: "MFA" },
    { id: "connections", label: "Connected accounts", icon: <LinkIcon className="size-3.5" />, hint: "Social & federated" },
  ];
  return (
    <nav className="flex flex-row gap-2 overflow-x-auto lg:flex-col lg:gap-1.5">
      {items.map((it) => {
        const active = it.id === tab;
        return (
          <button
            key={it.id}
            onClick={() => setTab(it.id)}
            className={
              "btn-press flex shrink-0 items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-[13px] transition-colors " +
              (active
                ? "border-transparent bg-[color:var(--brand-tint)] text-[color:var(--brand-ink)]"
                : "border-[color:var(--border)] bg-card hover:bg-[color:var(--accent)]")
            }
          >
            <span
              className={
                "flex h-7 w-7 items-center justify-center rounded-lg " +
                (active
                  ? "bg-white text-[color:var(--brand-ink)]"
                  : "bg-[color:var(--brand-tint)] text-[color:var(--brand-ink)]")
              }
            >
              {it.icon}
            </span>
            <span className="flex flex-col">
              <span className="font-medium leading-tight">{it.label}</span>
              <span className="text-[10.5px] uppercase tracking-wider text-muted-foreground">
                {it.hint}
              </span>
            </span>
          </button>
        );
      })}
    </nav>
  );
}

/* ===================== Profile tab ===================== */

function ProfileTab({ profile }: { profile: ProfileSummary }) {
  return (
    <div className="card-editorial p-6">
      <SectionHeader
        title="Identity"
        subtitle="Read-only view of the OIDC claims we received at sign-in. Update name, email, or picture from your identity provider; changes flow through automatically."
      />
      <dl className="mt-5 grid gap-4 sm:grid-cols-2">
        <Field label="Subject" value={profile.sub} mono />
        <Field label="Email" value={profile.email ?? "—"} />
        <Field label="Display name" value={profile.name ?? "—"} />
        <Field
          label="Sign-in method"
          value={profile.method === "passkey" ? "Passkey (WebAuthn)" : "Email OTP (Passwordless)"}
        />
      </dl>
    </div>
  );
}

function Field({
  label,
  value,
  mono,
}: {
  label: string;
  value: React.ReactNode;
  mono?: boolean;
}) {
  return (
    <div className="rounded-xl border border-[color:var(--border)] bg-[color:var(--secondary)] px-3 py-2.5">
      <dt className="text-[10.5px] uppercase tracking-wider text-muted-foreground">{label}</dt>
      <dd className={"mt-1 text-[13px] " + (mono ? "font-mono" : "")}>{value}</dd>
    </div>
  );
}

/* ===================== Passkeys tab ===================== */

function PasskeysTab({
  methods,
  setMethods,
  error,
  raw,
  onSuccess,
  onError,
}: {
  methods: AuthenticationMethod[];
  setMethods: (next: AuthenticationMethod[]) => void;
  error?: ApiErrorDetail;
  raw: unknown;
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const [enrolling, setEnrolling] = useState(false);

  const passkeys = methods.filter((m) => m.type === "passkey" || m.type === "webauthn-platform" || m.type === "webauthn-roaming");
  const otherMethods = methods.filter((m) => !passkeys.includes(m));

  async function addPasskey() {
    setEnrolling(true);
    try {
      await enrollPasskeyForCurrentUser();
      // Re-fetch the canonical list so server is the source of truth for ids,
      // timestamps, and any tenant-side enrichment that happens at confirm time.
      const refreshed = await fetch("/api/me/authentication-methods").then((r) => r.json());
      if (refreshed?.items) setMethods(refreshed.items);
      onSuccess("New passkey enrolled. You can use it next time you sign in.");
    } catch (e) {
      onError(formatErr(e, "Could not enroll passkey"));
    } finally {
      setEnrolling(false);
    }
  }

  async function remove(id: string) {
    const r = await fetch(`/api/me/authentication-methods/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (!r.ok) {
      const body = await r.json().catch(() => ({}));
      throw body;
    }
    setMethods(methods.filter((m) => m.id !== id));
    onSuccess("Removed.");
  }

  return (
    <div className="space-y-6">
      <div className="card-editorial p-6">
        <div className="flex items-start justify-between gap-4">
          <SectionHeader
            title="Passkeys"
            subtitle="Phishing-resistant credentials bound to this account. Enrolling a passkey on a new device is the fastest way to extend zero-redirect sign-in across surfaces."
          />
          <Button
            variant="brand"
            size="sm"
            onClick={addPasskey}
            disabled={enrolling}
          >
            {enrolling ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
            Add passkey
          </Button>
        </div>

        {error && <ErrorTile error={error} />}

        {!error && passkeys.length === 0 && (
          <EmptyState
            icon={<Fingerprint className="size-4" />}
            title="No passkeys yet"
            body="Enroll one on this device. You can keep your current sign-in method as a backup."
          />
        )}

        {!error && methods.length === 0 && (
          <RawResponseDetails
            label="See what /me/v1/authentication-methods returned"
            raw={raw}
          />
        )}

        <ul className="mt-5 space-y-2.5">
          {passkeys.map((m) => (
            <PasskeyRow
              key={m.id}
              method={m}
              onRemove={() => safeRun(() => remove(m.id), onError)}
            />
          ))}
        </ul>
      </div>

      {otherMethods.length > 0 && (
        <div className="card-editorial p-6">
          <SectionHeader
            title="Other methods"
            subtitle="Email and phone factors registered on the account. These keep sign-in working when a passkey isn't available."
          />
          <ul className="mt-5 space-y-2.5">
            {otherMethods.map((m) => (
              <OtherMethodRow
                key={m.id}
                method={m}
                onRemove={() => safeRun(() => remove(m.id), onError)}
              />
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function PasskeyRow({
  method,
  onRemove,
}: {
  method: AuthenticationMethod;
  onRemove: () => void;
}) {
  const displayName = method.name ?? "Unnamed passkey";

  return (
    <li className="rounded-xl border border-[color:var(--border)] bg-card p-3.5">
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-9 w-9 items-center justify-center rounded-lg bg-[color:var(--brand-tint)] text-[color:var(--brand-ink)]">
          <Fingerprint className="size-4" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <div className="text-[14px] font-medium">{displayName}</div>
            {method.confirmed === false && <Badge variant="outline">Pending</Badge>}
            {method.authenticator_attachment && (
              <Badge variant="outline" className="capitalize">
                {method.authenticator_attachment}
              </Badge>
            )}
          </div>
          <div className="mt-0.5 grid gap-x-4 gap-y-0.5 text-[11.5px] text-muted-foreground sm:grid-cols-2">
            <span>Created · {fmtDate(method.created_at)}</span>
            <span>Last used · {fmtDate(method.last_auth_at) || "—"}</span>
            {method.credential_device_type && (
              <span className="capitalize">
                Device · {method.credential_device_type.replace("-", " ")}
              </span>
            )}
            <span>ID · <span className="font-mono">{shorten(method.id)}</span></span>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <TooltipProvider delayDuration={150}>
            <Tooltip>
              <TooltipTrigger asChild>
                {/* Wrap disabled button in a span so the tooltip still
                    receives pointer events (disabled buttons swallow them). */}
                <span tabIndex={0}>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Renaming not supported for passkeys"
                    disabled
                    className="cursor-not-allowed opacity-50"
                  >
                    <Pencil className="size-4" />
                  </Button>
                </span>
              </TooltipTrigger>
              <TooltipContent side="top">
                Auth0&apos;s My Account API doesn&apos;t support renaming passkeys.
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Remove passkey"
            onClick={onRemove}
          >
            <Trash2 className="size-4 text-[color:var(--destructive)]" />
          </Button>
        </div>
      </div>
    </li>
  );
}

function OtherMethodRow({
  method,
  onRemove,
}: {
  method: AuthenticationMethod;
  onRemove: () => void;
}) {
  const icon =
    method.type === "email" ? (
      <Mail className="size-4" />
    ) : method.type === "phone" ? (
      <Smartphone className="size-4" />
    ) : method.type === "totp" ? (
      <KeyRound className="size-4" />
    ) : method.type === "push-notification" ? (
      <Bell className="size-4" />
    ) : (
      <ShieldCheck className="size-4" />
    );
  const label =
    method.type === "email"
      ? method.email ?? "Email"
      : method.type === "phone"
        ? method.phone_number ?? "Phone"
        : method.name ?? prettyType(method.type);
  return (
    <li className="rounded-xl border border-[color:var(--border)] bg-card p-3.5">
      <div className="flex items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[color:var(--brand-tint)] text-[color:var(--brand-ink)]">
          {icon}
        </div>
        <div className="flex-1">
          <div className="text-[14px] font-medium">{label}</div>
          <div className="text-[11.5px] text-muted-foreground">
            {prettyType(method.type)} · {method.usage ?? "first-factor"}
          </div>
        </div>
        <Button variant="ghost" size="icon" onClick={onRemove} aria-label="Remove method">
          <Trash2 className="size-4 text-[color:var(--destructive)]" />
        </Button>
      </div>
    </li>
  );
}

/* ===================== Factors tab ===================== */

function FactorsTab({
  factors,
  setFactors,
  error,
  raw,
  onSuccess,
  onError,
}: {
  factors: Factor[];
  setFactors?: (next: Factor[]) => void;
  error?: ApiErrorDetail;
  raw: unknown;
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const [dialogOpen, setDialogOpen] = useState(false);

  async function handleFactorEnrolled(method: AuthenticationMethod) {
    try {
      // Fetch canonical list from server
      const refreshed = await fetch("/api/me/authentication-methods").then(r => r.json());

      if (refreshed?.items && setFactors) {
        // Derive factors from methods
        const newFactors = deriveFactorsFromMethods(refreshed.items);
        setFactors(newFactors);
      }

      setDialogOpen(false);
      onSuccess(`${prettyType(method.type)} factor enrolled`);
    } catch (e) {
      onError(formatErr(e, "Could not refresh factors"));
    }
  }

  return (
    <div className="space-y-6">
      <div className="card-editorial p-6">
        <div className="flex items-start justify-between gap-4">
          <SectionHeader
            title="Factors"
            subtitle="Multi-factor capabilities the tenant exposes for this account. Enrollment for additional factors happens through the agent ceremony or your IdP."
          />
          <Button
            variant="brand"
            size="sm"
            onClick={() => setDialogOpen(true)}
          >
            <Plus className="size-4" />
            Add factor
          </Button>
        </div>

        {error && <ErrorTile error={error} />}
        {!error && factors.length === 0 && (
          <>
            <EmptyState
              icon={<ShieldCheck className="size-4" />}
              title="No factors yet"
              body="Once an MFA factor is registered, it will appear here."
            />
            <RawResponseDetails
              label="See what /me/v1/factors returned"
              raw={raw}
            />
          </>
        )}
        <ul className="mt-5 grid gap-2.5 sm:grid-cols-2">
          {factors.map((f) => (
            <li
              key={f.type}
              className="rounded-xl border border-[color:var(--border)] bg-card p-3.5"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[color:var(--brand-tint)] text-[color:var(--brand-ink)]">
                  <FactorIcon type={f.type} />
                </div>
                <div className="flex-1">
                  <div className="text-[13.5px] font-medium">{prettyType(f.type)}</div>
                  <div className="text-[11px] text-muted-foreground">
                    {f.enabled ? "Available on this tenant" : "Not enabled"}
                  </div>
                </div>
                <Badge variant={f.enabled ? "success" : "outline"}>
                  {f.enabled ? "Enabled" : "Off"}
                </Badge>
              </div>
            </li>
          ))}
        </ul>
      </div>

      {dialogOpen && (
        <FactorEnrollmentDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          onComplete={handleFactorEnrolled}
        />
      )}
    </div>
  );
}

function FactorIcon({ type }: { type: string }) {
  if (type.includes("passkey") || type.includes("webauthn")) return <Fingerprint className="size-4" />;
  if (type.includes("email")) return <Mail className="size-4" />;
  if (type.includes("phone") || type.includes("sms")) return <Smartphone className="size-4" />;
  if (type.includes("totp")) return <KeyRound className="size-4" />;
  if (type.includes("push")) return <Bell className="size-4" />;
  return <ShieldCheck className="size-4" />;
}

/* ===================== Connections tab ===================== */

function ConnectionsTab({
  accounts,
  setAccounts,
  connections,
  accountsError,
  connectionsError,
  accountsRaw,
  connectionsRaw,
  onSuccess,
  onError,
}: {
  accounts: ConnectedAccount[];
  setAccounts: (next: ConnectedAccount[]) => void;
  connections: ConnectionDescriptor[];
  accountsError?: ApiErrorDetail;
  connectionsError?: ApiErrorDetail;
  accountsRaw: unknown;
  connectionsRaw: unknown;
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const [linking, setLinking] = useState<string | null>(null);

  const linkedNames = new Set(accounts.map((a) => a.connection));
  const linkable = connections.filter((c) => !linkedNames.has(c.name));

  async function startLink(conn: ConnectionDescriptor) {
    setLinking(conn.name);
    try {
      const r = await fetch("/api/me/connected-accounts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          connection: conn.name,
          scopes: conn.scopes,
          redirect_uri: window.location.origin + "/me",
        }),
      });
      const body = await r.json();
      if (!r.ok) throw body;
      if (body.connect_uri) {
        // The IdP step lives at the upstream connection. Open in a popup so
        // we keep the My Profile page mounted and can finish the request
        // when the popup closes.
        const popup = window.open(body.connect_uri, "rz_link", "width=520,height=640");
        if (!popup) {
          window.location.assign(body.connect_uri);
          return;
        }
        onSuccess(`Linking ${conn.display_name ?? conn.name}. Complete sign-in in the popup window.`);
      }
    } catch (e) {
      onError(formatErr(e, "Could not start linking"));
    } finally {
      setLinking(null);
    }
  }

  async function unlink(account: ConnectedAccount) {
    try {
      const r = await fetch(
        `/api/me/connected-accounts/accounts/${encodeURIComponent(account.id)}`,
        { method: "DELETE" }
      );
      if (!r.ok) {
        const body = await r.json().catch(() => ({}));
        throw body;
      }
      setAccounts(accounts.filter((a) => a.id !== account.id));
      onSuccess(`Unlinked ${prettyConn(account.connection)}.`);
    } catch (e) {
      onError(formatErr(e, "Could not unlink account"));
    }
  }

  return (
    <div className="space-y-6">
      <div className="card-editorial p-6">
        <SectionHeader
          title="Linked accounts"
          subtitle="Third-party identities federated to this RetailZero account. Linking lets the user sign in via additional providers without re-creating an account."
        />
        {accountsError && <ErrorTile error={accountsError} />}
        {!accountsError && accounts.length === 0 && (
          <>
            <EmptyState
              icon={<LinkIcon className="size-4" />}
              title="Nothing linked yet"
              body="Pick a provider below to connect a Google, GitHub, or Apple account."
            />
            <RawResponseDetails
              label="See what /me/v1/connected-accounts/accounts returned"
              raw={accountsRaw}
            />
          </>
        )}
        <ul className="mt-5 space-y-2.5">
          {accounts.map((a) => (
            <li
              key={a.id}
              className="rounded-xl border border-[color:var(--border)] bg-card p-3.5"
            >
              <div className="flex items-start gap-3">
                <ProviderMark connection={a.connection} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <div className="text-[14px] font-medium">{prettyConn(a.connection)}</div>
                    {a.access_type === "offline" && (
                      <Badge variant="brand">Offline access</Badge>
                    )}
                  </div>
                  <div className="mt-0.5 grid gap-x-4 gap-y-0.5 text-[11.5px] text-muted-foreground sm:grid-cols-2">
                    {a.identity_user_id && <span>Subject · {a.identity_user_id}</span>}
                    <span>Linked · {fmtDate(a.created_at)}</span>
                    {a.scopes && a.scopes.length > 0 && (
                      <span className="sm:col-span-2">
                        Scopes · <span className="font-mono">{a.scopes.join(", ")}</span>
                      </span>
                    )}
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => unlink(a)}
                  aria-label={`Unlink ${a.connection}`}
                >
                  <Unlink className="size-4" /> Unlink
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <div className="card-editorial p-6">
        <SectionHeader
          title="Available providers"
          subtitle="Connections enabled on this tenant that aren't linked yet. The browser opens a short popup to complete the upstream consent step."
        />
        {connectionsError && <ErrorTile error={connectionsError} />}
        {!connectionsError && connections.length === 0 && (
          <>
            <EmptyState
              icon={<Info className="size-4" />}
              title="No connections enabled"
              body="The tenant didn't return any available providers."
            />
            <RawResponseDetails
              label="See what /me/v1/connected-accounts/connections returned"
              raw={connectionsRaw}
            />
          </>
        )}
        {!connectionsError && connections.length > 0 && linkable.length === 0 && (
          <EmptyState
            icon={<Check className="size-4" />}
            title="All set"
            body="Every available provider is already linked."
          />
        )}
        <ul className="mt-5 grid gap-2.5 sm:grid-cols-2">
          {linkable.map((c) => (
            <li
              key={c.name}
              className="rounded-xl border border-[color:var(--border)] bg-card p-3.5"
            >
              <div className="flex items-center gap-3">
                <ProviderMark connection={c.name} />
                <div className="flex-1">
                  <div className="text-[13.5px] font-medium">
                    {c.display_name ?? prettyConn(c.name)}
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    {c.strategy}
                  </div>
                </div>
                <Button
                  variant="brand"
                  size="sm"
                  disabled={linking === c.name}
                  onClick={() => startLink(c)}
                >
                  {linking === c.name ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <LinkIcon className="size-4" />
                  )}
                  Link
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/* ===================== Atoms ===================== */

function SectionHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div>
      <div className="font-display text-[18px] font-semibold tracking-tight">
        {title}
      </div>
      {subtitle && (
        <div className="mt-1 text-[12.5px] leading-snug text-muted-foreground">
          {subtitle}
        </div>
      )}
    </div>
  );
}

function EmptyState({
  icon,
  title,
  body,
}: {
  icon: React.ReactNode;
  title: string;
  body: string;
}) {
  return (
    <div className="mt-5 rounded-xl border border-dashed border-[color:var(--border)] bg-white/50 p-5">
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-7 w-7 items-center justify-center rounded-lg bg-[color:var(--brand-tint)] text-[color:var(--brand-ink)]">
          {icon}
        </div>
        <div>
          <div className="text-[13.5px] font-medium">{title}</div>
          <div className="mt-0.5 text-[12px] text-muted-foreground">{body}</div>
        </div>
      </div>
    </div>
  );
}

function ErrorTile({ error }: { error: ApiErrorDetail }) {
  return (
    <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-[12.5px] text-amber-900">
      <AlertTriangle className="mt-0.5 size-4 shrink-0" />
      <div className="flex-1">
        <div>{error.message}</div>
        {(error.status !== undefined || error.type) && (
          <div className="mt-1 font-mono text-[11px] opacity-80">
            {error.status !== undefined ? `HTTP ${error.status}` : ""}
            {error.status !== undefined && error.type ? " · " : ""}
            {error.type ?? ""}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Renders the literal response Auth0 returned. Lets the user see whether the
 * list is empty because the tenant has no records, the parser missed an
 * envelope shape, or the API returned a different payload entirely.
 */
function RawResponseDetails({ label, raw }: { label: string; raw: unknown }) {
  const [open, setOpen] = useState(false);
  const pretty = (() => {
    try {
      return JSON.stringify(raw, null, 2);
    } catch {
      return String(raw);
    }
  })();
  return (
    <div className="mt-4 rounded-xl border border-[color:var(--border)] bg-[color:var(--secondary)] p-3">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-1.5 text-left text-[12px] font-medium text-muted-foreground hover:text-foreground"
      >
        {open ? (
          <ChevronDown className="size-3.5" />
        ) : (
          <ChevronRight className="size-3.5" />
        )}
        {label}
      </button>
      {open && (
        <pre className="mt-2 max-h-64 overflow-auto rounded-md bg-white/70 p-3 text-[11px] leading-relaxed text-foreground">
          {pretty || "(empty body)"}
        </pre>
      )}
    </div>
  );
}

/**
 * Surfaces the access_token's audience/scopes/issuer so a misconfigured tenant
 * (wrong audience, missing read:me:* scopes) is visible without going through
 * jwt.io. Decoded server-side from the persisted token.
 */
function TokenDiagnosticsPanel({ diagnostics }: { diagnostics: Diagnostics }) {
  const [open, setOpen] = useState(false);
  const expectedAudience = "/me/";
  const audienceLooksRight = diagnostics.tokenAudience.some((a) =>
    a.includes(expectedAudience)
  );
  const requiredScopes = [
    "read:me:authentication_methods",
    "read:me:factors",
    "read:me:connected_accounts",
  ];
  const missingScopes = requiredScopes.filter(
    (s) => !diagnostics.tokenScopes.includes(s)
  );
  const expIso = diagnostics.tokenExpUnix
    ? new Date(diagnostics.tokenExpUnix * 1000).toISOString()
    : "unknown";

  return (
    <div className="mt-4 rounded-xl border border-[color:var(--border)] bg-card p-4">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between text-left"
      >
        <div className="flex items-center gap-2">
          <Info className="size-4 text-[color:var(--brand-ink)]" />
          <span className="text-[13px] font-medium">Access token diagnostics</span>
          {!audienceLooksRight && (
            <Badge variant="outline" className="text-amber-700 border-amber-300">
              Audience mismatch
            </Badge>
          )}
          {missingScopes.length > 0 && (
            <Badge variant="outline" className="text-amber-700 border-amber-300">
              Missing scopes
            </Badge>
          )}
          {audienceLooksRight && missingScopes.length === 0 && (
            <Badge variant="success">Looks good</Badge>
          )}
        </div>
        {open ? (
          <ChevronDown className="size-4 text-muted-foreground" />
        ) : (
          <ChevronRight className="size-4 text-muted-foreground" />
        )}
      </button>
      {open && (
        <dl className="mt-3 grid gap-3 sm:grid-cols-2">
          <Field
            label="Audience (aud)"
            mono
            value={
              diagnostics.tokenAudience.length > 0
                ? diagnostics.tokenAudience.join(", ")
                : "(none)"
            }
          />
          <Field
            label="Issuer (iss)"
            mono
            value={diagnostics.tokenIssuer ?? "(none)"}
          />
          <Field
            label="Scopes"
            value={
              diagnostics.tokenScopes.length > 0 ? (
                <div className="flex flex-wrap gap-1">
                  {diagnostics.tokenScopes.map((s) => (
                    <span
                      key={s}
                      className={
                        "rounded-md px-1.5 py-0.5 font-mono text-[10.5px] " +
                        (requiredScopes.includes(s)
                          ? "bg-emerald-100 text-emerald-900"
                          : "bg-[color:var(--brand-tint)] text-[color:var(--brand-ink)]")
                      }
                    >
                      {s}
                    </span>
                  ))}
                </div>
              ) : (
                "(none)"
              )
            }
          />
          <Field label="Expires" mono value={expIso} />
          {missingScopes.length > 0 && (
            <div className="sm:col-span-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[12px] text-amber-900">
              <div className="font-medium">
                Token is missing {missingScopes.length === 1 ? "this scope" : "these scopes"}:
              </div>
              <div className="mt-1 font-mono text-[11px]">
                {missingScopes.join(", ")}
              </div>
              <div className="mt-1 text-[11px]">
                Likely cause: the My Account API is not authorized on the
                application, or the requested scopes were not granted at sign-in.
                Sign out and back in after the tenant configuration is fixed.
              </div>
            </div>
          )}
          {!audienceLooksRight && (
            <div className="sm:col-span-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[12px] text-amber-900">
              <div className="font-medium">Audience doesn't include the My Account API.</div>
              <div className="mt-1 text-[11px]">
                Expected an audience containing <span className="font-mono">{expectedAudience}</span>.
                Without it, /me/v1 calls won't return your records even if the
                token is valid.
              </div>
            </div>
          )}
        </dl>
      )}
    </div>
  );
}

function Banner({
  kind,
  children,
  onClose,
}: {
  kind: "success" | "error";
  children: React.ReactNode;
  onClose: () => void;
}) {
  const cls =
    kind === "success"
      ? "border-emerald-200 bg-emerald-50 text-emerald-900"
      : "border-amber-200 bg-amber-50 text-amber-900";
  return (
    <div className={`mt-4 flex items-start gap-2 rounded-xl border px-3 py-2.5 text-[12.5px] ${cls}`}>
      {kind === "success" ? (
        <Check className="mt-0.5 size-4 shrink-0" />
      ) : (
        <AlertTriangle className="mt-0.5 size-4 shrink-0" />
      )}
      <span className="flex-1">{children}</span>
      <button
        onClick={onClose}
        className="opacity-60 hover:opacity-100"
        aria-label="Dismiss"
      >
        <X className="size-3.5" />
      </button>
    </div>
  );
}

function ProviderMark({ connection }: { connection: string }) {
  const { letter, tint, textColor } = providerStyle(connection);
  return (
    <div
      className="flex h-9 w-9 items-center justify-center rounded-lg text-[14px] font-semibold"
      style={{ background: tint, color: textColor }}
    >
      {letter}
    </div>
  );
}

function providerStyle(connection: string): { letter: string; tint: string; textColor: string } {
  const c = connection.toLowerCase();
  // Default text color is dark for light backgrounds
  const darkText = "#16131F";
  const lightText = "#FFFFFF";

  if (c.includes("google")) return { letter: "G", tint: "#FFF1E6", textColor: darkText };
  if (c.includes("github")) return { letter: "GH", tint: "#EBD3FF", textColor: darkText };
  if (c.includes("apple")) return { letter: "Apl", tint: "#ECEBE4", textColor: darkText };
  if (c.includes("microsoft") || c.includes("azure")) return { letter: "MS", tint: "#E6F0E3", textColor: darkText };
  if (c.includes("facebook")) return { letter: "F", tint: "#EBD3FF", textColor: darkText };
  if (c.includes("strava")) return { letter: "S", tint: "#FC5D00", textColor: lightText };
  return { letter: connection.slice(0, 2).toUpperCase(), tint: "#ECEBE4", textColor: darkText };
}

function prettyConn(name: string) {
  if (name === "google-oauth2") return "Google";
  if (name === "github") return "GitHub";
  if (name === "apple") return "Apple";
  if (name === "azuread") return "Microsoft";
  if (name === "facebook") return "Facebook";
  if (name === "strava") return "Strava";
  return name;
}

function deriveFactorsFromMethods(
  methods: AuthenticationMethod[]
): Factor[] {
  const baseFactors: Factor[] = [
    { type: "passkey", enabled: false },
    { type: "email", enabled: false },
    { type: "totp", enabled: false },
    { type: "push-notification", enabled: false },
  ];

  const enrolledTypes = new Set(
    methods
      .map(m => m.type as string)
      .filter(t => ["email", "totp", "phone"].includes(t))
  );

  return baseFactors.map(f => ({
    ...f,
    enabled: enrolledTypes.has(f.type as string),
  }));
}

function prettyType(t: string) {
  if (t === "passkey" || t === "webauthn-platform") return "Passkey";
  if (t === "webauthn-roaming") return "Security key";
  if (t === "email") return "Email";
  if (t === "phone") return "Phone";
  if (t === "totp") return "Authenticator app";
  if (t === "push-notification") return "Push notification";
  if (t === "recovery-code") return "Recovery code";
  return t;
}

function fmtDate(s?: string) {
  if (!s) return "—";
  try {
    return new Date(s).toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return s;
  }
}

function shorten(id: string) {
  if (id.length <= 18) return id;
  return id.slice(0, 8) + "…" + id.slice(-6);
}

function formatErr(e: unknown, fallback: string): string {
  const raw =
    e instanceof Error
      ? e.message || fallback
      : e && typeof e === "object"
        ? ((e as { detail?: string; error?: string; message?: string }).detail ??
          (e as { detail?: string; error?: string; message?: string }).message ??
          (e as { detail?: string; error?: string; message?: string }).error ??
          fallback)
        : fallback;
  return translateMyAccountError(raw, fallback);
}

/**
 * Translate Auth0 My Account API error strings (RFC 7807 `detail`) into
 * something a demo viewer can act on. Add cases here as we encounter them.
 */
function translateMyAccountError(detail: string, fallback: string): string {
  if (!detail) return fallback;
  if (/does not support update/i.test(detail)) {
    return "Renaming isn't available for this credential type. Auth0's My Account API only accepts PATCH on factors with a mutable display name.";
  }
  if (/invalid.otp/i.test(detail) || /otp.did not match/i.test(detail)) {
    return "The code didn't match. Try again, or request a new one.";
  }
  if (/expired.auth.session/i.test(detail)) {
    return "This enrollment took too long. Try again.";
  }
  if (/factor.already.enrolled/i.test(detail)) {
    return "You already have this factor enrolled. Try a different type.";
  }
  if (/invalid.phone/i.test(detail)) {
    return "Phone number format invalid. Use E.164: +15551234567.";
  }
  if (/invalid.email/i.test(detail)) {
    return "Email address invalid. Check and try again.";
  }
  return detail;
}

async function safeRun<T>(fn: () => Promise<T>, onError: (msg: string) => void) {
  try {
    await fn();
  } catch (e) {
    onError(formatErr(e, "Something went wrong"));
  }
}
