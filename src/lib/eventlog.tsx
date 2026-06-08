"use client";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";

/**
 * A tiny client-only event log for the demo's "session activity" feed in the
 * right rail. Events are emitted from page-level orchestration (session, cart)
 * and from the chat shell (agent intents, ceremonies). The log is capped so
 * a long-running demo doesn't grow unbounded.
 */
export type LogEvent = {
  id: string;
  ts: number;
  kind: string;
  detail?: string;
  ok?: boolean;
  /**
   * Free-form structured payload for the row's expanded panel. Keep values
   * JSON-serializable so the side rail can pretty-print them. Use this for
   * IDs, latencies, full text, raw counts — anything that helps the demo
   * viewer understand what happened beyond the one-line summary.
   */
  meta?: Record<string, unknown>;
};

type Ctx = {
  events: LogEvent[];
  log: (
    kind: string,
    detail?: string,
    ok?: boolean,
    meta?: Record<string, unknown>
  ) => void;
  clear: () => void;
};

const MAX_EVENTS = 200;
const LogContext = createContext<Ctx | null>(null);

export function LogProvider({ children }: { children: React.ReactNode }) {
  const [events, setEvents] = useState<LogEvent[]>([]);
  const counter = useRef(0);

  const log = useCallback(
    (
      kind: string,
      detail?: string,
      ok?: boolean,
      meta?: Record<string, unknown>
    ) => {
      const e: LogEvent = {
        id: `e${counter.current++}`,
        ts: Date.now(),
        kind,
        detail,
        ok,
        meta,
      };
      setEvents((prev) =>
        prev.length >= MAX_EVENTS
          ? [...prev.slice(-MAX_EVENTS + 1), e]
          : [...prev, e]
      );
    },
    []
  );

  const clear = useCallback(() => setEvents([]), []);

  const value = useMemo(() => ({ events, log, clear }), [events, log, clear]);

  return <LogContext.Provider value={value}>{children}</LogContext.Provider>;
}

export function useEventLog(): Ctx {
  const ctx = useContext(LogContext);
  if (!ctx) {
    throw new Error("useEventLog must be used inside <LogProvider>");
  }
  return ctx;
}
