import { db } from "@/lib/db";

export type PublicStorefrontSettings = {
  studioEnabled: boolean;
  collectionsEnabled: boolean;
  brandLaunchEnabled: boolean;
  brandLaunchAt: string;
  brandLaunchHtml: string;
  dropEnabled: boolean;
  dropTargetAt: string;
  dropHtml: string;
};

const PUBLIC_KEYS = [
  "studio.enabled",
  "collections.enabled",
  "brand.launchEnabled",
  "brand.launchAt",
  "brand.launchHtml",
  "drop.enabled",
  "drop.targetAt",
  "drop.html",
];

/**
 * Reads the settings that decide what the storefront shows.
 * Used by the root layout (so the launch gate is part of the server HTML and
 * never flashes the shop first) and by /api/settings/public.
 */
export async function getPublicStorefrontSettings(): Promise<PublicStorefrontSettings> {
  const settings: Record<string, string> = {};

  try {
    const rows = await db.setting.findMany({
      where: { key: { in: PUBLIC_KEYS } },
    });
    rows.forEach((row) => {
      settings[row.key] = row.value;
    });
  } catch (err: any) {
    console.error("[Settings] Public settings unavailable:", err?.message || err);
  }

  return {
    studioEnabled: settings["studio.enabled"] !== "false",
    collectionsEnabled: settings["collections.enabled"] !== "false",
    brandLaunchEnabled: settings["brand.launchEnabled"] === "true",
    brandLaunchAt: settings["brand.launchAt"] || "",
    brandLaunchHtml: settings["brand.launchHtml"] || "",
    dropEnabled: settings["drop.enabled"] === "true",
    dropTargetAt: settings["drop.targetAt"] || "",
    dropHtml: settings["drop.html"] || "",
  };
}

/** True when the brand launch countdown must replace the whole storefront. */
export function isBrandGateActive(settings: PublicStorefrontSettings): boolean {
  if (!settings.brandLaunchEnabled) return false;
  const target = settings.brandLaunchAt ? Date.parse(settings.brandLaunchAt) : Number.NaN;
  return Number.isFinite(target) && target > Date.now();
}
