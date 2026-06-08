"use client";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Users, UserRound } from "lucide-react";
import { useEventLog } from "@/lib/eventlog";

type Role = "customer" | "support_agent";

export function RoleToggle() {
  const [role, setRole] = useState<Role | null>(null);
  const [toggling, setToggling] = useState(false);
  const [confirmation, setConfirmation] = useState(false);
  const { log } = useEventLog();

  // Fetch current role on mount
  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/demo/toggle-role");
        if (res.ok) {
          const data = (await res.json()) as { role: Role };
          setRole(data.role);
        }
      } catch (err) {
        console.error("[RoleToggle] Failed to fetch role:", err);
      }
    })();
  }, []);

  async function handleToggle() {
    if (role === null) return;

    setToggling(true);
    try {
      const res = await fetch("/api/demo/toggle-role", {
        method: "POST",
      });

      if (res.ok) {
        const data = (await res.json()) as { role: Role };
        setRole(data.role);
        log("role.switched", `Switched to ${data.role}`, true, { role: data.role });

        // Show brief confirmation
        setConfirmation(true);
        setTimeout(() => setConfirmation(false), 1500);
      }
    } catch (err) {
      console.error("[RoleToggle] Failed to toggle role:", err);
    } finally {
      setToggling(false);
    }
  }

  if (role === null) return null;

  const isSupport = role === "support_agent";
  const Icon = isSupport ? Users : UserRound;
  const label = isSupport ? "Support Agent" : "Customer";

  return (
    <motion.div layout className="relative">
      <button
        onClick={handleToggle}
        disabled={toggling}
        className="inline-flex items-center gap-1.5 rounded-full border border-[color:var(--border)] bg-card px-3 py-1.5 text-[12px] font-medium text-foreground hover:bg-[color:var(--accent)] btn-press disabled:opacity-50"
        title={`Current role: ${label}. Click to switch.`}
      >
        <Icon className="size-3.5" />
        <span>{label}</span>
      </button>

      {confirmation && (
        <motion.span
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.8 }}
          transition={{ duration: 0.2 }}
          className="absolute top-full left-1/2 mt-1.5 -translate-x-1/2 whitespace-nowrap rounded-full bg-slate-900 px-2 py-1 text-xs text-white pointer-events-none"
        >
          Switched to {label}
        </motion.span>
      )}
    </motion.div>
  );
}
