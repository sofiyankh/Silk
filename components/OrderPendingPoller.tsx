"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

// Each refresh re-runs the page's database read through the pooled Supabase
// connection, so poll gently: a hidden tab must not keep spending connections.
const POLL_INTERVAL_MS = 3000;
const MAX_REFRESHES = 10;

export function OrderPendingPoller() {
  const router = useRouter();

  useEffect(() => {
    let count = 0;
    const timer = setInterval(() => {
      if (count >= MAX_REFRESHES) {
        clearInterval(timer);
        return;
      }
      if (typeof document !== "undefined" && document.hidden) return;
      count += 1;
      router.refresh();
      if (count >= MAX_REFRESHES) {
        clearInterval(timer);
      }
    }, POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [router]);

  return null;
}
