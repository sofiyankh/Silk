"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { IconCheck, IconCrop, IconTypography, IconX } from "@tabler/icons-react";
import { useLang } from "@/lib/i18n";

const GOOGLE_FONTS_URL =
  "https://fonts.googleapis.com/css2?family=Amiri:wght@400;700&family=Aref+Ruqaa:wght@400;700&family=Bebas+Neue&family=Cairo:wght@600;800&family=Caveat:wght@700&family=Montserrat:wght@600;800&family=Playfair+Display:wght@600;800&family=Playpen+Sans+Arabic:wght@500;700&family=Reem+Kufi:wght@600;700&family=Tajawal:wght@500;800&display=swap";

export const STUDIO_FONT_OPTIONS = [
  { label: "Cairo (Arabic Modern)", family: "Cairo", group: "Arabic" },
  { label: "Tajawal (Arabic Clean)", family: "Tajawal", group: "Arabic" },
  { label: "Amiri (Arabic Classic)", family: "Amiri", group: "Arabic" },
  { label: "Reem Kufi (Arabic Kufi)", family: "Reem Kufi", group: "Arabic" },
  { label: "Aref Ruqaa (Arabic Calligraphy)", family: "Aref Ruqaa", group: "Arabic" },
  { label: "Playpen Sans Arabic (Handwritten)", family: "Playpen Sans Arabic", group: "Arabic" },
  { label: "Montserrat (Streetwear Sans)", family: "Montserrat", group: "Latin" },
  { label: "Bebas Neue (Condensed Display)", family: "Bebas Neue", group: "Latin" },
  { label: "Playfair Display (Editorial Serif)", family: "Playfair Display", group: "Latin" },
  { label: "Caveat (Handwritten Script)", family: "Caveat", group: "Latin" },
];

export function ensureStudioFontsLoaded() {
  if (typeof document === "undefined") return;
  if (!document.getElementById("silk-studio-google-fonts")) {
    const link = document.createElement("link");
    link.id = "silk-studio-google-fonts";
    link.rel = "stylesheet";
    link.href = GOOGLE_FONTS_URL;
    document.head.appendChild(link);
  }
}

/* ==================== CROP MODAL ==================== */
interface CropArtworkModalProps {
  src: string;
  name: string;
  onApply: (croppedSrc: string, aspectRatio: number) => void;
  onClose: () => void;
}

export function CropArtworkModal({ src, name, onApply, onClose }: CropArtworkModalProps) {
  const { t } = useLang();
  const [top, setTop] = useState(0);
  const [bottom, setBottom] = useState(0);
  const [left, setLeft] = useState(0);
  const [right, setRight] = useState(0);
  const [applying, setApplying] = useState(false);

  const handleApply = () => {
    setApplying(true);
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const nw = img.naturalWidth || 512;
      const nh = img.naturalHeight || 512;
      const sx = Math.round((left / 100) * nw);
      const sy = Math.round((top / 100) * nh);
      const sw = Math.max(8, Math.round(((100 - left - right) / 100) * nw));
      const sh = Math.max(8, Math.round(((100 - top - bottom) / 100) * nh));

      const canvas = document.createElement("canvas");
      canvas.width = sw;
      canvas.height = sh;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.clearRect(0, 0, sw, sh);
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
      }
      // Keep cropped artwork compressed: WebP preserves transparency and
      // keeps the design JSON small (PNG output was several MB per layer).
      let webpSupported = false;
      try {
        webpSupported = canvas.toDataURL("image/webp").startsWith("data:image/webp");
      } catch {
        webpSupported = false;
      }
      onApply(
        webpSupported ? canvas.toDataURL("image/webp", 0.85) : canvas.toDataURL("image/png"),
        sw / sh
      );
      setApplying(false);
    };
    img.onerror = () => setApplying(false);
    img.src = src;
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm grid place-items-center p-4">
      <div className="bg-silk-surface border border-silk-border max-w-lg w-full p-5 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between border-b border-silk-border pb-3">
          <div className="flex items-center gap-2">
            <IconCrop size={18} />
            <h3 className="font-display text-lg text-silk-black">{t("Crop Artwork")}</h3>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-silk-grey hover:text-silk-black">
            <IconX size={18} />
          </button>
        </div>

        <p className="text-[11px] text-silk-grey truncate">{t("Layer:")} {name}</p>

        {/* Live Crop Preview */}
        <div
          className="relative mx-auto w-full max-w-[320px] aspect-square border border-silk-border flex items-center justify-center overflow-hidden"
          style={{
            backgroundImage:
              "linear-gradient(45deg, #ece9e2 25%, transparent 25%), linear-gradient(-45deg, #ece9e2 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #ece9e2 75%), linear-gradient(-45deg, transparent 75%, #ece9e2 75%)",
            backgroundSize: "16px 16px",
            backgroundPosition: "0 0, 0 8px, 8px -8px, -8px 0px",
          }}
        >
          <div className="relative w-full h-full">
            <img src={src} alt={name} className="w-full h-full object-contain" />
            <div
              className="absolute border-2 border-[#22C55E] shadow-[0_0_0_9999px_rgba(0,0,0,0.45)] pointer-events-none"
              style={{
                top: `${top}%`,
                bottom: `${bottom}%`,
                left: `${left}%`,
                right: `${right}%`,
              }}
            />
          </div>
        </div>

        {/* Crop Sliders */}
        <div className="grid grid-cols-2 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-[10px] uppercase tracking-wider text-silk-grey flex justify-between">
              <span>{t("Top Trim")}</span>
              <span>{top}%</span>
            </span>
            <input
              type="range"
              min={0}
              max={Math.max(0, 90 - bottom)}
              value={top}
              onChange={(e) => setTop(Number(e.target.value))}
              className="w-full accent-silk-black"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[10px] uppercase tracking-wider text-silk-grey flex justify-between">
              <span>{t("Bottom Trim")}</span>
              <span>{bottom}%</span>
            </span>
            <input
              type="range"
              min={0}
              max={Math.max(0, 90 - top)}
              value={bottom}
              onChange={(e) => setBottom(Number(e.target.value))}
              className="w-full accent-silk-black"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[10px] uppercase tracking-wider text-silk-grey flex justify-between">
              <span>{t("Left Trim")}</span>
              <span>{left}%</span>
            </span>
            <input
              type="range"
              min={0}
              max={Math.max(0, 90 - right)}
              value={left}
              onChange={(e) => setLeft(Number(e.target.value))}
              className="w-full accent-silk-black"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[10px] uppercase tracking-wider text-silk-grey flex justify-between">
              <span>{t("Right Trim")}</span>
              <span>{right}%</span>
            </span>
            <input
              type="range"
              min={0}
              max={Math.max(0, 90 - left)}
              value={right}
              onChange={(e) => setRight(Number(e.target.value))}
              className="w-full accent-silk-black"
            />
          </label>
        </div>

        <div className="flex items-center justify-between gap-2 pt-2">
          <button
            type="button"
            onClick={() => {
              setTop(0);
              setBottom(0);
              setLeft(0);
              setRight(0);
            }}
            className="px-3 py-2 text-xs uppercase tracking-wider border border-silk-border hover:border-silk-black"
          >
            {t("Reset")}
          </button>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs uppercase tracking-wider border border-silk-border hover:border-silk-black"
            >
              {t("Cancel")}
            </button>
            <button
              type="button"
              disabled={applying}
              onClick={handleApply}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs uppercase tracking-wider bg-silk-black text-white hover:bg-black"
            >
              <IconCheck size={14} className="text-[#22C55E]" />
              <span>{applying ? t("Cropping...") : t("Apply Crop")}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ==================== ADD TEXT (ARABIC + LATIN) MODAL ==================== */
interface AddTextModalProps {
  onAdd: (dataUrl: string, label: string) => void;
  onClose: () => void;
}

const TEXT_COLORS = ["#151515", "#FFFFFF", "#B52828", "#2B3F58", "#C9BBA7", "#D4AF37"];

export function AddTextModal({ onAdd, onClose }: AddTextModalProps) {
  const { t } = useLang();
  const [text, setText] = useState("حرير · SILK");
  const [fontFamily, setFontFamily] = useState("Cairo");
  const [color, setColor] = useState("#151515");
  const [bold, setBold] = useState(true);
  const [rendering, setRendering] = useState(false);

  useEffect(() => {
    ensureStudioFontsLoaded();
  }, []);

  const isArabic = useMemo(() => /[\u0600-\u06FF]/.test(text), [text]);

  const handleAdd = async () => {
    const clean = text.trim();
    if (!clean) return;
    setRendering(true);

    try {
      ensureStudioFontsLoaded();
      await document.fonts.load(`${bold ? "700" : "500"} 120px "${fontFamily}"`);
      await document.fonts.ready;
    } catch {
      // continue even if font load throws
    }

    const canvas = document.createElement("canvas");
    canvas.width = 1400;
    canvas.height = 500;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = color;
      ctx.font = `${bold ? "700" : "500"} 120px "${fontFamily}", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      if ("direction" in ctx) {
        (ctx as CanvasRenderingContext2D & { direction: string }).direction = isArabic ? "rtl" : "ltr";
      }

      const lines = clean.split("\n");
      const lineHeight = 140;
      const startY = canvas.height / 2 - ((lines.length - 1) * lineHeight) / 2;
      lines.forEach((line, idx) => {
        ctx.fillText(line, canvas.width / 2, startY + idx * lineHeight);
      });

      // Trim transparent margins tightly around the rendered text
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const d = imgData.data;
      let minX = canvas.width,
        minY = canvas.height,
        maxX = 0,
        maxY = 0;
      for (let y = 0; y < canvas.height; y++) {
        for (let x = 0; x < canvas.width; x++) {
          if (d[(y * canvas.width + x) * 4 + 3] > 5) {
            minX = Math.min(minX, x);
            minY = Math.min(minY, y);
            maxX = Math.max(maxX, x);
            maxY = Math.max(maxY, y);
          }
        }
      }

      const pad = 18;
      if (maxX >= minX && maxY >= minY) {
        const tw = Math.min(canvas.width, maxX - minX + 1 + pad * 2);
        const th = Math.min(canvas.height, maxY - minY + 1 + pad * 2);
        const out = document.createElement("canvas");
        out.width = tw;
        out.height = th;
        const oCtx = out.getContext("2d");
        oCtx?.drawImage(
          canvas,
          Math.max(0, minX - pad),
          Math.max(0, minY - pad),
          tw,
          th,
          0,
          0,
          tw,
          th
        );
        onAdd(out.toDataURL("image/png"), `Text: ${clean.slice(0, 18)}`);
      } else {
        onAdd(canvas.toDataURL("image/png"), `Text: ${clean.slice(0, 18)}`);
      }
    }
    setRendering(false);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm grid place-items-center p-4">
      <div className="bg-silk-surface border border-silk-border max-w-lg w-full p-5 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between border-b border-silk-border pb-3">
          <div className="flex items-center gap-2">
            <IconTypography size={18} />
            <h3 className="font-display text-lg text-silk-black">
              {t("Add Custom Text (Arabic & Latin)")}
            </h3>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-silk-grey hover:text-silk-black">
            <IconX size={18} />
          </button>
        </div>

        <div className="space-y-2">
          <label className="text-[11px] uppercase tracking-wider text-silk-grey block">
            {t("Your Text")} ({isArabic ? t("Arabic RTL") : t("LTR")})
          </label>
          <textarea
            rows={2}
            dir={isArabic ? "rtl" : "ltr"}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="اكتب هنا أو Write your text..."
            className="w-full border border-silk-border bg-silk-bg px-3 py-2 text-base text-silk-black focus:outline-none focus:border-silk-black"
            style={{ fontFamily: `"${fontFamily}", sans-serif` }}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-[11px] uppercase tracking-wider text-silk-grey block mb-1">
              {t("Font Style (Google Fonts)")}
            </label>
            <select
              value={fontFamily}
              onChange={(e) => setFontFamily(e.target.value)}
              className="w-full border border-silk-border bg-silk-bg px-2.5 py-2 text-xs text-silk-black"
            >
              <optgroup label={t("Arabic Fonts")}>
                {STUDIO_FONT_OPTIONS.filter((f) => f.group === "Arabic").map((f) => (
                  <option key={f.family} value={f.family}>
                    {f.label}
                  </option>
                ))}
              </optgroup>
              <optgroup label={t("Latin Fonts")}>
                {STUDIO_FONT_OPTIONS.filter((f) => f.group === "Latin").map((f) => (
                  <option key={f.family} value={f.family}>
                    {f.label}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>

          <div>
            <label className="text-[11px] uppercase tracking-wider text-silk-grey block mb-1">
              {t("Text Color & Weight")}
            </label>
            <div className="flex items-center gap-2 pt-1">
              {TEXT_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={`w-6 h-6 rounded-full border border-silk-border ${
                    color.toLowerCase() === c.toLowerCase()
                      ? "ring-2 ring-silk-black ring-offset-1"
                      : ""
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
              <input
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="w-6 h-6 border border-silk-border cursor-pointer"
                title={t("Custom color")}
              />
              <button
                type="button"
                onClick={() => setBold((b) => !b)}
                className={`ml-auto px-2 py-1 text-xs font-bold border ${
                  bold
                    ? "bg-silk-black text-white border-silk-black"
                    : "bg-silk-bg text-silk-charcoal border-silk-border"
                }`}
              >
                B
              </button>
            </div>
          </div>
        </div>

        {/* Live Preview */}
        <div
          className="h-28 border border-silk-border flex items-center justify-center px-4 overflow-hidden"
          style={{ backgroundColor: color.toLowerCase() === "#ffffff" ? "#242424" : "#F8F7F4" }}
        >
          <span
            dir={isArabic ? "rtl" : "ltr"}
            className="text-3xl text-center leading-tight whitespace-pre-wrap"
            style={{
              fontFamily: `"${fontFamily}", sans-serif`,
              color,
              fontWeight: bold ? 700 : 500,
            }}
          >
            {text || t("Preview")}
          </span>
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs uppercase tracking-wider border border-silk-border hover:border-silk-black"
          >
            {t("Cancel")}
          </button>
          <button
            type="button"
            disabled={rendering || !text.trim()}
            onClick={handleAdd}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs uppercase tracking-wider bg-silk-black text-white hover:bg-black disabled:opacity-40"
          >
            <IconCheck size={14} className="text-[#22C55E]" />
            <span>{rendering ? t("Rendering...") : t("Add Text Layer")}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

/* ==================== ROTATION SCALE (-180 --- 0 --- +180) ==================== */
interface RotationScaleProps {
  rotation: number;
  onChange: (deg: number) => void;
  compact?: boolean;
}

export function RotationScale({ rotation, onChange, compact = false }: RotationScaleProps) {
  const { t } = useLang();
  const norm = Math.round((((rotation % 360) + 540) % 360) - 180);
  const pct = ((norm + 180) / 360) * 100;

  return (
    <div className={`space-y-1 ${compact ? "px-2.5 py-1.5 bg-white/95 border border-silk-border shadow-md" : ""}`}>
      <div className="flex items-center justify-between text-[10px] uppercase tracking-wider">
        <span className="text-silk-grey">{t("Rotation")}</span>
        <span className="font-mono font-bold text-silk-black">
          {norm > 0 ? `+${norm}°` : `${norm}°`}
        </span>
        <button
          type="button"
          onClick={() => onChange(0)}
          className="text-[9.5px] text-silk-grey hover:text-silk-black underline"
        >
          0°
        </button>
      </div>
      {/* Visual -n --- 0 --- +n tick scale */}
      <div className="relative h-4 flex items-center">
        <div className="w-full h-[1.5px] bg-silk-border relative">
          {/* Center 0 mark */}
          <span className="absolute left-1/2 -top-1.5 w-[2px] h-3 bg-silk-black -translate-x-1/2" />
          {/* Left -90 / Right +90 ticks */}
          <span className="absolute left-1/4 -top-1 w-[1px] h-2 bg-silk-grey/60" />
          <span className="absolute left-3/4 -top-1 w-[1px] h-2 bg-silk-grey/60" />
          {/* Live needle */}
          <span
            className="absolute -top-1.5 w-2.5 h-3 bg-[#22C55E] border border-silk-black rounded-[1px] -translate-x-1/2 pointer-events-none"
            style={{ left: `${pct}%` }}
          />
        </div>
        <input
          type="range"
          min={-180}
          max={180}
          step={1}
          value={norm}
          onChange={(e) => onChange(Number(e.target.value))}
          aria-label={t("Rotation angle")}
          className="absolute inset-0 w-full opacity-0 cursor-ew-resize"
        />
      </div>
      <div className="flex justify-between text-[9px] font-mono text-silk-grey leading-none">
        <span>-180°</span>
        <span>-90°</span>
        <span className="font-bold text-silk-black">0°</span>
        <span>+90°</span>
        <span>+180°</span>
      </div>
    </div>
  );
}
