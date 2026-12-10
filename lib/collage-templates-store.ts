import { db } from "@/lib/db";
import { COLLAGE_TEMPLATES, CollageTemplate } from "@/lib/collage-templates";

export const SETTING_KEY = "studio.collageTemplates";

export interface StoredCollageTemplate extends CollageTemplate {
  isActive?: boolean;
  isCustom?: boolean;
}

export async function readMergedTemplates(): Promise<StoredCollageTemplate[]> {
  let customList: StoredCollageTemplate[] = [];
  try {
    const row = await db.setting.findUnique({ where: { key: SETTING_KEY } });
    if (row?.value) {
      const parsed = JSON.parse(row.value);
      if (Array.isArray(parsed)) {
        customList = parsed.map((t) => ({ ...t, isCustom: true }));
      }
    }
  } catch (err) {
    console.error("[CollageTemplates] Failed to read DB templates:", err);
  }

  const byId = new Map<string, StoredCollageTemplate>();
  for (const tpl of COLLAGE_TEMPLATES) {
    byId.set(tpl.id, { ...tpl, isActive: true, isCustom: false });
  }
  for (const tpl of customList) {
    if (tpl && tpl.id) {
      byId.set(tpl.id, { ...tpl, isActive: tpl.isActive !== false, isCustom: true });
    }
  }

  return Array.from(byId.values());
}
