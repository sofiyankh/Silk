import React from "react";
import type { Metadata } from "next";
import { SilkStudioClient } from "@/components/studio/SilkStudioClient";
import { db } from "@/lib/db";

export const metadata: Metadata = {
  title: "SILK Design Studio — 2D Pattern & 3D Hoodie Customizer",
  description:
    "Design your SILK 450GSM hoodie piece by piece in real centimeters and preview it live on our 3D model.",
};

export const dynamic = "force-dynamic";

export default async function StudioPage() {
  let enabled = true;

  try {
    const setting = await db.setting.findUnique({
      where: { key: "studio.enabled" },
    });
    enabled = setting?.value !== "false";
  } catch (err: any) {
    console.error("[Studio] Settings unavailable:", err?.message || err);
  }

  if (!enabled) {
    return (
      <div className="min-h-screen grid place-items-center bg-silk-bg px-6 text-center">
        <div className="max-w-md space-y-3">
          <p className="text-[10px] uppercase tracking-[0.35em] text-silk-grey">
            SILK Studio
          </p>
          <h1 className="text-2xl font-medium text-silk-black">
            The 3D design studio is currently closed.
          </h1>
          <p className="text-sm text-silk-grey">
            Please check back soon or continue shopping the latest collection.
          </p>
        </div>
      </div>
    );
  }

  return <SilkStudioClient />;
}
