import rawTemplates from "./collage-templates.json";

export interface CollageSlot {
  id: string;
  label: string;
  x: number; // 0..1 normalized
  y: number; // 0..1 normalized
  width: number; // 0..1 normalized
  height: number; // 0..1 normalized
  rotation?: number; // degrees
  radius?: number; // corner radius px
}

export interface CollageTemplate {
  id: string;
  name: string;
  nameTn: string;
  description: string;
  descriptionTn: string;
  photoCount: number;
  canvasWidth: number;
  canvasHeight: number;
  backgroundColor: string;
  frameBorderColor: string;
  accentText?: string;
  accentFontFamily?: string;
  accentFontSize?: number;
  accentFontWeight?: string | number;
  accentColor?: string;
  accentX?: number; // 0..1 normalized
  accentY?: number; // 0..1 normalized
  titleText?: string;
  titleRepeat?: number;
  titleFontFamily?: string;
  titleFontSize?: number;
  titleColor?: string;
  titleStyle?: Array<"solid" | "outline">;
  titleX?: number;
  titleY?: number;
  nameText?: string;
  nameFontFamily?: string;
  nameFontSize?: number;
  nameColor?: string;
  nameX?: number;
  nameY?: number;
  nameDivider?: string;
  photoFilter?: string;
  slots: CollageSlot[];
}

export const COLLAGE_TEMPLATES: CollageTemplate[] = rawTemplates as CollageTemplate[];

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Failed to load collage image"));
    img.src = src;
  });
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

async function ensureTemplateFont(family?: string, weight: string | number = 700, size = 36) {
  if (!family || typeof document === "undefined") return;
  const linkId = `silk-tpl-font-${family.replace(/\s+/g, "-").toLowerCase()}`;
  if (!document.getElementById(linkId)) {
    const link = document.createElement("link");
    link.id = linkId;
    link.rel = "stylesheet";
    link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family)}:wght@400;600;700;800&display=swap`;
    document.head.appendChild(link);
  }
  try {
    await document.fonts.load(`${weight} ${size}px "${family}"`);
  } catch {
    // fallback silently
  }
}

/**
 * Renders a JSON CollageTemplate + N uploaded photo DataURLs into a crisp PNG DataURL
 * ready to be placed on the 2D pattern and projected onto the 3D GLB hoodie.
 */
export async function renderCollageToDataUrl(
  template: CollageTemplate,
  photos: Array<string | null>
): Promise<string> {
  const { canvasWidth: W, canvasHeight: H, slots } = template;
  await Promise.all([
    ensureTemplateFont(
      template.accentFontFamily,
      template.accentFontWeight ?? 700,
      template.accentFontSize ?? 36
    ),
    ensureTemplateFont(template.titleFontFamily, 900, template.titleFontSize ?? 100),
    ensureTemplateFont(template.nameFontFamily, 700, template.nameFontSize ?? 28),
  ]);
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D unavailable");

  // Outer editorial card background
  drawRoundedRectPath(ctx, 0, 0, W, H, 28);
  ctx.fillStyle = template.backgroundColor || "#F8F7F4";
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = "rgba(21,21,21,0.14)";
  ctx.stroke();

  const loadedImages = await Promise.all(
    slots.map((_, idx) => {
      const src = photos[idx];
      return src ? loadImage(src).catch(() => null) : Promise.resolve(null);
    })
  );

  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i];
    const img = loadedImages[i];
    const sx = slot.x * W;
    const sy = slot.y * H;
    const sw = slot.width * W;
    const sh = slot.height * H;
    const cx = sx + sw / 2;
    const cy = sy + sh / 2;
    const r = slot.radius ?? 10;
    const isFlushGrid =
      r === 0 &&
      template.frameBorderColor?.toLowerCase() === template.backgroundColor?.toLowerCase();

    ctx.save();
    ctx.translate(cx, cy);
    if (slot.rotation) {
      ctx.rotate((slot.rotation * Math.PI) / 180);
    }

    if (!isFlushGrid) {
      // Polaroid frame shadow + border
      ctx.shadowColor = "rgba(0,0,0,0.16)";
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 8;
      drawRoundedRectPath(ctx, -sw / 2 - 10, -sh / 2 - 10, sw + 20, sh + 20, r + 4);
      ctx.fillStyle = template.frameBorderColor || "#FFFFFF";
      ctx.fill();

      ctx.shadowColor = "transparent";
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
    }

    drawRoundedRectPath(ctx, -sw / 2, -sh / 2, sw, sh, r);
    ctx.clip();

    if (img) {
      if (template.photoFilter) {
        ctx.filter = template.photoFilter;
      }
      // Object-fit: cover inside slot
      const imgAR = img.naturalWidth / (img.naturalHeight || 1);
      const slotAR = sw / sh;
      let drawW = sw;
      let drawH = sh;
      if (imgAR > slotAR) {
        drawH = sh;
        drawW = sh * imgAR;
      } else {
        drawW = sw;
        drawH = sw / imgAR;
      }
      ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.filter = "none";
    } else {
      ctx.fillStyle = isFlushGrid ? "#1b1b1b" : "#EAE6DF";
      ctx.fillRect(-sw / 2, -sh / 2, sw, sh);
      ctx.fillStyle = "#888888";
      ctx.font = "bold 28px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(slot.label || `Photo ${i + 1}`, 0, 0);
    }
    ctx.restore();
  }

  // Optional stacked streetwear title (solid / outline rows)
  if (template.titleText) {
    const tFont = template.titleFontFamily || "sans-serif";
    const tSize = template.titleFontSize ?? 110;
    const tColor = template.titleColor || "#FFFFFF";
    const repeat = template.titleRepeat ?? 1;
    const styles = template.titleStyle ?? ["solid"];
    const tx = (template.titleX ?? 0.5) * W;
    const startY = (template.titleY ?? 0.12) * H;
    const lineStep = tSize * 0.86;
    const totalH = (repeat - 1) * lineStep;

    ctx.save();
    ctx.font = `900 ${tSize}px "${tFont}", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let rIdx = 0; rIdx < repeat; rIdx++) {
      const y = startY - totalH / 2 + rIdx * lineStep;
      const mode = styles[rIdx] ?? styles[0] ?? "solid";
      if (mode === "outline") {
        ctx.strokeStyle = tColor;
        ctx.lineWidth = Math.max(2, tSize * 0.025);
        ctx.strokeText(template.titleText, tx, y);
      } else {
        ctx.fillStyle = tColor;
        ctx.fillText(template.titleText, tx, y);
      }
    }
    ctx.restore();
  }

  // Optional name + divider block
  if (template.nameText) {
    const nFont = template.nameFontFamily || "sans-serif";
    const nSize = template.nameFontSize ?? 28;
    const nColor = template.nameColor || "#FFFFFF";
    const nx = (template.nameX ?? 0.06) * W;
    const ny = (template.nameY ?? 0.845) * H;
    ctx.save();
    ctx.fillStyle = nColor;
    ctx.font = `700 ${nSize}px "${nFont}", sans-serif`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(template.nameText, nx, ny);
    if (template.nameDivider) {
      ctx.font = `700 ${Math.round(nSize * 0.72)}px "${nFont}", sans-serif`;
      ctx.fillText(template.nameDivider, nx, ny + nSize * 1.15);
    }
    ctx.restore();
  }

  if (template.accentText) {
    const fontFamily = template.accentFontFamily || "sans-serif";
    const fontSize = template.accentFontSize ?? 36;
    const fontWeight = template.accentFontWeight ?? 700;
    const ax = (template.accentX ?? 0.5) * W;
    const ay = (template.accentY ?? 0.945) * H;
    ctx.fillStyle = template.accentColor || "#151515";
    ctx.font = `${fontWeight} ${fontSize}px "${fontFamily}", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(template.accentText, ax, ay);
  }

  return canvas.toDataURL("image/png");
}
