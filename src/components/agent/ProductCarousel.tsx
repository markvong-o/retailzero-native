"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { ProductCard } from "./ProductCard";
import type { Product } from "@/lib/types";

/**
 * Horizontal product carousel rendered inside a single agent message. Uses
 * native CSS scroll-snap so swiping on mobile feels native and the browser
 * handles inertia. Arrow buttons call scrollBy with smooth behavior. The
 * active index is derived from a scroll listener so dot indicators stay in
 * sync regardless of whether the user used arrows, dots, or a swipe.
 */
export function ProductCarousel({
  products,
  onAdd,
}: {
  products: Product[];
  onAdd?: (p: Product) => void;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [activeIdx, setActiveIdx] = useState(0);

  const scrollToIndex = useCallback((idx: number) => {
    const track = trackRef.current;
    if (!track) return;
    const target = track.children[idx] as HTMLElement | undefined;
    if (!target) return;
    track.scrollTo({ left: target.offsetLeft, behavior: "smooth" });
  }, []);

  const onScroll = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;
    // The active slide is whichever child's left edge is closest to the
    // track's current scrollLeft. This handles both arrow-driven and
    // swipe-driven movement consistently.
    const x = track.scrollLeft;
    let nearest = 0;
    let nearestDist = Infinity;
    for (let i = 0; i < track.children.length; i++) {
      const child = track.children[i] as HTMLElement;
      const dist = Math.abs(child.offsetLeft - x);
      if (dist < nearestDist) {
        nearestDist = dist;
        nearest = i;
      }
    }
    setActiveIdx(nearest);
  }, []);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    track.addEventListener("scroll", onScroll, { passive: true });
    return () => track.removeEventListener("scroll", onScroll);
  }, [onScroll]);

  const atStart = activeIdx === 0;
  const atEnd = activeIdx >= products.length - 1;

  return (
    <div className="relative w-full max-w-md">
      <div
        ref={trackRef}
        className="no-scrollbar flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-smooth"
      >
        {products.map((p) => (
          <div
            key={p.id}
            className="w-full shrink-0 snap-start"
          >
            <ProductCard product={p} onAdd={onAdd} />
          </div>
        ))}
      </div>

      {/* Arrow controls. Hidden on the first/last slide rather than disabled
          to keep the control surface clean. */}
      {!atStart && (
        <button
          type="button"
          aria-label="Previous product"
          onClick={() => scrollToIndex(Math.max(0, activeIdx - 1))}
          className="absolute left-2 top-[40%] -translate-y-1/2 grid h-9 w-9 place-items-center rounded-full bg-white shadow-[0_4px_16px_-4px_rgba(0,0,0,0.18)] ring-1 ring-black/5 transition hover:scale-105"
        >
          <ChevronLeft className="h-4 w-4 text-foreground" />
        </button>
      )}
      {!atEnd && (
        <button
          type="button"
          aria-label="Next product"
          onClick={() =>
            scrollToIndex(Math.min(products.length - 1, activeIdx + 1))
          }
          className="absolute right-2 top-[40%] -translate-y-1/2 grid h-9 w-9 place-items-center rounded-full bg-white shadow-[0_4px_16px_-4px_rgba(0,0,0,0.18)] ring-1 ring-black/5 transition hover:scale-105"
        >
          <ChevronRight className="h-4 w-4 text-foreground" />
        </button>
      )}

      {/* Position indicator: dots for short lists, "n / total" for longer
          lists where dots would crowd. */}
      <div className="mt-2 flex items-center justify-center gap-2 text-[11px] text-muted-foreground">
        {products.length <= 8 ? (
          <div className="flex items-center gap-1.5">
            {products.map((_, idx) => (
              <button
                key={idx}
                type="button"
                aria-label={`Go to product ${idx + 1}`}
                onClick={() => scrollToIndex(idx)}
                className={`h-1.5 rounded-full transition-all ${
                  idx === activeIdx
                    ? "w-5 bg-[color:var(--brand)]"
                    : "w-1.5 bg-[color:var(--border)] hover:bg-muted-foreground/40"
                }`}
              />
            ))}
          </div>
        ) : (
          <span className="font-mono">
            {activeIdx + 1} / {products.length}
          </span>
        )}
      </div>
    </div>
  );
}
