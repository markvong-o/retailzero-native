import type { Product } from "@/lib/types";

export const CATALOG: Product[] = [
  {
    id: "rz-aero-01",
    name: "Velocity Knit Crimson",
    brand: "RetailZero",
    category: "running",
    description:
      "Lightweight tempo trainer with a crimson knit upper and a flexible foam outsole. Built for high-cadence road miles and quick warm-ups.",
    priceCents: 16800,
    currency: "USD",
    badge: "editor",
    imageUrl:
      "https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=1200&q=80",
    palette: { from: "#FBE0E0", to: "#E89999", ink: "#5A0E0E" },
    specs: { weight: "7.8 oz", drop: "6 mm", surface: "Road" },
  },
  {
    id: "rz-crest-02",
    name: "Volt SuperLift Trainer",
    brand: "RetailZero",
    category: "training",
    description:
      "High-volume foam platform engineered for HIIT, plyo, and bootcamp work. Bright knit upper signals stability through lateral cuts.",
    priceCents: 19500,
    currency: "USD",
    badge: "new",
    imageUrl:
      "https://images.unsplash.com/photo-1606107557195-0e29a4b5b4aa?auto=format&fit=crop&w=1200&q=80",
    palette: { from: "#F2FBE0", to: "#C9E89A", ink: "#3A4A0A" },
    specs: { weight: "10.2 oz", drop: "8 mm", surface: "Studio" },
  },
  {
    id: "rz-loft-03",
    name: "574 Heritage Runner",
    brand: "RetailZero",
    category: "lifestyle",
    description:
      "Soft-pastel takedown of a heritage runner. ENCAP midsole and suede mudguard keep it wearable from desk to evening commute.",
    priceCents: 14500,
    currency: "USD",
    imageUrl:
      "https://images.unsplash.com/photo-1465453869711-7e174808ace9?auto=format&fit=crop&w=1200&q=80",
    palette: { from: "#EAF0F7", to: "#C7D6E5", ink: "#2A3550" },
    specs: { weight: "11.4 oz", drop: "10 mm", surface: "Lifestyle" },
  },
  {
    id: "rz-metro-04",
    name: "Old Skool Burgundy",
    brand: "RetailZero",
    category: "lifestyle",
    description:
      "Suede toe and side stripe on a low-profile vulcanized sole. Bridges weekday commute and weekend social.",
    priceCents: 12500,
    currency: "USD",
    badge: "limited",
    imageUrl:
      "https://images.unsplash.com/photo-1525966222134-fcfa99b8ae77?auto=format&fit=crop&w=1200&q=80",
    palette: { from: "#F4E5D2", to: "#A85A56", ink: "#3A1010" },
    specs: { weight: "11.0 oz", drop: "12 mm", surface: "Lifestyle" },
  },
  {
    id: "rz-pulse-05",
    name: "Court Classic White",
    brand: "RetailZero",
    category: "lifestyle",
    description:
      "Minimal all-leather low-top with perforated quarter panels. A clean court silhouette tuned for off-duty wear.",
    priceCents: 12000,
    currency: "USD",
    badge: "low_stock",
    imageUrl:
      "https://images.unsplash.com/photo-1608231387042-66d1773070a5?auto=format&fit=crop&w=1200&q=80",
    palette: { from: "#F7F7F7", to: "#D6D6D6", ink: "#0F0F0F" },
    specs: { weight: "10.6 oz", drop: "10 mm", surface: "Lifestyle" },
  },
  {
    id: "rz-grove-06",
    name: "Shadow Stride Black",
    brand: "RetailZero",
    category: "running",
    description:
      "All-black tempo shoe with reflective laces and a sculpted EVA midsole. Tuned for late-night intervals and quiet morning miles.",
    priceCents: 17800,
    currency: "USD",
    imageUrl:
      "https://images.unsplash.com/photo-1491553895911-0055eca6402d?auto=format&fit=crop&w=1200&q=80",
    palette: { from: "#1F1F22", to: "#52525A", ink: "#F0F0F0" },
    specs: { weight: "8.6 oz", drop: "8 mm", surface: "Road" },
  },
];

export function findProduct(id: string) {
  return CATALOG.find((p) => p.id === id);
}
