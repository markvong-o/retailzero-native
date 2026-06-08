"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { Slide } from "./Slide";
import { Button } from "@/components/ui/button";

type GalleryProps = {
  snippets: Array<{
    slug: string;
    narrativeTitle: string;
    narrativeBody: string;
    secondaryFiles?: Array<{ path: string; description: string }>;
    demoGuideSectionLink?: string;
    code: string;
    highlightedHtml: string;
    language: string;
    lineCount: number;
  }>;
};

export function Gallery({ snippets }: GalleryProps) {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [direction, setDirection] = useState<"left" | "right">("right");

  const goNext = useCallback(() => {
    if (index < snippets.length - 1 && !isTransitioning) {
      setDirection("right");
      setIsTransitioning(true);
      setIndex((i) => i + 1);
    }
  }, [index, isTransitioning, snippets.length]);

  const goPrev = useCallback(() => {
    if (index > 0 && !isTransitioning) {
      setDirection("left");
      setIsTransitioning(true);
      setIndex((i) => i - 1);
    }
  }, [index, isTransitioning]);

  const goToIndex = useCallback(
    (targetIdx: number) => {
      if (targetIdx !== index && !isTransitioning) {
        setDirection(targetIdx > index ? "right" : "left");
        setIsTransitioning(true);
        setIndex(targetIdx);
      }
    },
    [index, isTransitioning]
  );

  const handleClose = useCallback(() => {
    router.push("/");
  }, [router]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") goNext();
      if (e.key === "ArrowLeft") goPrev();
      if (e.key === "Escape") handleClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [goNext, goPrev, handleClose]);

  const current = snippets[index];
  if (!current) return null;

  return (
    <div className="flex h-screen flex-col bg-background text-foreground">
      <div className="border-b border-border px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <h1 className="text-lg font-semibold">
            {current.narrativeTitle}
          </h1>
          <span className="text-sm text-muted-foreground">
            {index + 1} / {snippets.length}
          </span>
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={handleClose}
          aria-label="Close code tour"
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      <div className="flex-1 overflow-hidden">
        <AnimatePresence mode="wait">
          <motion.div
            key={index}
            initial={{ x: direction === "right" ? 400 : -400, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: direction === "right" ? -400 : 400, opacity: 0 }}
            transition={{ duration: 0.4, ease: "easeInOut" }}
            onAnimationComplete={() => setIsTransitioning(false)}
            className="h-full"
          >
            <Slide data={current} />
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="border-t border-border px-6 py-4 flex items-center justify-between">
        <Button
          variant="outline"
          size="icon"
          onClick={goPrev}
          disabled={index === 0}
          aria-label="Previous snippet"
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>

        <div className="flex gap-1.5">
          {snippets.map((_, i) => (
            <button
              key={i}
              onClick={() => goToIndex(i)}
              aria-label={`Go to snippet ${i + 1}`}
              className={`h-2 rounded-full transition-all ${
                i === index
                  ? "w-6 bg-purple-600"
                  : "w-2 bg-border hover:bg-muted-foreground"
              }`}
            />
          ))}
        </div>

        <Button
          variant="outline"
          size="icon"
          onClick={goNext}
          disabled={index === snippets.length - 1}
          aria-label="Next snippet"
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
