import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { withRetry } from "@/lib/with-retry";

export const dynamic = "force-dynamic";

// The next drop whose countdown is still running. Returns null when no drop is
// switched on, which lets the storefront popup simply stay hidden.
export async function GET() {
  const headers = { "Cache-Control": "no-store, max-age=0" };

  try {
    const drop = await withRetry(() =>
      db.drop.findFirst({
        where: { enabled: true, targetAt: { gt: new Date() } },
        orderBy: { targetAt: "asc" },
        select: {
          slug: true,
          title: true,
          targetAt: true,
          blurUntilLaunch: true,
          popupTitle: true,
          popupText: true,
          popupImage: true,
        },
      })
    );

    return NextResponse.json({ drop: drop ?? null }, { headers });
  } catch (err: any) {
    console.error("[Drops] active drop unavailable:", err?.message || err);
    return NextResponse.json({ drop: null }, { headers });
  }
}
