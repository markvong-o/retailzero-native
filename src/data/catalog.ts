import type { Product } from "@/lib/types";

export const CATALOG: Product[] = [
  {
    id: "rz-aero-01",
    name: "Aero Drift 01",
    brand: "RetailZero",
    category: "running",
    description:
      "Lightweight tempo trainer with a responsive super-critical midsole and a breathable knit upper. Built for high-cadence road miles.",
    priceCents: 16800,
    currency: "USD",
    badge: "editor",
    imageUrl:
      "https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=1200&q=80",
    palette: { from: "#EEE9FB", to: "#C9B8F2", ink: "#2A1560" },
    specs: { weight: "7.8 oz", drop: "6 mm", surface: "Road" },
  },
  {
    id: "rz-crest-02",
    name: "Crest Trail 02",
    brand: "RetailZero",
    category: "trail",
    description:
      "Multi-surface lugs with rock plate protection for technical terrain. Engineered for aggressive weekend ridge work.",
    priceCents: 19500,
    currency: "USD",
    badge: "new",
    imageUrl:
      "https://images.unsplash.com/photo-1606107557195-0e29a4b5b4aa?auto=format&fit=crop&w=1200&q=80",
    palette: { from: "#E6F0E3", to: "#AFD0A0", ink: "#12381E" },
    specs: { weight: "10.2 oz", drop: "8 mm", surface: "Trail" },
  },
  {
    id: "rz-loft-03",
    name: "Loft Recovery 03",
    brand: "RetailZero",
    category: "recovery",
    description:
      "Plush foam bed for easy miles and post-run restoration. Seamless slip-on collar designed for all-day wear.",
    priceCents: 14500,
    currency: "USD",
    imageUrl:
      "https://images.unsplash.com/photo-1465453869711-7e174808ace9?auto=format&fit=crop&w=1200&q=80",
    palette: { from: "#FFF1E6", to: "#F1C79A", ink: "#4B2A0A" },
    specs: { weight: "9.1 oz", drop: "10 mm", surface: "Road" },
  },
  {
    id: "rz-metro-04",
    name: "Metro Lifestyle 04",
    brand: "RetailZero",
    category: "lifestyle",
    description:
      "Premium suede silhouette with a court-inspired sole. Bridges weekday commute and weekend social.",
    priceCents: 12500,
    currency: "USD",
    badge: "limited",
    imageUrl:
      "https://images.unsplash.com/photo-1525966222134-fcfa99b8ae77?auto=format&fit=crop&w=1200&q=80",
    palette: { from: "#F3F1EC", to: "#C9C3B4", ink: "#2A2436" },
    specs: { weight: "11.0 oz", drop: "12 mm", surface: "Lifestyle" },
  },
  {
    id: "rz-pulse-05",
    name: "Pulse Carbon 05",
    brand: "RetailZero",
    category: "running",
    description:
      "Full-length carbon plate with high-rebound cushioning. Race-ready propulsion from 5K to marathon.",
    priceCents: 26000,
    currency: "USD",
    badge: "low_stock",
    imageUrl:
      "https://images.unsplash.com/photo-1606890737304-57a1ca8a5b62?auto=format&fit=crop&w=1200&q=80",
    palette: { from: "#F6E9FF", to: "#C58FFF", ink: "#30056E" },
    specs: { weight: "6.9 oz", drop: "8 mm", surface: "Road" },
  },
  {
    id: "rz-grove-06",
    name: "Grove Knit 06",
    brand: "RetailZero",
    category: "lifestyle",
    description:
      "Recycled knit upper with a cork-infused footbed. Sustainable pick for frequent flyers and urban days.",
    priceCents: 13800,
    currency: "USD",
    imageUrl:
      "https://images.unsplash.com/photo-1491553895911-0055eca6402d?auto=format&fit=crop&w=1200&q=80",
    palette: { from: "#EEF5EF", to: "#A6CDAD", ink: "#123A2A" },
    specs: { weight: "9.4 oz", drop: "10 mm", surface: "Lifestyle" },
  },
];

export function findProduct(id: string) {
  return CATALOG.find((p) => p.id === id);
}
