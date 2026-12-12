"use client";

import React, { useEffect, useId } from "react";
import { createPortal } from "react-dom";
import {
  PANEL_META,
  SHAPES,
  fmtCm,
  isDarkHex,
  type PanelKey,
} from "@/lib/studio-types";

export interface PreviewLayer {
  id?: number | string;
  name?: string;
  artworkDataUrl?: string;
  position?: { x: number; y: number };
  size?: { width: number; height: number };
  sizeCm?: { width: number; height: number };
  fromTopCm?: number;
  fromCenterCm?: number;
  rotation?: number;
  flip?: boolean;
  visible?: boolean;
}

interface LegacyLogo {
  id?: string;
  name?: string;
  position?: { x: number; y: number };
  dimensions?: { width: number; height: number };
  rotation?: number;
  opacity?: number;
  placementArea?: string;
}

export interface PreviewProject {
  hoodieSize?: string;
  size?: string;
  garmentColor?: string;
  colorName?: string;
  pieces?: Partial<
    Record<PanelKey, { shape?: string; widthCm?: number; heightCm?: number }>
  >;
  panels?: Partial<Record<PanelKey, PreviewLayer[] | { layers: PreviewLayer[] }>>;
  canvasWidth?: number;
  canvasHeight?: number;
  logos?: LegacyLogo[];
  designNotes?: string;
  /** Present when the customer built the artwork with the Couples Collage tool. */
  collage?: {
    templateId?: string;
    templateName?: string;
    photoCount?: number;
  };
}

export interface PreviewDesign {
  productName?: string;
  size?: string;
  color?: string;
  quantity?: number;
  kind: "studio" | "canvas";
  project: PreviewProject | null;
}

export interface PreviewData {
  orderNumber: string;
  source: string;
  customer?: {
    name?: string;
    phone?: string;
    email?: string;
    address?: string;
    city?: string;
    postalCode?: string;
  } | null;
  designs: PreviewDesign[];
}

const RENDER_PANELS: PanelKey[] = ["front", "back", "right", "left"];

function panelLayers(project: PreviewProject | null, panel: PanelKey): PreviewLayer[] {
  if (!project) return [];
  const raw = project.panels?.[panel];
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  return raw.layers || [];
}

function hasRealArtwork(layer: PreviewLayer): boolean {
  const src = layer.artworkDataUrl || "";
  return src.startsWith("data:") || src.startsWith("http") || src.startsWith("/");
}

// Convert the legacy canvas JSON (logos positioned on a 1200x900 canvas) to the
// studio panel layout so both formats render the same way.
function canvasToStudio(project: PreviewProject): PreviewProject {
  const cw = project.canvasWidth || 1200;
  const ch = project.canvasHeight || 900;
  const panels: Record<PanelKey, PreviewLayer[]> = {
    front: [],
    back: [],
    right: [],
    left: [],
    pocket: [],
  };

  for (const logo of project.logos || []) {
    const area = String(logo.placementArea || "front").toLowerCase();
    const panel: PanelKey = area.includes("back")
      ? "back"
      : area.includes("left")
        ? "left"
        : area.includes("right") || area.includes("sleeve")
          ? "right"
          : "front";
    const px = logo.position?.x ?? cw / 2;
    const py = logo.position?.y ?? ch / 2;
    const pw = logo.dimensions?.width ?? 0;
    const ph = logo.dimensions?.height ?? 0;
    const piece = project.pieces?.[panel];
    const widthCm = piece?.widthCm ?? 61;
    const heightCm = piece?.heightCm ?? 64;
    panels[panel].push({
      id: logo.id,
      name: logo.name,
      artworkDataUrl: `[uploaded-image:${logo.name || "art"}]`,
      position: { x: (px / cw) * 100, y: (py / ch) * 100 },
      size: { width: (pw / cw) * 100, height: (ph / ch) * 100 },
      sizeCm: {
        width: (pw / cw) * widthCm,
        height: (ph / ch) * heightCm,
      },
      rotation: logo.rotation || 0,
      flip: false,
      visible: true,
    });
  }

  return { ...project, panels };
}

function toNumber(v: any): number | undefined {
  return typeof v === "number" && Number.isFinite(v) ? v : undefined;
}

function cmLabel(n: number | undefined): string {
  return typeof n === "number" ? `${fmtCm(n)} cm` : "—";
}

interface LayerGeometry {
  layer: PreviewLayer;
  panel: PanelKey;
  leftPct: number;
  topPct: number;
  widthPct: number;
  heightPct: number;
  rotation: number;
  widthCm?: number;
  heightCm?: number;
  fromTopCm?: number;
  fromCenterCm?: number;
  centerXFromLeftCm?: number;
  fromLeftCm?: number;
  fromRightCm?: number;
  pieceWidthCm?: number;
}

function layerGeometry(
  layer: PreviewLayer,
  panel: PanelKey,
  project: PreviewProject
): LayerGeometry {
  const widthPct = toNumber(layer.size?.width) ?? 0;
  const heightPct = toNumber(layer.size?.height) ?? 0;
  const cxPct = toNumber(layer.position?.x) ?? 50;
  const cyPct = toNumber(layer.position?.y) ?? 50;
  const pieceWidthCm = toNumber(project.pieces?.[panel]?.widthCm);
  const pieceHeightCm = toNumber(project.pieces?.[panel]?.heightCm);

  const widthCm =
    toNumber(layer.sizeCm?.width) ??
    (pieceWidthCm ? (widthPct / 100) * pieceWidthCm : undefined);
  const heightCm =
    toNumber(layer.sizeCm?.height) ??
    (pieceHeightCm ? (heightPct / 100) * pieceHeightCm : undefined);

  const fromCenterCm =
    toNumber(layer.fromCenterCm) ??
    (pieceWidthCm ? ((cxPct - 50) / 100) * pieceWidthCm : undefined);
  const fromTopCm =
    toNumber(layer.fromTopCm) ??
    (pieceHeightCm
      ? ((cyPct - heightPct / 2) / 100) * pieceHeightCm
      : undefined);

  const centerXFromLeftCm =
    pieceWidthCm && fromCenterCm !== undefined
      ? pieceWidthCm / 2 + fromCenterCm
      : undefined;

  return {
    layer,
    panel,
    leftPct: cxPct - widthPct / 2,
    topPct: cyPct - heightPct / 2,
    widthPct,
    heightPct,
    rotation: toNumber(layer.rotation) ?? 0,
    widthCm,
    heightCm,
    fromTopCm,
    fromCenterCm,
    centerXFromLeftCm,
    fromLeftCm:
      centerXFromLeftCm !== undefined && widthCm !== undefined
        ? centerXFromLeftCm - widthCm / 2
        : undefined,
    fromRightCm:
      pieceWidthCm !== undefined &&
      centerXFromLeftCm !== undefined &&
      widthCm !== undefined
        ? pieceWidthCm - centerXFromLeftCm - widthCm / 2
        : undefined,
    pieceWidthCm,
  };
}

function Panel2D({
  panel,
  layers,
  project,
  garmentColor,
}: {
  panel: PanelKey;
  layers: PreviewLayer[];
  project: PreviewProject;
  garmentColor: string;
}) {
  const clipId = `${useId().replace(/[:]/g, "")}-clip`;
  const meta = PANEL_META[panel];
  const shape = SHAPES[meta.shape];
  const [bx, by, bw, bh] = shape.box;
  const dark = isDarkHex(garmentColor);
  const visible = layers.filter((l) => l.visible !== false);
  const geometry = visible.map((l) => layerGeometry(l, panel, project));
  const pieceWidthCm = toNumber(project.pieces?.[panel]?.widthCm);
  const pieceHeightCm = toNumber(project.pieces?.[panel]?.heightCm);
  const hasMissingArt = geometry.some((g) => !hasRealArtwork(g.layer));

  return (
    <div className="rounded border border-[#2a2a2a] bg-[#141414] p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-sm border border-white/20" style={{ background: garmentColor }} />
          <span className="text-[11px] font-bold uppercase tracking-wider text-white">
            {meta.title}
          </span>
          <span className="text-[10px] text-zinc-500">
            {pieceWidthCm !== undefined && pieceHeightCm !== undefined
              ? `${fmtCm(pieceWidthCm)} × ${fmtCm(pieceHeightCm)} cm`
              : ""}
          </span>
        </div>
        <span className="text-[9px] uppercase tracking-wider text-zinc-600">
          {visible.length} print{visible.length === 1 ? "" : "s"}
        </span>
      </div>

      <div className="mx-auto w-full max-w-[320px]">
        <div
          className="relative w-full"
          style={{ aspectRatio: `${bw} / ${bh}` }}
        >
          <svg
            viewBox={`${bx} ${by} ${bw} ${bh}`}
            className="absolute inset-0 h-full w-full"
            aria-label={`${meta.title} 2D placement`}
          >
            <defs>
              <clipPath id={clipId}>
                <path d={shape.d} />
              </clipPath>
            </defs>
            <path
              d={shape.d}
              fill={garmentColor}
              stroke={dark ? "#6f6f6f" : "#a9a9a9"}
              strokeWidth={1.4}
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
            <g clipPath={`url(#${clipId})`}>
              <line
                x1={bx + bw / 2}
                y1={by}
                x2={bx + bw / 2}
                y2={by + bh}
                stroke={dark ? "#ffffff" : "#000000"}
                strokeOpacity={0.25}
                strokeDasharray="4 4"
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
              />
            </g>
          </svg>

          {/* Artwork placed exactly where the buyer put it (percent of piece) */}
          {geometry.map((g, idx) => (
            <div
              key={`${g.layer.id ?? idx}`}
              className="absolute"
              style={{
                left: `${g.leftPct}%`,
                top: `${g.topPct}%`,
                width: `${g.widthPct}%`,
                height: `${g.heightPct}%`,
                transform: `rotate(${g.rotation}deg)`,
                transformOrigin: "center center",
              }}
            >
              {hasRealArtwork(g.layer) ? (
                <img
                  src={g.layer.artworkDataUrl}
                  alt={g.layer.name || "artwork"}
                  draggable={false}
                  className="h-full w-full select-none"
                  style={{
                    objectFit: "fill",
                    transform: g.layer.flip ? "scaleX(-1)" : undefined,
                  }}
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center overflow-hidden border border-dashed border-amber-400/70 bg-amber-400/10 px-1 text-center text-[8px] leading-tight text-amber-200">
                  {g.layer.name || "artwork"}
                </div>
              )}
              <div className="pointer-events-none absolute inset-0 border border-dashed border-cyan-400/80" />
              <span className="absolute -left-2 -top-2 flex h-4 w-4 items-center justify-center rounded-full bg-cyan-500 text-[9px] font-bold text-black">
                {idx + 1}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Exact placement values the admin needs for the DTF */}
      <div className="mt-3 space-y-1.5">
        {geometry.map((g, idx) => (
          <div key={`row-${g.layer.id ?? idx}`} className="rounded bg-[#1c1c1c] px-2 py-1.5 text-[10px]">
            <div className="flex items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-cyan-500 text-[9px] font-bold text-black">
                  {idx + 1}
                </span>
                <span className="truncate font-semibold text-white">{g.layer.name || "Artwork"}</span>
              </span>
              <span className="shrink-0 font-mono text-cyan-300">
                {g.widthCm !== undefined && g.heightCm !== undefined
                  ? `${fmtCm(g.widthCm)} × ${fmtCm(g.heightCm)} cm`
                  : "size ?"}
              </span>
            </div>
            <div className="mt-1 grid grid-cols-2 gap-x-3 gap-y-0.5 pl-5 font-mono text-[9px] text-zinc-400">
              <span>
                from top: <span className="text-zinc-200">{cmLabel(g.fromTopCm)}</span>
              </span>
              <span>
                from center:{" "}
                <span className="text-zinc-200">
                  {g.fromCenterCm !== undefined
                    ? `${g.fromCenterCm >= 0 ? "+" : ""}${fmtCm(g.fromCenterCm)} cm ${g.fromCenterCm >= 0 ? "right" : "left"}`
                    : "—"}
                </span>
              </span>
              <span>
                from left edge: <span className="text-zinc-200">{cmLabel(g.fromLeftCm)}</span>
              </span>
              <span>
                from right edge: <span className="text-zinc-200">{cmLabel(g.fromRightCm)}</span>
              </span>
              <span>
                rotation:{" "}
                <span className="text-zinc-200">
                  {g.rotation ? `${Math.round(g.rotation * 10) / 10}°` : "0°"}
                </span>
              </span>
              <span>
                mirror:{" "}
                <span className="text-zinc-200">{g.layer.flip ? "yes" : "no"}</span>
              </span>
            </div>
          </div>
        ))}
      </div>

      {hasMissingArt && (
        <p className="mt-2 text-[9px] leading-snug text-amber-300/80">
          Artwork image not stored for this order — the cyan box is still the exact print area.
        </p>
      )}

      {pieceWidthCm && (
        <div className="mt-2 flex items-center gap-2">
          <span className="text-[8px] uppercase tracking-wider text-zinc-600">scale</span>
          <div className="relative h-2" style={{ width: `${Math.min(100, (10 / pieceWidthCm) * 100)}%` }}>
            <div className="absolute inset-x-0 top-1/2 h-px bg-zinc-600" />
            <div className="absolute left-0 top-0 h-full w-px bg-zinc-600" />
            <div className="absolute right-0 top-0 h-full w-px bg-zinc-600" />
          </div>
          <span className="text-[8px] text-zinc-500">10 cm</span>
        </div>
      )}
    </div>
  );
}

// Popup window (modal) that shows the 2D placement model for one order. Used
// from the admin orders table, where the inline row is too narrow to read the
// exact print coordinates.
export function DesignPreviewModal({
  title,
  subtitle,
  data,
  onClose,
}: {
  title: string;
  subtitle?: string;
  data: PreviewData | null;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/80 p-2 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Design placement for ${title}`}
    >
      <div
        className="flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-lg border border-[#333333] bg-[#151515] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#2a2a2a] bg-[#1b1b1b] px-4 py-3">
          <div className="min-w-0">
            <p className="text-[13px] font-bold uppercase tracking-wider text-white">
              {title} · 2D Placement
            </p>
            {subtitle && (
              <p className="truncate text-[10px] text-zinc-500">{subtitle}</p>
            )}
          </div>
          <button
            onClick={onClose}
            className="shrink-0 rounded bg-[#2a2a2a] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-300 hover:bg-[#383838] hover:text-white"
          >
            Close
          </button>
        </div>

        <div className="overflow-y-auto p-4">
          {data ? (
            <DesignPreview2D data={data} />
          ) : (
            <p className="text-xs text-zinc-500">Nothing to preview.</p>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

export function DesignPreview2D({ data }: { data: PreviewData }) {
  const designs = data.designs || [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[10px] uppercase font-bold tracking-wider text-[#666666]">
          2D Placement Preview
        </span>
        <span className="text-[9px] text-zinc-600">
          source: {data.source}
          {data.customer?.name ? ` · ${data.customer.name}` : ""}
        </span>
      </div>

      {designs.length === 0 && (
        <p className="text-xs text-zinc-500">No studio design saved for this order.</p>
      )}

      {designs.map((design, di) => {
        const project =
          design.kind === "canvas" && design.project
            ? canvasToStudio(design.project)
            : design.project;
        const panels = project
          ? RENDER_PANELS.filter((p) =>
              panelLayers(project, p).some((l) => l.visible !== false)
            )
          : [];
        const garmentColor = project?.garmentColor || "#1b1b1b";
        const colorName = project?.colorName || design.color || "—";
        const sizeLabel = project?.hoodieSize || design.size || project?.size || "?";
        const totalPrints = panels.reduce(
          (acc, p) => acc + panelLayers(project, p).filter((l) => l.visible !== false).length,
          0
        );

        return (
          <div key={di} className="rounded border border-[#2a2a2a] bg-[#171717] p-3">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#262626] pb-2">
              <div>
                <p className="text-[11px] font-semibold text-white">
                  {design.productName || "Custom hoodie"}
                  {design.quantity && design.quantity > 1 ? ` × ${design.quantity}` : ""}
                </p>
                <p className="text-[9px] text-zinc-500">
                  Size {sizeLabel} · {colorName} · {totalPrints} print{totalPrints === 1 ? "" : "s"}
                  {project?.collage ? " · collage" : ""}
                  {design.kind === "canvas" ? " · legacy canvas coordinates" : ""}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="h-4 w-4 rounded border border-white/20" style={{ background: garmentColor }} />
                <span className="font-mono text-[9px] text-zinc-500">{garmentColor}</span>
              </div>
            </div>

            {project?.collage && (
              <p className="mb-3 rounded bg-[#1d1d1d] px-2 py-1.5 text-[10px] text-zinc-300">
                <span className="font-semibold text-emerald-400">Collage</span>{" "}
                {project.collage.templateName || project.collage.templateId || "template"}
                {" · "}
                {typeof project.collage.photoCount === "number"
                  ? `${project.collage.photoCount} photo${project.collage.photoCount === 1 ? "" : "s"}`
                  : "photo count not recorded"}
                {" — stored as a single flattened layer on the panel"}
              </p>
            )}

            {project?.designNotes && (
              <p className="mb-3 rounded bg-[#1d1d1d] px-2 py-1.5 text-[10px] text-zinc-300">
                {project.designNotes}
              </p>
            )}

            {panels.length === 0 ? (
              <p className="text-xs text-zinc-500">This item has no placed artwork.</p>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {panels.map((panel) => (
                  <Panel2D
                    key={panel}
                    panel={panel}
                    layers={panelLayers(project, panel)}
                    project={project!}
                    garmentColor={garmentColor}
                  />
                ))}
              </div>
            )}

            <p className="mt-3 text-[9px] leading-snug text-zinc-600">
              Front/back/sleeve outlines are flat pattern pieces. Measurements are on the
              garment surface: “from top” is measured from the top edge of the piece,
              “from center” is measured from the vertical centerline.
            </p>
          </div>
        );
      })}
    </div>
  );
}
