"use client";
import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { CheckCircle, Clock, Loader2, XCircle } from "lucide-react";
import type { StravaMockConnect } from "@/lib/types";

type Props = StravaMockConnect & {
  onAuthorized?: () => void;
  onDenied?: () => void;
};

const STRAVA_ORANGE = "#FC4C02";

/**
 * Inline Strava OAuth consent screen used when the real Token Vault path is
 * unavailable. The card walks the same beats as the live ceremony: app
 * preview, scope list, authorize or cancel, then a connected confirmation.
 * On authorize it POSTs to /api/demo/mock-strava-connect to flip the user
 * to connected on the server, then fires onAuthorized so the parent can
 * re-ask for a recommendation. The "mock" detail is intentionally not
 * surfaced to the viewer so the demo reads as a single coherent flow.
 */
export function StravaMockConnectCard({
  status,
  onAuthorized,
  onDenied,
}: Props) {
  const [localStatus, setLocalStatus] = useState<
    "pending" | "authorizing" | "connected" | "denied" | "superseded"
  >(status === "pending" ? "pending" : status);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (status === "superseded" && localStatus !== "superseded") {
      setLocalStatus("superseded");
    }
  }, [status, localStatus]);

  const authorize = async () => {
    setLocalStatus("authorizing");
    setError(null);
    try {
      const r = await fetch("/api/demo/mock-strava-connect", { method: "POST" });
      if (!r.ok) {
        const data = (await r.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error ?? `Mock connect failed (${r.status})`);
      }
      // Brief pause so the demo viewer can register the success state before
      // the chat fires the recommendation turn.
      await new Promise((resolve) => setTimeout(resolve, 700));
      setLocalStatus("connected");
      onAuthorized?.();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unknown error";
      setError(msg);
      setLocalStatus("pending");
    }
  };

  if (localStatus === "connected") {
    return (
      <motion.div
        layout
        className="inline-flex items-center gap-2 rounded-full bg-emerald-500/10 px-3 py-1.5 text-sm font-medium text-emerald-700"
      >
        <CheckCircle className="h-4 w-4" />
        <span>Strava connected</span>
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
        <span>Strava authorization cancelled</span>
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
        <span>Authorization superseded</span>
      </motion.div>
    );
  }

  return (
    <motion.div layout className="max-w-md">
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        {/* Faux Strava browser chrome */}
        <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2">
          <span className="h-2.5 w-2.5 rounded-full bg-red-400" />
          <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
          <div className="ml-2 flex flex-1 items-center gap-2 truncate rounded-md bg-white px-2 py-1 text-[11px] text-slate-500">
            <span className="rounded bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-600">
              HTTPS
            </span>
            <span className="truncate">www.strava.com/oauth/authorize</span>
          </div>
        </div>

        <div className="space-y-4 p-4">
          <div className="flex items-center gap-3">
            <StravaMark />
            <div>
              <p className="text-[13px] font-semibold text-slate-900">
                RetailZero is requesting access
              </p>
              <p className="text-[11px] text-slate-500">
                via your Strava account
              </p>
            </div>
          </div>

          <div className="space-y-2 rounded-lg bg-slate-50 p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Permissions requested
            </p>
            <ul className="space-y-1.5 text-[12px] text-slate-700">
              <li className="flex items-start gap-2">
                <span
                  aria-hidden
                  className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{ background: STRAVA_ORANGE }}
                />
                <span>Read your recent activities and totals</span>
              </li>
              <li className="flex items-start gap-2">
                <span
                  aria-hidden
                  className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{ background: STRAVA_ORANGE }}
                />
                <span>View workout type, distance, and surface</span>
              </li>
            </ul>
          </div>

          <AnimatePresence>
            {error && (
              <motion.p
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="rounded-md bg-red-50 px-2 py-1.5 text-[11px] text-red-700"
              >
                {error}
              </motion.p>
            )}
          </AnimatePresence>

          <div className="flex gap-2">
            <button
              onClick={() => {
                setLocalStatus("denied");
                onDenied?.();
              }}
              disabled={localStatus === "authorizing"}
              className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[12px] font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              onClick={authorize}
              disabled={localStatus === "authorizing"}
              className="flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-[12px] font-semibold text-white shadow transition disabled:opacity-70"
              style={{ background: STRAVA_ORANGE }}
            >
              {localStatus === "authorizing" ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Authorizing
                </>
              ) : (
                "Authorize"
              )}
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  );
}

function StravaMark() {
  return (
    <div
      className="flex h-9 w-9 items-center justify-center rounded-md text-white"
      style={{ background: STRAVA_ORANGE }}
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
        <path d="M15.387 17.944l-2.089-4.116h-3.065L15.387 24l5.15-10.172h-3.066m-7.008-5.599l2.836 5.598h4.172L10.463 0l-7 13.828h4.169" />
      </svg>
    </div>
  );
}
