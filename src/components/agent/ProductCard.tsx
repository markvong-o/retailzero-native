"use client";
import Image from "next/image";
import { motion } from "framer-motion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/lib/utils";
import type { Product } from "@/lib/types";
import { Sparkles } from "lucide-react";

export function ProductCard({
  product,
  onAdd,
}: {
  product: Product;
  onAdd?: (p: Product) => void;
}) {
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.2, 0.8, 0.2, 1] }}
      className="card-editorial overflow-hidden group"
    >
      <div
        className="relative aspect-[5/4] w-full overflow-hidden"
        style={{
          background: `linear-gradient(140deg, ${product.palette.from} 0%, ${product.palette.to} 100%)`,
        }}
      >
        <Image
          src={product.imageUrl}
          alt={`${product.name} by ${product.brand}`}
          fill
          sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 400px"
          className="object-cover transition-transform duration-500 group-hover:scale-105"
        />
        {product.badge && (
          <div className="absolute top-3 left-3">
            <Badge variant={product.badge === "low_stock" ? "warn" : "brand"}>
              {product.badge === "editor" && <Sparkles className="size-3" />}
              {badgeLabel(product.badge)}
            </Badge>
          </div>
        )}
      </div>
      <div className="p-4">
        <div className="flex items-baseline justify-between">
          <div>
            <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
              {product.category}
            </div>
            <div className="font-display text-[15px] font-semibold tracking-tight">
              {product.name}
            </div>
          </div>
          <div className="text-sm font-semibold">
            {formatCurrency(product.priceCents)}
          </div>
        </div>
        <p className="mt-2 line-clamp-2 text-[13px] leading-snug text-muted-foreground">
          {product.description}
        </p>
        <div className="mt-3 flex items-center gap-2 text-[11px] text-muted-foreground">
          <span>{product.specs.weight}</span>
          <span className="opacity-40">•</span>
          <span>{product.specs.drop} drop</span>
          <span className="opacity-40">•</span>
          <span>{product.specs.surface}</span>
        </div>
        {onAdd && (
          <div className="mt-4">
            <Button
              size="sm"
              variant="brand"
              className="w-full"
              onClick={() => onAdd(product)}
            >
              Add to cart
            </Button>
          </div>
        )}
      </div>
    </motion.div>
  );
}

function badgeLabel(b: Product["badge"]) {
  switch (b) {
    case "new":
      return "New";
    case "editor":
      return "Editor's pick";
    case "low_stock":
      return "Low stock";
    case "limited":
      return "Limited";
    default:
      return "";
  }
}
