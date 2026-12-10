import React from "react";
import { db } from "@/lib/db";
import { AdminDbError } from "@/components/AdminDbError";
import { DropsManager, type AdminDrop } from "./drops-manager";

export const revalidate = 0;

export default async function AdminDropsPage() {
  let drops: AdminDrop[] = [];

  try {
    const rows = await db.drop.findMany({ orderBy: { createdAt: "desc" } });
    drops = rows.map((drop) => ({
      id: drop.id,
      slug: drop.slug,
      title: drop.title,
      enabled: drop.enabled,
      blurUntilLaunch: drop.blurUntilLaunch,
      targetAt: drop.targetAt ? drop.targetAt.toISOString() : "",
      html: drop.html || "",
      popupTitle: drop.popupTitle || "",
      popupText: drop.popupText || "",
      popupImage: drop.popupImage || "",
    }));
  } catch (err: any) {
    console.error("[Admin] DB unavailable:", err?.message || err);
    return <AdminDbError />;
  }

  return <DropsManager initialDrops={drops} />;
}
