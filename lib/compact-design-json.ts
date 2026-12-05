// Shared compaction helper for studio design JSON.
//
// Replaces base64 artwork payloads with small markers (same convention the
// Google Sheets sync uses) so saved design files stay small and readable.
export function compactDesignJson(json: string | null): any {
  if (!json) return null;
  try {
    const parsed = JSON.parse(json);
    if (parsed && parsed.panels && typeof parsed.panels === "object") {
      for (const key of Object.keys(parsed.panels)) {
        const layers = parsed.panels[key];
        if (!Array.isArray(layers)) continue;
        parsed.panels[key] = layers.map((layer: any) => ({
          ...layer,
          artworkDataUrl:
            typeof layer.artworkDataUrl === "string" && layer.artworkDataUrl.startsWith("data:")
              ? `[uploaded-image:${layer.name || "art"}]`
              : layer.artworkDataUrl,
        }));
      }
    }
    return parsed;
  } catch {
    return null;
  }
}
