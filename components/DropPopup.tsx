"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { X, ArrowRight } from "@/components/icons";

type ActiveDrop = {
  slug: string;
  title: string;
  targetAt: string | null;
  blurUntilLaunch?: boolean;
  popupTitle: string | null;
  popupText: string | null;
  popupImage: string | null;
};

function useCountdown(targetIso: string | null) {
  const target = targetIso ? Date.parse(targetIso) : Number.NaN;
  const [remaining, setRemaining] = useState(() =>
    Number.isFinite(target) ? Math.max(target - Date.now(), 0) : 0
  );

  useEffect(() => {
    if (!Number.isFinite(target)) return;
    const id = window.setInterval(() => {
      setRemaining(Math.max(target - Date.now(), 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [target]);

  if (!Number.isFinite(target)) return null;

  const totalSeconds = Math.floor(remaining / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, "0");

  return {
    text: `${pad(days)}d ${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`,
    remaining,
  };
}

export function DropPopup() {
  const pathname = usePathname();
  const [drop, setDrop] = useState<ActiveDrop | null>(null);
  const [view, setView] = useState<"popup" | "collapsed">("popup");
  const [dismissed, setDismissed] = useState(false);
  const countdown = useCountdown(drop?.targetAt ?? null);

  useEffect(() => {
    try {
      if (sessionStorage.getItem("silk_drop_dismissed") === "1") {
        setDismissed(true);
      }
    } catch {}
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/drops/active", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.drop) return;
        setDrop(data.drop as ActiveDrop);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  const expanded = Boolean(drop) && view === "popup";

  // Lock the page while the popup is open, then put the reader back exactly
  // where they were when they collapse it to the corner.
  useEffect(() => {
    if (!expanded) return;
    const scrollY = window.scrollY;
    const previousOverflow = document.body.style.overflow;
    const previousPadding = document.body.style.paddingRight;
    const scrollbarGap = window.innerWidth - document.documentElement.clientWidth;

    document.body.style.overflow = "hidden";
    if (scrollbarGap > 0) document.body.style.paddingRight = `${scrollbarGap}px`;
    window.dispatchEvent(
      new CustomEvent("silk-scroll-lock", { detail: { locked: true } })
    );

    return () => {
      document.body.style.overflow = previousOverflow;
      document.body.style.paddingRight = previousPadding;
      window.scrollTo(0, scrollY);
      window.dispatchEvent(
        new CustomEvent("silk-scroll-lock", { detail: { locked: false } })
      );
    };
  }, [expanded]);

  // The announcement stays on the site until it is switched off in the admin
  // panel, so closing only collapses it to the corner card.
  const collapse = () => setView("collapsed");
  const expand = () => setView("popup");

  useEffect(() => {
    if (!expanded) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") collapse();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [expanded]);

  const hideOnRoute =
    pathname.startsWith("/studio") ||
    pathname.startsWith("/checkout") ||
    pathname.startsWith("/cart");

  if (!drop || dismissed || hideOnRoute) return null;

  const dismissAll = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setDismissed(true);
    try {
      sessionStorage.setItem("silk_drop_dismissed", "1");
    } catch {}
  };

  const artworkBlurred =
    Boolean(drop.blurUntilLaunch) && countdown !== null && countdown.remaining > 0;
  const title = drop.popupTitle || drop.title || drop.slug;

  if (!expanded) {
    return (
      <div className="fixed right-3 bottom-3 z-30 sm:right-5 sm:bottom-5 max-w-[240px]">
        <div
          role="button"
          tabIndex={0}
          aria-label="Open drop announcement"
          onClick={expand}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              expand();
            }
          }}
          className="group relative cursor-pointer overflow-hidden rounded-lg border border-white/15 bg-silk-black/90 backdrop-blur-md text-white shadow-xl transition hover:border-white/35"
        >
          <div className="flex items-center gap-2.5 px-3 py-2">
            <div className="min-w-0 flex-1">
              <span className="block text-[8px] uppercase tracking-[0.25em] text-white/55">
                New drop
              </span>
              <p className="truncate text-xs font-bold uppercase leading-tight tracking-tight">
                {title}
              </p>
              {countdown && (
                <p className="truncate text-[10px] font-mono text-white/75">
                  {countdown.text}
                </p>
              )}
            </div>
            <Link
              href={`/drop/${drop.slug}`}
              onClick={(event) => event.stopPropagation()}
              aria-label="View the drop"
              className="shrink-0 rounded border border-white/25 p-1.5 text-white/80 transition-colors hover:bg-white hover:text-silk-black"
            >
              <ArrowRight size={12} />
            </Link>
            <button
              type="button"
              onClick={dismissAll}
              aria-label="Dismiss drop announcement"
              className="shrink-0 rounded p-1 text-white/60 hover:bg-white/15 hover:text-white transition"
            >
              <X size={12} />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 sm:p-6">
      <button
        type="button"
        aria-label="Collapse drop announcement"
        onClick={collapse}
        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title || "Drop announcement"}
        className={`relative flex max-h-[calc(100dvh-2rem)] w-full max-w-[720px] flex-col overflow-y-auto border border-white/15 bg-silk-black text-white shadow-2xl ${
          drop.popupImage ? "sm:h-[calc(100dvh-3rem)]" : ""
        }`}
      >
        {drop.popupImage && (
          <div className="relative h-64 w-full shrink-0 overflow-hidden sm:h-auto sm:min-h-[240px] sm:flex-1">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={drop.popupImage}
              alt={title}
              className={`h-full w-full object-cover transition-all duration-700 ${
                artworkBlurred ? "blur-md" : ""
              }`}
              loading="lazy"
            />
            {artworkBlurred && (
              <span className="pointer-events-none absolute inset-0 flex items-end justify-center bg-gradient-to-t from-black/60 to-transparent pb-2.5">
                <span className="text-[9px] uppercase tracking-[0.3em] text-white/85">
                  Artwork revealed at launch
                </span>
              </span>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={collapse}
          aria-label="Collapse drop announcement"
          className="absolute top-2 right-2 rounded-full bg-black/40 p-1.5 text-white/70 transition hover:bg-black/60 hover:text-white"
        >
          <X size={14} />
        </button>

        <div className="shrink-0 space-y-3 p-6 sm:p-8">
          <span className="block text-[10px] uppercase tracking-[0.3em] text-white/50">
            New drop
          </span>
          <h3 className="text-xl font-bold uppercase leading-tight tracking-tight sm:text-2xl">
            {title}
          </h3>
          {drop.popupText && (
            <p className="max-w-[52ch] text-[13px] leading-relaxed text-white/65">
              {drop.popupText}
            </p>
          )}
          {countdown && (
            <p className="text-[13px] font-mono tracking-wider text-white/80">
              {countdown.text}
            </p>
          )}
          <Link
            href={`/drop/${drop.slug}`}
            className="inline-flex items-center gap-2 border border-white/30 px-4 py-2.5 text-[10px] font-semibold uppercase tracking-widest transition-colors hover:bg-white hover:text-silk-black"
          >
            View the drop
            <ArrowRight size={12} />
          </Link>
        </div>
      </div>
    </div>
  );
}
