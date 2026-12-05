"use client";

import React from "react";
import { useLang } from "@/lib/i18n";

export function AnnouncementBar() {
  const { t } = useLang();
  return (
    <div className="bg-silk-black text-silk-cream text-[11px] font-medium tracking-widest uppercase py-2 px-4 text-center select-none z-50 relative">
      <span>
        {t("CASH ON DELIVERY AVAILABLE • NOUVELLE COLLECTION DISPONIBLE")}
      </span>
    </div>
  );
}
