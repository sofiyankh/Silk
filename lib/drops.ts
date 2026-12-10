import { revalidatePath } from "next/cache";

export const DROP_SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function cleanSlug(value: unknown): string {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

export function cleanText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function parseTargetAt(value: unknown): Date | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function revalidateDrops(slug?: string) {
  try {
    revalidatePath("/");
    revalidatePath("/drop");
    if (slug) revalidatePath(`/drop/${slug}`);
  } catch {}
}
