"use client";
import { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { ArrowUp, Sparkles } from "lucide-react";

// Each suggestion maps to a clean engine path:
//   - Recommend → Token Vault / Strava activity feed
//   - Tempo    → race-leaning trainer synonym boost (rz-pulse-05, rz-aero-01)
//   - Trail    → trail category browse
//   - Cross    → training category browse
const SUGGESTIONS = [
  "Recommend a pair based on my recent runs",
  "Built for tempo work",
  "Show me trail-ready trainers",
  "Cross-training picks",
];

export function Composer({
  onSend,
  disabled,
  showSuggestions,
}: {
  onSend: (text: string) => void;
  disabled?: boolean;
  showSuggestions?: boolean;
}) {
  const [value, setValue] = useState("");
  const ref = useRef<HTMLTextAreaElement>(null);

  // Auto-grow up to 6 lines, then scroll. Keeps the composer compact while
  // still allowing the user to draft a longer query without a fixed scroll.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = Math.min(el.scrollHeight, 160) + "px";
  }, [value]);

  function submit() {
    const text = value.trim();
    if (!text) return;
    onSend(text);
    setValue("");
  }

  return (
    <div className="space-y-2.5">
      {showSuggestions && (
        <div className="flex flex-wrap gap-1.5">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => onSend(s)}
              disabled={disabled}
              className="group rounded-full transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ring)] disabled:opacity-40"
            >
              <Badge
                variant="outline"
                className="cursor-pointer gap-1.5 border-[color:var(--border)] bg-card px-3 py-1 text-[12px] font-normal text-muted-foreground group-hover:bg-[color:var(--accent)] group-hover:text-foreground"
              >
                <Sparkles className="size-3 text-[color:var(--brand)]" />
                {s}
              </Badge>
            </button>
          ))}
        </div>
      )}

      <div
        className="relative rounded-2xl border border-[color:var(--border)] bg-card shadow-[0_10px_30px_-18px_rgba(0,0,0,0.18)] transition-colors focus-within:border-[color:rgba(153,33,254,0.35)] focus-within:ring-2 focus-within:ring-[color:var(--ring)]"
        onClick={() => ref.current?.focus()}
      >
        <Textarea
          ref={ref}
          rows={1}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
          placeholder="Ask the agent. Try 'tempo runner', 'cross-training', or 'lifestyle pair'."
          disabled={disabled}
          className="no-scrollbar max-h-40 min-h-[44px] resize-none border-0 bg-transparent px-4 pr-14 pt-3 pb-10 text-[14px] leading-snug shadow-none focus-visible:ring-0"
        />
        <div className="pointer-events-none absolute inset-x-3 bottom-2 flex items-center justify-between text-[10.5px] text-muted-foreground">
          <span>Enter to send · Shift + Enter for newline</span>
        </div>
        <Button
          variant="brand"
          size="icon"
          onClick={submit}
          disabled={disabled || value.trim().length === 0}
          aria-label="Send"
          className="absolute bottom-2 right-2 h-9 w-9 rounded-xl"
        >
          <ArrowUp className="size-4" />
        </Button>
      </div>
    </div>
  );
}
