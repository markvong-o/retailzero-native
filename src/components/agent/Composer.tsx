"use client";
import { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { ArrowUp, Sparkles } from "lucide-react";

const SUGGESTIONS = [
  "Built for tempo work",
  "Aggressive trail grip",
  "Cushioned recovery shoe",
  "Urban lifestyle silhouette",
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

  useEffect(() => {
    if (ref.current) {
      ref.current.style.height = "0px";
      ref.current.style.height = Math.min(ref.current.scrollHeight, 160) + "px";
    }
  }, [value]);

  function submit() {
    const text = value.trim();
    if (!text) return;
    onSend(text);
    setValue("");
  }

  return (
    <div className="space-y-3">
      {showSuggestions && (
        <div className="flex flex-wrap gap-2">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              onClick={() => onSend(s)}
              disabled={disabled}
              className="pill hover:bg-[color:var(--accent)] hover:border-[color:rgba(64,22,160,0.25)] cursor-pointer transition-colors"
            >
              <Sparkles className="size-3 text-[color:var(--brand)]" />
              {s}
            </button>
          ))}
        </div>
      )}
      <div className="flex items-end gap-2 rounded-2xl border border-[color:var(--border)] bg-card p-2 pl-4 shadow-[0_10px_30px_-18px_rgba(22,19,31,0.18)] focus-within:border-[color:rgba(64,22,160,0.35)] focus-within:ring-2 focus-within:ring-[color:var(--ring)]">
        <textarea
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
          placeholder="What's your next move: tempo run, trail terrain, or recovery?"
          disabled={disabled}
          className="flex-1 resize-none bg-transparent py-2 text-[14px] leading-snug outline-none placeholder:text-muted-foreground"
        />
        <Button
          variant="brand"
          size="icon"
          onClick={submit}
          disabled={disabled || value.trim().length === 0}
          aria-label="Send"
        >
          <ArrowUp className="size-4" />
        </Button>
      </div>
    </div>
  );
}
