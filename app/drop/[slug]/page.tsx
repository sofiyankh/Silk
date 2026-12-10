import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { withRetry } from "@/lib/with-retry";
import { Trans } from "@/lib/i18n";
import { buildCountdownHtml } from "@/lib/launch-page";
import { BlurredDropFrame } from "@/components/BlurredDropFrame";

export const revalidate = 0;

async function loadDrop(slug: string) {
  try {
    return await withRetry(() => db.drop.findUnique({ where: { slug } }));
  } catch (err: any) {
    console.error("[Drop] unavailable:", err?.message || err);
    return null;
  }
}

export default async function DropDetailPage({
  params,
}: {
  params: { slug: string };
}) {
  const drop = await loadDrop(params.slug);
  if (!drop) notFound();

  const target = drop.targetAt ? drop.targetAt.getTime() : Number.NaN;
  const live =
    drop.enabled && Number.isFinite(target) && target > Date.now();

  const html =
    drop.html?.trim() ||
    buildCountdownHtml({
      eyebrow: "SILK",
      title: drop.title || drop.slug,
      targetIso: drop.targetAt?.toISOString() || "",
    });

  return (
    <div className="flex flex-col">
      <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3 py-4 border-b border-silk-border">
          <div className="flex items-baseline gap-3">
            <h1 className="text-sm font-bold uppercase tracking-[0.2em] text-silk-black">
              {drop.title || drop.slug}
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
        title={drop.title || `SILK drop ${drop.slug}`}
        html={html}
        targetAt={drop.targetAt?.toISOString() || ""}
        blurUntilLaunch={drop.blurUntilLaunch}
        className="w-full h-[calc(100vh-160px)] min-h-[520px] border-0 bg-[#0d0d0d]"
      />
    </div>
  );
}
