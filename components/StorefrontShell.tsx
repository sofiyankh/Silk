"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { CartProvider } from "@/lib/cart-context";
import { LanguageProvider, useLang } from "@/lib/i18n";
import { AnnouncementBar } from "@/components/AnnouncementBar";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { SmoothScroll } from "@/components/SmoothScroll";
import { DropPopup } from "@/components/DropPopup";
import { buildCountdownHtml } from "@/lib/launch-page";
import {
  isBrandGateActive,
  type PublicStorefrontSettings,
} from "@/lib/storefront-settings";

const CartDrawer = dynamic(
  () => import("@/components/CartDrawer").then((m) => m.CartDrawer),
  { ssr: false }
);

function StorefrontInner({
  children,
  isStudio,
  studioEnabled,
  collectionsEnabled,
}: {
  children: React.ReactNode;
  isStudio: boolean;
  studioEnabled: boolean;
  collectionsEnabled: boolean;
}) {
  const { lang } = useLang();
  return (
    <div
      data-lang={lang}
      dir={lang === "tn" ? "rtl" : "ltr"}
      className="min-h-screen flex flex-col bg-silk-bg text-silk-black antialiased"
    >
      {!isStudio && <AnnouncementBar />}
      <Navbar
        studioEnabled={studioEnabled}
        collectionsEnabled={collectionsEnabled}
      />
      <main className="flex-1">{children}</main>
      {!isStudio && <Footer collectionsEnabled={collectionsEnabled} />}
      <CartDrawer />
      <DropPopup />
    </div>
  );
}

export function StorefrontShell({
  children,
  initialSettings,
}: {
  children: React.ReactNode;
  initialSettings: PublicStorefrontSettings;
}) {
  const pathname = usePathname();
  const isAdmin = pathname.startsWith("/admin");
  const isStudio = pathname.startsWith("/studio");
  // Drop pages render their own countdown; they must stay reachable so the
  // launch gate never traps visitors away from them.
  const isDropPage = pathname === "/drop" || pathname.startsWith("/drop/");
  // Seeded from the server render, so the first paint is already the right UI.
  const [settings, setSettings] = useState<PublicStorefrontSettings>(initialSettings);

  useEffect(() => {
    if (isAdmin) return;

    let active = true;
    fetch("/api/settings/public", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) setSettings(data as PublicStorefrontSettings);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [isAdmin]);

  // For Admin views: render pure admin shell with NO storefront navbar, announcement bar, or footer!
  if (isAdmin) {
    return (
      <div className="min-h-screen bg-[#121212] text-[#f0f0f0] antialiased">
        {children}
      </div>
    );
  }

  // Brand not launched yet: the countdown page takes over the entire UI.
  if (isBrandGateActive(settings) && !isDropPage) {
    const html =
      settings.brandLaunchHtml?.trim() ||
      buildCountdownHtml({
        eyebrow: "SILK",
        title: "The brand is launching soon",
        targetIso: settings.brandLaunchAt || "",
      });

    return (
      <iframe
        title="SILK launch countdown"
        srcDoc={html}
        // Dark backdrop so the moment before the countdown paints is not a
        // white flash over the shop.
        className="fixed inset-0 h-screen w-screen border-0 bg-[#0d0d0d]"
      />
    );
  }

  // For Customer Storefront: render standard e-commerce shell (omit Footer on /studio)
  return (
    <SmoothScroll>
      <LanguageProvider>
        <CartProvider>
          <StorefrontInner
            isStudio={isStudio}
            studioEnabled={settings.studioEnabled !== false}
            collectionsEnabled={settings.collectionsEnabled !== false}
          >
            {children}
          </StorefrontInner>
        </CartProvider>
      </LanguageProvider>
    </SmoothScroll>
  );
}
