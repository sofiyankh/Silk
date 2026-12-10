"use client";

import React from "react";
import Link from "next/link";
import ClothingRailHero, { RailGarment } from "./ClothingRailHero";
import { ArrowRight } from "@/components/icons";
import { useLang } from "@/lib/i18n";

export const SILK_RAIL_ITEMS: RailGarment[] = [
  {
    id: "butterfly-hoodie",
    name: "Butterfly Cream 450GSM Hoodie",
    description:
      "Heavyweight organic fleece engineered with high-definition botanical butterfly DTF graphic print across chest and sleeves.",
    kind: "hoodie",
    color: "#F0EBE2",
    trim: "#C9BBA7",
    tag: "89 TND",
    details: ["450 GSM Organic Cotton", "Heavyweight Fleece", "Botanical Butterfly", "Oversized Fit"],
    href: "/product/butterfly-hoodie",
    image: "/brand/rail/designed/butterfly-cream-front.png",
    backImage: "/brand/rail/designed/butterfly-cream-back.png",
    editorialImage: "/hoodies/models/women/butterfly/cream/butterfly-print-hoodie-front.png",
    bgImage: "/hoodies/models/women/butterfly/cream/Ivory Floral Butterfly Garland.png",
  },
  {
    id: "blue-sakura-hoodie",
    name: "Midnight Blue Sakura 450GSM Hoodie",
    description:
      "Deep obsidian black fleece contrasted with vibrant azure cherry blossom DTF illustration along the sleeves and chest.",
    kind: "hoodie",
    color: "#141618",
    trim: "#2B3F58",
    tag: "89 TND",
    details: ["450 GSM Heavy Fleece", "Azure Sakura Graphic", "Double-Lined Hood", "Preshrunk French Terry"],
    href: "/product/blue-floral-hoodie",
    image: "/brand/rail/designed/blue-sakura-black-back.png",
    backImage: "/brand/rail/designed/blue-sakura-black-front.png",
    editorialImage: "/hoodies/models/men/floral-branch/black/back-view-floral-branch-back-hoodie.png",
    bgImage: "/brand/rail/artworks/blue-sakura-dtf.png",
  },
  {
    id: "crimson-maple-white",
    name: "Crimson Maple White 450GSM Hoodie",
    description:
      "Unbleached white heavyweight hoodie tailored with cascading Japanese red maple leaf branches across shoulder and back.",
    kind: "hoodie",
    color: "#F2EDE8",
    trim: "#A82020",
    tag: "89 TND",
    details: ["450 GSM Heavyweight Cotton", "Crimson Maple Branches", "Brushed Fleece Interior", "Relaxed Street Fit"],
    href: "/product/crimson-maple-white-hoodie",
    image: "/brand/rail/designed/crimson-maple-white-back.png",
    backImage: "/brand/rail/designed/crimson-maple-white-front.png",
    editorialImage: "/hoodies/models/men/red maple/white hoodie  Red Maple Leaf Hoodie Lookbook front .png",
    bgImage: "/brand/rail/artworks/crimson-maple-dtf.png",
  },
  {
    id: "crimson-maple-black",
    name: "Crimson Maple Black 450GSM Hoodie",
    description:
      "Midnight black cotton hoodie featuring rich scarlet maple foliage trailing from collar to drop-shoulders and back.",
    kind: "hoodie",
    color: "#171717",
    trim: "#B52828",
    tag: "89 TND",
    details: ["450 GSM Luxury Fleece", "Vibrant Red Foliage", "Reinforced Ribbed Cuffs", "Kangaroo Pocket"],
    href: "/product/crimson-maple-black-hoodie",
    image: "/brand/rail/designed/crimson-maple-black-back.png",
    backImage: "/brand/rail/designed/crimson-maple-black-front.png",
    editorialImage: "/hoodies/models/men/red maple/Black Hoodie, Red Maple Leaves front.png",
    bgImage: "/brand/rail/artworks/crimson-maple-dtf.png",
  },
  {
    id: "monochrome-blossom-white",
    name: "Monochrome Blossom White 450GSM Hoodie",
    description:
      "Pure white minimalist street silhouette with high-contrast monochrome cherry blossom artwork.",
    kind: "hoodie",
    color: "#EDEAE5",
    trim: "#3A3A3A",
    tag: "89 TND",
    details: ["450 GSM Heavy Cotton", "Monochrome Ink", "Ribbed 2x2 Cuffs", "Oversized Fit"],
    href: "/product/monochrome-blossom-hoodie",
    image: "/brand/rail/designed/monochrome-blossom-white-back.png",
    backImage: "/brand/rail/designed/monochrome-blossom-white-front.png",
    editorialImage: "/hoodies/models/men/monochrome-cherry-blossom/white/monochrome-cherry-blossom-hoodie-front.png",
    bgImage: "/brand/rail/artworks/botanical-blossom-artwork.png",
  },
  {
    id: "monochrome-blossom-black",
    name: "Monochrome Blossom Black 450GSM Hoodie",
    description:
      "Deep midnight black hoodie with intricate white cherry blossom floral linework across chest and back.",
    kind: "hoodie",
    color: "#161616",
    trim: "#D4D4D4",
    tag: "89 TND",
    details: ["450 GSM French Terry", "Contrasting White Blossom", "Double-Lined Hood", "Preshrunk Organic Fleece"],
    href: "/product/black-signature-hoodie",
    image: "/brand/rail/designed/monochrome-blossom-black-back.png",
    backImage: "/brand/rail/designed/monochrome-blossom-black-front.png",
    editorialImage: "/hoodies/models/women/cherry-blossom-bird/black/cherry-blossom-hoodieblack.png",
    bgImage: "/brand/rail/artworks/botanical-blossom-artwork.png",
  },
];

export interface SilkRailShowcaseProps {
  eyebrow?: string;
  heading?: string;
  caption?: string;
  className?: string;
  items?: RailGarment[];
  products?: any[];
  action?: React.ReactNode;
  /** "overlay" renders the rail as a translucent layer on top of a background (e.g. the hero video). */
  variant?: "section" | "overlay";
}

export function buildRailItems(products: any[], defaultItems = SILK_RAIL_ITEMS): RailGarment[] {
  if (!products || products.length === 0) return defaultItems;

  const published = products.filter((p) => p.isPublished);

  // The rails only obligate drop pieces: a product hangs on the rail only when it
  // carries a drop id (products outside the drops stay in the shop grid only).
  const dropProducts = published.filter((p) => p.dropId);
  const railItems: RailGarment[] = [];

  for (const p of dropProducts) {
    const images = [...(p.images || [])].sort(
      (a: any, b: any) => (a.position ?? 0) - (b.position ?? 0)
    );
    // A drop product always carries its 2 rail cutouts (front + back).
    const railImage = p.railImage || images[0]?.url || "";
    const railBackImage = p.railBackImage || railImage;

    railItems.push({
      id: p.slug,
      name: p.nameEn,
      description: p.descriptionEn,
      kind: "hoodie",
      color: p.variants?.[0]?.colorHex || "#151515",
      trim: "#242424",
      tag: `${Math.round(p.basePriceMillimes / 1000)} TND`,
      details: ["450 GSM Heavy Fleece", "Exclusive Silk Edition", "Oversized Fit"],
      href: `/product/${p.slug}`,
      image: railImage,
      backImage: railBackImage,
      editorialImage: images[1]?.url || railImage,
      bgImage: images[2]?.url || images[1]?.url || railImage,
    });
  }

  // No product is assigned to a drop yet: keep the curated rail instead of
  // rendering nothing at all.
  return railItems.length > 0 ? railItems : defaultItems;
}

export function SilkRailShowcase({
  eyebrow = "Physical Garment Rail • Interactive Capsule",
  heading = "The Silk Physical Rail",
  caption = "Drag to sway the garments, swipe to rotate angles, or tap any piece to open full 3D inspection.",
  className = "",
  items = SILK_RAIL_ITEMS,
  products,
  action,
  variant = "section",
}: SilkRailShowcaseProps) {
  const { t } = useLang();
  const [, setActiveIdx] = React.useState<number | null>(0);
  const displayItems = React.useMemo(() => {
    if (products) {
      return buildRailItems(products, items);
    }
    return items;
  }, [products, items]);

  if (displayItems.length === 0) {
    return null;
  }

  return (
    <section
      className={`relative overflow-hidden bg-transparent ${variant === "overlay" ? "rail-on-video" : "py-12 md:py-16"}`}
    >
        <ClothingRailHero
          items={displayItems}
          eyebrow={t(eyebrow)}
          heading={t(heading)}
          caption={t(caption)}
          hanger="matte"
          headerBelow={variant === "overlay"}
          autoplay={true}
          interval={3400}
          onActiveChange={setActiveIdx}
          action={
            variant === "overlay"
              ? undefined
              : action || (
                  <Link
                    href="/shop"
                    className="inline-flex items-center gap-2 bg-silk-black text-white hover:bg-black px-6 py-3 text-xs uppercase tracking-[0.2em] font-semibold transition-all hover:scale-[1.02] active:scale-[0.98]"
                  >
                    <span>{t("Explore Entire Catalog")}</span>
                    <ArrowRight size={14} />
                  </Link>
                )
          }
        />
    </section>
  );
}

export default SilkRailShowcase;
