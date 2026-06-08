"use client";
import { useState } from "react";
import { motion } from "framer-motion";
import { CheckCircle, Loader2 } from "lucide-react";
import type { StravaConnect } from "@/lib/types";

type Props = StravaConnect & {
  onConnected?: () => void;
};

export function StravaConnectCard({ status, userActivities, onConnected }: Props) {
  const [connecting, setConnecting] = useState(false);

  const handleConnect = () => {
    setConnecting(true);
    // Open OAuth popup
    const width = 500;
    const height = 600;
    const left = window.innerWidth / 2 - width / 2;
    const top = window.innerHeight / 2 - height / 2;

    const popup = window.open(
      "/api/strava/connect?action=initiate",
      "strava-connect",
      `width=${width},height=${height},left=${left},top=${top}`
    );

    if (!popup) {
      console.error("Failed to open Strava connection popup");
      setConnecting(false);
      return;
    }

    // Listen for completion message from callback
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.data.type === "strava-connected") {
        setConnecting(false);
        onConnected?.();
        // Note: Re-render will happen through parent component state
      }
    };

    window.addEventListener("message", handleMessage);
  };

  if (status === "connected") {
    return (
      <motion.div layout className="space-y-3 rounded-lg border border-[color:var(--border)] bg-white p-4 max-w-md">
        <div className="flex items-center gap-2">
          <CheckCircle className="h-5 w-5 text-emerald-600" />
          <p className="text-sm font-medium text-emerald-600">Connected to Strava</p>
        </div>

        {userActivities && userActivities.length > 0 && (
          <div className="space-y-2 pt-2">
            <p className="text-xs font-medium text-muted-foreground">
              Recent Activity
            </p>
            <div className="space-y-1">
              {userActivities.slice(0, 2).map((activity, idx) => (
                <div key={idx} className="text-sm">
                  <p className="font-medium text-foreground">{activity.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {(activity.distance / 1000).toFixed(1)} km - {activity.type}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </motion.div>
    );
  }

  if (status === "cancelled") {
    return (
      <motion.div layout className="inline-flex rounded-full bg-slate-100 px-3 py-1.5 text-sm text-slate-600">
        Strava connection cancelled
      </motion.div>
    );
  }

  // Pending state
  return (
    <motion.div layout className="space-y-3 rounded-lg border border-[color:var(--border)] bg-white p-4 max-w-md">
      <p className="text-sm font-medium text-foreground">
        Connect Strava to get personalized recommendations
      </p>

      <button
        onClick={handleConnect}
        disabled={connecting}
        className="inline-flex items-center gap-2 rounded-lg bg-[#fc4c02] px-4 py-2 text-sm font-medium text-white hover:bg-[#e64602] disabled:opacity-50"
      >
        {connecting && <Loader2 className="h-4 w-4 animate-spin" />}
        {connecting ? "Connecting..." : "Connect Strava"}
      </button>

      <p className="text-xs text-muted-foreground">
        We will never post to your account or store your personal data.
      </p>
    </motion.div>
  );
}
