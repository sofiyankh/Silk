"use client";

import React from "react";
import { useLang } from "@/lib/i18n";

export function NewsletterForm() {
  const { t } = useLang();
  return (
    <form
      action="/api/newsletter"
      method="POST"
      className="flex flex-col sm:flex-row gap-3 max-w-md mx-auto pt-2"
    >
      <input
        type="email"
        name="email"
        required
        placeholder={t("Enter your email address")}
        className="flex-1 px-4 py-3 bg-white border border-silk-border text-xs focus:outline-none focus:border-silk-black text-silk-black"
      />
      <button
        type="submit"
        className="tactile-button px-6 py-3 bg-silk-black text-white text-xs font-semibold uppercase tracking-widest hover:bg-silk-charcoal transition shadow-sm"
      >
        {t("Subscribe")}
      </button>
    </form>
  );
}
