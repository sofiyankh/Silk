"use client";

import React, { useCallback, useEffect, useState } from "react";

export const ADMIN_THEME_KEY = "silk-admin-theme";

/** Reads the saved theme before first paint (used by the admin layout). */
export const adminThemeBootstrapScript = `(function(){try{var t=localStorage.getItem("${ADMIN_THEME_KEY}");if(t==="light")document.documentElement.setAttribute("data-admin-theme","light");}catch(e){}})();`;

export function AdminThemeToggle({ className = "" }: { className?: string }) {
  const [theme, setTheme] = useState<"dark" | "light">("dark");

  useEffect(() => {
    const stored = (() => {
      try {
        return localStorage.getItem(ADMIN_THEME_KEY);
      } catch {
        return null;
      }
    })();
    const next = stored === "light" ? "light" : "dark";
    setTheme(next);
    document.documentElement.setAttribute("data-admin-theme", next);
  }, []);

  const toggle = useCallback(() => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.setAttribute("data-admin-theme", next);
    try {
      localStorage.setItem(ADMIN_THEME_KEY, next);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  const isDark = theme === "dark";

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      aria-pressed={!isDark}
      title={isDark ? "Light mode" : "Dark mode"}
      className={`flex w-full items-center justify-between gap-2 rounded px-3 py-2 text-[#888888] transition hover:bg-[#222222] hover:text-white ${className}`}
    >
      <span className="flex items-center gap-2 text-xs">
        {isDark ? (
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
          </svg>
        ) : (
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z" />
          </svg>
        )}
        <span>{isDark ? "Light mode" : "Dark mode"}</span>
      </span>
      <span
        aria-hidden="true"
        className={`relative h-4 w-7 rounded-full transition ${
          isDark ? "bg-[#333333]" : "bg-[#c9c4b8]"
        }`}
      >
        <span
          className={`absolute top-0.5 h-3 w-3 rounded-full bg-white transition-all ${
            isDark ? "left-0.5" : "left-3.5"
          }`}
        />
      </span>
    </button>
  );
}
