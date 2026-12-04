"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { Search, ShoppingBag, Menu, X } from "@/components/icons";
import { useCart } from "@/lib/cart-context";
import { useLang } from "@/lib/i18n";

export function Navbar() {
  const pathname = usePathname();
  const isStudio = pathname.startsWith("/studio");
  const { itemCount, setIsCartDrawerOpen } = useCart();
  const { lang, toggleLang, t } = useLang();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  return (
    <>
      <header className="sticky top-0 z-40 bg-silk-bg/95 backdrop-blur-md border-b border-silk-border/60 transition-all">
        <div
          dir="ltr"
          className={`max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between relative ${
            isStudio ? "h-[84px] lg:h-[104px]" : "h-20"
          }`}
        >
          {/* Left: Brand Logo */}
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="lg:hidden p-1.5 text-silk-black hover:text-silk-grey transition"
              aria-label={t("Toggle navigation menu")}
            >
              {mobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
            <Link
              href="/"
              className={
                isStudio
                  ? "flex flex-col items-center justify-center gap-1"
                  : "flex flex-col items-start justify-center"
              }
            >
              <div
                className={
                  isStudio
                    ? "relative h-10 w-[70px] sm:h-[52px] sm:w-[90px] lg:h-[60px] lg:w-[104px]"
                    : "relative h-14 w-[170px] sm:h-20 sm:w-[280px] lg:h-28 lg:w-[416px] max-w-[48vw] sm:max-w-none"
                }
              >
                <Image
                  src={
                    isStudio
                      ? "/brand/logo/silk-logo-black-trimmed.webp"
                      : "/brand/logo/silk-logo-black-480w.webp"
                  }
                  alt="Silk Logo"
                  fill
                  sizes={isStudio ? "104px" : "(max-width: 640px) 170px, (max-width: 1024px) 280px, 416px"}
                  className={
                    isStudio ? "object-contain object-center" : "object-contain object-left"
                  }
                  priority
                />
              </div>
              {isStudio && (
                <span
                  className="text-sm sm:text-base text-silk-black leading-none whitespace-nowrap"
                  style={{ fontFamily: "var(--font-handwritten), cursive" }}
                >
                  Studio Design
                </span>
              )}
            </Link>
          </div>

          {/* Center: Desktop Navigation Links (Centered) */}
          <nav className="hidden lg:flex items-center space-x-8 text-[13px] font-medium tracking-[0.12em] uppercase text-silk-charcoal absolute left-1/2 -translate-x-1/2">
            <Link
              href="/shop"
              dir="auto"
              className="hover:text-silk-black transition-colors relative after:content-[''] after:absolute after:bottom-[-4px] after:left-0 after:w-0 after:h-[1.5px] after:bg-silk-black hover:after:w-full after:transition-all"
            >
              {t("Shop")}
            </Link>
            <Link
              href="/collections"
              dir="auto"
              className="hover:text-silk-black transition-colors relative after:content-[''] after:absolute after:bottom-[-4px] after:left-0 after:w-0 after:h-[1.5px] after:bg-silk-black hover:after:w-full after:transition-all"
            >
              {t("Collections")}
            </Link>
            <Link
              href="/studio"
              dir="auto"
              className="hover:text-silk-black transition-colors relative after:content-[''] after:absolute after:bottom-[-4px] after:left-0 after:w-0 after:h-[1.5px] after:bg-silk-black hover:after:w-full after:transition-all"
            >
              {t("Studio 3D")}
            </Link>
            <Link
              href="/about"
              dir="auto"
              className="hover:text-silk-black transition-colors relative after:content-[''] after:absolute after:bottom-[-4px] after:left-0 after:w-0 after:h-[1.5px] after:bg-silk-black hover:after:w-full after:transition-all"
            >
              {t("About")}
            </Link>
            <Link
              href="/contact"
              dir="auto"
              className="hover:text-silk-black transition-colors relative after:content-[''] after:absolute after:bottom-[-4px] after:left-0 after:w-0 after:h-[1.5px] after:bg-silk-black hover:after:w-full after:transition-all"
            >
              {t("Contact")}
            </Link>
          </nav>

          {/* Right: Actions */}
          <div className="flex items-center space-x-3 sm:space-x-4 text-silk-black">
            <button
              type="button"
              onClick={toggleLang}
              className="px-2 py-1 text-[11px] font-bold border border-silk-border bg-white hover:border-silk-black rounded-sm transition cursor-pointer"
              aria-label={t("Switch language")}
              title="تبديل اللغة / Switch Language"
            >
              {lang === "tn" ? "EN" : "دارجة"}
            </button>
            <button
              onClick={() => setSearchOpen(true)}
              className="p-1.5 hover:opacity-60 transition"
              aria-label={t("Search")}
            >
              <Search size={20} strokeWidth={1.75} />
            </button>

            {/* Account creation disabled: CSV direct order model (isolated) */}
            {/* <Link href="/account" className="p-1.5 hover:opacity-60 transition" aria-label={t("Account")}>
              <User size={20} strokeWidth={1.75} />
            </Link> */}

            <button
              onClick={() => setIsCartDrawerOpen(true)}
              className="p-1.5 hover:opacity-60 transition relative"
              aria-label={t("Shopping Cart")}
            >
              <ShoppingBag size={20} strokeWidth={1.75} />
              {itemCount > 0 && (
                <span className="absolute -top-1 -right-1 bg-silk-black text-white text-[10px] w-4 h-4 rounded-full flex items-center justify-center font-semibold">
                  {itemCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Dropdown */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-silk-border bg-silk-bg px-6 py-6 space-y-4 text-sm font-medium tracking-widest uppercase">
            <Link
              href="/shop"
              onClick={() => setMobileMenuOpen(false)}
              className="block text-silk-black hover:text-silk-grey"
            >
              {t("Shop All")}
            </Link>
            <Link
              href="/collections"
              onClick={() => setMobileMenuOpen(false)}
              className="block text-silk-black hover:text-silk-grey"
            >
              {t("Collections")}
            </Link>
            <Link
              href="/studio"
              onClick={() => setMobileMenuOpen(false)}
              className="block text-silk-black hover:text-silk-grey"
            >
              {t("Studio 3D")}
            </Link>
            <Link
              href="/about"
              onClick={() => setMobileMenuOpen(false)}
              className="block text-silk-black hover:text-silk-grey"
            >
              {t("About")}
            </Link>
            <Link
              href="/contact"
              onClick={() => setMobileMenuOpen(false)}
              className="block text-silk-black hover:text-silk-grey"
            >
              {t("Contact")}
            </Link>
          </div>
        )}
      </header>

      {/* Search Modal */}
      {searchOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-start justify-center pt-24 px-4 animate-in fade-in duration-200">
          <div className="bg-silk-bg border border-silk-border max-w-xl w-full p-6 shadow-2xl relative">
            <button
              onClick={() => setSearchOpen(false)}
              className="absolute top-4 right-4 text-silk-grey hover:text-silk-black"
            >
              <X size={20} />
            </button>
            <h3 className="text-xs font-semibold tracking-widest uppercase text-silk-grey mb-3">
              {t("Search Products")}
            </h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (searchQuery.trim()) {
                  window.location.href = `/shop?q=${encodeURIComponent(searchQuery.trim())}`;
                }
              }}
              className="flex items-center gap-3 border-b border-silk-black pb-2"
            >
              <Search size={18} className="text-silk-grey" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t("Search hoodies, sakura, butterfly...")}
                className="w-full bg-transparent text-silk-black focus:outline-none text-base"
                autoFocus
              />
              <button
                type="submit"
                className="text-xs uppercase font-medium tracking-widest text-silk-black hover:opacity-70"
              >
                {t("Search")}
              </button>
            </form>
            <div className="mt-4 pt-3 flex flex-wrap gap-2 text-xs text-silk-grey">
              <span>{t("Popular")}:</span>
              <Link href="/shop?q=butterfly" onClick={() => setSearchOpen(false)} className="underline hover:text-black">
                {t("Butterfly")}
              </Link>
              <Link href="/shop?q=sakura" onClick={() => setSearchOpen(false)} className="underline hover:text-black">
                {t("Sakura")}
              </Link>
              <Link href="/shop?q=signature" onClick={() => setSearchOpen(false)} className="underline hover:text-black">
                {t("Signature")}
              </Link>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
