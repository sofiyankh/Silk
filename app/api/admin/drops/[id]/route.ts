import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { cleanText, parseTargetAt, revalidateDrops } from "@/lib/drops";

export async function PATCH(
  req: Request,
  { params }: { params: { id: string } }
) {
  try {
    const body = await req.json().catch(() => ({}));
    const existing = await db.drop.findUnique({ where: { id: params.id } });

    if (!existing) {
      return NextResponse.json({ error: "Drop not found" }, { status: 404 });
    }

    const data: Record<string, unknown> = {};

    if (body.title !== undefined) data.title = cleanText(body.title) || "";
    if (body.enabled !== undefined) data.enabled = body.enabled === true;
    if (body.blurUntilLaunch !== undefined)
      data.blurUntilLaunch = body.blurUntilLaunch === true;
    if (body.targetAt !== undefined) data.targetAt = parseTargetAt(body.targetAt);
    if (body.html !== undefined) data.html = cleanText(body.html);
    if (body.popupTitle !== undefined)
      data.popupTitle = cleanText(body.popupTitle);
    if (body.popupText !== undefined) data.popupText = cleanText(body.popupText);
    if (body.popupImage !== undefined)
      data.popupImage = cleanText(body.popupImage);

    const drop = await db.drop.update({ where: { id: params.id }, data });

    revalidateDrops(drop.slug);
    return NextResponse.json({ drop });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to update drop" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: { id: string } }
) {
  try {
    const existing = await db.drop.findUnique({ where: { id: params.id } });
    if (!existing) {
      return NextResponse.json({ error: "Drop not found" }, { status: 404 });
    }

    await db.drop.delete({ where: { id: params.id } });
    revalidateDrops(existing.slug);

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to delete drop" },
      { status: 500 }
    );
  }
}
