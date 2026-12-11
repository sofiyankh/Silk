"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import {
  IconChevronLeft,
  IconChevronRight,
  IconPlayerPlay,
  IconArrowLeft,
  IconSparkles,
} from "@tabler/icons-react";
import { useLang } from "@/lib/i18n";
import { getOptimizedSrc, getOptimizedSrcSet } from "@/lib/image-variants";
import { Detail, DEFAULT_LABELS, type RailGarment } from "./ClothingRailHero";
import { SILK_RAIL_ITEMS } from "./SilkRailShowcase";

interface HoodieItem {
  id: string;
  name: string;
  price: string;
  image: string;
  backImage: string;
  colorAccent: string;
  href: string;
  railItem: RailGarment;
}

const findRail = (id: string) =>
  SILK_RAIL_ITEMS.find((r) => r.id === id) ?? SILK_RAIL_ITEMS[0];

const HOODIES: HoodieItem[] = [
  {
    id: "white-sakura",
    name: "Butterfly Cream Heavyweight",
    price: "TND 89",
    image: "/brand/rail/designed/butterfly-cream-front.png",
    backImage: "/brand/rail/designed/butterfly-cream-back.png",
    colorAccent: "#ffffff",
    href: "/product/butterfly-hoodie",
    railItem: findRail("butterfly-hoodie"),
  },
  {
    id: "grey-crimson",
    name: "Crimson Maple White",
    price: "TND 89",
    image: "/brand/rail/designed/crimson-maple-white-front.png",
    backImage: "/brand/rail/designed/crimson-maple-white-back.png",
    colorAccent: "#e5e5e5",
    href: "/product/crimson-maple-white-hoodie",
    railItem: findRail("crimson-maple-white"),
  },
  {
    id: "black-red",
    name: "Midnight Crimson",
    price: "TND 89",
    image: "/brand/rail/designed/crimson-maple-black-front.png",
    backImage: "/brand/rail/designed/crimson-maple-black-back.png",
    colorAccent: "#991b1b",
    href: "/product/crimson-maple-black-hoodie",
    railItem: findRail("crimson-maple-black"),
  },
  {
    id: "black-white",
    name: "Obsidian Branch",
    price: "TND 89",
    image: "/brand/rail/designed/monochrome-blossom-black-front.png",
    backImage: "/brand/rail/designed/monochrome-blossom-black-back.png",
    colorAccent: "#262626",
    href: "/product/black-signature-hoodie",
    railItem: findRail("monochrome-blossom-black"),
  },
  {
    id: "beige-earth",
    name: "Monochrome Blossom White",
    price: "TND 89",
    image: "/brand/rail/designed/monochrome-blossom-white-front.png",
    backImage: "/brand/rail/designed/monochrome-blossom-white-back.png",
    colorAccent: "#d6c7b2",
    href: "/product/monochrome-blossom-hoodie",
    railItem: findRail("monochrome-blossom-white"),
  },
  {
    id: "black-blue",
    name: "Indigo Night Sakura",
    price: "TND 89",
    image: "/brand/rail/designed/blue-sakura-black-front.png",
    backImage: "/brand/rail/designed/blue-sakura-black-back.png",
    colorAccent: "#1e3a8a",
    href: "/product/blue-floral-hoodie",
    railItem: findRail("blue-sakura-hoodie"),
  },
  {
    id: "crimson-back",
    name: "Crimson Back Edition",
    price: "TND 89",
    image: "/brand/rail/designed/crimson-maple-black-back.png",
    backImage: "/brand/rail/designed/crimson-maple-black-front.png",
    colorAccent: "#737373",
    href: "/product/crimson-maple-black-hoodie",
    railItem: findRail("crimson-maple-black"),
  },
];

interface HeroCarousel360Props {
  products?: Array<{ slug: string }>;
  collectionsEnabled?: boolean;
}

export default function HeroCarousel360({
  products,
  collectionsEnabled = true,
}: HeroCarousel360Props = {}) {
  const { lang } = useLang();
  const visibleHoodies = React.useMemo(() => {
    if (!products) return HOODIES;
    const activeSlugs = new Set(products.map((p) => p.slug));
    return HOODIES.filter((h) => activeSlugs.has(h.href.replace(/^\/product\//, "")));
  }, [products]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [inspectIdx, setInspectIdx] = useState<number | null>(null);
  const [showVideo, setShowVideo] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const dragStartX = useRef<number | null>(null);
  const lastPointerX = useRef<number | null>(null);
  const lastPointerTime = useRef<number>(0);
  const activePointerId = useRef<number | null>(null);
  // A swipe that rotated the rail must not fall through to the hoodie tap handler.
  const suppressClickRef = useRef(false);
  // Pointer capture is claimed only once the gesture is clearly a drag, so a
  // plain tap on a hoodie still delivers its click event.
  const capturedRef = useRef(false);
  const dragAccumRef = useRef(0);
  const steppedRef = useRef(false);
  const DRAG_STEP = 72; // px of travel per garment while swiping

  // 60fps spring-pendulum physics refs (zero React re-renders during sway)
  const hangerRefs = useRef<Array<HTMLDivElement | null>>([]);
  const tagRefs = useRef<Array<HTMLDivElement | null>>([]);
  const mobileHangerRefs = useRef<Array<HTMLDivElement | null>>([]);
  const mobileTagRefs = useRef<Array<HTMLDivElement | null>>([]);
  const physRef = useRef({
    swing: new Array(HOODIES.length).fill(0) as number[],
    vswing: new Array(HOODIES.length).fill(0) as number[],
    tag: new Array(HOODIES.length).fill(0) as number[],
    vtag: new Array(HOODIES.length).fill(0) as number[],
    raf: 0,
    last: 0,
  });

  useEffect(() => {
    const updateSize = () => setIsMobile(window.innerWidth < 768);
    updateSize();
    window.addEventListener("resize", updateSize);
    return () => {
      window.removeEventListener("resize", updateSize);
      if (physRef.current.raf) cancelAnimationFrame(physRef.current.raf);
    };
  }, []);

  const total = visibleHoodies.length || 1;
  const safeActiveIndex = activeIndex % total;
  const radiusX = isMobile ? 140 : 255;
  const radiusY = isMobile ? 16 : 22;

  const stepPhysics = (now: number) => {
    const p = physRef.current;
    const dt = p.last ? Math.min(0.032, (now - p.last) / 1000) : 0.016;
    p.last = now;

    // Pendulum spring constants (matching ClothingRailHero feel)
    const k = 30; // restoring stiffness
    const d = 4.2; // damping — settles faster, less aggressive sway
    const tk = 52; // price tag stiffness
    const td = 5.4; // price tag damping

    let busy = false;
    for (let i = 0; i < HOODIES.length; i++) {
      // Main garment pendulum
      const a = -k * p.swing[i] - d * p.vswing[i];
      p.vswing[i] += a * dt;
      p.swing[i] += p.vswing[i] * dt;

      // Price tag secondary pendulum coupled to garment acceleration
      const ta = -tk * p.tag[i] - td * p.vtag[i] - p.vswing[i] * 0.45;
      p.vtag[i] += ta * dt;
      p.tag[i] += p.vtag[i] * dt;

      const el = hangerRefs.current[i];
      if (el) {
        el.style.transform = `rotate(${p.swing[i].toFixed(2)}deg)`;
      }
      const mEl = mobileHangerRefs.current[i];
      if (mEl) {
        mEl.style.transform = `rotate(${p.swing[i].toFixed(2)}deg)`;
      }
      const tagEl = tagRefs.current[i];
      if (tagEl) {
        tagEl.style.transform = `rotate(${(-12 + p.tag[i]).toFixed(2)}deg)`;
      }
      const mTagEl = mobileTagRefs.current[i];
      if (mTagEl) {
        mTagEl.style.transform = `rotate(${(-12 + p.tag[i]).toFixed(2)}deg)`;
      }

      if (
        Math.abs(p.swing[i]) > 0.03 ||
        Math.abs(p.vswing[i]) > 0.06 ||
        Math.abs(p.tag[i]) > 0.04 ||
        Math.abs(p.vtag[i]) > 0.08
      ) {
        busy = true;
      }
    }

    if (busy) {
      p.raf = requestAnimationFrame(stepPhysics);
    } else {
      p.raf = 0;
      p.last = 0;
      for (let i = 0; i < HOODIES.length; i++) {
        p.swing[i] = 0;
        p.vswing[i] = 0;
        p.tag[i] = 0;
        p.vtag[i] = 0;
        const el = hangerRefs.current[i];
        if (el) el.style.transform = "rotate(0deg)";
        const mEl = mobileHangerRefs.current[i];
        if (mEl) mEl.style.transform = "rotate(0deg)";
        const tagEl = tagRefs.current[i];
        if (tagEl) tagEl.style.transform = "rotate(-12deg)";
        const mTagEl = mobileTagRefs.current[i];
        if (mTagEl) mTagEl.style.transform = "rotate(-12deg)";
      }
    }
  };

  const kickPhysics = () => {
    const p = physRef.current;
    if (!p.raf) {
      p.last = 0;
      p.raf = requestAnimationFrame(stepPhysics);
    }
  };

  const impulse = (idx: number, amount: number, ripple = false) => {
    const p = physRef.current;
    const i = ((idx % total) + total) % total;
    p.vswing[i] = Math.max(-90, Math.min(90, p.vswing[i] + amount));
    p.vtag[i] = Math.max(-120, Math.min(120, p.vtag[i] - amount * 0.5));
    if (ripple) {
      const prev = (i - 1 + total) % total;
      const next = (i + 1) % total;
      p.vswing[prev] += amount * 0.24;
      p.vswing[next] += amount * 0.24;
    }
    kickPhysics();
  };

  const impulseAll = (amount: number) => {
    for (let i = 0; i < total; i++) {
      physRef.current.vswing[i] += amount * (0.75 + (i % 3) * 0.12);
      physRef.current.vtag[i] -= amount * 0.5;
    }
    kickPhysics();
  };

  const rotateNext = () => {
    impulseAll(-18);
    setActiveIndex((prev) => (prev + 1) % total);
  };
  const rotatePrev = () => {
    impulseAll(18);
    setActiveIndex((prev) => (prev - 1 + total) % total);
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (activePointerId.current !== null) return;
    // Pagination / CTA buttons inside the rack keep their own taps.
    if ((e.target as HTMLElement).closest("button, a")) return;
    activePointerId.current = e.pointerId;
    dragStartX.current = e.clientX;
    lastPointerX.current = e.clientX;
    lastPointerTime.current = performance.now();
    dragAccumRef.current = 0;
    steppedRef.current = false;
    capturedRef.current = false;
    suppressClickRef.current = false;
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (activePointerId.current !== e.pointerId || lastPointerX.current === null) return;
    const now = performance.now();
    const dt = Math.max(8, now - lastPointerTime.current);
    const dx = e.clientX - lastPointerX.current;

    // Claim the pointer only after the gesture proves to be a drag, so a plain
    // tap on a hoodie is not swallowed by pointer capture (which reroutes click).
    if (!capturedRef.current && dragStartX.current !== null && Math.abs(e.clientX - dragStartX.current) > 8) {
      capturedRef.current = true;
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* already released */ }
    }

    // Gentle live sway, proportional to finger speed.
    if (Math.abs(dx) > 2) {
      const vel = Math.max(-14, Math.min(14, (dx / dt) * 7));
      impulseAll(vel);
    }

    // The rail turns progressively under the finger: one garment per step of travel.
    if (capturedRef.current) {
      dragAccumRef.current += dx;
      while (Math.abs(dragAccumRef.current) > DRAG_STEP) {
        const dir = Math.sign(dragAccumRef.current);
        dragAccumRef.current -= dir * DRAG_STEP;
        steppedRef.current = true;
        suppressClickRef.current = true;
        if (dir > 0) rotatePrev();
        else rotateNext();
      }
    }

    lastPointerX.current = e.clientX;
    lastPointerTime.current = now;
  };

  const handlePointerUp = (e: React.PointerEvent, cancelled = false) => {
    if (activePointerId.current !== e.pointerId) return;
    activePointerId.current = null;
    lastPointerX.current = null;
    if (capturedRef.current && e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { /* already released */ }
    }
    capturedRef.current = false;
    if (dragStartX.current !== null) {
      const delta = e.clientX - dragStartX.current;
      // A quick flick that never crossed a full step still advances one garment.
      if (!cancelled && !steppedRef.current && Math.abs(delta) > DRAG_STEP / 2) {
        suppressClickRef.current = true;
        if (delta > 0) rotatePrev();
        else rotateNext();
      }
    }
    dragStartX.current = null;
    dragAccumRef.current = 0;
    steppedRef.current = false;
  };

  const prevIdx = (safeActiveIndex - 1 + total) % total;
  const nextIdx = (safeActiveIndex + 1) % total;
  const mobileTrio = [
    { hoodie: visibleHoodies[prevIdx], idx: prevIdx, role: "side" as const },
    { hoodie: visibleHoodies[safeActiveIndex], idx: safeActiveIndex, role: "center" as const },
    { hoodie: visibleHoodies[nextIdx], idx: nextIdx, role: "side" as const },
  ].filter((x) => Boolean(x.hoodie));

  return (
    <section
      dir="rtl"
      className="relative min-h-[calc(100dvh-7.5rem)] lg:h-[calc(100vh-8.5rem)] lg:max-h-[780px] w-full overflow-hidden bg-[#14100f] text-white selection:bg-pink-300/30 flex items-center"
    >
      {/* Background Image / Video + Atmospheric Vignette (hide static poster when video is playing) */}
      {!showVideo && (
        <div
          className="absolute inset-0 bg-cover bg-center bg-no-repeat scale-105 opacity-35 lg:opacity-100"
          style={{
            backgroundImage: `url('/videos/sakura-ambient-poster.webp')`,
          }}
        />
      )}
      {showVideo && (
        <video
          autoPlay
          muted
          loop
          playsInline
          poster="/videos/sakura-ambient-poster.webp"
          className="absolute inset-0 h-full w-full object-cover opacity-90"
        >
          <source src="/videos/sakura-ambient.mp4" type="video/mp4" />
        </video>
      )}
      <div
        className="lg:hidden absolute inset-0 pointer-events-none"
        style={{
          background:
            "radial-gradient(circle at 75% 12%, rgba(72, 42, 44, 0.45), transparent 52%), radial-gradient(circle at 20% 48%, rgba(164, 108, 114, 0.28), transparent 58%), linear-gradient(180deg, rgba(16, 12, 12, 0.82) 0%, rgba(18, 13, 13, 0.45) 45%, rgba(14, 11, 11, 0.96) 88%)",
        }}
      />
      <div className="hidden lg:block absolute inset-0 bg-gradient-to-l from-black/75 via-black/45 to-black/80" />
      <div className="hidden lg:block absolute inset-0 bg-gradient-to-t from-[#0d0a0a] via-transparent to-black/60" />

      {/* ================= MOBILE HERO (< lg) ================= */}
      <div
        dir={lang === "tn" ? "rtl" : "ltr"}
        className="lg:hidden relative z-10 w-full max-w-[430px] mx-auto min-h-[calc(100dvh-7.5rem)] flex flex-col justify-between px-5 pt-4 pb-6 gap-5"
      >
        <div className="flex flex-col gap-4">
          {/* Top Season Pill */}
          <div className="flex justify-start">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-[12px] text-white/80 backdrop-blur-md">
              <span className="text-[13px] opacity-90">✦</span>
              <span>{lang === "tn" ? "ربيع / صيف 2026" : "Spring / Summer 2026"}</span>
              <span className="h-1 w-1 rounded-full bg-white/50" />
              <span>{lang === "tn" ? "سلسلة النباتات" : "Botanical Series"}</span>
            </div>
          </div>

          {/* Hero Copy */}
          <div className={lang === "tn" ? "text-right" : "text-left"}>
            <h1
              className="text-[40px] font-extrabold leading-[1.18] tracking-tight text-white mb-2.5"
              style={{ fontFamily: lang === "tn" ? '"arslan_wessam_b", var(--font-arabic), sans-serif' : undefined }}
            >
              {lang === "tn" ? (
                <>
                  أكثر من مجرد
                  <br />
                  دبش.
                </>
              ) : (
                <>
                  More Than Just
                  <br />
                  Clothes.
                </>
              )}
            </h1>
            <p className="text-[14px] font-light leading-[1.7] text-white/75 max-w-[96%]">
              {lang === "tn"
                ? "ستريت وير لجيل جديد. قصّات واسعة من قطن 450 غرام، مزيّنة برسومات الساكورا والفراشات بطباعة عالية الجودة."
                : "Streetwear for a different generation. Oversized 450GSM cotton silhouettes finished with high-definition cherry blossom and butterfly DTF graphic prints."}
            </p>
          </div>

          {/* Action Buttons Stack */}
          <div className="flex flex-col items-start gap-2.5 pt-1">
            <Link
              href="/shop"
              className="inline-flex items-center justify-center gap-3 rounded-full bg-white text-[#14100f] px-7 py-3.5 text-[15px] font-bold shadow-[0_10px_26px_rgba(0,0,0,0.35)] active:scale-95 transition"
            >
              <span>{lang === "tn" ? "إشري توّا" : "Shop Now"}</span>
              <IconArrowLeft className="h-4 w-4" />
            </Link>

            <button
              type="button"
              onClick={() => setShowVideo((v) => !v)}
              className="inline-flex items-center justify-center gap-3 rounded-full border border-white/30 bg-[#161110]/60 text-white py-2.5 pl-5 pr-3 text-[13.5px] font-medium backdrop-blur-md active:scale-95 transition cursor-pointer"
            >
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-white text-[#14100f]">
                <IconPlayerPlay className="h-3 w-3 fill-current" />
              </span>
              <span>
                {showVideo
                  ? lang === "tn"
                    ? "رجّع التصويرة"
                    : "Switch to Photo"
                  : lang === "tn"
                  ? "فيديو بكل التصويرة"
                  : "Play Full Video"}
              </span>
            </button>
          </div>

          {/* 360° Orbital Showcase (Mobile placement using full 3D, blur, metallic rail & physics) */}
          <div
            dir="ltr"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={(e) => handlePointerUp(e, true)}
            className="relative mt-1 -mx-5 flex flex-col items-center justify-center select-none touch-pan-y"
          >
            <div
              className="relative flex h-[290px] w-full items-center justify-center"
              style={{ perspective: "900px", perspectiveOrigin: "50% 8%" }}
            >
              {/* Front Metallic Arc Only — the back half of the rail is hidden. */}
              <svg
                viewBox="0 0 760 400"
                className="pointer-events-none absolute inset-0 z-[12] h-full w-full overflow-visible"
              >
                <defs>
                  <linearGradient id="rg-m" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0" stopColor="#d4cdd0" />
                    <stop offset="0.08" stopColor="#ffffff" />
                    <stop offset="0.2" stopColor="#8f888b" />
                    <stop offset="0.34" stopColor="#e6e1e3" />
                    <stop offset="0.48" stopColor="#9a9396" />
                    <stop offset="0.6" stopColor="#ffffff" />
                    <stop offset="0.76" stopColor="#8f888b" />
                    <stop offset="0.92" stopColor="#ffffff" />
                    <stop offset="1" stopColor="#d4cdd0" />
                  </linearGradient>
                </defs>
                <path
                  d="M 44 68 A 336 32 0 0 0 716 68"
                  fill="none"
                  stroke="#2a2326"
                  strokeOpacity="0.75"
                  strokeWidth="10"
                  strokeLinecap="round"
                />
                <path
                  d="M 44 68 A 336 32 0 0 0 716 68"
                  fill="none"
                  stroke="url(#rg-m)"
                  strokeWidth="6"
                  strokeLinecap="round"
                />
                <path
                  d="M 44 66.5 A 336 32 0 0 0 716 66.5"
                  fill="none"
                  stroke="#ffffff"
                  strokeOpacity="0.9"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
              </svg>

              {/* Front Metallic Arc Overlay */}
              <svg
                viewBox="0 0 760 400"
                className="pointer-events-none absolute inset-0 z-[26] h-full w-full overflow-visible"
              >
                <path
                  d="M 44 68 A 336 32 0 0 0 716 68"
                  fill="none"
                  stroke="#2a2326"
                  strokeOpacity="0.75"
                  strokeWidth="10"
                  strokeLinecap="round"
                />
                <path
                  d="M 44 68 A 336 32 0 0 0 716 68"
                  fill="none"
                  stroke="url(#rg-m)"
                  strokeWidth="6"
                  strokeLinecap="round"
                />
                <path
                  d="M 44 66.5 A 336 32 0 0 0 716 66.5"
                  fill="none"
                  stroke="#ffffff"
                  strokeOpacity="0.9"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
              </svg>

              {/* Orbiting Hoodies with Blur, 3D rotateY & Spring-Pendulum Physics */}
              {visibleHoodies.map((hoodie, idx) => {
                let offset = (idx - safeActiveIndex + total) % total;
                if (offset > total / 2) offset -= total;

                const angle = (offset / total) * Math.PI * 2;
                const d = (Math.cos(angle) + 1) / 2;
                const x = Math.sin(angle) * 140;
                const y = (d * 2 - 1) * 16;

                const scale = 0.62 + 0.42 * d;
                const rotateYDeg =
                  Math.sign(Math.sin(angle)) * Math.pow(Math.abs(Math.sin(angle)), 1.8) * 32;
                const zIndex = Math.round(d * 40) + 10;
                const brightness = 0.5 + 0.5 * d;
                const blurPx = Math.pow(1 - d, 1.5) * 2.4;
                const isCenter = offset === 0;

                return (
                  <div
                    key={`m-${hoodie.id}`}
                    onPointerDown={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      const side = e.clientX < rect.left + rect.width / 2 ? 1 : -1;
                      impulse(idx, side * 30, true);
                    }}
                    onClick={() => {
                      if (suppressClickRef.current) { suppressClickRef.current = false; return; }
                      impulse(idx, (idx % 2 === 0 ? 1 : -1) * 24, true);
                      if (isCenter) {
                        setInspectIdx(idx);
                      } else {
                        setActiveIndex(idx);
                      }
                    }}
                    style={{
                      transform: `translate3d(${x}px, ${y}px, 0) rotateY(${rotateYDeg.toFixed(1)}deg) scale(${scale.toFixed(3)})`,
                      zIndex,
                      filter: `brightness(${brightness.toFixed(2)}) blur(${blurPx.toFixed(2)}px)`,
                    }}
                    className="group absolute top-[46px] flex cursor-pointer flex-col items-center transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                  >
                    <div
                      ref={(el) => {
                        mobileHangerRefs.current[idx] = el;
                      }}
                      style={{ transformOrigin: "50% 4px" }}
                      className="relative flex flex-col items-center will-change-transform"
                    >
                      <div className="h-4 w-1 rounded-full bg-gradient-to-b from-neutral-200 to-neutral-500 shadow" />

                      <div
                        ref={(el) => {
                          mobileTagRefs.current[idx] = el;
                        }}
                        style={{ transformOrigin: "50% 0%", transform: "rotate(-12deg)" }}
                        className={`absolute top-[60px] right-7 z-20 inline-flex items-center gap-1 rounded-[4px] bg-white/95 px-2 py-0.5 text-[9.5px] font-extrabold tracking-tight text-neutral-900 shadow-[0_4px_12px_rgba(0,0,0,0.45)] ring-1 ring-black/10 will-change-transform ${
                          isCenter ? "opacity-100" : "opacity-90"
                        }`}
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-neutral-400 ring-1 ring-neutral-700" aria-hidden="true" />
                        <span>{hoodie.price}</span>
                      </div>

                      <div className="relative h-[185px] w-[150px]">
                        <img
                          src={getOptimizedSrc(hoodie.image, 480)}
                          srcSet={getOptimizedSrcSet(hoodie.image) || undefined}
                          sizes="150px"
                          alt={hoodie.name}
                          draggable={false}
                          decoding="async"
                          className="h-full w-full object-contain drop-shadow-[0_22px_28px_rgba(0,0,0,0.85)]"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Selected centred hoodie name + progress indicator */}
            <div className="relative z-20 mt-1 flex flex-col items-center gap-2 text-center">
              <p className="text-[9.5px] uppercase tracking-[0.3em] text-white/45">
                {lang === "tn" ? "القطعة المختارة" : "Selected piece"}
              </p>
              <p
                key={safeActiveIndex}
                className="max-w-[280px] text-[15px] font-semibold leading-tight text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.7)]"
              >
                {visibleHoodies[safeActiveIndex]?.name}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={rotatePrev}
                  aria-label="Previous hoodie"
                  className="p-1 text-white/50 transition hover:text-white"
                >
                  <IconChevronLeft className="h-3.5 w-3.5" />
                </button>
                <div className="flex items-center gap-1.5">
                  {visibleHoodies.slice(0, 5).map((item, idx) => {
                    const isActive = safeActiveIndex % Math.min(5, total) === idx;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setActiveIndex(idx)}
                        aria-label={`Select ${item.name}`}
                        className={`h-2 rounded-full transition-all duration-300 ${
                          isActive
                            ? "w-2.5 bg-white shadow-[0_0_8px_rgba(255,255,255,0.9)]"
                            : "w-2 border border-white/40 bg-transparent hover:border-white"
                        }`}
                      />
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={rotateNext}
                  aria-label="Next hoodie"
                  className="p-1 text-white/50 transition hover:text-white"
                >
                  <IconChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Full-width Browse Pieces CTA */}
        <div className="pt-2">
          <Link
            href={collectionsEnabled ? "/collections" : "/shop"}
            className="flex w-full items-center justify-center rounded-full border border-white/30 bg-white/5 px-6 py-3.5 text-[14.5px] font-medium text-white backdrop-blur-md transition hover:bg-white/10"
          >
            {lang === "tn" ? "تصفّح بقية القطع" : "Browse All Pieces"}
          </Link>
        </div>
      </div>

      {/* ================= DESKTOP HERO (>= lg, UNCHANGED) ================= */}
      <div className="hidden lg:grid relative z-10 mx-auto w-full max-w-[1440px] items-center gap-8 px-14 py-6 lg:grid-cols-12">
        {/* RIGHT COLUMN (Always Right): Editorial Copy & CTAs */}
        <div
          dir={lang === "tn" ? "rtl" : "ltr"}
          className={`flex flex-col lg:col-span-5 ${
            lang === "tn" ? "items-start text-right lg:pr-4" : "items-start text-left lg:pl-4"
          }`}
        >
          {/* Season Pill */}
          <div className="mb-3 sm:mb-5 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1 text-[11px] sm:text-xs font-medium tracking-wide text-white/90 backdrop-blur-md">
            <IconSparkles className="h-3.5 w-3.5 text-pink-300" />
            <span>{lang === "tn" ? "ربيع / صيف 2026" : "Spring / Summer 2026"}</span>
            <span className="text-white/40">•</span>
            <span>{lang === "tn" ? "سلسلة النباتات" : "Botanical Series"}</span>
          </div>

          {/* Main Headline (arslan_wessam_b title, larger scale) */}
          <h1
            className="text-5xl font-black leading-[1.08] tracking-tight text-white drop-shadow-[0_4px_24px_rgba(0,0,0,0.65)] sm:text-6xl xl:text-[4.75rem]"
            style={{ fontFamily: lang === "tn" ? '"arslan_wessam_b", var(--font-arabic), sans-serif' : undefined }}
          >
            {lang === "tn" ? (
              <>
                أكثر من مجرد
                <br />
                دبش.
              </>
            ) : (
              <>
                More Than Just
                <br />
                Clothes.
              </>
            )}
          </h1>

          {/* Subtitle */}
          <p className="mt-3 sm:mt-4 max-w-md text-sm leading-relaxed text-white/80 sm:text-base">
            {lang === "tn"
              ? "ستريت وير لجيل جديد. قصّات واسعة من قطن 450 غرام، مزيّنة برسومات الساكورا والفراشات بطباعة عالية الجودة."
              : "Streetwear for a different generation. Oversized 450GSM cotton silhouettes finished with high-definition cherry blossom and butterfly DTF graphic prints."}
          </p>

          {/* Primary & Secondary CTAs */}
          <div className="mt-5 sm:mt-6 flex flex-wrap items-center gap-3">
            <Link
              href="/shop"
              className="group inline-flex items-center gap-2.5 rounded-full bg-white px-6 py-3 text-xs sm:text-sm font-bold text-neutral-950 shadow-[0_0_30px_rgba(255,255,255,0.25)] transition-all hover:scale-[1.03] hover:bg-pink-50 active:scale-95"
            >
              <span>{lang === "tn" ? "إشري توّا" : "Shop Now"}</span>
              <IconArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-1" />
            </Link>

            {collectionsEnabled && (
              <Link
                href="/collections"
                className="rounded-full border border-white/20 bg-white/5 px-6 py-3 text-xs sm:text-sm font-semibold text-white backdrop-blur-md transition-all hover:border-white/40 hover:bg-white/15"
              >
                {lang === "tn" ? "المجموعات" : "Collections"}
              </Link>
            )}
          </div>

          {/* Video Button */}
          <button
            type="button"
            onClick={() => setShowVideo((v) => !v)}
            className="mt-3 sm:mt-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/40 px-4 py-1.5 text-xs font-medium text-white/85 backdrop-blur-md transition hover:border-white/30 hover:text-white cursor-pointer"
          >
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white text-black">
              <IconPlayerPlay className="h-2.5 w-2.5 fill-current" />
            </span>
            <span>
              {showVideo
                ? lang === "tn"
                  ? "رجّع التصويرة"
                  : "Switch to Photo"
                : lang === "tn"
                ? "فيديو بكل التصويرة"
                : "Play Full Video"}
            </span>
          </button>
        </div>

        {/* LEFT COLUMN (Always Left): 3D 360° Circular Clothing Rack */}
        <div
          dir="ltr"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={(e) => handlePointerUp(e, true)}
          className="relative flex flex-col items-center justify-center select-none lg:col-span-7 touch-pan-y"
        >
          {/* Rack Header */}
          <div className="mb-1 text-center">
            <p className="text-[11px] sm:text-xs font-medium tracking-wider text-white/60">
              {lang === "tn"
                ? "رفّ الدبش • كبسولة تفاعلية"
                : "Physical Garment Rail • Interactive Capsule"}
            </p>
            <h2
              className="mt-0.5 text-2xl font-bold tracking-tight text-white sm:text-3xl"
              style={{ fontFamily: lang === "tn" ? '"arslan_wessam_b", var(--font-arabic), sans-serif' : undefined }}
            >
              {lang === "tn" ? (
                <>
                  رفّ الدبش متاع <span className="font-extrabold tracking-widest">SILK</span>
                </>
              ) : (
                <>
                  The <span className="font-extrabold tracking-widest">SILK</span> Physical Rail
                </>
              )}
            </h2>
          </div>

          {/* 3D Orbit Stage with Perspective */}
          <div
            className="relative flex h-[300px] w-full max-w-[740px] items-center justify-center sm:h-[370px] lg:h-[400px]"
            style={{ perspective: "900px", perspectiveOrigin: "50% 8%" }}
          >
            {/* Back Metallic 3D Elliptical Rail + Motion Arc (SVG) */}
            <svg
              viewBox="0 0 760 400"
              className="pointer-events-none absolute inset-0 z-[12] h-full w-full overflow-visible"
            >
              <defs>
                <linearGradient id="rg" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0" stopColor="#d4cdd0" />
                  <stop offset="0.08" stopColor="#ffffff" />
                  <stop offset="0.2" stopColor="#8f888b" />
                  <stop offset="0.34" stopColor="#e6e1e3" />
                  <stop offset="0.48" stopColor="#9a9396" />
                  <stop offset="0.6" stopColor="#ffffff" />
                  <stop offset="0.76" stopColor="#8f888b" />
                  <stop offset="0.92" stopColor="#ffffff" />
                  <stop offset="1" stopColor="#d4cdd0" />
                </linearGradient>
                <marker
                  id="ah"
                  viewBox="0 0 10 10"
                  refX="5"
                  refY="5"
                  markerWidth="7"
                  markerHeight="7"
                  orient="auto-start-reverse"
                >
                  <path
                    d="M1 8 L5 2 L9 8"
                    fill="none"
                    stroke="#ffffff"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </marker>
              </defs>

              {/* Back half of the rail is intentionally not drawn: only the front arc is visible. */}

              {/* Bottom 360° Curved Motion Arc with Arrowheads */}
              <path
                d="M 32 332 L 32 340 A 348 44 0 0 0 728 340 L 728 332"
                fill="none"
                stroke="rgba(255,255,255,0.5)"
                strokeWidth="1.4"
                markerStart="url(#ah)"
                markerEnd="url(#ah)"
              />
            </svg>

            {/* Front Arc Overlay (passes cleanly in front of rear hoodies, behind front hoodies) */}
            <svg
              viewBox="0 0 760 400"
              className="pointer-events-none absolute inset-0 z-[26] h-full w-full overflow-visible"
            >
              <path
                d="M 60 68 A 320 30 0 0 0 700 68"
                fill="none"
                stroke="#2a2326"
                strokeOpacity="0.75"
                strokeWidth="9"
                strokeLinecap="round"
              />
              <path
                d="M 60 68 A 320 30 0 0 0 700 68"
                fill="none"
                stroke="url(#rg)"
                strokeWidth="5.5"
                strokeLinecap="round"
              />
              <path
                d="M 60 66.5 A 320 30 0 0 0 700 66.5"
                fill="none"
                stroke="#ffffff"
                strokeOpacity="0.9"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>

            {/* Orbiting Hoodies */}
            {visibleHoodies.map((hoodie, idx) => {
              let offset = (idx - safeActiveIndex + total) % total;
              if (offset > total / 2) offset -= total;

              const angle = (offset / total) * Math.PI * 2;
              const d = (Math.cos(angle) + 1) / 2; // 0 = back center, 1 = front center
              const x = Math.sin(angle) * radiusX;
              const y = (d * 2 - 1) * radiusY;

              const scale = 0.6 + 0.44 * d;
              const rotateYDeg =
                Math.sign(Math.sin(angle)) * Math.pow(Math.abs(Math.sin(angle)), 1.8) * 32;
              const zIndex = Math.round(d * 40) + 10;
              const brightness = 0.5 + 0.5 * d;
              const blurPx = Math.pow(1 - d, 1.5) * 2.4;
              const isCenter = offset === 0;

              return (
                <div
                  key={hoodie.id}
                  onPointerEnter={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const side = e.clientX < rect.left + rect.width / 2 ? 1 : -1;
                    impulse(idx, side * 20, true);
                  }}
                  onPointerDown={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const side = e.clientX < rect.left + rect.width / 2 ? 1 : -1;
                    impulse(idx, side * 30, true);
                  }}
                  onClick={() => {
                    if (suppressClickRef.current) { suppressClickRef.current = false; return; }
                    impulse(idx, (idx % 2 === 0 ? 1 : -1) * 24, true);
                    if (isCenter) {
                      setInspectIdx(idx);
                    } else {
                      setActiveIndex(idx);
                    }
                  }}
                  style={{
                    transform: `translate3d(${x}px, ${y}px, 0) rotateY(${rotateYDeg.toFixed(1)}deg) scale(${scale.toFixed(3)})`,
                    zIndex,
                    filter: `brightness(${brightness.toFixed(2)}) blur(${blurPx.toFixed(2)}px)`,
                  }}
                  className="group absolute top-[46px] sm:top-[58px] flex cursor-pointer flex-col items-center transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                >
                  {/* Swinging Hanger Assembly (pivots from top hook) */}
                  <div
                    ref={(el) => {
                      hangerRefs.current[idx] = el;
                    }}
                    style={{ transformOrigin: "50% 4px" }}
                    className="relative flex flex-col items-center will-change-transform"
                  >
                    {/* Metal Hanger Hook */}
                    <div className="h-4 sm:h-5 w-1 rounded-full bg-gradient-to-b from-neutral-200 to-neutral-500 shadow" />

                    {/* Price Tag pierced/pinned onto the hoodie chest/shoulder */}
                    <div
                      ref={(el) => {
                        tagRefs.current[idx] = el;
                      }}
                      style={{ transformOrigin: "50% 0%", transform: "rotate(-12deg)" }}
                      className={`absolute top-[62px] sm:top-[76px] right-7 sm:right-9 z-20 inline-flex items-center gap-1 rounded-[4px] bg-white/95 px-2 py-0.5 text-[9.5px] sm:text-[10px] font-extrabold tracking-tight text-neutral-900 shadow-[0_4px_12px_rgba(0,0,0,0.45)] ring-1 ring-black/10 will-change-transform ${
                        isCenter ? "opacity-100" : "opacity-90"
                      }`}
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-neutral-400 ring-1 ring-neutral-700" aria-hidden="true" />
                      <span>{hoodie.price}</span>
                    </div>

                    {/* Transparent Hoodie Render */}
                    <div className="relative h-[185px] w-[150px] sm:h-[245px] sm:w-[200px] lg:h-[260px] lg:w-[215px]">
                      <img
                        src={getOptimizedSrc(hoodie.image, 800)}
                        srcSet={getOptimizedSrcSet(hoodie.image) || undefined}
                        sizes="215px"
                        alt={hoodie.name}
                        draggable={false}
                        decoding="async"
                        className="h-full w-full object-contain drop-shadow-[0_22px_28px_rgba(0,0,0,0.85)]"
                      />
                    </div>
                  </div>
                </div>
              );
            })}

          </div>

          {/* Name of the selected centred hoodie */}
          <div className="mb-1.5 flex flex-col items-center text-center">
            <p className="text-[9.5px] uppercase tracking-[0.3em] text-white/45">
              {lang === "tn" ? "القطعة المختارة" : "Selected piece"}
            </p>
            <p
              key={safeActiveIndex}
              className="mt-1 max-w-[320px] text-base font-semibold leading-tight tracking-tight text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.75)] sm:text-[17px]"
            >
              {visibleHoodies[safeActiveIndex]?.name}
            </p>
          </div>

          {/* 360° View Label & Pagination Controls */}
          <div className="mt-1 flex flex-col items-center gap-2.5">
            <div className="flex items-center gap-3 text-[11px] font-semibold tracking-[0.22em] text-white/75">
              <button
                type="button"
                onClick={rotatePrev}
                aria-label="Previous hoodie"
                className="rounded-full p-1 transition hover:bg-white/10 hover:text-white"
              >
                <IconChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span>360° VIEW</span>
              <button
                type="button"
                onClick={rotateNext}
                aria-label="Next hoodie"
                className="rounded-full p-1 transition hover:bg-white/10 hover:text-white"
              >
                <IconChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Pagination Dots */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={rotatePrev}
                className="p-1 text-white/50 transition hover:text-white"
                aria-label="Previous slide"
              >
                <IconChevronLeft className="h-3.5 w-3.5" />
              </button>

              <div className="flex items-center gap-1.5">
                {visibleHoodies.slice(0, 5).map((item, idx) => {
                  const isActive = safeActiveIndex % Math.min(5, total) === idx;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveIndex(idx)}
                      aria-label={`Select ${item.name}`}
                      className={`h-2 rounded-full transition-all duration-300 ${
                        isActive
                          ? "w-2.5 bg-white shadow-[0_0_8px_rgba(255,255,255,0.9)]"
                          : "w-2 border border-white/40 bg-transparent hover:border-white"
                      }`}
                    />
                  );
                })}
              </div>

              <button
                type="button"
                onClick={rotateNext}
                className="p-1 text-white/50 transition hover:text-white"
                aria-label="Next slide"
              >
                <IconChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setInspectIdx(safeActiveIndex);
              }}
              className="mt-1 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-1.5 text-[11px] font-semibold text-white backdrop-blur-md transition hover:bg-white hover:text-black cursor-pointer"
            >
              <span>{lang === "tn" ? "شوف التفاصيل متاع القطعة" : "Inspect Hoodie Details"}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Old Rail 3D Inspection Detail Modal */}
      {inspectIdx !== null && visibleHoodies[inspectIdx] && (
        <Detail
          uid="hero-360"
          item={visibleHoodies[inspectIdx].railItem}
          index={inspectIdx}
          total={total}
          hanger="matte"
          labels={DEFAULT_LABELS}
          reduced={false}
          source={() => hangerRefs.current[inspectIdx]?.getBoundingClientRect() ?? null}
          onLift={() => {}}
          onClose={() => {
            const idx = inspectIdx;
            setInspectIdx(null);
            impulse(idx, (idx % 2 === 0 ? 1 : -1) * 22, true);
          }}
        />
      )}
    </section>
  );
}
