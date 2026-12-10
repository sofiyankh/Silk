"use client";

import React from "react";
import Image from "next/image";
import { useLang } from "@/lib/i18n";

export function AnnouncementBar() {
  const { t } = useLang();
  return (
    <div className="bg-silk-black text-silk-cream text-[9.5px] sm:text-[11px] font-medium tracking-wider sm:tracking-widest uppercase py-1.5 sm:py-2 px-2.5 sm:px-4 text-center select-none z-50 relative">
      <span className="inline-flex flex-wrap items-center justify-center gap-x-1.5 sm:gap-x-2.5 gap-y-0.5 leading-tight">
        <Image
          src="/brand/logo/silk-logo-white-trimmed.webp"
          alt="Silk"
          width={399}
          height={225}
          sizes="48px"
          className="h-3.5 w-auto sm:h-5 object-contain"
        />
        <span aria-hidden className="text-silk-cream/40">
          —
        </span>
        <span>{t("CASH ON DELIVERY AVAILABLE • NOUVELLE COLLECTION DISPONIBLE")}</span>
      </span>
    </div>
  );
}
