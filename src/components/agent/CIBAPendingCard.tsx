"use client";
import { useEffect, useState, useCallback } from "react";
import { motion } from "framer-motion";
import { Loader2, CheckCircle, XCircle, Clock } from "lucide-react";
import type { CIBAPending } from "@/lib/types";

type Props = CIBAPending & {
  onApproved?: (token: string) => void;
  onDenied?: () => void;
};

export function CIBAPendingCard({
  authReqId,
  orderId,
  bindingMessage,
  status,
  approvedAt,
  onApproved,
  onDenied,
}: Props) {
  const [localStatus, setLocalStatus] = useState<
    "pending" | "approved" | "denied" | "expired" | "superseded"
  >(status);
  const [pollingActive, setPollingActive] = useState(status === "pending");
  const [accessToken, setAccessToken] = useState<string | null>(null);

  const pollApproval = useCallback(async () => {
    if (localStatus !== "pending") {
      setPollingActive(false);
      return;
    }

    try {
      const response = await fetch("/api/orders/ciba-poll", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ auth_req_id: authReqId, orderId }),
      });

      if (response.status === 200) {
        const data = (await response.json()) as {
          access_token?: string;
        };
        setLocalStatus("approved");
        if (data.access_token) {
          setAccessToken(data.access_token);
          onApproved?.(data.access_token);
        }
        setPollingActive(false);
      } else if (response.status === 202) {
        // Still pending, keep polling
        setLocalStatus("pending");
      } else {
        const data = (await response.json()) as { status?: string };
        const finalStatus = (data.status as string) || "expired";
        setLocalStatus(finalStatus as "denied" | "expired");
        if (finalStatus === "denied") {
          onDenied?.();
        }
        setPollingActive(false);
      }
    } catch (err) {
      console.error("[CIBA] Poll error:", err);
      // Continue polling on network error
    }
  }, [authReqId, orderId, localStatus, onApproved, onDenied]);

  // Poll every 2 seconds while pending
  useEffect(() => {
    if (!pollingActive) return;

    const interval = setInterval(() => {
      pollApproval();
    }, 2000);

    return () => clearInterval(interval);
  }, [pollingActive, pollApproval]);

  // Initial poll
  useEffect(() => {
    if (pollingActive) {
      pollApproval();
    }
  }, [pollingActive, pollApproval]);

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

  if (localStatus === "expired") {
    return (
      <motion.div
        layout
        className="inline-flex items-center gap-2 rounded-full bg-amber-500/10 px-3 py-1.5 text-sm font-medium text-amber-700"
      >
        <Clock className="h-4 w-4" />
        <span>Request expired. Ask the agent to retry.</span>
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

  // Pending state
  return (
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
        Polling for approval (max 3 minutes). You will see this collapse once
        approved.
      </p>
    </motion.div>
  );
}
