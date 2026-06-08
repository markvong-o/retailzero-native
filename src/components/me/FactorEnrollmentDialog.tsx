"use client";
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Mail, Smartphone, KeyRound, Loader2, Plus, AlertTriangle, ArrowLeft
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogClose,
} from "@/components/ui/dialog";
import { startFactorEnrollment, confirmFactorEnrollment } from "@/lib/agent/client-factor-enrollment";
import type { AuthenticationMethod } from "@/lib/auth0/my-account";
import { QRCodeDisplay } from "./FactorEnrollmentDialog/QRCode";

type Stage =
  | { kind: "choose" }
  | { kind: "totp_collect" }
  | {
      kind: "totp_ceremony",
      artifact: { id: string; auth_session: string; barcode_uri: string; manual_input_code: string; demo_otp?: string },
    }
  | { kind: "email_collect"; email: string }
  | {
      kind: "email_ceremony",
      artifact: { id: string; auth_session: string; demo_otp?: string },
      email: string,
    }
  | { kind: "phone_collect"; phone_number: string; channel: "sms" | "voice" }
  | {
      kind: "phone_ceremony",
      artifact: { id: string; auth_session: string; demo_otp?: string },
      phone_number: string,
    }
  | { kind: "verifying" }
  | { kind: "done"; method: AuthenticationMethod }
  | { kind: "error"; message: string };

export function FactorEnrollmentDialog({
  open,
  onOpenChange,
  onComplete,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onComplete: (method: AuthenticationMethod) => void;
}) {
  const [stage, setStage] = useState<Stage>({ kind: "choose" });
  const [loading, setLoading] = useState(false);

  function reset() {
    setStage({ kind: "choose" });
    setLoading(false);
  }

  async function handleChooseTotp() {
    setStage({ kind: "totp_collect" });
    setLoading(true);
    try {
      const artifact = await startFactorEnrollment({ type: "totp" });
      setStage({
        kind: "totp_ceremony",
        artifact: {
          id: artifact.id,
          auth_session: artifact.auth_session,
          barcode_uri: artifact.barcode_uri!,
          manual_input_code: artifact.manual_input_code!,
        },
      });
    } catch (e) {
      const detail = (e as any)?.detail || "Failed to start enrollment";
      setStage({ kind: "error", message: detail });
    } finally {
      setLoading(false);
    }
  }

  async function handleTotpVerify(code: string) {
    if (stage.kind !== "totp_ceremony") return;
    setLoading(true);
    try {
      const method = await confirmFactorEnrollment({
        id: stage.artifact.id,
        auth_session: stage.artifact.auth_session,
        otp_code: code,
      });
      setStage({ kind: "done", method: method as AuthenticationMethod });
      onComplete(method as AuthenticationMethod);
    } catch (e) {
      const detail = (e as any)?.detail || "Verification failed";
      setStage({ kind: "error", message: detail });
    } finally {
      setLoading(false);
    }
  }

  async function handleEmailNext(email: string) {
    setLoading(true);
    try {
      const artifact = await startFactorEnrollment({ type: "email", email });
      setStage({ kind: "email_ceremony", artifact, email });
    } catch (e) {
      const detail = (e as any)?.detail || "Failed to start enrollment";
      setStage({ kind: "error", message: detail });
    } finally {
      setLoading(false);
    }
  }

  async function handleEmailVerify(code: string) {
    if (stage.kind !== "email_ceremony") return;
    setLoading(true);
    try {
      const method = await confirmFactorEnrollment({
        id: stage.artifact.id,
        auth_session: stage.artifact.auth_session,
        otp_code: code,
      });
      setStage({ kind: "done", method: method as AuthenticationMethod });
      onComplete(method as AuthenticationMethod);
    } catch (e) {
      const detail = (e as any)?.detail || "Verification failed";
      setStage({ kind: "error", message: detail });
    } finally {
      setLoading(false);
    }
  }

  async function handlePhoneNext(phone_number: string, channel: "sms" | "voice") {
    setLoading(true);
    try {
      const artifact = await startFactorEnrollment({
        type: "phone",
        phone_number,
        channel,
      });
      setStage({ kind: "phone_ceremony", artifact, phone_number });
    } catch (e) {
      const detail = (e as any)?.detail || "Failed to start enrollment";
      setStage({ kind: "error", message: detail });
    } finally {
      setLoading(false);
    }
  }

  async function handlePhoneVerify(code: string) {
    if (stage.kind !== "phone_ceremony") return;
    setLoading(true);
    try {
      const method = await confirmFactorEnrollment({
        id: stage.artifact.id,
        auth_session: stage.artifact.auth_session,
        otp_code: code,
      });
      setStage({ kind: "done", method: method as AuthenticationMethod });
      onComplete(method as AuthenticationMethod);
    } catch (e) {
      const detail = (e as any)?.detail || "Verification failed";
      setStage({ kind: "error", message: detail });
    } finally {
      setLoading(false);
    }
  }

  const title =
    stage.kind === "choose" ? "Add a factor" :
    stage.kind === "totp_ceremony" ? "Set up an authenticator app" :
    stage.kind === "email_collect" ? "Add email recovery" :
    stage.kind === "email_ceremony" ? "Verify your email" :
    stage.kind === "phone_collect" ? "Add phone recovery" :
    stage.kind === "phone_ceremony" ? "Verify your phone" :
    "Add a factor";

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) reset();
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>

        <AnimatePresence mode="wait">
          {stage.kind === "choose" && (
            <motion.div
              key="choose"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-3"
            >
              <p className="text-sm text-muted-foreground">
                Choose which factor to enroll.
              </p>
              <FactorTypePicker
                onSelectTotp={handleChooseTotp}
                onSelectEmail={() => setStage({ kind: "email_collect", email: "" })}
                onSelectPhone={() => setStage({ kind: "phone_collect", phone_number: "", channel: "sms" })}
                disabled={loading}
              />
            </motion.div>
          )}

          {stage.kind === "totp_ceremony" && (
            <motion.div
              key="totp"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-4"
            >
              <p className="text-sm text-muted-foreground">
                Scan the QR code below with your app:
              </p>
              <QRCodeDisplay value={stage.artifact.barcode_uri} />
              <div className="rounded-lg border border-[color:var(--border)] bg-[color:var(--secondary)] p-3">
                <div className="text-xs uppercase tracking-wider text-muted-foreground mb-1">
                  Manual code
                </div>
                <div className="font-mono text-sm tracking-wide select-all">
                  {stage.artifact.manual_input_code}
                </div>
              </div>
              <OTPInput
                onSubmit={handleTotpVerify}
                disabled={loading}
                loading={loading}
              />
            </motion.div>
          )}

          {stage.kind === "email_collect" && (
            <motion.div
              key="email-collect"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-4"
            >
              <p className="text-sm text-muted-foreground">
                We'll send a code to verify your email.
              </p>
              <EmailCollectStage
                email={stage.email}
                onNext={handleEmailNext}
                onBack={() => setStage({ kind: "choose" })}
                disabled={loading}
                loading={loading}
              />
            </motion.div>
          )}

          {stage.kind === "email_ceremony" && (
            <motion.div
              key="email-ceremony"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-4"
            >
              <p className="text-sm text-muted-foreground">
                We sent a code to {stage.email}.
              </p>
              {stage.artifact.demo_otp && (
                <div className="rounded-lg border-2 border-dashed border-[color:var(--brand-tint)] bg-[color:var(--brand-tint)]/5 p-3">
                  <div className="text-sm font-medium text-[color:var(--brand-ink)]">
                    Your code · {stage.artifact.demo_otp}
                  </div>
                </div>
              )}
              <OTPInput
                onSubmit={handleEmailVerify}
                disabled={loading}
                loading={loading}
              />
            </motion.div>
          )}

          {stage.kind === "phone_collect" && (
            <motion.div
              key="phone-collect"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-4"
            >
              <p className="text-sm text-muted-foreground">
                We'll send a code via your preferred method.
              </p>
              <PhoneCollectStage
                phone_number={stage.phone_number}
                channel={stage.channel}
                onNext={handlePhoneNext}
                onBack={() => setStage({ kind: "choose" })}
                disabled={loading}
                loading={loading}
              />
            </motion.div>
          )}

          {stage.kind === "phone_ceremony" && (
            <motion.div
              key="phone-ceremony"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-4"
            >
              <p className="text-sm text-muted-foreground">
                We sent a code to {stage.phone_number}.
              </p>
              {stage.artifact.demo_otp && (
                <div className="rounded-lg border-2 border-dashed border-[color:var(--brand-tint)] bg-[color:var(--brand-tint)]/5 p-3">
                  <div className="text-sm font-medium text-[color:var(--brand-ink)]">
                    Your code · {stage.artifact.demo_otp}
                  </div>
                </div>
              )}
              <OTPInput
                onSubmit={handlePhoneVerify}
                disabled={loading}
                loading={loading}
              />
            </motion.div>
          )}

          {stage.kind === "error" && (
            <motion.div
              key="error"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-4"
            >
              <div className="rounded-lg border border-[color:var(--destructive)] bg-[color:var(--destructive)]/5 p-3 flex gap-3">
                <AlertTriangle className="h-5 w-5 text-[color:var(--destructive)] shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-medium text-[color:var(--destructive)]">
                    Enrollment failed
                  </div>
                  <div className="text-sm text-muted-foreground mt-1">
                    {stage.message}
                  </div>
                </div>
              </div>
              <Button
                variant="outline"
                className="w-full"
                onClick={() => setStage({ kind: "choose" })}
              >
                Back
              </Button>
            </motion.div>
          )}
        </AnimatePresence>
      </DialogContent>
    </Dialog>
  );
}

/* ===================== Sub-components ===================== */

function FactorTypePicker({
  onSelectTotp,
  onSelectEmail,
  onSelectPhone,
  disabled,
}: {
  onSelectTotp: () => void;
  onSelectEmail: () => void;
  onSelectPhone: () => void;
  disabled: boolean;
}) {
  const options = [
    {
      icon: <KeyRound className="h-5 w-5" />,
      label: "Authenticator app",
      description: "Recommended for high security",
      hint: "Scan a QR code into your app",
      onClick: onSelectTotp,
    },
    {
      icon: <Mail className="h-5 w-5" />,
      label: "Email",
      description: "Code sent to your inbox",
      hint: "Backup method for account recovery",
      onClick: onSelectEmail,
    },
    {
      icon: <Smartphone className="h-5 w-5" />,
      label: "Phone",
      description: "Code sent via SMS or voice call",
      hint: "Out-of-band recovery option",
      onClick: onSelectPhone,
    },
  ];

  return (
    <div className="space-y-2">
      {options.map((opt) => (
        <button
          key={opt.label}
          onClick={opt.onClick}
          disabled={disabled}
          className="w-full rounded-lg border border-[color:var(--border)] bg-card p-4 text-left transition-colors hover:bg-[color:var(--accent)] disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[color:var(--brand-tint)] text-[color:var(--brand-ink)] shrink-0">
              {opt.icon}
            </div>
            <div className="flex-1 min-w-0">
              <div className="font-medium text-sm">{opt.label}</div>
              <div className="text-xs text-muted-foreground mt-0.5">
                {opt.description}
              </div>
              <div className="text-xs text-muted-foreground mt-1">
                {opt.hint}
              </div>
            </div>
          </div>
        </button>
      ))}
    </div>
  );
}

function EmailCollectStage({
  email,
  onNext,
  onBack,
  disabled,
  loading,
}: {
  email: string;
  onNext: (email: string) => void;
  onBack: () => void;
  disabled: boolean;
  loading: boolean;
}) {
  const [value, setValue] = useState(email);
  const isValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

  return (
    <div className="space-y-4">
      <div>
        <label className="text-xs uppercase tracking-wider text-muted-foreground block mb-2">
          Email address
        </label>
        <Input
          type="email"
          placeholder="you@example.com"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          disabled={disabled}
        />
      </div>
      <div className="flex gap-2">
        <Button
          variant="outline"
          onClick={onBack}
          disabled={disabled}
          className="flex-1"
        >
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back
        </Button>
        <Button
          onClick={() => onNext(value)}
          disabled={!isValid || disabled}
          className="flex-1"
        >
          {loading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : "Next"}
        </Button>
      </div>
    </div>
  );
}

function PhoneCollectStage({
  phone_number,
  channel,
  onNext,
  onBack,
  disabled,
  loading,
}: {
  phone_number: string;
  channel: "sms" | "voice";
  onNext: (phone: string, channel: "sms" | "voice") => void;
  onBack: () => void;
  disabled: boolean;
  loading: boolean;
}) {
  const [phone, setPhone] = useState(phone_number);
  const isValid = /^\+\d{1,15}$/.test(phone);

  return (
    <div className="space-y-4">
      <div>
        <label className="text-xs uppercase tracking-wider text-muted-foreground block mb-2">
          Phone number
        </label>
        <Input
          type="tel"
          placeholder="+15551234567"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          disabled={disabled}
        />
        <div className="text-xs text-muted-foreground mt-1.5">
          Use international format: +[country][number]
        </div>
      </div>
      <div>
        <label className="text-xs uppercase tracking-wider text-muted-foreground block mb-2">
          Send code via
        </label>
        <div className="flex gap-2">
          {(["sms", "voice"] as const).map((ch) => (
            <button
              key={ch}
              onClick={() => {}}
              className={
                "flex-1 rounded-lg border px-3 py-2 text-sm font-medium transition-colors " +
                (channel === ch
                  ? "border-transparent bg-[color:var(--brand-tint)] text-[color:var(--brand-ink)]"
                  : "border-[color:var(--border)] bg-card hover:bg-[color:var(--accent)]")
              }
            >
              {ch === "sms" ? "SMS" : "Voice call"}
            </button>
          ))}
        </div>
      </div>
      <div className="flex gap-2">
        <Button
          variant="outline"
          onClick={onBack}
          disabled={disabled}
          className="flex-1"
        >
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back
        </Button>
        <Button
          onClick={() => onNext(phone, channel)}
          disabled={!isValid || disabled}
          className="flex-1"
        >
          {loading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : "Next"}
        </Button>
      </div>
    </div>
  );
}

function OTPInput({
  onSubmit,
  disabled,
  loading,
}: {
  onSubmit: (code: string) => void;
  disabled: boolean;
  loading: boolean;
}) {
  const [code, setCode] = useState("");
  const isValid = /^\d{6}$/.test(code);

  return (
    <div className="space-y-4">
      <div>
        <label className="text-xs uppercase tracking-wider text-muted-foreground block mb-2">
          Enter the 6-digit code
        </label>
        <Input
          type="text"
          inputMode="numeric"
          placeholder="000000"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          maxLength={6}
          disabled={disabled}
          className="font-mono tracking-[0.4em] text-center"
        />
      </div>
      <Button
        onClick={() => onSubmit(code)}
        disabled={!isValid || disabled}
        className="w-full"
      >
        {loading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : "Verify"}
      </Button>
    </div>
  );
}
