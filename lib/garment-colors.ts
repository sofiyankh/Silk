// Single source of truth for the garment (hoodie) colors offered in the studio.
// Used by both the 2D preview (SilkStudioClient) and the 3D viewer
// (Hoodie3DViewer) so the fabric color and the dark/light fabric logic agree.
export interface GarmentColor {
  name: string;
  hex: string;
  // true only for dark fabrics (e.g. black). Drives the 2D stroke/text contrast.
  darkFabric: boolean;
}

export const GARMENT_COLORS: GarmentColor[] = [
  { name: "Black", hex: "#111111", darkFabric: true },
  { name: "White", hex: "#F2F2F2", darkFabric: false },
  { name: "Cream", hex: "#E8DCC2", darkFabric: false },
];

export function findGarmentColor(hex: string): GarmentColor | undefined {
  return GARMENT_COLORS.find(
    (c) => c.hex.toLowerCase() === hex.toLowerCase()
  );
}
