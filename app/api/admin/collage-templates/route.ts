import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { revalidatePath } from "next/cache";
import {
  readMergedTemplates,
  SETTING_KEY,
  StoredCollageTemplate,
} from "@/lib/collage-templates-store";

export const dynamic = "force-dynamic";

async function readRawCustomTemplates(): Promise<StoredCollageTemplate[]> {
  try {
    const row = await db.setting.findUnique({ where: { key: SETTING_KEY } });
    if (row?.value) {
      const parsed = JSON.parse(row.value);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return [];
}

async function saveRawCustomTemplates(list: StoredCollageTemplate[]) {
  await db.setting.upsert({
    where: { key: SETTING_KEY },
    update: { value: JSON.stringify(list) },
    create: { key: SETTING_KEY, value: JSON.stringify(list) },
  });
  try {
    revalidatePath("/studio");
  } catch {}
}

export async function GET() {
  const templates = await readMergedTemplates();
  return NextResponse.json({ templates });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const incoming: any[] = Array.isArray(body) ? body : [body];

    const valid: StoredCollageTemplate[] = [];
    for (const item of incoming) {
      if (
        !item ||
        typeof item.id !== "string" ||
        !item.id.trim() ||
        typeof item.name !== "string" ||
        !Array.isArray(item.slots) ||
        item.slots.length === 0
      ) {
        return NextResponse.json(
          { error: "Invalid template JSON: requires id, name, and non-empty slots[]" },
          { status: 400 }
        );
      }
      valid.push({
        ...item,
        id: item.id.trim(),
        nameTn: item.nameTn || item.name,
        description: item.description || "",
        descriptionTn: item.descriptionTn || item.description || "",
        photoCount: Number(item.photoCount) || item.slots.length,
        canvasWidth: Number(item.canvasWidth) || 1200,
        canvasHeight: Number(item.canvasHeight) || 1400,
        backgroundColor: item.backgroundColor || "#F8F7F4",
        frameBorderColor: item.frameBorderColor || "#FFFFFF",
        isActive: item.isActive !== false,
        isCustom: true,
      });
    }

    const existing = await readRawCustomTemplates();
    const map = new Map(existing.map((t) => [t.id, t]));
    for (const tpl of valid) {
      map.set(tpl.id, tpl);
    }

    await saveRawCustomTemplates(Array.from(map.values()));
    const templates = await readMergedTemplates();
    return NextResponse.json({ success: true, templates });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to save template" },
      { status: 400 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const { id, isActive } = await req.json();
    if (!id) {
      return NextResponse.json({ error: "Missing template id" }, { status: 400 });
    }

    const merged = await readMergedTemplates();
    const target = merged.find((t) => t.id === id);
    if (!target) {
      return NextResponse.json({ error: "Template not found" }, { status: 404 });
    }

    const existing = await readRawCustomTemplates();
    const idx = existing.findIndex((t) => t.id === id);
    if (idx >= 0) {
      existing[idx] = { ...existing[idx], isActive: Boolean(isActive) };
    } else {
      existing.push({ ...target, isActive: Boolean(isActive), isCustom: true });
    }

    await saveRawCustomTemplates(existing);
    const templates = await readMergedTemplates();
    return NextResponse.json({ success: true, templates });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to update template" },
      { status: 400 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Missing template id" }, { status: 400 });
    }

    const existing = await readRawCustomTemplates();
    const filtered = existing.filter((t) => t.id !== id);
    await saveRawCustomTemplates(filtered);
    const templates = await readMergedTemplates();
    return NextResponse.json({ success: true, templates });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to delete template" },
      { status: 400 }
    );
  }
}
