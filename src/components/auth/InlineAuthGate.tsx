"use client";
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Fingerprint,
  Mail,
  Loader2,
  ShieldCheck,
  KeyRound,
  ArrowRight,
  CheckCircle2,
  CircleSlash,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { runPasskeyCeremony } from "@/lib/agent/client-webauthn";
import type { AuthMethod } from "@/lib/types";

type Props = {
  reason: string;
  allow: AuthMethod[];
  /**
   * Lifecycle of this card. The chat shell flips this to "resolved" when the
   * ceremony completes, and "superseded" if the user keeps chatting first.
   * Anything other than "pending" renders a read-only pill instead of the form.
   */
  status?: "pending" | "resolved" | "superseded";
  /**
   * Populated when status === "resolved". Lets the collapsed pill name the
   * method (passkey / email OTP) and the verified email.
   */
  resolution?: { method: AuthMethod; email?: string };
  onComplete: (user: {
    sub: string;
    email?: string;
    name?: string;
    picture?: string;
    method: AuthMethod;
    /**
     * Order IDs the verify route reassigned from the buyer's pre-auth guest
     * principal. Populated when the user is signing in to claim a guest order.
     */
    claimedOrderIds?: string[];
  }) => void;
};

type Stage =
  | { kind: "choose" }
  | { kind: "passkey"; step: "collect_email" | "ceremony" }
  | { kind: "passwordless"; step: "collect_email" | "enter_otp"; email?: string };

export function InlineAuthGate({
  reason,
  allow,
  status = "pending",
  resolution,
  onComplete,
}: Props) {
  // Terminal states never render the form. They lock the card so a stale
  // message in scrollback can't re-fire a ceremony.
  if (status === "resolved") {
    return <ResolvedPill resolution={resolution} />;
  }
  if (status === "superseded") {
    return <SupersededPill />;
  }

  return <PendingForm reason={reason} allow={allow} onComplete={onComplete} />;
}

function PendingForm({
  reason,
  allow,
  onComplete,
}: {
  reason: string;
  allow: AuthMethod[];
  onComplete: Props["onComplete"];
}) {
  const [stage, setStage] = useState<Stage>({ kind: "choose" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [demoOtp, setDemoOtp] = useState<string | null>(null);

  async function doPasskey(mode: "login" | "register") {
    setLoading(true);
    setError(null);
    try {
      const res = await runPasskeyCeremony({
        mode,
        email: email || undefined,
      });
      onComplete({ ...res.user, claimedOrderIds: res.claimedOrderIds });
    } catch (e) {
      setError(friendlyError(e, { surface: "passkey", mode }));
    } finally {
      setLoading(false);
    }
  }

  async function doPasswordlessStart(emailIn: string) {
    setLoading(true);
    setError(null);
    try {
      const r = await fetch("/api/auth/passwordless/start", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ channel: "email", to: emailIn }),
      });
      const json = await r.json();
      if (!r.ok) throw json;
      setDemoOtp(json?.data?.demo_otp ?? null);
      setStage({ kind: "passwordless", step: "enter_otp", email: emailIn });
    } catch (e) {
      setError(friendlyError(e, { surface: "passwordless-start" }));
    } finally {
      setLoading(false);
    }
  }

  async function doPasswordlessVerify(emailIn: string, code: string) {
    setLoading(true);
    setError(null);
    try {
      const r = await fetch("/api/auth/passwordless/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ channel: "email", to: emailIn, otp: code }),
      });
      const json = await r.json();
      if (!r.ok) throw json;
      onComplete({ ...json.user, claimedOrderIds: json.claimedOrderIds });
    } catch (e) {
      setError(friendlyError(e, { surface: "passwordless-verify" }));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-gate p-5">
      <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-[color:var(--brand-ink)]/70">
        <ShieldCheck className="size-3.5" />
        Verify it's you
      </div>
      <div className="mt-1 text-[15px] leading-snug text-[color:var(--brand-ink)] font-medium">
        {reason}.
      </div>
      <div className="mt-1 text-[12px] text-muted-foreground">
        Your credentials never leave this conversation. No redirects.
      </div>

      <AnimatePresence mode="wait">
        {stage.kind === "choose" && (
          <motion.div
            key="choose"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="mt-4 grid gap-2 sm:grid-cols-2"
          >
            {allow.includes("passkey") && (
              <MethodButton
                icon={<Fingerprint className="size-4" />}
                title="Use a passkey"
                hint="Face ID or Touch ID, fastest option"
                badge="Phishing-resistant"
                onClick={() =>
                  setStage({ kind: "passkey", step: "collect_email" })
                }
              />
            )}
            {allow.includes("passwordless") && (
              <MethodButton
                icon={<Mail className="size-4" />}
                title="Email me a code"
                hint="One-time code to your inbox"
                onClick={() =>
                  setStage({ kind: "passwordless", step: "collect_email" })
                }
              />
            )}
          </motion.div>
        )}

        {stage.kind === "passkey" && (
          <motion.div
            key="passkey"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="mt-4 space-y-3"
          >
            <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
              <KeyRound className="size-3.5" />
              POST <span className="mono-xs">/passkey/challenge</span> → <span className="mono-xs">navigator.credentials.get()</span> → <span className="mono-xs">/oauth/token</span>
            </div>
            <div>
              <label className="text-[11px] uppercase tracking-wider text-muted-foreground">
                Email (so the agent can label your order)
              </label>
              <Input
                value={email}
                type="email"
                autoFocus
                placeholder="you@runnerworld.com"
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="brand"
                disabled={loading || !email}
                onClick={() => doPasskey("login")}
              >
                {loading ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Fingerprint className="size-4" />
                )}
                Sign in with passkey
              </Button>
              <Button
                variant="outline"
                disabled={loading || !email}
                onClick={() => doPasskey("register")}
                title="New customer? Create your account and a passkey in one step."
              >
                <KeyRound className="size-4" />
                Create a passkey
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setStage({ kind: "choose" })}
              >
                Back
              </Button>
            </div>
            <div className="text-[11px] text-muted-foreground">
              First time here? Pick <span className="font-medium">Create a passkey</span>{" "}
              to register a new account. Returning customer? Use{" "}
              <span className="font-medium">Sign in</span>.
            </div>
          </motion.div>
        )}

        {stage.kind === "passwordless" && (
          <motion.div
            key="pwl"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="mt-4 space-y-3"
          >
            {stage.step === "collect_email" ? (
              <>
                <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                  <Mail className="size-3.5" />
                  POST <span className="mono-xs">/passwordless/start</span>
                </div>
                <div>
                  <label className="text-[11px] uppercase tracking-wider text-muted-foreground">
                    Email
                  </label>
                  <Input
                    value={email}
                    type="email"
                    autoFocus
                    placeholder="you@runnerworld.com"
                    onChange={(e) => setEmail(e.target.value)}
                    className="mt-1"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="brand"
                    disabled={loading || !email}
                    onClick={() => doPasswordlessStart(email)}
                  >
                    {loading ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <ArrowRight className="size-4" />
                    )}
                    Send me a code
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setStage({ kind: "choose" })}
                  >
                    Back
                  </Button>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                  <KeyRound className="size-3.5" />
                  POST <span className="mono-xs">/oauth/token · grant_type=passwordless/otp</span>
                </div>
                <div className="text-[12px] text-muted-foreground">
                  Sent a six-digit code to <span className="text-foreground font-medium">{stage.email}</span>.
                </div>
                {demoOtp && (
                  <div className="rounded-md border border-dashed border-[color:var(--brand)] bg-white/60 px-3 py-2 text-[11px]">
                    <span className="text-muted-foreground">Your code · </span>
                    <span className="font-mono font-semibold text-[color:var(--brand-ink)]">
                      {demoOtp}
                    </span>
                  </div>
                )}
                <div>
                  <label className="text-[11px] uppercase tracking-wider text-muted-foreground">
                    One-time code
                  </label>
                  <Input
                    value={otp}
                    inputMode="numeric"
                    maxLength={6}
                    autoFocus
                    placeholder="000000"
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                    className="mt-1 font-mono tracking-[0.4em]"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="brand"
                    disabled={loading || otp.length < 4}
                    onClick={() =>
                      doPasswordlessVerify(stage.email ?? "", otp)
                    }
                  >
                    {loading ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <ShieldCheck className="size-4" />
                    )}
                    Verify code
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      setStage({
                        kind: "passwordless",
                        step: "collect_email",
                        email: stage.email,
                      })
                    }
                  >
                    Resend
                  </Button>
                </div>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {error && (
        <div className="mt-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[12px] text-amber-900">
          {error}
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[color:var(--border)] pt-3">
        <Badge variant="brand">Auth0 Native</Badge>
        <span className="text-[11px] text-muted-foreground">
          OAuth 2.1 · WebAuthn · Passwordless OTP · no redirect required
        </span>
      </div>
    </div>
  );
}

function ResolvedPill({ resolution }: { resolution?: Props["resolution"] }) {
  const methodLabel =
    resolution?.method === "passwordless" ? "email OTP" : "passkey";
  return (
    <div className="auth-gate p-4">
      <div className="flex items-center gap-2">
        <CheckCircle2 className="size-4 text-emerald-600" />
        <span className="text-[13px] font-medium text-[color:var(--brand-ink)]">
          Verified · {methodLabel}
          {resolution?.email ? ` · ${resolution.email}` : ""}
        </span>
      </div>
      <div className="mt-1 text-[11px] text-muted-foreground">
        Session minted via Auth0's Native API. No redirect.
      </div>
    </div>
  );
}

function SupersededPill() {
  return (
    <div className="auth-gate p-4 opacity-60">
      <div className="flex items-center gap-2">
        <CircleSlash className="size-4 text-muted-foreground" />
        <span className="text-[13px] text-muted-foreground line-through decoration-1">
          Sign-in skipped
        </span>
      </div>
      <div className="mt-1 text-[11px] text-muted-foreground no-underline">
        You continued the conversation before completing this verification.
      </div>
    </div>
  );
}

/**
 * Maps platform / Auth0 error shapes to one-line conversational copy. The
 * underlying technical reason still goes to the console via the upstream
 * fetch and route handlers; this surface is for the user, not the developer.
 */
function friendlyError(
  e: unknown,
  ctx: { surface: "passkey"; mode: "login" | "register" } | { surface: "passwordless-start" } | { surface: "passwordless-verify" }
): string {
  // WebAuthn cancellation surfaces as DOMException name === "NotAllowedError".
  if (e instanceof DOMException && e.name === "NotAllowedError") {
    return "Passkey prompt was canceled. Try again when you're ready.";
  }

  const obj =
    e && typeof e === "object" ? (e as Record<string, unknown>) : {};
  const code = String(obj.error ?? "").toLowerCase();
  const description = String(obj.error_description ?? "").toLowerCase();

  if (ctx.surface === "passkey") {
    if (code === "invalid_grant" || description.includes("invalid passkey")) {
      return ctx.mode === "register"
        ? "We couldn't finish creating that passkey. Try again, or use email instead."
        : "That passkey didn't match. Try again, or use email instead.";
    }
    if (code === "invalid_request" || description.includes("user signup failed")) {
      return ctx.mode === "register"
        ? "We couldn't create an account with that email. It may already exist — try Sign in."
        : "That sign-in didn't go through. Try again, or create a passkey if you're new.";
    }
  }

  if (ctx.surface === "passwordless-start") {
    return "We couldn't send the code. Check the email and try again.";
  }
  if (ctx.surface === "passwordless-verify") {
    if (code === "invalid_grant" || description.includes("wrong")) {
      return "That code didn't match. Try again, or tap Resend for a new one.";
    }
    return "We couldn't verify that code. Try again, or tap Resend.";
  }

  return "Something went wrong. Try again.";
}

function MethodButton({
  icon,
  title,
  hint,
  badge,
  onClick,
}: {
  icon: React.ReactNode;
  title: string;
  hint: string;
  badge?: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="card-editorial btn-press group flex w-full items-start gap-3 p-4 text-left hover:bg-[color:var(--accent)]"
    >
      <div className="mt-0.5 flex h-8 w-8 items-center justify-center rounded-lg bg-[color:var(--brand-tint)] text-[color:var(--brand-ink)]">
        {icon}
      </div>
      <div className="flex-1">
        <div className="flex items-center gap-2">
          <span className="text-[14px] font-medium">{title}</span>
          {badge && <Badge variant="brand">{badge}</Badge>}
        </div>
        <div className="text-[12px] text-muted-foreground">{hint}</div>
      </div>
      <ArrowRight className="size-4 self-center text-muted-foreground transition-transform group-hover:translate-x-0.5" />
    </button>
  );
}
