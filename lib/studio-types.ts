export type PanelKey = "front" | "back" | "right" | "left" | "pocket";
export type ShapeKey = "front" | "back" | "sleeve" | "pocket";
export type SizeKey = "M" | "L" | "XL";
export type RefKey = "none" | "card" | "phone" | "a5" | "a4" | "a3";

export interface ArtworkLayer {
  id: number;
  name: string;
  src: string;
  x: number; // % of piece box width (0..100)
  y: number; // % of piece box height (0..100)
  width: number; // % of piece box width
  height: number; // % of piece box height
  rotation: number; // degrees
  flip: boolean;
  visible: boolean;
}

export interface PanelState {
  layers: ArtworkLayer[];
}

export type PanelsMap = Record<PanelKey, PanelState>;

export interface PatternShape {
  box: [number, number, number, number];
  bottom: [number, number];
  bLabel: string;
  d: string;
  stitch?: string;
}

export const PANEL_ORDER: PanelKey[] = ["front", "back", "right", "left"];

export const SHAPES: Record<ShapeKey, PatternShape> = {
  front: {
    box: [177, 132, 320, 371],
    bottom: [193, 480],
    bLabel: "Hem",
    d: "M281,132 L198,168 C210,205 212,238 203,266 C197,281 188,291 177,297 L193,503 L480,503 L497,297 C485,291 476,281 470,266 C461,238 463,205 475,168 L392,132 C388,150 385,162 374,172 C364,183 351,187 337,187 C322,187 309,183 299,172 C289,162 285,150 281,132 Z",
  },
  back: {
    box: [528, 133, 320, 371],
    bottom: [545, 829],
    bLabel: "Hem",
    d: "M634,133 L549,168 C558,205 561,235 549,267 C543,281 536,291 528,297 L545,503 L829,503 L847,297 C838,291 831,281 825,267 C813,235 816,205 825,168 L741,133 C730,146 715,150 690,151 C665,150 648,146 634,133 Z",
  },
  sleeve: {
    box: [57, 527, 235, 318],
    bottom: [108, 241],
    bLabel: "Wrist",
    d: "M57,597 C85,585 103,565 118,550 C135,533 155,527 175,527 C198,527 218,533 233,550 C248,566 268,585 292,597 C268,665 248,740 241,845 L108,845 C105,745 90,665 57,597 Z",
  },
  pocket: {
    box: [0, 0, 200, 117],
    bottom: [0, 200],
    bLabel: "Bottom",
    d: "M30,0 L170,0 L200,117 L0,117 Z",
    stitch: "M34,8 L166,8 L192,109 L8,109 Z",
  },
};

export const POCKET_AT: [number, number] = [236.5, 386];
export const SLEEVE_WINDOW_TRANSFORM = "translate(175 0) scale(0.5 1) translate(-175 0)";

export const RIB_CM = 7;
export const CUFF_CM = 7;

export const SIZE_CHART: Record<SizeKey, { chest: number; length: number; sleeve: number }> = {
  M: { chest: 61, length: 71, sleeve: 63 },
  L: { chest: 64, length: 73, sleeve: 65 },
  XL: { chest: 67, length: 75, sleeve: 67 },
};

export const GLB_REFERENCE = SIZE_CHART.M;

export function getSizeTransform(size: SizeKey) {
  const selected = SIZE_CHART[size];
  if (!selected) {
    throw new Error(`Unknown hoodie size: ${size}`);
  }
  return {
    size,
    front: {
      scaleX: GLB_REFERENCE.chest / selected.chest,
      scaleY: GLB_REFERENCE.length / selected.length,
    },
    back: {
      scaleX: GLB_REFERENCE.chest / selected.chest,
      scaleY: GLB_REFERENCE.length / selected.length,
    },
    rightSleeve: {
      scale: GLB_REFERENCE.sleeve / selected.sleeve,
    },
    leftSleeve: {
      scale: GLB_REFERENCE.sleeve / selected.sleeve,
    },
  };
}

export function transformDesignPoint(
  x: number,
  y: number,
  anchorX: number,
  anchorY: number,
  scaleX: number,
  scaleY: number
) {
  return {
    x: anchorX + (x - anchorX) * scaleX,
    y: anchorY + (y - anchorY) * scaleY,
  };
}

export function transformDesignDimensions(
  width: number,
  height: number,
  scaleX: number,
  scaleY: number
) {
  return {
    width: width * scaleX,
    height: height * scaleY,
  };
}

export const REFERENCE_OBJECTS: Record<Exclude<RefKey, "none">, [string, number, number]> = {
  card: ["Credit card", 5.4, 8.56],
  phone: ["Smartphone", 7.1, 14.7],
  a5: ["A5 page", 14.8, 21],
  a4: ["A4 sheet", 21, 29.7],
  a3: ["A3 sheet", 29.7, 42],
};

export const PANEL_META: Record<
  PanelKey,
  {
    title: string;
    short: string;
    caption: string;
    shape: ShapeKey;
    group: "front" | "back" | "sleeves" | "pocket";
  }
> = {
  front: { title: "Front panel", short: "Front", caption: "Front panel · Main body", shape: "front", group: "front" },
  back: { title: "Back panel", short: "Back", caption: "Back panel · Main body", shape: "back", group: "back" },
  right: { title: "Right sleeve", short: "R. Sleeve", caption: "Right sleeve · Flat, unfolded", shape: "sleeve", group: "sleeves" },
  left: { title: "Left sleeve", short: "L. Sleeve", caption: "Left sleeve · Flat, unfolded", shape: "sleeve", group: "sleeves" },
  pocket: { title: "Pocket", short: "Pocket", caption: "Kangaroo pocket · Sewn on front", shape: "pocket", group: "pocket" },
};

export const POSITION_PRESETS: Record<
  "front" | "back" | "sleeves" | "pocket",
  Array<[string, number, number, number, number]>
> = {
  front: [
    ["Upper chest", 50, 32, 30, 17],
    ["Left chest", 66, 30, 20, 14],
    ["Right chest", 34, 30, 20, 14],
    ["Center chest", 50, 45, 40, 26],
    ["Lower front", 50, 72, 38, 24],
    ["Full front", 50, 54, 64, 64],
  ],
  back: [
    ["Upper back", 50, 28, 46, 22],
    ["Center back", 50, 50, 46, 40],
    ["Lower back", 50, 76, 40, 22],
    ["Upper left", 32, 30, 26, 18],
    ["Upper right", 68, 30, 26, 18],
    ["Full back", 50, 54, 66, 66],
  ],
  sleeves: [
    ["Cap", 50, 15, 48, 14],
    ["Upper sleeve", 50, 30, 50, 18],
    ["Mid sleeve", 50, 52, 46, 20],
    ["Lower sleeve", 50, 80, 38, 16],
    ["Full sleeve", 50, 55, 50, 70],
    ["Long strip", 50, 55, 16, 70],
  ],
  pocket: [
    ["Center", 50, 50, 50, 45],
    ["Top", 50, 28, 50, 28],
    ["Bottom", 50, 72, 60, 30],
    ["Left", 30, 50, 30, 45],
    ["Right", 70, 50, 30, 45],
    ["Full pocket", 50, 50, 86, 82],
  ],
};

export const GARMENT_SWATCHES = [
  { name: "Optic White", hex: "#ffffff" },
  { name: "Silk Cream", hex: "#F0EBE2" },
  { name: "Deep Black", hex: "#1b1b1b" },
  { name: "Heather Grey", hex: "#999999" },
  { name: "Sand Beige", hex: "#C9BBA7" },
];

export const BUILTIN_DTF_ARTWORKS: Array<{ name: string; src: string }> = [];

export function clamp(v: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, v));
}

export function kx(sizeKey: SizeKey): number {
  return SIZE_CHART[sizeKey].chest / 320;
}

export function kyBody(sizeKey: SizeKey): number {
  return (SIZE_CHART[sizeKey].length - RIB_CM) / 371;
}

export function kySleeve(sizeKey: SizeKey): number {
  return (SIZE_CHART[sizeKey].sleeve - CUFF_CM) / 318;
}

export function kyOf(shape: ShapeKey, sizeKey: SizeKey): number {
  return shape === "sleeve" ? kySleeve(sizeKey) : kyBody(sizeKey);
}

export function pieceCm(shape: ShapeKey, sizeKey: SizeKey): [number, number] {
  const b = SHAPES[shape].box;
  return [b[2] * kx(sizeKey), b[3] * kyOf(shape, sizeKey)];
}

export function fmtCm(n: number): string {
  return (Math.round(n * 10) / 10).toFixed(1);
}

export function isDarkHex(hex: string): boolean {
  let h = hex.replace("#", "");
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  const n = parseInt(h, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 < 0.4;
}

export function compareWithReference(w: number, h: number): string {
  const a = [Math.max(w, h), Math.min(w, h)];
  let best: [string, number, number] | null = null;
  let bs = 1e9;
  Object.values(REFERENCE_OBJECTS).forEach(([name, rw, rh]) => {
    const s = Math.abs(Math.log(a[0] / rh)) + Math.abs(Math.log(a[1] / rw));
    if (s < bs) {
      bs = s;
      best = [name, rw, rh];
    }
  });
  if (best && bs <= 0.9) {
    const [name, rw, rh] = best;
    return `About the size of ${/^[AEIOU]/i.test(name) ? "an" : "a"} ${name} (${rw} × ${rh} cm).`;
  }
  return w * h > 29.7 * 42 ? "Larger than an A3 sheet." : "Smaller than a credit card.";
}
