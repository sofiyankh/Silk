import { NextResponse } from "next/server";
import { readMergedTemplates } from "@/lib/collage-templates-store";

export const dynamic = "force-dynamic";

export async function GET() {
  const all = await readMergedTemplates();
  const active = all.filter((t) => t.isActive !== false);
  return NextResponse.json({ templates: active });
}
