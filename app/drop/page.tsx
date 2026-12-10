import React from "react";
import Link from "next/link";
import { db } from "@/lib/db";
import { withRetry } from "@/lib/with-retry";
import { Trans } from "@/lib/i18n";
import { buildCountdownHtml } from "@/lib/launch-page";
import { BlurredDropFrame } from "@/components/BlurredDropFrame";

export const revalidate = 0;

async function loadDropPage() {
  // Prefer a drop switched on from Admin → Drops.
  try {
    const drop = await withRetry(() =>
      db.drop.findFirst({
        where: { enabled: true, targetAt: { gt: new Date() } },
        orderBy: { targetAt: "asc" },
      })
    );

    if (drop) {
      const configured = Boolean(drop.html?.trim());
      return {
        title: drop.title || drop.slug,
        slug: drop.slug,
        html:
          drop.html?.trim() ||
          buildCountdownHtml({
            eyebrow: "SILK",
            title: drop.title || drop.slug,
            targetIso: drop.targetAt?.toISOString() || "",
          }),
        configured,
        live: true,
        targetIso: drop.targetAt?.toISOString() || "",
        blurUntilLaunch: drop.blurUntilLaunch,
      };
    }
  } catch (err: any) {
    console.error("[Drop] drops unavailable:", err?.message || err);
  }

  // Legacy single-drop settings kept so an existing saved page keeps working.
  let settings: Record<string, string> = {};

  try {
    const rows = await withRetry(() =>
      db.setting.findMany({
        where: { key: { in: ["drop.enabled", "drop.targetAt", "drop.html"] } },
      })
    );
    rows.forEach((row) => {
      settings[row.key] = row.value;
    });
  } catch (err: any) {
    console.error("[Drop] settings unavailable:", err?.message || err);
  }

  const configured = Boolean(settings["drop.html"]?.trim());
  const target = settings["drop.targetAt"]
    ? Date.parse(settings["drop.targetAt"])
    : Number.NaN;

  return {
    title: "Next Drop",
    slug: null as string | null,
    html:
      settings["drop.html"]?.trim() ||
      buildCountdownHtml({
        eyebrow: "SILK",
        title: "Next drop loading",
        targetIso: settings["drop.targetAt"] || "",
      }),
    configured,
    live:
      settings["drop.enabled"] === "true" &&
      Number.isFinite(target) &&
      target > Date.now(),
    targetIso: settings["drop.targetAt"] || "",
    blurUntilLaunch: false,
  };
}

export default async function DropPage() {
  const { title, html, configured, live, targetIso, blurUntilLaunch } =
    await loadDropPage();

  return (
    <div className="flex flex-col">
      <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3 py-4 border-b border-silk-border">
          <div className="flex items-baseline gap-3">
            <h1 className="text-sm font-bold uppercase tracking-[0.2em] text-silk-black">
              {title}
            </h1>
            <span
              className={`text-[10px] uppercase tracking-widest px-2 py-0.5 border ${
                live
                  ? "border-silk-black bg-silk-black text-white"
                  : "border-silk-border text-silk-grey"
              }`}
            >
              {live ? <Trans>Live</Trans> : <Trans>Preview</Trans>}
            </span>
            {!configured && (
              <span className="text-[11px] text-silk-grey">
                <Trans>Using the built-in countdown page</Trans>
              </span>
            )}
          </div>
          <Link
            href="/"
            className="text-[11px] font-semibold uppercase tracking-widest text-silk-charcoal hover:text-black"
          >
            <Trans>Back to store</Trans>
          </Link>
        </div>
      </div>

      <BlurredDropFrame
        title={`SILK ${title}`}
        html={html}
        targetAt={targetIso}
        blurUntilLaunch={blurUntilLaunch}
        className="w-full h-[calc(100vh-160px)] min-h-[520px] border-0 bg-[#0d0d0d]"
      />
    </div>
  );
}
