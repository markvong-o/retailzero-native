"use client";
import { useEffect, useRef, useState } from "react";
import { Activity, ChevronRight, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useEventLog, type LogEvent } from "@/lib/eventlog";

/**
 * Right rail: live activity log of the current session. Each event records a
 * structured kind (`session.start`, `agent.intent`, `cart.add`, etc.) plus a
 * short detail string. Rows are click-to-expand so a viewer can inspect the
 * full structured payload (`meta`) attached to the event.
 */
export function SideRail() {
  const { events, clear } = useEventLog();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [stickToBottom, setStickToBottom] = useState(true);

  // Auto-scroll to the latest entry as new events arrive, but only when the
  // viewer is already at the bottom. If they've scrolled up to inspect older
  // events, don't yank them back.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !stickToBottom) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [events.length, stickToBottom]);

  function onScroll() {
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setStickToBottom(distanceFromBottom < 40);
  }

  function toggle(id: string) {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  return (
    <aside className="flex h-full flex-col border-l border-[color:var(--border)] bg-[color:var(--card)]/60">
      <div className="flex items-center justify-between border-b border-[color:var(--border)] px-5 py-3">
        <div className="flex items-center gap-2">
          <Activity className="size-3.5 text-[color:var(--brand)]" />
          <div className="text-[11px] uppercase tracking-widest text-muted-foreground">
            Session activity
          </div>
          {events.length > 0 && (
            <span className="ml-1 rounded-full bg-[color:var(--brand-tint)] px-1.5 py-0.5 text-[10px] font-medium text-[color:var(--brand-ink)]">
              {events.length}
            </span>
          )}
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={clear}
          aria-label="Clear log"
          disabled={events.length === 0}
          className="h-7 w-7"
        >
          <Trash2 className="size-3.5" />
        </Button>
      </div>

      <div
        ref={scrollRef}
        onScroll={onScroll}
        className="scroll-slim flex-1 overflow-y-auto px-2 py-2 font-mono text-[11px] leading-relaxed"
      >
        {events.length === 0 ? (
          <div className="px-2 py-3 text-[11px] text-muted-foreground">
            Waiting for activity. Send a message, sign in, or update the cart
            and events will stream here.
          </div>
        ) : (
          <ul className="space-y-0.5">
            {events.map((e) => (
              <LogRow
                key={e.id}
                event={e}
                expanded={!!expanded[e.id]}
                onToggle={() => toggle(e.id)}
              />
            ))}
          </ul>
        )}
      </div>
    </aside>
  );
}

function LogRow({
  event,
  expanded,
  onToggle,
}: {
  event: LogEvent;
  expanded: boolean;
  onToggle: () => void;
}) {
  const time = formatTime(event.ts);
  const tone = toneFor(event.kind, event.ok);
  const hasMeta = !!event.meta && Object.keys(event.meta).length > 0;
  const expandable = hasMeta || (event.detail?.length ?? 0) > 32;
  const simulated =
    !!event.meta &&
    typeof event.meta === "object" &&
    (event.meta as Record<string, unknown>).simulated === true;

  return (
    <li className="rounded">
      <button
        type="button"
        onClick={expandable ? onToggle : undefined}
        aria-expanded={expanded}
        className={`grid w-full grid-cols-[12px_64px_minmax(0,140px)_1fr] items-baseline gap-2 px-2 py-1 text-left ${
          expandable
            ? "cursor-pointer hover:bg-[color:var(--accent)]/40"
            : "cursor-default"
        }`}
      >
        <ChevronRight
          className={`size-3 shrink-0 self-center text-muted-foreground transition-transform ${
            expandable ? "" : "opacity-0"
          } ${expanded ? "rotate-90" : ""}`}
        />
        <span className="text-muted-foreground">{time}</span>
        <span className={`truncate ${tone}`}>
          {event.kind}
          {simulated && (
            <span
              className="ml-1 rounded-sm border border-dashed border-current/40 px-1 py-px align-middle text-[9px] uppercase tracking-wider opacity-70"
              title="Demo simulation: this call ran on the in-process mock instead of a configured tenant."
            >
              sim
            </span>
          )}
        </span>
        <span className="truncate text-foreground/80" title={event.detail}>
          {event.detail ?? ""}
        </span>
      </button>
      {expanded && expandable && (
        <div className="ml-[20px] mr-2 mb-1 rounded border border-[color:var(--border)] bg-[color:var(--background)]/70 p-2">
          <DetailPanel event={event} />
        </div>
      )}
    </li>
  );
}

function DetailPanel({ event }: { event: LogEvent }) {
  const meta = event.meta ?? {};
  const metaEntries = Object.entries(meta);

  return (
    <div className="space-y-2 text-[10.5px]">
      <DetailRow label="time" value={new Date(event.ts).toISOString()} />
      <DetailRow label="kind" value={event.kind} />
      {event.detail && <DetailRow label="detail" value={event.detail} />}
      {event.ok !== undefined && (
        <DetailRow label="ok" value={event.ok ? "true" : "false"} />
      )}
      {metaEntries.length > 0 && (
        <div className="border-t border-[color:var(--border)] pt-2">
          <div className="mb-1 text-[9.5px] uppercase tracking-wider text-muted-foreground">
            meta
          </div>
          <pre className="scroll-slim overflow-x-auto whitespace-pre-wrap break-all text-[10.5px] leading-snug text-foreground/80">
            {prettyJson(meta)}
          </pre>
        </div>
      )}
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-[60px_1fr] gap-2">
      <span className="text-muted-foreground">{label}</span>
      <span className="break-all text-foreground/85">{value}</span>
    </div>
  );
}

function prettyJson(v: unknown) {
  try {
    return JSON.stringify(v, null, 2);
  } catch {
    return String(v);
  }
}

function formatTime(ts: number) {
  const d = new Date(ts);
  const hh = d.getHours().toString().padStart(2, "0");
  const mm = d.getMinutes().toString().padStart(2, "0");
  const ss = d.getSeconds().toString().padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

function toneFor(kind: string, ok?: boolean) {
  if (ok === false) return "text-[color:var(--destructive)]";
  if (kind.startsWith("session.")) return "text-[color:var(--brand)]";
  if (kind.startsWith("passkey.") || kind.startsWith("otp.") || kind.startsWith("auth."))
    return "text-emerald-600";
  // Tool calls (Auth0 SDK / Management API / OpenFGA / commerce store writes)
  // get their own tone so the demo viewer can scan the rail and pick out the
  // server-side work the agent did during a turn.
  if (kind.startsWith("tool.")) return "text-violet-600";
  if (kind.startsWith("agent.")) return "text-foreground/90";
  if (kind.startsWith("cart.") || kind.startsWith("order.")) return "text-amber-600";
  return "text-foreground/80";
}
