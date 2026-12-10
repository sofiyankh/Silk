import { NextResponse } from "next/server";
import { getPublicStorefrontSettings } from "@/lib/storefront-settings";

export const dynamic = "force-dynamic";

export async function GET() {
  const settings = await getPublicStorefrontSettings();

  return NextResponse.json(settings, {
    headers: { "Cache-Control": "no-store, max-age=0" },
  });
}
