"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  Bell,
  CheckCircle,
  Clock,
  Lock,
  Loader2,
  ShieldCheck,
  Signal,
  Wifi,
  XCircle,
} from "lucide-react";
import type { CIBAMock } from "@/lib/types";

type Props = CIBAMock & {
  onApproved?: (orderId: string) => void;
  onDenied?: () => void;
};

/**
 * Phone-based approval ceremony. The chat-side renders a compact "awaiting
 * approval" card identical to the real CIBA pending state. The iPhone
 * mockup is portaled into a dimmed full-screen modal so the approval
 * happens out-of-band, mirroring the real Guardian experience where the
 * user looks down at their phone instead of at the chat.
 */
export function CIBAMockCard({
  orderId,
  bindingMessage,
  totalCents,
  status,
  approvedAt,
  onApproved,
  onDenied,
}: Props) {
  const [localStatus, setLocalStatus] = useState<
    "delivering" | "pending" | "approved" | "denied" | "superseded"
  >(status === "pending" ? "delivering" : status);
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  // Brief "delivering" state mirrors the real-world latency between the
  // /bc-authorize call returning and the device displaying the push.
  useEffect(() => {
    if (localStatus !== "delivering") return;
    const t = setTimeout(() => setLocalStatus("pending"), 900);
    return () => clearTimeout(t);
  }, [localStatus]);

  // Mirror parent-driven supersede.
  useEffect(() => {
    if (status === "superseded" && localStatus !== "superseded") {
      setLocalStatus("superseded");
    }
  }, [status, localStatus]);

  const closeModal = () => {
    // Modal stays mounted while pending; only hides once the user has
    // acted on the push or the parent supersedes the request.
  };
  // Suppress unused-binding lint without changing behavior.
  void closeModal;

  if (localStatus === "approved") {
    return (
      <motion.div
        layout
        className="inline-flex items-center gap-2 rounded-full bg-emerald-500/10 px-3 py-1.5 text-sm font-medium text-emerald-700"
      >
        <CheckCircle className="h-4 w-4" />
        <span>
          Approved at{" "}
          {approvedAt
            ? new Date(approvedAt).toLocaleTimeString("en-US", {
                hour: "2-digit",
                minute: "2-digit",
              })
            : "now"}
        </span>
      </motion.div>
    );
  }

  if (localStatus === "denied") {
    return (
      <motion.div
        layout
        className="inline-flex items-center gap-2 rounded-full bg-red-500/10 px-3 py-1.5 text-sm font-medium text-red-700"
      >
        <XCircle className="h-4 w-4" />
        <span>You denied this request</span>
      </motion.div>
    );
  }

  if (localStatus === "superseded") {
    return (
      <motion.div
        layout
        className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1.5 text-sm text-slate-600"
      >
        <Clock className="h-4 w-4" />
        <span>Request superseded</span>
      </motion.div>
    );
  }

  // Pending or delivering: chat-side card stays compact, modal handles the
  // primary interaction.
  const dollars = (totalCents / 100).toFixed(2);
  const time = new Date().toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  return (
    <>
      <motion.div
        layout
        className="max-w-md space-y-3 rounded-lg border border-[color:var(--border)] bg-white p-4"
      >
        <div className="space-y-2">
          <p className="text-sm font-medium text-foreground">
            Confirm this purchase
          </p>
          <p className="text-sm text-muted-foreground">{bindingMessage}</p>
        </div>
        <div className="flex items-center justify-center gap-2 rounded-lg bg-slate-50 px-3 py-3">
          <Loader2 className="h-4 w-4 animate-spin text-slate-500" />
          <span className="text-sm text-slate-600">
            Check your phone for a Guardian notification...
          </span>
        </div>
        <p className="text-xs text-muted-foreground">
          You will see this collapse once approved.
        </p>
      </motion.div>

      {mounted &&
        (localStatus === "delivering" || localStatus === "pending") &&
        createPortal(
          <AnimatePresence>
            <motion.div
              key="ciba-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/55 backdrop-blur-sm"
            >
              <motion.div
                key="ciba-phone"
                initial={{ opacity: 0, y: 24, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 12, scale: 0.96 }}
                transition={{ duration: 0.32, ease: [0.2, 0.8, 0.2, 1] }}
              >
                <Phone>
                  <StatusBar time={time} />
                  <div className="flex flex-1 flex-col justify-end px-5 pb-7">
                    <AnimatePresence mode="wait">
                      {localStatus === "delivering" ? (
                        <motion.div
                          key="delivering"
                          initial={{ opacity: 0, y: 12 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -12 }}
                          transition={{ duration: 0.25 }}
                          className="flex items-center justify-center gap-2 rounded-2xl bg-white/15 px-4 py-2.5 text-[12px] text-white/85 backdrop-blur"
                        >
                          <Bell className="h-3.5 w-3.5 animate-pulse" />
                          Incoming notification
                        </motion.div>
                      ) : (
                        <motion.div
                          key="notification"
                          initial={{ opacity: 0, y: 16, scale: 0.96 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: -8 }}
                          transition={{
                            duration: 0.32,
                            ease: [0.2, 0.8, 0.2, 1],
                          }}
                          className="space-y-3 rounded-2xl bg-white/95 p-4 shadow-lg backdrop-blur"
                        >
                          <div className="flex items-center gap-2.5">
                            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#9921FE]">
                              <ShieldCheck className="h-5 w-5 text-white" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between">
                                <span className="text-[12px] font-semibold uppercase tracking-wider text-[color:var(--brand-ink)]">
                                  Auth0 Guardian
                                </span>
                                <span className="text-[11px] text-slate-500">
                                  now
                                </span>
                              </div>
                              <p className="truncate text-[12px] text-slate-600">
                                RetailZero
                              </p>
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            <p className="text-[14px] font-semibold text-[color:var(--brand-ink)]">
                              Approve purchase
                            </p>
                            <p className="text-[12.5px] leading-snug text-slate-700">
                              {bindingMessage}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              Total: ${dollars} USD
                            </p>
                          </div>

                          <div className="flex gap-2 pt-1">
                            <button
                              onClick={() => {
                                setLocalStatus("denied");
                                onDenied?.();
                              }}
                              className="flex-1 rounded-lg bg-slate-100 px-4 py-2 text-[13px] font-semibold text-slate-700 transition hover:bg-slate-200"
                            >
                              Deny
                            </button>
                            <button
                              onClick={() => {
                                setLocalStatus("approved");
                                onApproved?.(orderId);
                              }}
                              className="flex-1 rounded-lg bg-[#9921FE] px-4 py-2 text-[13px] font-semibold text-white shadow transition hover:bg-[#8016e0]"
                            >
                              Approve
                            </button>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </Phone>
              </motion.div>
            </motion.div>
          </AnimatePresence>,
          document.body
        )}
    </>
  );
}

function Phone({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="relative h-[620px] w-[310px] rounded-[56px] border-[12px] border-slate-900 bg-gradient-to-br from-[#20003A] via-[#3a0e6b] to-[#9921FE]"
      style={{ boxShadow: "0 40px 90px -20px rgba(0,0,0,0.6)" }}
    >
      <div className="absolute left-1/2 top-2 z-10 h-6 w-32 -translate-x-1/2 rounded-full bg-slate-900" />
      <div className="flex h-full flex-col overflow-hidden rounded-[44px]">
        {children}
      </div>
    </div>
  );
}

function StatusBar({ time }: { time: string }) {
  return (
    <div className="relative flex items-center justify-between px-6 pt-4 pb-2 text-white">
      <span className="text-[13px] font-semibold tracking-tight">{time}</span>
      <div className="flex items-center gap-1.5">
        <Signal className="h-3.5 w-3.5" />
        <Wifi className="h-3.5 w-3.5" />
        <span className="text-[11px]">100%</span>
      </div>
      <div className="pointer-events-none absolute left-1/2 top-[170px] flex -translate-x-1/2 flex-col items-center gap-1.5 text-white/85">
        <Lock className="h-6 w-6" />
        <span className="text-[11px] uppercase tracking-widest">Locked</span>
      </div>
    </div>
  );
}
