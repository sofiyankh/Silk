import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  DROP_SLUG_RE,
  cleanSlug,
  cleanText,
  parseTargetAt,
  revalidateDrops,
} from "@/lib/drops";

export async function GET() {
  try {
    const drops = await db.drop.findMany({ orderBy: { targetAt: "asc" } });
    return NextResponse.json({ drops });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to load drops" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const slug = cleanSlug(body?.slug);

    if (!DROP_SLUG_RE.test(slug)) {
      return NextResponse.json(
        { error: "Drop ID must be lowercase letters, numbers and dashes" },
        { status: 400 }
      );
    }

    const existing = await db.drop.findUnique({ where: { slug } });
    if (existing) {
      return NextResponse.json(
        { error: "A drop with this Drop ID already exists" },
        { status: 409 }
      );
    }

    const drop = await db.drop.create({
      data: {
        slug,
        title: cleanText(body?.title) || "",
        enabled: body?.enabled === true,
        blurUntilLaunch: body?.blurUntilLaunch === true,
        targetAt: parseTargetAt(body?.targetAt),
        html: cleanText(body?.html),
        popupTitle: cleanText(body?.popupTitle),
        popupText: cleanText(body?.popupText),
        popupImage: cleanText(body?.popupImage),
      },
    });

    revalidateDrops(drop.slug);
    return NextResponse.json({ drop });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to create drop" },
      { status: 500 }
    );
  }
}
