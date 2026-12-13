"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import {
  IconArrowLeft,
  IconArrowRight,
  IconBox,
  IconCheck,
  IconCrop,
  IconCrosshair,
  IconDownload,
  IconEye,
  IconEyeOff,
  IconFileCode,
  IconFlipHorizontal,
  IconHandStop,
  IconHelp,
  IconLayoutDashboard,
  IconPhotoPlus,
  IconShirt,
  IconUsers,
  IconPointer,
  IconRotate2,
  IconRotateClockwise2,
  IconRuler,
  IconShoppingBag,
  IconTrash,
  IconTypography,
  IconX,
  IconArrowBackUp,
  IconZoomIn,
  IconZoomOut,
} from "@tabler/icons-react";
import { useCart } from "@/lib/cart-context";
import { Trans, useLang } from "@/lib/i18n";
import { GARMENT_COLORS } from "@/lib/garment-colors";
import { AddTextModal, CropArtworkModal, RotationScale } from "./StudioModals";
import {
  COLLAGE_TEMPLATES,
  CollageTemplate,
  renderCollageToDataUrl,
} from "@/lib/collage-templates";
import {
  ArtworkLayer,
  clamp,
  CUFF_CM,
  fmtCm,
  GARMENT_SWATCHES,
  isDarkHex,
  kx,
  kyBody,
  kyOf,
  kySleeve,
  PANEL_META,
  PANEL_ORDER,
  PanelKey,
  PanelsMap,
  pieceCm,
  POCKET_AT,
  POSITION_PRESETS,
  RIB_CM,
  SHAPES,
  SIZE_CHART,
  SizeKey,
  SLEEVE_WINDOW_TRANSFORM,
} from "@/lib/studio-types";

const Hoodie3DViewer = dynamic(
  () => import("./Hoodie3DViewer").then((m) => m.Hoodie3DViewer),
  {
    ssr: false,
    loading: () => (
      <div className="h-[580px] flex items-center justify-center border border-silk-border bg-silk-cream/30 text-xs uppercase tracking-[0.2em] text-silk-grey">
        <Trans>Initializing 3D Studio...</Trans>
      </div>
    ),
  }
);

type StudioStep = 0 | 1 | 2 | 3 | 4 | 5; // 0..3 panels (front, back, right, left), 4 = 2D stitched, 5 = 3D GLB

const INITIAL_PANELS: PanelsMap = {
  front: { layers: [] },
  back: { layers: [] },
  right: { layers: [] },
  left: { layers: [] },
  pocket: { layers: [] },
};

type GestureState =
  | { type: "pan"; sx: number; sy: number; ox: number; oy: number }
  | { type: "move"; id: number; dx: number; dy: number; rect: DOMRect; changed: boolean }
  | {
      type: "resize";
      id: number;
      startX: number;
      startY: number;
      startXPos: number;
      startYPos: number;
      startW: number;
      startH: number;
      rect: DOMRect;
      handle: string;
      rotation: number;
      flip: boolean;
      ratio: number;
      changed: boolean;
    }
  | {
      type: "rotate";
      id: number;
      startAngle: number;
      startRotation: number;
      center: { x: number; y: number };
      changed: boolean;
    };

/* ==================== Memoized layer views ==================== */
// Only the layer being dragged gets a new object, so memoizing by layer
// identity lets every other artwork keep its rendered DOM (and its decoded
// bitmap) instead of reconciling on each pointermove.
const ClippedArtwork = React.memo(function ClippedArtwork({
  layer,
}: {
  layer: ArtworkLayer;
}) {
  return (
    <div
      className="absolute pointer-events-none origin-center"
      style={{
        left: `${layer.x}%`,
        top: `${layer.y}%`,
        width: `${layer.width}%`,
        height: `${layer.height}%`,
        transform: `translate(-50%, -50%) rotate(${layer.rotation}deg) scaleX(${
          layer.flip ? -1 : 1
        })`,
      }}
    >
      <img
        src={layer.src}
        alt=""
        draggable={false}
        className="w-full h-full object-fill block"
      />
    </div>
  );
});

const FadedArtwork = React.memo(function FadedArtwork({
  layer,
}: {
  layer: ArtworkLayer;
}) {
  return (
    <img
      src={layer.src}
      alt={layer.name}
      draggable={false}
      className="w-full h-full object-fill opacity-20 pointer-events-none"
    />
  );
});

const LayerRow = React.memo(function LayerRow({
  layer,
  selected,
  onSelect,
  onToggle,
  onDelete,
}: {
  layer: ArtworkLayer;
  selected: boolean;
  onSelect: (layer: ArtworkLayer) => void;
  onToggle: (layer: ArtworkLayer) => void;
  onDelete: (id: number) => void;
}) {
  return (
    <div
      className={`flex items-center gap-2 p-1.5 border transition ${
        selected
          ? "border-silk-black bg-silk-cream/40"
          : "border-silk-border bg-silk-bg/40"
      }`}
    >
      <img
        src={layer.src}
        alt=""
        className="w-8 h-8 object-contain bg-white border border-silk-border flex-none"
      />
      <button
        type="button"
        onClick={() => onSelect(layer)}
        className="flex-1 min-w-0 text-left text-xs truncate text-silk-black"
      >
        {layer.name}
      </button>
      <button
        type="button"
        title={layer.visible ? "Hide" : "Show"}
        onClick={() => onToggle(layer)}
        className="p-1 text-silk-grey hover:text-silk-black"
      >
        {layer.visible ? <IconEye size={14} /> : <IconEyeOff size={14} />}
      </button>
      <button
        type="button"
        title="Delete"
        onClick={() => onDelete(layer.id)}
        className="p-1 text-silk-grey hover:text-red-700"
      >
        <IconTrash size={14} />
      </button>
    </div>
  );
});

const DEBUG_PERF = true;

export function SilkStudioClient() {
  const router = useRouter();
  const { addItem } = useCart();
  const { t, lang } = useLang();
  const [step, setStep] = useState<StudioStep>(0);
  const [panels, setPanels] = useState<PanelsMap>(() => structuredClone(INITIAL_PANELS));
  const [history, setHistory] = useState<PanelsMap[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [tool, setTool] = useState<"move" | "hand">("move");
  const [garmentColor, setGarmentColor] = useState<string>("#F2F2F2");
  const [sizeKey, setSizeKey] = useState<SizeKey>("M");
  const [pvView, setPvView] = useState<"front" | "back">("front");
  const [pvStyle, setPvStyle] = useState<"open" | "closed">("open");
  const [mobileDrawer, setMobileDrawer] = useState<"none" | "left" | "right">("none");
  const [isFlipping2D, setIsFlipping2D] = useState(false);
  const swipe2DStartXRef = useRef<number | null>(null);
  const [showFoldGuides, setShowFoldGuides] = useState<boolean>(true);
  const [showDims, setShowDims] = useState<boolean>(true);
  const [ratioLock, setRatioLock] = useState<boolean>(true);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [stageDragOver, setStageDragOver] = useState(false);
  const [dropDragOver, setDropDragOver] = useState(false);
  const [showWelcome, setShowWelcome] = useState(false);
  // Guided mode selection, shown right after the welcome guide.
  const [showModePicker, setShowModePicker] = useState(false);
  // Couples collage guided builder (style → photos → place on hoodie).
  const [showCollageWizard, setShowCollageWizard] = useState(false);
  const [collageWizardStep, setCollageWizardStep] = useState<1 | 2>(1);
  const [cropModalOpen, setCropModalOpen] = useState(false);
  const [textModalOpen, setTextModalOpen] = useState(false);
  const [isRotating, setIsRotating] = useState(false);
  const [addingToCart, setAddingToCart] = useState(false);
  const [autoUpscale, setAutoUpscale] = useState(false);
  const [studioMode, setStudioMode] = useState<"custom" | "collage">("custom");
  const [collageTemplates, setCollageTemplates] = useState<CollageTemplate[]>(COLLAGE_TEMPLATES);
  const [templatePreviews, setTemplatePreviews] = useState<Record<string, string>>({});
  const [templateSearch, setTemplateSearch] = useState("");
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(
    COLLAGE_TEMPLATES[0]?.id || "couples-4-editorial"
  );
  const [collagePhotos, setCollagePhotos] = useState<Array<string | null>>([
    null,
    null,
    null,
    null,
  ]);
  const [renderingCollage, setRenderingCollage] = useState(false);
  // Which collage the customer placed, kept with the project so the admin can
  // see the template and photo count next to the artwork.
  const [collageMeta, setCollageMeta] = useState<{
    templateId: string;
    templateName: string;
    photoCount: number;
  } | null>(null);

  const nextLayerIdRef = useRef(1);
  const srcRegistryRef = useRef<Map<number, string>>(new Map());
  // Latest panels, available to stable callbacks without re-binding them.
  const panelsRef = useRef(panels);
  panelsRef.current = panels;
  const patternRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewHostRef = useRef<HTMLDivElement>(null);
     const gestureRef = useRef<GestureState | null>(null);
   const renderCountRef = useRef(0);
   renderCountRef.current += 1;
   if (DEBUG_PERF && gestureRef.current && renderCountRef.current % 30 === 0) {
     console.log(`[perf] SilkStudioClient renders during drag: ${renderCountRef.current}`);
   }
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const in2DPreview = step === 4;
  const in3DPreview = step === 5;
  const inAnyPreview = in2DPreview || in3DPreview;
  const activeKey: PanelKey = PANEL_ORDER[Math.min(step, 3)];
  const activeMeta = PANEL_META[activeKey];
  const activeShape = SHAPES[activeMeta.shape];
  const activeLayers = panels[activeKey].layers;
  const selectedLayer = useMemo(
    () => activeLayers.find((l) => l.id === selectedId) ?? null,
    [activeLayers, selectedId]
  );
  const visibleLayers = useMemo(
    () => activeLayers.filter((l) => l.visible),
    [activeLayers]
  );
  const layerListOrder = useMemo(
    () => [...activeLayers].reverse(),
    [activeLayers]
  );

  const [pieceW, pieceH] = useMemo(
    () => pieceCm(activeMeta.shape, sizeKey),
    [activeMeta.shape, sizeKey]
  );
  const [, maxPieceH] = useMemo(
    () => pieceCm(activeMeta.shape, "XL"),
    [activeMeta.shape]
  );
  const sizeVisualScale = maxPieceH > 0 ? pieceH / maxPieceH : 1;

  const garmentColorEntry = GARMENT_COLORS.find(
    (c) => c.hex.toLowerCase() === garmentColor.toLowerCase()
  );
  const darkFabric = garmentColorEntry?.darkFabric ?? isDarkHex(garmentColor);
  const strokeColor = darkFabric ? "#b5b5b5" : "#151515";

  const trigger2DFlip = useCallback((nextView?: "front" | "back") => {
    setIsFlipping2D(true);
    setTimeout(() => {
      setPvView((prev) => nextView ?? (prev === "front" ? "back" : "front"));
      setIsFlipping2D(false);
    }, 150);
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMsg(null), 2600);
  }, []);

  useEffect(() => {
    // The guided mode choice is asked on every visit to the studio, so the
    // user always starts from an explicit Couples / Custom decision.
    try {
      if (!localStorage.getItem("silk-studio-welcome-seen")) setShowWelcome(true);
      else setShowModePicker(true);
    } catch {
      setShowModePicker(true);
    }
  }, []);

  const closeWelcome = () => {
    setShowWelcome(false);
    try {
      localStorage.setItem("silk-studio-welcome-seen", "1");
    } catch {
      // ignore
    }
    // One guided step at a time: pick the design mode next.
    setShowModePicker(true);
  };

  const chooseStudioMode = (mode: "custom" | "collage") => {
    setStudioMode(mode);
    if (mode === "collage") {
      goToStep(0);
      setCollageWizardStep(1);
      setShowCollageWizard(true);
    }
    setShowModePicker(false);
  };

  const pushHistory = useCallback((snapshot: PanelsMap) => {
    // Snapshot only the layer metadata: the base64 artwork stays in
    // srcRegistryRef and is looked up by layer id on undo. No
    // structuredClone means no copy of the artwork strings per edit.
    const clone = {} as PanelsMap;
    for (const k of PANEL_ORDER) {
      clone[k] = {
        layers: snapshot[k].layers.map((l) => {
          if (l.src) srcRegistryRef.current.set(l.id, l.src);
          return { ...l, src: "" };
        }),
      };
    }
    setHistory((prev) => {
      const next = [...prev, clone];
      if (next.length > 10) next.shift();
      return next;
    });
  }, []);

  // Drop artwork retained for layers that no longer exist in the design or
  // in the undo stack. Without this, every uploaded/cropped image stayed in
  // memory for the whole editing session.
  useEffect(() => {
    const live = new Set<number>();
    for (const k of PANEL_ORDER) {
      for (const l of panels[k].layers) live.add(l.id);
    }
    for (const snap of history) {
      for (const k of PANEL_ORDER) {
        for (const l of snap[k].layers) live.add(l.id);
      }
    }
    for (const id of Array.from(srcRegistryRef.current.keys())) {
      if (!live.has(id)) srcRegistryRef.current.delete(id);
    }
  }, [panels, history]);

  const handleSizeChange = useCallback(
    (nextSize: SizeKey) => {
      if (nextSize === sizeKey) return;
      const prevSize = sizeKey;
      const hasAnyLayers = PANEL_ORDER.some((k) => panels[k].layers.length > 0);

      if (!autoUpscale && hasAnyLayers) {
        pushHistory(panels);
        setPanels((prev) => {
          const next = structuredClone(prev);
          for (const pKey of Object.keys(next) as PanelKey[]) {
            const shape = PANEL_META[pKey].shape;
            const [prevW, prevH] = pieceCm(shape, prevSize);
            const [nextW, nextH] = pieceCm(shape, nextSize);
            next[pKey] = {
              layers: next[pKey].layers.map((l) => {
                const wCm = (l.width / 100) * prevW;
                const hCm = (l.height / 100) * prevH;
                const topCm = ((l.y - l.height / 2) / 100) * prevH;
                const cxCm = ((l.x - 50) / 100) * prevW;
                return {
                  ...l,
                  width: clamp((wCm / nextW) * 100, 1, 200),
                  height: clamp((hCm / nextH) * 100, 1, 200),
                  y: clamp(((topCm + hCm / 2) / nextH) * 100, -20, 120),
                  x: clamp(50 + (cxCm / nextW) * 100, -20, 120),
                };
              }),
            };
          }
          return next;
        });
        showToast(`${t("Size")} ${nextSize}: ${t("kept real cm size — resize manually or enable Auto-Adjust.")}`);
      } else if (hasAnyLayers) {
        showToast(`${t("Size")} ${nextSize}: ${t("artworks auto-upscaled proportionally.")}`);
      }

      setSizeKey(nextSize);
    },
    [autoUpscale, panels, pushHistory, showToast, sizeKey, t]
  );

  const handleUndo = useCallback(() => {
    setHistory((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      const restored = structuredClone(last);
      for (const k of PANEL_ORDER) {
        restored[k] = {
          layers: restored[k].layers.map((l: ArtworkLayer) => ({
            ...l,
            src: srcRegistryRef.current.get(l.id) || l.src,
          })),
        };
      }
      setPanels(restored);
      setSelectedId(null);
      showToast(t("Undone"));
      return prev.slice(0, -1);
    });
  }, [showToast, t]);

  const goToStep = (next: StudioStep) => {
    setStep(next);
    setPan({ x: 0, y: 0 });
    setSelectedId(null);
  };

  // Add image from File or built-in URL
  const addImageSource = useCallback(
    (src: string, name: string) => {
      const targetKey = activeKey;
      const probe = new Image();
      probe.crossOrigin = "anonymous";
      probe.onload = () => {
        const [pw, ph] = pieceCm(PANEL_META[targetKey].shape, sizeKey);
        const boxAR = pw / ph;
        const natAR = probe.naturalWidth / probe.naturalHeight || 1;
        let w = 38;
        let h = (w * boxAR) / natAR;
        if (h > 60) {
          h = 60;
          w = (h * natAR) / boxAR;
        }
        const id = nextLayerIdRef.current++;
        srcRegistryRef.current.set(id, src);
        const newLayer: ArtworkLayer = {
          id,
          name,
          src,
          x: 50,
          y: 45,
          width: w,
          height: h,
          rotation: 0,
          flip: false,
          visible: true,
        };
        pushHistory(panelsRef.current);
        setPanels((prev) => ({
          ...prev,
          [targetKey]: { layers: [...prev[targetKey].layers, newLayer] },
        }));
        setSelectedId(id);
        showToast(t("Artwork added. Drag handles to transform."));
      };
      probe.src = src;
    },
    [activeKey, pushHistory, showToast, sizeKey]
  );

  useEffect(() => {
    let cancelled = false;
    fetch("/api/collage-templates")
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled && Array.isArray(data?.templates) && data.templates.length > 0) {
          setCollageTemplates(data.templates);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (studioMode !== "collage") return;
    let cancelled = false;
    (async () => {
      const next: Record<string, string> = {};
      for (const tpl of collageTemplates) {
        if (templatePreviews[tpl.id]) {
          next[tpl.id] = templatePreviews[tpl.id];
          continue;
        }
        try {
          next[tpl.id] = await renderCollageToDataUrl(tpl, []);
        } catch {}
      }
      if (!cancelled) setTemplatePreviews((prev) => ({ ...prev, ...next }));
    })();
    return () => {
      cancelled = true;
    };
  }, [collageTemplates, studioMode]);

  const filteredTemplates = useMemo(() => {
    const q = templateSearch.trim().toLowerCase();
    if (!q) return collageTemplates;
    return collageTemplates.filter(
      (tpl) =>
        tpl.name.toLowerCase().includes(q) ||
        tpl.nameTn.toLowerCase().includes(q) ||
        tpl.description.toLowerCase().includes(q) ||
        tpl.id.toLowerCase().includes(q)
    );
  }, [collageTemplates, templateSearch]);

  const activeTemplate = useMemo(
    () =>
      collageTemplates.find((tpl) => tpl.id === selectedTemplateId) ||
      collageTemplates[0] ||
      COLLAGE_TEMPLATES[0],
    [collageTemplates, selectedTemplateId]
  );

  const visiblePanelOrder: PanelKey[] = useMemo(
    () => (studioMode === "collage" ? ["front", "back"] : PANEL_ORDER),
    [studioMode]
  );

  const handleCollageSlotFile = useCallback(
    (slotIdx: number, files: FileList | null) => {
      if (!files || files.length === 0) return;
      const list = Array.from(files);
      list.slice(0, activeTemplate.photoCount - slotIdx).forEach((file, offset) => {
        if (!file.type.startsWith("image/")) return;
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === "string") {
            setCollagePhotos((prev) => {
              const next = [...prev];
              next[slotIdx + offset] = reader.result as string;
              return next;
            });
          }
        };
        reader.readAsDataURL(file);
      });
    },
    [activeTemplate.photoCount]
  );

  const handleApplyCollage = async () => {
    if (!activeTemplate) return;
    const filled = collagePhotos.filter(Boolean).length;
    if (filled === 0) {
      showToast("Upload at least 1 photo for the collage.");
      return;
    }
    setRenderingCollage(true);
    try {
      const dataUrl = await renderCollageToDataUrl(activeTemplate, collagePhotos);
      setCollageMeta({
        templateId: activeTemplate.id,
        templateName: activeTemplate.name,
        photoCount: filled,
      });
      addImageSource(dataUrl, activeTemplate.name);
    } catch {
      showToast("Could not render collage template.");
    } finally {
      setRenderingCollage(false);
    }
  };

  const applyCollageFromWizard = async () => {
    if (collagePhotos.filter(Boolean).length === 0) {
      showToast(t("Upload at least 1 photo for the collage."));
      return;
    }
    await handleApplyCollage();
    setShowCollageWizard(false);
    goToStep(0);
  };

  const handleFiles = useCallback(
    (files: FileList | File[]) => {
      // Preview artwork: 1000px is enough for the 2D/3D preview. Final
      // production artwork is supplied by the customer separately, so the
      // uploaded preview can stay small and keep the order JSON light.
      const MAX_ARTWORK_PX = 1000;
      const ARTWORK_QUALITY = 0.85;
      Array.from(files).forEach((file) => {
        if (!file.type.startsWith("image/")) {
          showToast(t("Please choose a PNG, JPG, or SVG image."));
          return;
        }
        const beforeKB = file.size / 1024;
        // SVGs stay as-is (vector); raster images are downscaled on the client.
        if (file.type === "image/svg+xml") {
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === "string") {
              if (DEBUG_PERF) {
                console.log(
                  `[perf] artwork upload (svg) before=${beforeKB.toFixed(1)}KB after=${beforeKB.toFixed(1)}KB`
                );
              }
              addImageSource(reader.result, file.name);
            }
          };
          reader.readAsDataURL(file);
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result !== "string") return;
          const img = new Image();
          img.onload = () => {
            let w = img.naturalWidth || img.width;
            let h = img.naturalHeight || img.height;
            const longest = Math.max(w, h);
            if (longest > MAX_ARTWORK_PX) {
              const scale = MAX_ARTWORK_PX / longest;
              w = Math.round(w * scale);
              h = Math.round(h * scale);
            }
            const canvas = document.createElement("canvas");
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext("2d");
            if (!ctx) {
              addImageSource(reader.result as string, file.name);
              return;
            }
            ctx.drawImage(img, 0, 0, w, h);
            const finish = (dataUrl: string) => {
              const afterKB = dataUrl.length / 1024;
              if (DEBUG_PERF) {
                console.log(
                  `[perf] artwork upload before=${beforeKB.toFixed(1)}KB after=${afterKB.toFixed(1)}KB`
                );
              }
              addImageSource(dataUrl, file.name);
            };
            // WebP keeps transparency, so use it for every raster artwork.
            // The old code kept transparent art as lossless PNG, which made
            // each layer several MB and tripped the 5 MB design JSON guard.
            let webpSupported = false;
            try {
              webpSupported = canvas
                .toDataURL("image/webp")
                .startsWith("data:image/webp");
            } catch {
              webpSupported = false;
            }
            if (webpSupported) {
              finish(canvas.toDataURL("image/webp", ARTWORK_QUALITY));
            } else {
              finish(canvas.toDataURL("image/png"));
            }
          };
          img.src = reader.result as string;
        };
        reader.readAsDataURL(file);
      });
    },
    [addImageSource, showToast]
  );

  const updateSelectedLayer = useCallback(
    (updater: (layer: ArtworkLayer) => ArtworkLayer, recordHistory = true) => {
      if (selectedId === null) return;
      if (recordHistory) pushHistory(panelsRef.current);
      setPanels((prev) => ({
        ...prev,
        [activeKey]: {
          layers: prev[activeKey].layers.map((l) =>
            l.id === selectedId ? updater(l) : l
          ),
        },
      }));
    },
    [activeKey, pushHistory, selectedId]
  );

  const deleteLayer = useCallback(
    (id?: number) => {
      const target = id ?? selectedId;
      if (target === null) return;
      pushHistory(panelsRef.current);
      setPanels((prev) => ({
        ...prev,
        [activeKey]: {
          layers: prev[activeKey].layers.filter((l) => l.id !== target),
        },
      }));
      if (selectedId === target) setSelectedId(null);
      showToast(t("Artwork deleted. Ctrl+Z to undo."));
    },
    [activeKey, pushHistory, selectedId, showToast]
  );

  const selectLayer = useCallback(
    (l: ArtworkLayer) => {
      if (!l.visible) {
        pushHistory(panelsRef.current);
        setPanels((prev) => ({
          ...prev,
          [activeKey]: {
            layers: prev[activeKey].layers.map((x) =>
              x.id === l.id ? { ...x, visible: true } : x
            ),
          },
        }));
      }
      setSelectedId(l.id);
    },
    [activeKey, pushHistory]
  );

  const toggleLayerVisibility = useCallback(
    (l: ArtworkLayer) => {
      pushHistory(panelsRef.current);
      setPanels((prev) => ({
        ...prev,
        [activeKey]: {
          layers: prev[activeKey].layers.map((x) =>
            x.id === l.id ? { ...x, visible: !x.visible } : x
          ),
        },
      }));
      if (l.visible) setSelectedId((prev) => (prev === l.id ? null : prev));
    },
    [activeKey, pushHistory]
  );

  // Pointer gestures on pattern stage (move, 8-handle resize, rotate, pan)
  const onObjectPointerDown = (e: React.PointerEvent, layer: ArtworkLayer) => {
    if (tool === "hand") return;
    e.stopPropagation();
    setSelectedId(layer.id);
    const patternEl = patternRef.current;
    if (!patternEl) return;
    const rect = patternEl.getBoundingClientRect();
    const center = {
      x: rect.left + (rect.width * layer.x) / 100,
      y: rect.top + (rect.height * layer.y) / 100,
    };
    const handleType = (e.target as HTMLElement).dataset?.handle || null;
    pushHistory(panels);

    if (handleType === "rotate") {
      setIsRotating(true);
      gestureRef.current = {
        type: "rotate",
        id: layer.id,
        startAngle: Math.atan2(e.clientY - center.y, e.clientX - center.x),
        startRotation: layer.rotation,
        center,
        changed: false,
      };
    } else if (handleType) {
      gestureRef.current = {
        type: "resize",
        id: layer.id,
        startX: e.clientX,
        startY: e.clientY,
        startXPos: layer.x,
        startYPos: layer.y,
        startW: layer.width,
        startH: layer.height,
        rect,
        handle: handleType,
        rotation: layer.rotation,
        flip: layer.flip,
        ratio: layer.width / layer.height,
        changed: false,
      };
    } else {
      gestureRef.current = {
        type: "move",
        id: layer.id,
        dx: e.clientX - center.x,
        dy: e.clientY - center.y,
        rect,
        changed: false,
      };
    }
    e.preventDefault();
  };

  useEffect(() => {
    let frame: number | null = null;
    let pending: PointerEvent | null = null;

    const applyMove = (e: PointerEvent) => {
      const g = gestureRef.current;
      if (!g) return;

      if (g.type === "pan") {
        setPan({ x: g.ox + e.clientX - g.sx, y: g.oy + e.clientY - g.sy });
        return;
      }

      g.changed = true;
      setPanels((prev) => {
        const layers = prev[activeKey].layers.map((l) => {
          if (l.id !== g.id) return l;
          const copy = { ...l };

          if (g.type === "move") {
            copy.x = clamp(((e.clientX - g.dx - g.rect.left) / g.rect.width) * 100, -20, 120);
            copy.y = clamp(((e.clientY - g.dy - g.rect.top) / g.rect.height) * 100, -20, 120);
          } else if (g.type === "resize") {
            const dx = e.clientX - g.startX;
            const dy = e.clientY - g.startY;
            const rad = (g.rotation * Math.PI) / 180;
            const localX = dx * Math.cos(rad) + dy * Math.sin(rad);
            const localY = -dx * Math.sin(rad) + dy * Math.cos(rad);
            const hasW = g.handle.includes("e") || g.handle.includes("w");
            const hasH = g.handle.includes("n") || g.handle.includes("s");
            const signX = (g.handle.includes("w") ? -1 : 1) * (g.flip ? -1 : 1);
            const signY = g.handle.includes("n") ? -1 : 1;

            let newW = g.startW + (hasW ? (signX * localX) / g.rect.width * 100 : 0);
            let newH = g.startH + (hasH ? (signY * localY) / g.rect.height * 100 : 0);

            if (ratioLock) {
              if (hasW && hasH) {
                const f = Math.max(0.05, (newW / g.startW + newH / g.startH) / 2);
                newW = g.startW * f;
                newH = g.startH * f;
              } else if (hasW) {
                newH = newW / g.ratio;
              } else if (hasH) {
                newW = newH * g.ratio;
              }
            }
            newW = clamp(newW, 2, 200);
            newH = clamp(newH, 2, 200);

            const dW = newW - g.startW;
            const dH = newH - g.startH;
            const sx = ((hasW ? signX * dW / 2 : 0) * g.rect.width) / 100;
            const sy = ((hasH ? signY * dH / 2 : 0) * g.rect.height) / 100;
            const wx = sx * Math.cos(rad) - sy * Math.sin(rad);
            const wy = sx * Math.sin(rad) + sy * Math.cos(rad);

            copy.x = clamp(g.startXPos + (wx / g.rect.width) * 100, -20, 120);
            copy.y = clamp(g.startYPos + (wy / g.rect.height) * 100, -20, 120);
            copy.width = newW;
            copy.height = newH;
          } else if (g.type === "rotate") {
            const a = Math.atan2(e.clientY - g.center.y, e.clientX - g.center.x);
            let r = g.startRotation + ((a - g.startAngle) * 180) / Math.PI;
            if (e.shiftKey) r = Math.round(r / 15) * 15;
            copy.rotation = r;
          }
          return copy;
        });

        return { ...prev, [activeKey]: { layers } };
      });
    };

    // A 1000 Hz mouse fires far more pointermove events than the screen can
    // paint. Coalesce them into one state update per animation frame.
    const flushPending = () => {
      if (frame !== null) {
        cancelAnimationFrame(frame);
        frame = null;
      }
      const ev = pending;
      pending = null;
      if (ev) applyMove(ev);
    };

    const onPointerMove = (e: PointerEvent) => {
      const g = gestureRef.current;
      if (!g) return;
      if (g.type === "pan") {
        applyMove(e);
        return;
      }
      pending = e;
      if (frame !== null) return;
      frame = requestAnimationFrame(() => {
        frame = null;
        const ev = pending;
        pending = null;
        if (ev) applyMove(ev);
      });
    };

    const onPointerUp = () => {
      // Apply the last position before the gesture ends.
      flushPending();
      const g = gestureRef.current;
      if (g && g.type === "rotate") {
        setIsRotating(false);
      }
      if (g && g.type !== "pan" && !g.changed) {
        setHistory((prev) => prev.slice(0, -1));
      }
      gestureRef.current = null;
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    return () => {
      if (frame !== null) cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
    };
  }, [activeKey, ratioLock]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target && target.matches("input,textarea,select")) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        handleUndo();
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey || inAnyPreview) return;

      const k = e.key.toLowerCase();
      if (k === "v") {
        setTool("move");
        return;
      }
      if (k === "h") {
        setTool("hand");
        return;
      }
      if (selectedId === null) return;

      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        deleteLayer();
        return;
      }

      const nudge: Record<string, [number, number]> = {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, -1],
        ArrowDown: [0, 1],
      };
      if (nudge[e.key]) {
        e.preventDefault();
        const [dx, dy] = nudge[e.key];
        updateSelectedLayer((l) => ({
          ...l,
          x: clamp(l.x + dx, -20, 120),
          y: clamp(l.y + dy, -20, 120),
        }));
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [deleteLayer, handleUndo, inAnyPreview, selectedId, updateSelectedLayer]);

  // Exact cm inputs
  const handleCmChange = (field: "w" | "h" | "top" | "cx", raw: string) => {
    const v = parseFloat(raw);
    if (!Number.isFinite(v) || !selectedLayer) return;
    updateSelectedLayer((l) => {
      let w = (l.width / 100) * pieceW;
      let h = (l.height / 100) * pieceH;
      let x = l.x;
      let y = l.y;
      if (field === "w" && v > 0) {
        if (ratioLock) h = (h * v) / w;
        w = v;
      }
      if (field === "h" && v > 0) {
        if (ratioLock) w = (w * v) / h;
        h = v;
      }
      const nextW = clamp((w / pieceW) * 100, 1, 200);
      const nextH = clamp((h / pieceH) * 100, 1, 200);
      if (field === "top") y = ((v + h / 2) / pieceH) * 100;
      if (field === "cx") x = 50 + (v / pieceW) * 100;
      return { ...l, x, y, width: nextW, height: nextH };
    });
  };

  // Build full project JSON payload. `artworkUrls` swaps artwork that now lives
  // in object storage for its public URL instead of a multi-megabyte base64
  // string, which is what keeps the order row small.
  const buildProjectData = () => {
    const swatch = GARMENT_COLORS.find((s) => s.hex.toLowerCase() === garmentColor.toLowerCase());
    const colorName = swatch?.name || garmentColor;
    return {
      hoodieSize: sizeKey,
      size: sizeKey,
      garmentColor,
      colorName,
      ...(collageMeta ? { collage: collageMeta } : {}),
      panels: Object.fromEntries(
        PANEL_ORDER.map((k) => {
          const [pw, ph] = pieceCm(PANEL_META[k].shape, sizeKey);
          return [
            k,
            panels[k].layers.map((l) => ({
              id: l.id,
              name: l.name,
              artworkDataUrl: l.src,
              position: { x: l.x, y: l.y },
              size: { width: l.width, height: l.height },
              sizeCm: {
                width: +fmtCm((l.width / 100) * pw),
                height: +fmtCm((l.height / 100) * ph),
              },
              fromTopCm: +fmtCm(((l.y - l.height / 2) / 100) * ph),
              fromCenterCm: +fmtCm(((l.x - 50) / 100) * pw),
              rotation: l.rotation,
              flip: l.flip,
              visible: l.visible,
            })),
          ];
        })
      ),
    };
  };

  // Export project JSON
  const exportProjectJson = () => {
    const result = buildProjectData();

    const blob = new Blob([JSON.stringify(result, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `silk-hoodie-${sizeKey}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(t("Design project (.json) downloaded"));
  };

  const handleAddToCart = async () => {
    const totalLayers = PANEL_ORDER.reduce((acc, k) => acc + panels[k].layers.length, 0);
    if (totalLayers === 0) {
      showToast(t("Add at least one artwork or text before ordering."));
      return;
    }
    setAddingToCart(true);
    try {
      const res = await fetch(`/api/studio/variant?size=${encodeURIComponent(sizeKey)}`);
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || t("Failed to look up hoodie size variant."));
        return;
      }
      const buildStart = performance.now();
      const projectJson = buildProjectData();
      const designJson = JSON.stringify(projectJson);
      const designBytes = designJson.length;
      // Stay under Vercel's 4.5 MB serverless request limit.
      if (designBytes > 3.5 * 1024 * 1024) {
        showToast(t("Your artwork is too large. Please use a smaller image."));
        setAddingToCart(false);
        return;
      }
      if (DEBUG_PERF) {
        const layerCount = PANEL_ORDER.reduce(
          (acc, k) => acc + panels[k].layers.length,
          0
        );
        const utf8Bytes = new TextEncoder().encode(designJson).length;
        console.log(
          `[PERF] studio design JSON bytes=${utf8Bytes} (${(utf8Bytes / 1024).toFixed(
            1
          )}KB) layers=${layerCount} buildMs=${(performance.now() - buildStart).toFixed(1)}`
        );
      }
      addItem({
        variantId: data.variantId,
        productId: data.productId,
        productSlug: data.productSlug,
        name: t("Custom Studio Hoodie (450GSM)"),
        priceMillimes: data.priceMillimes ?? 89000,
        size: sizeKey,
        color: String(projectJson.colorName || garmentColor),
        image: data.image || "/hoodie-placeholder.png",
        quantity: 1,
        maxStock: typeof data.stock === "number" ? data.stock : 10,
        isCustomDesign: true,
        customDesignJson: designJson,
      });
      showToast(t("Custom hoodie added to cart! Redirecting to checkout..."));
      router.push("/checkout");
    } catch {
      showToast(t("Network error while adding custom hoodie to cart."));
    } finally {
      setAddingToCart(false);
    }
  };

  // Export 2D SVG Preview as PNG
  const export2DPng = () => {
    const svg = previewHostRef.current?.querySelector("svg");
    if (!svg) return;
    const vb = svg.viewBox.baseVal;
    const W = 2400;
    const H = Math.round((W * vb.height) / vb.width);
    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute("width", String(W));
    clone.setAttribute("height", String(H));
    const url = URL.createObjectURL(
      new Blob([new XMLSerializer().serializeToString(clone)], {
        type: "image/svg+xml;charset=utf-8",
      })
    );
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, W, H);
        ctx.drawImage(img, 0, 0, W, H);
      }
      URL.revokeObjectURL(url);
      canvas.toBlob((blob) => {
        if (!blob) return;
        const pngUrl = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = pngUrl;
        a.download = `silk-hoodie-${pvView}-${sizeKey}.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(pngUrl), 1000);
        showToast(t("2D preview PNG downloaded"));
      }, "image/png");
    };
    img.src = url;
  };

  // Build stitched 2D SVG markup
  const stitchedSvg = useMemo(() => {
    const perfStart = DEBUG_PERF ? performance.now() : 0;
    const finish = (value: string) => {
      if (DEBUG_PERF) console.log(`[perf] stitchedSvg ms=${(performance.now() - perfStart).toFixed(1)} len=${value.length}`);
      return value;
    };
    if (!in2DPreview) return "";
    const c = SIZE_CHART[sizeKey];
    const X = kx(sizeKey);
    const YB = kyBody(sizeKey);
    const YS = kySleeve(sizeKey);
    const hw = c.chest / 2;
    const ribLine = darkFabric ? "#5a5a5a" : "#d2d2d2";
    const tagInk = darkFabric ? "#ffffff" : "#151515";
    const tagHalo = darkFabric ? "#000000" : "#ffffff";
    const line = `stroke="${strokeColor}" stroke-width="1.6" stroke-linejoin="round" vector-effect="non-scaling-stroke"`;
    const fsU = 2.3 / X;
    const haloU = 0.7 / X;
    const bodyTf = `scale(${X} ${YB}) translate(-336.5 -132)`;

    const renderArt = (
      layers: ArtworkLayer[],
      box: [number, number, number, number],
      xOffsetPct = 0,
      mirrorX = false
    ) => {
      const [bx, by, bw, bh] = box;
      return layers
        .filter((l) => l.visible)
        .map((l) => {
          const lx = mirrorX ? 100 - l.x : l.x;
          const rot = mirrorX ? -l.rotation : l.rotation;
          const flipScale = (l.flip ? -1 : 1) * (mirrorX ? -1 : 1);
          const cx = bx + ((lx + xOffsetPct) / 100) * bw;
          const cy = by + (l.y / 100) * bh;
          const w = (l.width / 100) * bw;
          const h = (l.height / 100) * bh;
          return `<image href="${l.src}" x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" preserveAspectRatio="none" transform="translate(${cx} ${cy}) rotate(${rot}) scale(${flipScale} 1)"/>`;
        })
        .join("");
    };

    // Sleeve split along the vertical center symmetrical line (x = 50%):
    // - Front view displays the 0%..50% half of the sleeve piece
    // - Back view displays the 50%..100% half (mirrored horizontally as viewed from behind)
    const renderSleeveArt = (
      layers: ArtworkLayer[],
      box: [number, number, number, number],
      isBackView: boolean
    ) => {
      if (!isBackView) {
        return renderArt(layers, box, 25, false);
      }
      return renderArt(layers, box, 25, true);
    };

    if (pvStyle === "open") {
      const hoodLining = darkFabric ? "#2d2d2d" : "#151515";
      const stitchStroke = darkFabric ? "#9a9a9a" : "#444444";
      const techFill = `fill="${garmentColor}" stroke="${strokeColor}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"`;
      const techSeam = `fill="none" stroke="${strokeColor}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"`;
      const techStitch = `fill="none" stroke="${stitchStroke}" stroke-width="1.1" stroke-dasharray="4 3" stroke-linecap="round" stroke-linejoin="round"`;
      const techLining = `fill="${hoodLining}" stroke="${strokeColor}" stroke-width="1.8" stroke-linejoin="round"`;

      const openLSleeveClip = "M 276 96 L 44 108 L 44 188 L 284 260 Z";
      const openRSleeveClip = "M 624 96 L 856 108 L 856 188 L 616 260 Z";
      const openBodyBox: [number, number, number, number] = [300, 72, 300, 334];
      const openBodyH_cm = c.length - RIB_CM;
      const openPxPerCmX = openBodyBox[2] / c.chest;
      const openPxPerCmY = openBodyBox[3] / openBodyH_cm;

      const renderOpenBodyArt = (layers: ArtworkLayer[], shape: "front" | "back") => {
        const [pw, ph] = pieceCm(shape, sizeKey);
        return layers
          .filter((l) => l.visible)
          .map((l) => {
            const cx = openBodyBox[0] + (l.x / 100) * openBodyBox[2];
            const cy = openBodyBox[1] + (l.y / 100) * openBodyBox[3];
            const w = (l.width / 100) * pw * openPxPerCmX;
            const h = (l.height / 100) * ph * openPxPerCmY;
            return `<image href="${l.src}" x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" preserveAspectRatio="none" transform="translate(${cx} ${cy}) rotate(${l.rotation}) scale(${l.flip ? -1 : 1} 1)"/>`;
          })
          .join("");
      };

      // Map 2D Sleeve layers onto Straight Open Sleeves with UNIFIED pxPerCm scale:
      // - Top edge of sleeve in SVG = CENTER FOLD LINE (x = 50% in 2D editor)
      // - Bottom edge of sleeve in SVG = UNDERARM SEAM (x = 0% on Front half, x = 100% on Back half)
      // - Local +Y of image points from shoulder (t=0) -> cuff (t=1)
      const renderOpenSleeveArt = (
        layers: ArtworkLayer[],
        side: "left" | "right",
        half: "front" | "back"
      ) => {
        const [pw, ph] = pieceCm("sleeve", sizeKey);
        const svgSleeveLen = 232.3;
        const pxPerCm = svgSleeveLen / ph;

        const sx = side === "left" ? 276 : 624;
        const sy = 96;
        const cx = side === "left" ? 44 : 856;
        const cy = 108;
        const axisDx = cx - sx;
        const axisDy = cy - sy;
        // Rotation so local +Y (bottom of artwork) points from shoulder -> cuff
        const baseRot = (Math.atan2(-axisDx, axisDy) * 180) / Math.PI;

        return layers
          .filter((l) => l.visible)
          .map((l) => {
            const tY = l.y / 100;
            const topX = sx + axisDx * tY;
            const topY = sy + axisDy * tY;
            const botX =
              (side === "left" ? 284 : 616) +
              ((side === "left" ? 44 : 856) - (side === "left" ? 284 : 616)) * tY;
            const botY = 260 + (188 - 260) * tY;
            const localSpan = Math.hypot(botX - topX, botY - topY) || 1;

            // Distance from CENTER FOLD EDGE (x = 50%) using unified pxPerCm
            const distFromFoldCm =
              half === "front" ? ((50 - l.x) / 100) * pw : ((l.x - 50) / 100) * pw;
            const distPx = distFromFoldCm * pxPerCm;
            const px = topX + ((botX - topX) / localSpan) * distPx;
            const py = topY + ((botY - topY) / localSpan) * distPx;

            const wFull = (l.width / 100) * pw * pxPerCm;
            const hFull = (l.height / 100) * ph * pxPerCm;

            const rot = baseRot + (half === "front" ? l.rotation : -l.rotation);
            const flipX = (l.flip ? -1 : 1) * (half === "back" ? -1 : 1);

            return `<image href="${l.src}" x="${-wFull / 2}" y="${-hFull / 2}" width="${wFull}" height="${hFull}" preserveAspectRatio="none" transform="translate(${px.toFixed(2)} ${py.toFixed(2)}) rotate(${rot.toFixed(2)}) scale(${flipX} 1)"/>`;
          })
          .join("");
      };

      const guideOpacity = showFoldGuides ? "1" : "0";
      const foldGuidesFront = `
        <path d="M 276 96 L 44 108" fill="none" stroke="#ef4444" stroke-width="1.4" stroke-dasharray="6 4" opacity="${guideOpacity}"/>
        <text x="160" y="90" text-anchor="middle" transform="rotate(-3, 160, 90)" font-size="9.5" font-weight="700" letter-spacing="0.8" fill="#dc2626" opacity="${guideOpacity}">${t("CENTER FOLD EDGE")}</text>
      `;
      const foldGuidesRight = `
        <path d="M 624 96 L 856 108" fill="none" stroke="#ef4444" stroke-width="1.4" stroke-dasharray="6 4" opacity="${guideOpacity}"/>
        <text x="740" y="90" text-anchor="middle" transform="rotate(3, 740, 90)" font-size="9.5" font-weight="700" letter-spacing="0.8" fill="#dc2626" opacity="${guideOpacity}">${t("CENTER FOLD EDGE")}</text>
      `;

      const openDimText = showDims
        ? `
          <text x="450" y="456" text-anchor="middle" font-size="12" font-weight="700" letter-spacing="1.4" fill="#52525b">FRONT VIEW · CHEST ${c.chest} CM · BODY ${openBodyH_cm} CM (+${RIB_CM} CM RIB)</text>
          <text x="1370" y="456" text-anchor="middle" font-size="12" font-weight="700" letter-spacing="1.4" fill="#52525b">BACK VIEW · LENGTH ${c.length} CM · SLEEVE ${c.sleeve - CUFF_CM} CM (+${CUFF_CM} CM CUFF)</text>
        `
        : "";

      return finish(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${pvView === "front" ? "0 0 920 480" : "920 0 920 480"}" class="w-full h-auto max-h-full">
        <defs>
          <clipPath id="open-view-clip"><rect x="${pvView === "front" ? 0 : 920}" y="0" width="920" height="480"/></clipPath>
          <clipPath id="open-clip-ls"><path d="${openLSleeveClip}"/></clipPath>
          <clipPath id="open-clip-rs"><path d="${openRSleeveClip}"/></clipPath>
          <clipPath id="open-clip-fb"><path d="M 340 72 L 450 112 L 560 72 C 578 86, 588 102, 594 124 C 602 175, 604 220, 596 256 C 604 295, 608 345, 600 385 C 596 396, 590 402, 582 406 C 500 398, 400 398, 318 406 C 310 402, 304 396, 300 385 C 292 345, 296 295, 304 256 C 296 220, 298 175, 306 124 C 312 102, 322 86, 340 72 Z"/></clipPath>
          <clipPath id="open-clip-bb"><path d="M 340 72 C 375 96, 412 114, 450 116 C 488 114, 525 96, 560 72 C 578 86, 588 102, 594 124 C 602 175, 604 220, 596 256 C 604 295, 608 345, 600 385 C 596 396, 590 402, 582 406 C 500 398, 400 398, 318 406 C 310 402, 304 396, 300 385 C 292 345, 296 295, 304 256 C 296 220, 298 175, 306 124 C 312 102, 322 86, 340 72 Z"/></clipPath>
        </defs>
        <g clip-path="url(#open-view-clip)">
        <rect x="0" y="0" width="1840" height="480" fill="#ffffff"/>

        <!-- FRONT VIEW (STRAIGHT OPEN SLEEVES) -->
        <g transform="translate(20, 15)">
          <!-- Left Sleeve (Wearer's Right Sleeve - Front Half) -->
          <path ${techFill} d="M 340 72 C 318 82, 298 94, 276 96 L 44 108 L 44 188 L 284 260 C 294 264, 300 264, 304 256 C 310 200, 322 135, 340 72 Z"/>
          <g clip-path="url(#open-clip-ls)">${renderOpenSleeveArt(panels.right.layers, "left", "front")}</g>
          <path ${techSeam} d="M 276 96 L 284 260"/>
          ${foldGuidesFront}
          <path ${techFill} d="M 44 108 L 12 112 L 12 184 L 44 188 Z"/>
          <path ${techSeam} d="M 38 109 L 38 187"/>

          <!-- Right Sleeve (Wearer's Left Sleeve - Front Half) -->
          <path ${techFill} d="M 560 72 C 582 82, 602 94, 624 96 L 856 108 L 856 188 L 616 260 C 606 264, 600 264, 596 256 C 590 200, 578 135, 560 72 Z"/>
          <g clip-path="url(#open-clip-rs)">${renderOpenSleeveArt(panels.left.layers, "right", "front")}</g>
          <path ${techSeam} d="M 624 96 L 616 260"/>
          ${foldGuidesRight}
          <path ${techFill} d="M 856 108 L 888 112 L 888 184 L 856 188 Z"/>
          <path ${techSeam} d="M 862 109 L 862 187"/>

          <!-- Front Body -->
          <path ${techFill} d="M 340 72 L 450 112 L 560 72 C 578 86, 588 102, 594 124 C 602 175, 604 220, 596 256 C 604 295, 608 345, 600 385 C 596 396, 590 402, 582 406 C 500 398, 400 398, 318 406 C 310 402, 304 396, 300 385 C 292 345, 296 295, 304 256 C 296 220, 298 175, 306 124 C 312 102, 322 86, 340 72 Z"/>
          <g clip-path="url(#open-clip-fb)">${renderOpenBodyArt(panels.front.layers, "front")}</g>
          <path ${techSeam} d="M 332 104 C 314 155, 306 205, 304 256"/>
          <path ${techSeam} d="M 568 104 C 586 155, 594 205, 596 256"/>

          <!-- Hem -->
          <path ${techFill} d="M 318 406 C 400 398, 500 398, 582 406 L 576 428 C 498 420, 402 420, 324 428 Z"/>
          <path ${techSeam} d="M 320 411 C 400 403, 500 403, 580 411"/>

          <!-- Pocket -->
          <path ${techFill} d="M 372 294 L 528 294 L 552 368 L 544 402 C 484 398, 416 398, 356 402 L 348 368 Z"/>
          <path ${techStitch} d="M 376 299 L 524 299 L 546 368 L 539 397 C 482 393, 418 393, 361 397 L 354 368 Z"/>

          <!-- Hood -->
          <path ${techFill} d="M 386 16 L 514 16 C 524 16, 530 24, 534 36 L 546 72 L 450 112 L 354 72 L 366 36 C 370 24, 376 16, 386 16 Z"/>
          <path ${techLining} d="M 382 26 L 518 26 C 510 56, 484 86, 450 106 C 416 86, 390 56, 382 26 Z"/>
          <path ${techSeam} d="M 374 26 C 384 62, 412 90, 450 112 C 488 90, 516 62, 526 26"/>
        </g>

        <!-- BACK VIEW (STRAIGHT OPEN SLEEVES) -->
        <g transform="translate(920, 15)">
          <!-- Left Sleeve on Back View (Wearer's Left Sleeve - Back Half) -->
          <path ${techFill} d="M 340 72 C 318 82, 298 94, 276 96 L 44 108 L 44 188 L 284 260 C 294 264, 300 264, 304 256 C 310 200, 322 135, 340 72 Z"/>
          <g clip-path="url(#open-clip-ls)">${renderOpenSleeveArt(panels.left.layers, "left", "back")}</g>
          <path ${techSeam} d="M 276 96 L 284 260"/>
          ${foldGuidesFront}
          <path ${techFill} d="M 44 108 L 12 112 L 12 184 L 44 188 Z"/>
          <path ${techSeam} d="M 38 109 L 38 187"/>

          <!-- Right Sleeve on Back View (Wearer's Right Sleeve - Back Half) -->
          <path ${techFill} d="M 560 72 C 582 82, 602 94, 624 96 L 856 108 L 856 188 L 616 260 C 606 264, 600 264, 596 256 C 590 200, 578 135, 560 72 Z"/>
          <g clip-path="url(#open-clip-rs)">${renderOpenSleeveArt(panels.right.layers, "right", "back")}</g>
          <path ${techSeam} d="M 624 96 L 616 260"/>
          ${foldGuidesRight}
          <path ${techFill} d="M 856 108 L 888 112 L 888 184 L 856 188 Z"/>
          <path ${techSeam} d="M 862 109 L 862 187"/>

          <!-- Back Body -->
          <path ${techFill} d="M 340 72 C 375 96, 412 114, 450 116 C 488 114, 525 96, 560 72 C 578 86, 588 102, 594 124 C 602 175, 604 220, 596 256 C 604 295, 608 345, 600 385 C 596 396, 590 402, 582 406 C 500 398, 400 398, 318 406 C 310 402, 304 396, 300 385 C 292 345, 296 295, 304 256 C 296 220, 298 175, 306 124 C 312 102, 322 86, 340 72 Z"/>
          <g clip-path="url(#open-clip-bb)">${renderOpenBodyArt(panels.back.layers, "back")}</g>
          <path ${techSeam} d="M 332 104 C 314 155, 306 205, 304 256"/>
          <path ${techSeam} d="M 568 104 C 586 155, 594 205, 596 256"/>

          <!-- Back Hem -->
          <path ${techFill} d="M 318 406 C 400 398, 500 398, 582 406 L 576 428 C 498 420, 402 420, 324 428 Z"/>
          <path ${techSeam} d="M 320 411 C 400 403, 500 403, 580 411"/>

          <!-- Back Hood -->
          <path ${techFill} d="M 386 18 L 514 18 C 524 18, 530 26, 534 38 L 546 72 C 514 96, 482 114, 450 116 C 418 114, 386 96, 354 72 L 366 38 C 370 26, 376 18, 386 18 Z"/>
          <path ${techSeam} d="M 450 18 L 450 116"/>
        </g>

        ${openDimText}
        </g>
      </svg>`);
    }

    if (pvStyle === "closed") {
      const hoodLining = darkFabric ? "#2d2d2d" : "#151515";
      const stitchStroke = darkFabric ? "#9a9a9a" : "#444444";
      const techFill = `fill="${garmentColor}" stroke="${strokeColor}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"`;
      const techSeam = `fill="none" stroke="${strokeColor}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"`;
      const techStitch = `fill="none" stroke="${stitchStroke}" stroke-width="1.1" stroke-dasharray="4 3" stroke-linecap="round" stroke-linejoin="round"`;
      const techLining = `fill="${hoodLining}" stroke="${strokeColor}" stroke-width="1.8" stroke-linejoin="round"`;

      const lSleevePath =
        "M 160 72 C 142 84, 132 96, 120 120 C 90 180, 50 265, 22 350 C 16 370, 14 385, 16 392 L 72 426 C 84 416, 102 396, 124 362 L 122 330 C 114 275, 130 190, 160 72 Z";
      const rSleevePath =
        "M 380 72 C 398 84, 408 96, 420 120 C 450 180, 490 265, 518 350 C 524 370, 526 385, 524 392 L 468 426 C 456 416, 438 396, 416 362 L 418 330 C 426 275, 410 190, 380 72 Z";
      const frontBodyPath =
        "M 160 72 L 270 112 L 380 72 C 396 86, 404 102, 410 124 C 422 185, 432 265, 424 335 C 420 362, 412 385, 402 406 C 320 398, 220 398, 138 406 C 128 385, 120 362, 116 335 C 108 265, 118 185, 130 124 C 136 102, 144 86, 160 72 Z";
      const backBodyPath =
        "M 160 72 C 195 96, 232 114, 270 116 C 308 114, 345 96, 380 72 C 396 86, 404 102, 410 124 C 422 185, 432 265, 424 335 C 420 362, 412 385, 402 406 C 320 398, 220 398, 138 406 C 128 385, 120 362, 116 335 C 108 265, 118 185, 130 124 C 136 102, 144 86, 160 72 Z";
      const pocketPath =
        "M 192 294 L 348 294 L 372 368 L 364 402 C 304 398, 236 398, 176 402 L 168 368 Z";

      // Exact cm-calibrated boxes matching the 2D editor's pieceCm() dimensions:
      // Front/Back body: width = 308 px (= chest_cm), height = 308 * (bodyH_cm / chest_cm)
      const bodyH_cm = c.length - RIB_CM;
      const bodyBoxW = 308;
      const bodyBoxH = 334;
      const bodyBox: [number, number, number, number] = [116, 72, bodyBoxW, bodyBoxH];
      const pxPerCmX = bodyBoxW / c.chest;
      const pxPerCmY = bodyBoxH / bodyH_cm;

      // Curved angled sleeve cross-section math (exact cubic Bezier outer fold edge -> inner underarm seam)
      const cubicBezierPt = (
        p0: { x: number; y: number },
        p1: { x: number; y: number },
        p2: { x: number; y: number },
        p3: { x: number; y: number },
        t: number
      ) => {
        const u = 1 - t;
        const tt = t * t;
        const uu = u * u;
        return {
          x: uu * u * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + tt * t * p3.x,
          y: uu * u * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + tt * t * p3.y,
        };
      };

      const getAngledCrossSection = (side: "left" | "right", t: number) => {
        if (side === "left") {
          return {
            outerPt: cubicBezierPt(
              { x: 120, y: 120 },
              { x: 90, y: 180 },
              { x: 50, y: 265 },
              { x: 16, y: 392 },
              t
            ),
            innerPt: { x: 132 + (72 - 132) * t, y: 140 + (426 - 140) * t },
          };
        }
        return {
          outerPt: cubicBezierPt(
            { x: 420, y: 120 },
            { x: 450, y: 180 },
            { x: 490, y: 265 },
            { x: 524, y: 392 },
            t
          ),
          innerPt: { x: 408 + (468 - 408) * t, y: 140 + (426 - 140) * t },
        };
      };

      const renderAngledSleeveArt = (
        layers: ArtworkLayer[],
        side: "left" | "right",
        half: "front" | "back"
      ) => {
        const [pw, ph] = pieceCm("sleeve", sizeKey);
        const svgSleeveLen = 327.4;
        const pxPerCm = svgSleeveLen / ph;

        // Overall sleeve axis (shoulder -> wrist) so local +Y always points down the arm
        const axisDx = side === "left" ? 44 - 140 : 496 - 400;
        const axisDy = 409 - 96;
        const baseRot = (Math.atan2(-axisDx, axisDy) * 180) / Math.PI;

        return layers
          .filter((l) => l.visible)
          .map((l) => {
            const t = clamp(l.y / 100, 0, 1);
            const { outerPt, innerPt } = getAngledCrossSection(side, t);
            const dx = innerPt.x - outerPt.x;
            const dy = innerPt.y - outerPt.y;
            const halfSpan = Math.hypot(dx, dy) || 1;

            // Distance from outer CENTER FOLD EDGE (x = 50%) using unified pxPerCm
            const distFromFoldCm =
              half === "front" ? ((50 - l.x) / 100) * pw : ((l.x - 50) / 100) * pw;
            const distPx = distFromFoldCm * pxPerCm;
            const px = outerPt.x + (dx / halfSpan) * distPx;
            const py = outerPt.y + (dy / halfSpan) * distPx;

            const wFull = (l.width / 100) * pw * pxPerCm;
            const hFull = (l.height / 100) * ph * pxPerCm;

            const rot = baseRot + (half === "front" ? l.rotation : -l.rotation);
            const flipX = (l.flip ? -1 : 1) * (half === "back" ? -1 : 1);

            return `<image href="${l.src}" x="${-wFull / 2}" y="${-hFull / 2}" width="${wFull}" height="${hFull}" preserveAspectRatio="none" transform="translate(${px.toFixed(2)} ${py.toFixed(2)}) rotate(${rot.toFixed(2)}) scale(${flipX} 1)"/>`;
          })
          .join("");
      };

      const foldGuideOpacity = showFoldGuides ? "1" : "0";
      const leftFoldGuide = `
        <path d="M 120 120 C 90 180, 50 265, 22 350 C 16 370, 14 385, 16 392" fill="none" stroke="#ef4444" stroke-width="1.4" stroke-dasharray="5 4" opacity="${foldGuideOpacity}"/>
        <text x="48" y="235" text-anchor="middle" transform="rotate(-69, 48, 235)" font-size="9" font-weight="700" letter-spacing="0.8" fill="#dc2626" opacity="${foldGuideOpacity}">${t("CENTER FOLD EDGE")}</text>
      `;
      const rightFoldGuide = `
        <path d="M 420 120 C 450 180, 490 265, 518 350 C 524 370, 526 385, 524 392" fill="none" stroke="#ef4444" stroke-width="1.4" stroke-dasharray="5 4" opacity="${foldGuideOpacity}"/>
        <text x="492" y="235" text-anchor="middle" transform="rotate(69, 492, 235)" font-size="9" font-weight="700" letter-spacing="0.8" fill="#dc2626" opacity="${foldGuideOpacity}">${t("CENTER FOLD EDGE")}</text>
      `;

      // Render body artwork preserving exact cm aspect ratio (no stretch)
      const renderBodyArt = (layers: ArtworkLayer[], shape: "front" | "back") => {
        const [pw, ph] = pieceCm(shape, sizeKey);
        return layers
          .filter((l) => l.visible)
          .map((l) => {
            const cx = bodyBox[0] + (l.x / 100) * bodyBox[2];
            const cy = bodyBox[1] + (l.y / 100) * bodyBox[3];
            const w = (l.width / 100) * pw * pxPerCmX;
            const h = (l.height / 100) * ph * pxPerCmY;
            return `<image href="${l.src}" x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" preserveAspectRatio="none" transform="translate(${cx} ${cy}) rotate(${l.rotation}) scale(${l.flip ? -1 : 1} 1)"/>`;
          })
          .join("");
      };

      const renderTechTags = (
        layers: ArtworkLayer[],
        box: [number, number, number, number],
        shape: keyof typeof SHAPES
      ) => {
        if (!showDims) return "";
        const [pw, ph] = pieceCm(shape, sizeKey);
        return layers
          .filter((l) => l.visible)
          .map((l) => {
            const cx = box[0] + (l.x / 100) * box[2];
            const cy = box[1] + (l.y / 100) * box[3];
            const w = (l.width / 100) * pw;
            const h = (l.height / 100) * ph;
            const ty = cy + ((l.height / 100) * box[3]) / 2 + 12;
            return `<text x="${cx}" y="${ty}" text-anchor="middle" font-size="9.5" font-weight="700" fill="${tagInk}" stroke="${tagHalo}" stroke-width="2.5" paint-order="stroke">${fmtCm(w)} × ${fmtCm(h)} cm</text>`;
          })
          .join("");
      };

      const techDefs = `<defs>
        <clipPath id="tf-front-body"><path d="${frontBodyPath}"/></clipPath>
        <clipPath id="tf-front-pocket"><path d="${pocketPath}"/></clipPath>
        <clipPath id="tf-front-lsleeve"><path d="${lSleevePath}"/></clipPath>
        <clipPath id="tf-front-rsleeve"><path d="${rSleevePath}"/></clipPath>
        <clipPath id="tf-back-body"><path d="${backBodyPath}"/></clipPath>
        <clipPath id="tf-back-lsleeve"><path d="${lSleevePath}"/></clipPath>
        <clipPath id="tf-back-rsleeve"><path d="${rSleevePath}"/></clipPath>
        <clipPath id="tf-view-clip"><rect x="${pvView === "front" ? 0 : 560}" y="0" width="560" height="490"/></clipPath>
      </defs>`;

      const dimAnnotations = showDims
        ? `
          <g stroke="#555" stroke-width="1.2" font-size="10.5" font-weight="600" fill="#333">
            <line x1="136" y1="454" x2="444" y2="454"/>
            <line x1="136" y1="449" x2="136" y2="459"/>
            <line x1="444" y1="449" x2="444" y2="459"/>
            <text x="290" y="470" text-anchor="middle" stroke="none">Chest ${c.chest} cm · Body ${bodyH_cm} cm (+${RIB_CM} cm rib)</text>

            <line x1="676" y1="454" x2="984" y2="454"/>
            <line x1="676" y1="449" x2="676" y2="459"/>
            <line x1="984" y1="449" x2="984" y2="459"/>
            <text x="830" y="470" text-anchor="middle" stroke="none">Length ${c.length} cm · Sleeve ${c.sleeve - CUFF_CM} cm (+${CUFF_CM} cm cuff)</text>

            <text x="290" y="20" text-anchor="middle" stroke="none" fill="#666" letter-spacing="1.6">FRONT · SIZE ${sizeKey}</text>
            <text x="830" y="20" text-anchor="middle" stroke="none" fill="#666" letter-spacing="1.6">BACK · SIZE ${sizeKey}</text>
          </g>
        `
        : "";

      return finish(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${pvView === "front" ? "0 0 560 490" : "560 0 560 490"}" class="h-full w-auto max-w-full">
        ${techDefs}
        <g clip-path="url(#tf-view-clip)">
        <rect x="0" y="0" width="1120" height="490" fill="#ffffff"/>
        <!-- FRONT VIEW -->
        <g transform="translate(20, 20)">
          <!-- Left Sleeve (wearer right) -->
          <path ${techFill} d="${lSleevePath}"/>
          <g clip-path="url(#tf-front-lsleeve)">${renderAngledSleeveArt(panels.right.layers, "left", "front")}</g>
          ${leftFoldGuide}
          <path ${techSeam} d="M 114 132 L 144 146"/>
          <path ${techFill} d="M 16 392 L 72 426 L 46 446 L 8 424 Z"/>
          <path ${techSeam} d="M 14 399 L 68 431"/>

          <!-- Right Sleeve (wearer left) -->
          <path ${techFill} d="${rSleevePath}"/>
          <g clip-path="url(#tf-front-rsleeve)">${renderAngledSleeveArt(panels.left.layers, "right", "front")}</g>
          ${rightFoldGuide}
          <path ${techSeam} d="M 426 132 L 396 146"/>
          <path ${techFill} d="M 524 392 L 468 426 L 494 446 L 532 424 Z"/>
          <path ${techSeam} d="M 526 399 L 472 431"/>

          <!-- Front Body -->
          <path ${techFill} d="${frontBodyPath}"/>
          <g clip-path="url(#tf-front-body)">${renderBodyArt(panels.front.layers, "front")}</g>
          <path ${techSeam} d="${frontBodyPath}"/>
          <path ${techSeam} d="M 150 124 C 134 185, 122 260, 116 335"/>
          <path ${techSeam} d="M 390 124 C 406 185, 418 260, 424 335"/>

          <!-- Hem -->
          <path ${techFill} d="M 138 406 C 220 398, 320 398, 402 406 L 396 426 C 318 418, 222 418, 144 426 Z"/>
          <path ${techSeam} d="M 140 411 C 220 403, 320 403, 400 411"/>

          <!-- Pocket -->
          <path ${techFill} d="${pocketPath}"/>
          <path ${techStitch} d="M 196 299 L 344 299 L 366 368 L 359 397 C 302 393, 238 393, 181 397 L 174 368 Z"/>

          <!-- Hood -->
          <path ${techFill} d="M 206 16 L 334 16 C 344 16, 350 24, 354 36 L 366 72 L 270 112 L 174 72 L 186 36 C 190 24, 196 16, 206 16 Z"/>
          <path ${techLining} d="M 202 26 L 338 26 C 330 56, 304 86, 270 106 C 236 86, 210 56, 202 26 Z"/>
          <path ${techSeam} d="M 194 26 C 204 62, 232 90, 270 112 C 308 90, 336 62, 346 26"/>

          ${renderTechTags(panels.front.layers, bodyBox, "front")}
        </g>

        <!-- BACK VIEW -->
        <g transform="translate(560, 20)">
          <!-- Left Sleeve in back view (wearer left) -> shows back half -->
          <path ${techFill} d="${lSleevePath}"/>
          <g clip-path="url(#tf-back-lsleeve)">${renderAngledSleeveArt(panels.left.layers, "left", "back")}</g>
          ${leftFoldGuide}
          <path ${techSeam} d="M 114 132 L 144 146"/>
          <path ${techFill} d="M 16 392 L 72 426 L 46 446 L 8 424 Z"/>
          <path ${techSeam} d="M 14 399 L 68 431"/>

          <!-- Right Sleeve in back view (wearer right) -> shows back half -->
          <path ${techFill} d="${rSleevePath}"/>
          <g clip-path="url(#tf-back-rsleeve)">${renderAngledSleeveArt(panels.right.layers, "right", "back")}</g>
          ${rightFoldGuide}
          <path ${techSeam} d="M 426 132 L 396 146"/>
          <path ${techFill} d="M 524 392 L 468 426 L 494 446 L 532 424 Z"/>
          <path ${techSeam} d="M 526 399 L 472 431"/>

          <!-- Back Body -->
          <path ${techFill} d="${backBodyPath}"/>
          <g clip-path="url(#tf-back-body)">${renderBodyArt(panels.back.layers, "back")}</g>
          <path ${techSeam} d="${backBodyPath}"/>
          <path ${techSeam} d="M 150 124 C 134 185, 122 260, 116 335"/>
          <path ${techSeam} d="M 390 124 C 406 185, 418 260, 424 335"/>

          <!-- Back Hem -->
          <path ${techFill} d="M 138 406 C 220 398, 320 398, 402 406 L 396 426 C 318 418, 222 418, 144 426 Z"/>
          <path ${techSeam} d="M 140 411 C 220 403, 320 403, 400 411"/>

          <!-- Back Hood -->
          <path ${techFill} d="M 206 18 L 334 18 C 344 18, 350 26, 354 38 L 366 72 C 334 96, 302 114, 270 116 C 238 114, 206 96, 174 72 L 186 38 C 190 26, 196 18, 206 18 Z"/>
          <path ${techSeam} d="M 270 18 L 270 116"/>

          ${renderTechTags(panels.back.layers, bodyBox, "back")}
        </g>
        ${dimAnnotations}
        </g>
      </svg>`);
    }

    return finish("");
  }, [darkFabric, garmentColor, in2DPreview, panels, pvStyle, pvView, showDims, showFoldGuides, sizeKey, strokeColor, t]);

  const b0 = ((activeShape.bottom[0] - activeShape.box[0]) / activeShape.box[2]) * 100;
  const b1 = ((activeShape.bottom[1] - activeShape.box[0]) / activeShape.box[2]) * 100;
  const completedCount = PANEL_ORDER.filter((k) => panels[k].layers.length > 0).length;

  const selW = selectedLayer ? (selectedLayer.width / 100) * pieceW : 0;
  const selH = selectedLayer ? (selectedLayer.height / 100) * pieceH : 0;
  const selTop = selectedLayer ? ((selectedLayer.y - selectedLayer.height / 2) / 100) * pieceH : 0;
  const selCx = selectedLayer ? ((selectedLayer.x - 50) / 100) * pieceW : 0;

  return (
    <div className="h-[calc(100dvh-5rem)] lg:h-[calc(100vh-98px)] min-h-0 overflow-hidden bg-silk-bg text-silk-black flex flex-col relative">
      {/* Hidden SVG clipPaths for 2D Pattern Pieces */}
      <svg width="0" height="0" className="absolute pointer-events-none" aria-hidden="true">
        <defs>
          {Object.entries(SHAPES).map(([k, s]) => (
            <clipPath key={k} id={`silk-clip-${k}`} clipPathUnits="objectBoundingBox">
              <path
                transform={`scale(${1 / s.box[2]} ${1 / s.box[3]}) translate(${-s.box[0]} ${-s.box[1]})`}
                d={s.d}
              />
            </clipPath>
          ))}
        </defs>
      </svg>

      {/* Mobile Drawer Backdrop */}
      {mobileDrawer !== "none" && (
        <div
          onClick={() => setMobileDrawer("none")}
          className="fixed inset-0 z-30 bg-black/40 lg:hidden"
        />
      )}

      {/* Main 3-Column Workspace */}
      <div className="flex-1 min-h-0 grid grid-cols-1 grid-rows-[minmax(0,1fr)] lg:grid-cols-[260px_1fr_290px]">
        {/* LEFT SIDEBAR (Slide-over Tools Drawer on Mobile) */}
        <aside
          className={`bg-silk-surface border-r border-silk-border p-3.5 space-y-3.5 overflow-y-auto transition-transform duration-200 lg:static lg:translate-x-0 lg:h-full lg:z-auto ${
            mobileDrawer === "left"
              ? "fixed inset-y-0 left-0 z-40 w-[285px] max-w-[85vw] translate-x-0 shadow-2xl"
              : "fixed inset-y-0 left-0 z-40 w-[285px] max-w-[85vw] -translate-x-full lg:w-auto"
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[10px] uppercase tracking-[0.2em] text-silk-grey">
                {in3DPreview ? t("Live 3D Stage") : in2DPreview ? t("Pattern Review") : t("Active Piece")}
              </p>
              <h2 className="font-display text-xl text-silk-black mt-0.5">
                {in3DPreview
                  ? t("3D Hoodie Model")
                  : in2DPreview
                  ? t("Stitched 2D Hoodie")
                  : t(activeMeta.title)}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setMobileDrawer("none")}
              className="lg:hidden p-1 text-silk-grey hover:text-silk-black"
              aria-label="Close tools sidebar"
            >
              <IconX size={18} />
            </button>
          </div>

          {!inAnyPreview ? (
            <>
              {/* Chosen design mode — the tool lists below follow it; change via the guided picker. */}
              <div className="border-t border-silk-border pt-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2 bg-silk-bg border border-silk-border px-2.5 py-2 rounded-sm">
                  <div className="min-w-0">
                    <p className="text-[9.5px] uppercase tracking-[0.18em] text-silk-grey">
                      {t("Design Mode")}
                    </p>
                    <p className="text-[11.5px] font-semibold text-silk-black truncate">
                      {studioMode === "collage" ? t("Couples Collage") : t("Custom Artwork")}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowModePicker(true)}
                    className="shrink-0 px-2 py-1 text-[10.5px] uppercase tracking-wider font-semibold border border-silk-border bg-silk-surface text-silk-charcoal hover:border-silk-black hover:text-silk-black rounded-sm transition"
                  >
                    {t("Change")}
                  </button>
                </div>
                {studioMode === "collage" && (
                  <p className="text-[10.5px] text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-1 rounded-sm">
                    {t("Front & Back Only")}
                  </p>
                )}
              </div>

              {studioMode === "collage" ? (
                /* Couples Collage: guided builder wizard + compact status */
                <div className="border-t border-silk-border pt-3 space-y-3">
                  <h3 className="text-xs uppercase tracking-[0.14em] font-semibold flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-silk-black text-white grid place-items-center text-[10px]">
                      1
                    </span>
                    <span>{t("Build your collage")}</span>
                  </h3>

                  <div className="flex items-center gap-2.5 border border-silk-border bg-silk-bg p-2 rounded-sm">
                    <div className="h-12 w-10 shrink-0 overflow-hidden rounded-[2px] bg-[#eae6df] grid place-items-center">
                      {templatePreviews[activeTemplate.id] ? (
                        <img
                          src={templatePreviews[activeTemplate.id]}
                          alt={activeTemplate.name}
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <span className="text-[10px] text-silk-grey">{activeTemplate.photoCount}×</span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold text-silk-black truncate">
                        {lang === "tn" ? activeTemplate.nameTn : activeTemplate.name}
                      </p>
                      <p className="text-[10px] text-silk-grey">
                        {collagePhotos.filter(Boolean).length} / {activeTemplate.photoCount} {t("photos")}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setCollageWizardStep(1);
                      setShowCollageWizard(true);
                    }}
                    className="w-full inline-flex items-center justify-center gap-2 bg-[#22C55E] text-black px-4 py-2.5 text-xs uppercase tracking-[0.14em] font-bold rounded-sm hover:bg-[#16A34A] active:scale-[0.98] transition-all"
                  >
                    <IconPhotoPlus size={15} />
                    <span>{t("Open Collage Builder")}</span>
                  </button>

                  {/* Guided steps for this mode */}
                  <ol className="space-y-2 border-t border-silk-border pt-3">
                    {[
                      { label: t("Choose a collage style"), done: true },
                      {
                        label: t("Upload the photos it asks for"),
                        done: collagePhotos.filter(Boolean).length >= activeTemplate.photoCount,
                      },
                      { label: t("Place & resize it on the hoodie"), done: activeLayers.length > 0 },
                    ].map((item, i) => (
                      <li key={item.label} className="flex items-start gap-2 text-[11px] leading-snug">
                        <span
                          className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full text-[9px] font-bold ${
                            item.done
                              ? "bg-[#22C55E] text-black"
                              : "border border-silk-border text-silk-grey"
                          }`}
                        >
                          {item.done ? <IconCheck size={10} /> : i + 1}
                        </span>
                        <span className={item.done ? "text-silk-charcoal" : "text-silk-grey"}>
                          {item.label}
                        </span>
                      </li>
                    ))}
                  </ol>
                  <p className="text-[10px] text-silk-grey leading-snug">
                    {t(
                      "After placing, drag the handles on the hoodie to resize and position the collage."
                    )}
                  </p>
                </div>
              ) : (
              /* 1. Standard Upload Artwork */
              <div className="border-t border-silk-border pt-4 space-y-3">
                <h3 className="text-xs uppercase tracking-[0.16em] font-semibold flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-silk-black text-white grid place-items-center text-[10px]">
                    1
                  </span>
                  <span>{t("Add Artwork")}</span>
                </h3>
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDropDragOver(true);
                  }}
                  onDragLeave={() => setDropDragOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDropDragOver(false);
                    handleFiles(e.dataTransfer.files);
                  }}
                  className={`border-2 border-dashed p-4 text-center transition ${
                    dropDragOver
                      ? "border-silk-black bg-silk-cream/50"
                      : "border-silk-border bg-silk-bg/60"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className={`w-full inline-flex items-center justify-center gap-2 bg-silk-black text-white px-4 py-2.5 text-xs uppercase tracking-[0.16em] font-semibold rounded-sm hover:bg-black active:scale-[0.98] transition-all ${
                      activeLayers.length === 0
                        ? "ring-2 ring-[#22C55E] shadow-[0_0_16px_rgba(34,197,94,0.28)]"
                        : ""
                    }`}
                  >
                    <IconPhotoPlus size={15} className={activeLayers.length === 0 ? "text-[#22C55E]" : ""} />
                    <span>{t("Choose Image")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTextModalOpen(true)}
                    className="w-full mt-2 inline-flex items-center justify-center gap-2 border border-silk-black bg-white text-silk-black px-3 py-2 text-[11px] uppercase tracking-[0.14em] font-semibold rounded-sm hover:bg-silk-cream/60 active:scale-[0.98] transition-all"
                  >
                    <IconTypography size={14} />
                    <span>{t("Add Text (Arabic / EN)")}</span>
                  </button>
                  <p className="text-[11px] text-silk-grey mt-2 leading-relaxed">
                    {t("Drag PNG / JPG / SVG here. Transparent PNG works best.")}
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/svg+xml"
                    multiple
                    hidden
                    onChange={(e) => {
                      if (e.target.files) handleFiles(e.target.files);
                      e.target.value = "";
                    }}
                  />
                </div>
              </div>
              )}

              {/* 2. Tools */}
              <div className="border-t border-silk-border pt-4 space-y-2.5">
                <h3 className="text-xs uppercase tracking-[0.16em] font-semibold flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-silk-black text-white grid place-items-center text-[10px]">
                    2
                  </span>
                  <span>{t("Arrange")}</span>
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setTool("move")}
                    className={`inline-flex items-center justify-center gap-1.5 py-2 text-xs border transition ${
                      tool === "move"
                        ? "bg-silk-black text-white border-silk-black"
                        : "bg-silk-bg text-silk-charcoal border-silk-border hover:border-silk-black"
                    }`}
                  >
                    <IconPointer size={14} />
                    <span>{t("Select (V)")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTool("hand")}
                    className={`inline-flex items-center justify-center gap-1.5 py-2 text-xs border transition ${
                      tool === "hand"
                        ? "bg-silk-black text-white border-silk-black"
                        : "bg-silk-bg text-silk-charcoal border-silk-border hover:border-silk-black"
                    }`}
                  >
                    <IconHandStop size={14} />
                    <span>{t("Pan (H)")}</span>
                  </button>
                </div>
              </div>

              {/* 3. Layers */}
              <div className="border-t border-silk-border pt-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs uppercase tracking-[0.16em] font-semibold flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-silk-black text-white grid place-items-center text-[10px]">
                      3
                    </span>
                    <span>{t("Layers")}</span>
                  </h3>
                  <span className="text-[11px] text-silk-grey">
                    {activeLayers.length}
                  </span>
                </div>
                {activeLayers.length === 0 ? (
                  <p className="text-xs text-silk-grey">
                    {t("No artwork on this piece yet.")}
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {layerListOrder.map((l) => (
                      <LayerRow
                        key={l.id}
                        layer={l}
                        selected={l.id === selectedId}
                        onSelect={selectLayer}
                        onToggle={toggleLayerVisibility}
                        onDelete={deleteLayer}
                      />
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            /* Pieces & Design Sizes Summary in 2D/3D preview */
            <div className="border-t border-silk-border pt-4 space-y-3">
              <h3 className="text-xs uppercase tracking-[0.16em] font-semibold flex items-center gap-2">
                <IconRuler size={14} />
                <span>Pieces &amp; Sizes (cm)</span>
              </h3>
              <div className="divide-y divide-silk-border">
                {PANEL_ORDER.map((k, idx) => {
                  const [pw, ph] = pieceCm(PANEL_META[k].shape, sizeKey);
                  const visLayers = panels[k].layers.filter((l) => l.visible);
                  return (
                    <div key={k} className="py-2.5 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-xs font-semibold text-silk-black">
                            {PANEL_META[k].title}
                          </div>
                          <div className="text-[11px] text-silk-grey">
                            {fmtCm(pw)} × {fmtCm(ph)} cm
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => goToStep(idx as StudioStep)}
                          className="px-2 py-1 text-[11px] uppercase tracking-wider border border-silk-border hover:border-silk-black transition"
                        >
                          {t("Edit")}
                        </button>
                      </div>
                      {visLayers.map((l) => (
                        <div
                          key={l.id}
                          className="text-[11px] text-silk-charcoal pl-2 border-l-2 border-silk-black/30"
                        >
                          <div className="truncate font-medium">{l.name}</div>
                          <div className="text-silk-grey">
                            {fmtCm((l.width / 100) * pw)} × {fmtCm((l.height / 100) * ph)} cm ·{" "}
                            {fmtCm(((l.y - l.height / 2) / 100) * ph)} cm from top
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </aside>

        {/* CENTER STAGE */}
        <section className="p-3 flex flex-col gap-2 min-w-0 h-full min-h-0 overflow-y-auto lg:overflow-hidden">
          {/* Steps Bar + #22C55E Live Progress Track */}
          <div className="shrink-0 bg-silk-surface border border-silk-border rounded-sm overflow-hidden">
            <div className="toolbar-row px-3 py-2.5">
              <nav
                className="flex items-center gap-1.5 min-w-0 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                aria-label={t("Garment pieces")}
              >
                {visiblePanelOrder.map((k, idx) => {
                  const done = panels[k].layers.length > 0;
                  const active = step === idx;
                  const isSuggestedNext =
                    !inAnyPreview && activeLayers.length > 0 && idx === step + 1;
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() => goToStep(idx as StudioStep)}
                      className={`step-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 ${lang === "tn" ? "text-[13px]" : "text-xs"} uppercase tracking-wider border rounded-sm active:scale-[0.98] transition-all ${
                        active
                          ? "bg-silk-black text-white border-silk-black border-b-2 border-b-[#22C55E] font-semibold"
                          : isSuggestedNext
                          ? "bg-silk-bg text-silk-black border-[#22C55E] shadow-[0_0_10px_rgba(34,197,94,0.2)] font-medium"
                          : "bg-silk-bg text-silk-charcoal border-silk-border hover:border-silk-black"
                      }`}
                    >
                      <span
                        className={`w-5 h-5 rounded-full grid place-items-center text-[10px] font-bold ${
                          active
                            ? "bg-[#22C55E] text-silk-black"
                            : done
                            ? "bg-[#22C55E] text-silk-black"
                            : "bg-silk-cream text-silk-black"
                        }`}
                      >
                        {done && !active ? <IconCheck size={12} stroke={2.5} /> : idx + 1}
                      </span>
                      <span className="hidden xl:inline">{t(PANEL_META[k].short)}</span>
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => goToStep(4)}
                  className={`btn-2d inline-flex items-center gap-1.5 px-2.5 py-1.5 ${lang === "tn" ? "text-[13px]" : "text-xs"} uppercase tracking-wider border rounded-sm active:scale-[0.98] transition-all ${
                    step === 4
                      ? "bg-silk-black text-white border-silk-black border-b-2 border-b-[#22C55E] font-semibold"
                      : step === 3 && activeLayers.length > 0
                      ? "bg-silk-bg text-silk-black border-[#22C55E] shadow-[0_0_10px_rgba(34,197,94,0.2)] font-medium"
                      : "bg-silk-bg text-silk-charcoal border-silk-border hover:border-silk-black"
                  }`}
                >
                  <IconLayoutDashboard size={14} stroke={1.6} className={step === 4 ? "text-[#22C55E]" : ""} />
                  <span>{t("2D Stitched")}</span>
                </button>

                <button
                  type="button"
                  onClick={() => goToStep(5)}
                  className={`btn-3d inline-flex items-center gap-1.5 px-2.5 py-1.5 ${lang === "tn" ? "text-[13px]" : "text-xs"} uppercase tracking-wider border rounded-sm active:scale-[0.98] transition-all ${
                    step === 5
                      ? "bg-silk-black text-white border-silk-black border-b-2 border-b-[#22C55E] font-semibold"
                      : step === 4
                      ? "bg-silk-cream text-silk-black border-[#22C55E] shadow-[0_0_12px_rgba(34,197,94,0.25)] font-semibold"
                      : "bg-silk-cream text-silk-black border-silk-black/30 hover:border-silk-black font-semibold"
                  }`}
                >
                  <IconBox size={14} stroke={1.6} className={step === 5 || step === 4 ? "text-[#22C55E]" : ""} />
                  <span>{t("3D Hoodie")}</span>
                </button>
              </nav>

              <span className="hidden xl:inline-flex shrink-0 items-center gap-1.5 text-[11px] uppercase tracking-wider text-silk-black font-medium whitespace-nowrap">
                <span className="w-2 h-2 rounded-full bg-[#22C55E]" />
                {completedCount}/4 {t("pieces")}
              </span>
            </div>
            {/* Sleek #22C55E progress bar */}
            <div className="h-[3px] w-full bg-silk-border/70">
              <div
                className="h-full bg-[#22C55E] transition-all duration-300"
                style={{ width: `${Math.round(((step + 1) / 6) * 100)}%` }}
              />
            </div>
          </div>

          {/* 3D Model View */}
          {in3DPreview && (
            <div className="flex-1 min-h-0 flex flex-col">
              <Hoodie3DViewer
                panels={panels}
                garmentColor={garmentColor}
                sizeKey={sizeKey}
              />
            </div>
          )}

          {/* 2D Stitched View (Swipe / Arrows to Flip Front <-> Back) */}
          {in2DPreview && (
            <div className="flex flex-col gap-2 flex-1 min-h-0">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-silk-surface border border-silk-border px-3 py-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPvStyle("open")}
                    className={`px-3 py-1 text-[11px] uppercase tracking-wider font-medium border transition ${
                      pvStyle === "open"
                        ? "bg-silk-black text-white border-silk-black"
                        : "bg-silk-bg text-silk-charcoal border-silk-border hover:border-silk-black"
                    }`}
                  >
                    {t("Straight Open Sleeves")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPvStyle("closed")}
                    className={`px-3 py-1 text-[11px] uppercase tracking-wider font-medium border transition ${
                      pvStyle === "closed"
                        ? "bg-silk-black text-white border-silk-black"
                        : "bg-silk-bg text-silk-charcoal border-silk-border hover:border-silk-black"
                    }`}
                  >
                    {t("Closed Sleeves")}
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-silk-black">
                    {pvView === "front" ? "Front View" : "Back View"}
                  </span>
                  <span className="hidden sm:inline text-[11px] text-silk-grey">
                    · Swipe or use arrows to flip
                  </span>
                </div>
              </div>
              <div className="relative flex-1 min-h-[280px] lg:min-h-0 bg-white border border-silk-border flex items-center justify-center overflow-hidden select-none">
                <button
                  type="button"
                  onClick={() => trigger2DFlip("front")}
                  aria-label="Show Front 2D View"
                  className={`absolute left-2 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full border border-silk-border bg-white/90 hover:bg-silk-black hover:text-white flex items-center justify-center shadow-sm transition ${
                    pvView === "front" ? "opacity-40" : "opacity-100"
                  }`}
                >
                  <IconArrowLeft size={16} />
                </button>
                <div
                  ref={previewHostRef}
                  onPointerDown={(e) => {
                    swipe2DStartXRef.current = e.clientX;
                  }}
                  onPointerUp={(e) => {
                    if (swipe2DStartXRef.current === null) return;
                    const dx = e.clientX - swipe2DStartXRef.current;
                    swipe2DStartXRef.current = null;
                    if (Math.abs(dx) > 40) {
                      trigger2DFlip();
                    }
                  }}
                  style={{
                    transform: isFlipping2D ? "perspective(900px) rotateY(90deg) scale(0.96)" : "perspective(900px) rotateY(0deg) scale(1)",
                    transition: "transform 160ms ease-out",
                  }}
                  className="w-full h-full flex items-center justify-center p-3 cursor-grab active:cursor-grabbing"
                  dangerouslySetInnerHTML={{ __html: stitchedSvg }}
                />
                <button
                  type="button"
                  onClick={() => trigger2DFlip("back")}
                  aria-label="Show Back 2D View"
                  className={`absolute right-2 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full border border-silk-border bg-white/90 hover:bg-silk-black hover:text-white flex items-center justify-center shadow-sm transition ${
                    pvView === "back" ? "opacity-40" : "opacity-100"
                  }`}
                >
                  <IconArrowRight size={16} />
                </button>
              </div>
            </div>
          )}

          {/* 2D Flat Pattern Editor Stage */}
          {!inAnyPreview && (
            <div
              onDragOver={(e) => {
                if (e.dataTransfer.types.includes("Files")) {
                  e.preventDefault();
                  setStageDragOver(true);
                }
              }}
              onDragLeave={() => setStageDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setStageDragOver(false);
                handleFiles(e.dataTransfer.files);
              }}
              onPointerDown={(e) => {
                if (tool === "hand") {
                  gestureRef.current = {
                    type: "pan",
                    sx: e.clientX,
                    sy: e.clientY,
                    ox: pan.x,
                    oy: pan.y,
                  };
                  e.preventDefault();
                  return;
                }
                const target = e.target as HTMLElement;
                if (!target.closest("[data-art-obj]") && !target.closest("[data-empty-cta]")) {
                  setSelectedId(null);
                }
              }}
              className={`relative flex-1 min-h-[420px] lg:min-h-0 border border-silk-border flex items-center justify-center overflow-hidden select-none ${
                tool === "hand" ? "cursor-grab active:cursor-grabbing" : ""
              } ${stageDragOver ? "outline-2 outline-dashed outline-silk-black" : ""}`}
              style={{
                backgroundColor: "#EFECE6",
                backgroundImage:
                  "linear-gradient(#e4e0d8 1px, transparent 1px), linear-gradient(90deg, #e4e0d8 1px, transparent 1px)",
                backgroundSize: "28px 28px",
              }}
            >
              <span className="absolute top-3 left-4 text-[10px] uppercase tracking-[0.18em] text-silk-grey pointer-events-none">
                {t("Active Piece")} · {t(activeMeta.title)}
              </span>
              {isRotating && selectedLayer && (
                <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 bg-silk-surface/95 backdrop-blur-sm border border-silk-black/30 px-3 py-1.5 shadow-lg pointer-events-none min-w-[260px]">
                  <RotationScale
                    rotation={selectedLayer.rotation}
                    onChange={(deg) => updateSelectedLayer((l) => ({ ...l, rotation: deg }))}
                    compact
                  />
                </div>
              )}

              <div
                ref={patternRef}
                className="relative transition-[width] duration-200"
                style={{
                  width: `min(82%, calc(min(360px, 46vh) * ${sizeVisualScale} * ${pieceW / pieceH}))`,
                  aspectRatio: `${pieceW} / ${pieceH}`,
                  transform: `translate(${pan.x}px, ${pan.y}px)`,
                }}
              >
                {/* Pattern SVG Shape */}
                <svg
                  className="absolute inset-0 w-full h-full overflow-visible pointer-events-none"
                  viewBox={activeShape.box.join(" ")}
                  preserveAspectRatio="none"
                >
                  <path
                    d={activeShape.d}
                    fill={garmentColor}
                    stroke={strokeColor}
                    strokeWidth={1.6}
                    vectorEffect="non-scaling-stroke"
                    strokeLinejoin="round"
                  />
                  {activeShape.stitch && (
                    <path
                      d={activeShape.stitch}
                      fill="none"
                      stroke={strokeColor}
                      strokeWidth={1}
                      strokeDasharray="6 5"
                      opacity={0.6}
                      vectorEffect="non-scaling-stroke"
                    />
                  )}
                </svg>

                {/* Guides (Pocket on front / Center fold symmetry axis on sleeve) */}
                {activeKey === "front" && (
                  <svg
                    className="absolute inset-0 w-full h-full overflow-visible pointer-events-none z-[2]"
                    viewBox={SHAPES.front.box.join(" ")}
                    preserveAspectRatio="none"
                  >
                    <path
                      d={SHAPES.pocket.d}
                      transform={`translate(${POCKET_AT[0]} ${POCKET_AT[1]})`}
                      fill="rgba(0,0,0,0.04)"
                      stroke="#444"
                      strokeWidth={1.4}
                      strokeDasharray="7 5"
                      vectorEffect="non-scaling-stroke"
                    />
                  </svg>
                )}
                {activeMeta.shape === "sleeve" && (
                  <svg
                    className="absolute inset-0 w-full h-full overflow-visible pointer-events-none z-[2]"
                    viewBox={SHAPES.sleeve.box.join(" ")}
                    preserveAspectRatio="none"
                  >
                    <line
                      x1={174.5}
                      y1={527}
                      x2={174.5}
                      y2={845}
                      stroke="#dc2626"
                      strokeWidth={2}
                      strokeDasharray="7 5"
                      vectorEffect="non-scaling-stroke"
                    />
                    <text
                      x={124}
                      y={555}
                      textAnchor="middle"
                      fill="#dc2626"
                      fontSize="9"
                      fontWeight="700"
                    >
                      {t("FRONT HALF")}
                    </text>
                    <text
                      x={225}
                      y={555}
                      textAnchor="middle"
                      fill="#dc2626"
                      fontSize="9"
                      fontWeight="700"
                    >
                      {t("BACK HALF")}
                    </text>
                  </svg>
                )}

                {/* Clipped full-opacity artwork */}
                <div
                  className="absolute inset-0 z-[1] pointer-events-none"
                  style={{ clipPath: `url(#silk-clip-${activeMeta.shape})` }}
                >
                  {visibleLayers.map((l) => (
                    <ClippedArtwork key={l.id} layer={l} />
                  ))}
                </div>

                {/* Interactive Transform Handles + Faded Overflow */}
                {visibleLayers.map((l) => {
                    const isSel = l.id === selectedId;
                    return (
                      <div
                        key={l.id}
                        data-art-obj
                        onPointerDown={(e) => onObjectPointerDown(e, l)}
                        className={`absolute z-[3] cursor-move touch-none origin-center ${
                          isSel
                            ? "ring-2 ring-silk-black"
                            : "hover:ring-1 hover:ring-dashed hover:ring-silk-grey"
                        }`}
                        style={{
                          left: `${l.x}%`,
                          top: `${l.y}%`,
                          width: `${l.width}%`,
                          height: `${l.height}%`,
                          transform: `translate(-50%, -50%) rotate(${l.rotation}deg) scaleX(${
                            l.flip ? -1 : 1
                          })`,
                        }}
                      >
                        <FadedArtwork layer={l} />
                        {isSel && (
                          <>
                            {["nw", "n", "ne", "e", "se", "s", "sw", "w"].map((h) => (
                              <button
                                key={h}
                                type="button"
                                data-handle={h}
                                aria-label={`Resize ${h}`}
                                className={`absolute w-3.5 h-3.5 bg-white border-2 border-silk-black rounded-sm z-[8] shadow-sm ${
                                  h === "nw"
                                    ? "-left-2 -top-2 cursor-nwse-resize"
                                    : h === "n"
                                    ? "left-1/2 -top-2 -translate-x-1/2 cursor-ns-resize"
                                    : h === "ne"
                                    ? "-right-2 -top-2 cursor-nesw-resize"
                                    : h === "e"
                                    ? "-right-2 top-1/2 -translate-y-1/2 cursor-ew-resize"
                                    : h === "se"
                                    ? "-right-2 -bottom-2 cursor-nwse-resize"
                                    : h === "s"
                                    ? "left-1/2 -bottom-2 -translate-x-1/2 cursor-ns-resize"
                                    : h === "sw"
                                    ? "-left-2 -bottom-2 cursor-nesw-resize"
                                    : "-left-2 top-1/2 -translate-y-1/2 cursor-ew-resize"
                                }`}
                              />
                            ))}
                            <span className="absolute left-1/2 -top-6 h-5 border-l-2 border-silk-black pointer-events-none" />
                            <button
                              type="button"
                              data-handle="rotate"
                              aria-label="Rotate artwork"
                              className="absolute left-1/2 -top-9 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-white border-2 border-silk-black cursor-grab z-[8]"
                            />
                          </>
                        )}
                      </div>
                    );
                  })}

                {/* Size tag under selected layer */}
                {selectedLayer && (
                  <div
                    className="absolute z-[9] -translate-x-1/2 translate-y-2 bg-silk-black text-white text-[11px] font-semibold px-2 py-0.5 whitespace-nowrap pointer-events-none"
                    style={{
                      left: `${selectedLayer.x}%`,
                      top: `${selectedLayer.y + selectedLayer.height / 2}%`,
                    }}
                  >
                    {fmtCm(selW)} × {fmtCm(selH)} cm
                  </div>
                )}

                {/* Empty CTA */}
                {activeLayers.length === 0 && (
                  <button
                    type="button"
                    data-empty-cta
                    onClick={() => fileInputRef.current?.click()}
                    className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-2/3 py-5 px-3 border-2 border-dashed border-silk-black/40 bg-white/90 hover:bg-white text-silk-black text-center z-[5] transition"
                  >
                    <IconPhotoPlus size={26} className="mx-auto mb-1.5" stroke={1.4} />
                    <span className="block text-xs uppercase tracking-[0.16em] font-semibold">
                      {t("Add Artwork")}
                    </span>
                    <span className="block text-[11px] text-silk-grey mt-0.5">
                      {t("or drop PNG / SVG here")}
                    </span>
                  </button>
                )}

                {/* Dimension lines */}
                <div className="absolute left-0 right-0 -top-6 h-2.5 border-x border-silk-charcoal pointer-events-none">
                  <div className="absolute inset-x-0 top-1/2 border-t border-silk-charcoal" />
                  <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-[#EFECE6] px-1.5 text-[11px] font-semibold">
                    {fmtCm(pieceW)} cm
                  </span>
                </div>
                <div className="absolute top-0 bottom-0 -left-7 w-2.5 border-y border-silk-charcoal pointer-events-none">
                  <div className="absolute inset-y-0 left-1/2 border-l border-silk-charcoal" />
                  <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 -rotate-90 bg-[#EFECE6] px-1.5 text-[11px] font-semibold whitespace-nowrap">
                    {fmtCm(pieceH)} cm
                  </span>
                </div>
                <div
                  className="absolute -bottom-6 h-2.5 border-x border-silk-charcoal pointer-events-none"
                  style={{ left: `${b0}%`, width: `${b1 - b0}%` }}
                >
                  <div className="absolute inset-x-0 top-1/2 border-t border-silk-charcoal" />
                  <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-[#EFECE6] px-1.5 text-[11px] font-semibold whitespace-nowrap">
                    {activeShape.bLabel}{" "}
                    {fmtCm((activeShape.bottom[1] - activeShape.bottom[0]) * kx(sizeKey))} cm
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Bottom Step Navigation */}
          <div className="shrink-0 flex items-center justify-between gap-3 pt-1">
            <button
              type="button"
              disabled={step === 0}
              onClick={() => {
                if (studioMode === "collage" && step === 4) goToStep(1);
                else goToStep((step - 1) as StudioStep);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs uppercase tracking-wider border border-silk-border bg-silk-surface text-silk-black hover:border-silk-black disabled:opacity-40 disabled:cursor-not-allowed transition"
            >
              <IconArrowLeft size={14} />
              <span>{t("Previous")}</span>
            </button>
            <span className="text-xs text-silk-grey text-center">
              {in3DPreview
                ? `${t("3D Hoodie")} · ${t("Size")} ${sizeKey}`
                : in2DPreview
                ? `${t("2D Stitched")} · ${t("Size")} ${sizeKey}`
                : `${step + 1}/${visiblePanelOrder.length} · ${t(activeMeta.title)}`}
            </span>
            <button
              type="button"
              onClick={() => {
                if (studioMode === "collage" && step === 1) goToStep(4);
                else if (step < 5) goToStep((step + 1) as StudioStep);
                else exportProjectJson();
              }}
              className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs uppercase tracking-wider bg-silk-black text-white rounded-sm hover:bg-black active:scale-[0.98] transition-all ${
                (!inAnyPreview && activeLayers.length > 0) || step === 4
                  ? "ring-2 ring-[#22C55E] shadow-[0_0_16px_rgba(34,197,94,0.28)]"
                  : ""
              }`}
            >
              <span>
                {studioMode === "collage" && step === 1
                  ? t("See 2D Hoodie")
                  : step < 3
                  ? `${t("Next")}: ${t(PANEL_META[PANEL_ORDER[step + 1]].short)}`
                  : step === 3
                  ? t("2D Stitched")
                  : step === 4
                  ? t("See 3D Hoodie")
                  : "Export JSON"}
              </span>
              <IconArrowRight
                size={14}
                className={
                  (!inAnyPreview && activeLayers.length > 0) || step === 4
                    ? "text-[#22C55E]"
                    : ""
                }
              />
            </button>
          </div>
        </section>

        {/* RIGHT SIDEBAR (Slide-over Settings Drawer on Mobile) */}
        <aside
          className={`bg-silk-surface border-l border-silk-border p-3.5 space-y-2.5 overflow-y-auto transition-transform duration-200 lg:static lg:translate-x-0 lg:h-full lg:z-auto ${
            mobileDrawer === "right"
              ? "fixed inset-y-0 right-0 z-40 w-[300px] max-w-[85vw] translate-x-0 shadow-2xl"
              : "fixed inset-y-0 right-0 z-40 w-[300px] max-w-[85vw] translate-x-full lg:w-auto"
          }`}
        >
          <div className="flex items-center justify-between lg:hidden pb-1.5 border-b border-silk-border">
            <span className="text-[11px] uppercase tracking-[0.16em] font-semibold">
              {t("Size, Color & Adjust")}
            </span>
            <button
              type="button"
              onClick={() => setMobileDrawer("none")}
              className="p-1 text-silk-grey hover:text-silk-black"
              aria-label="Close settings sidebar"
            >
              <IconX size={18} />
            </button>
          </div>
          {/* Quick Actions: Undo / Guide / Save */}
          <div className="grid grid-cols-3 gap-1.5 pb-2.5 border-b border-silk-border">
            <button
              type="button"
              onClick={handleUndo}
              disabled={history.length === 0}
              className="inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] uppercase tracking-wider border border-silk-border bg-silk-bg text-silk-black hover:border-silk-black disabled:opacity-40 disabled:cursor-not-allowed transition"
            >
              <IconArrowBackUp size={13} />
              <span>{t("Undo")}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowWelcome(true)}
              className="inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] uppercase tracking-wider border border-silk-border bg-silk-bg text-silk-black hover:border-silk-black transition"
            >
              <IconHelp size={13} />
              <span>{t("Guide")}</span>
            </button>
            <button
              type="button"
              onClick={exportProjectJson}
              className="inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] uppercase tracking-wider border border-silk-border bg-silk-bg text-silk-black hover:border-silk-black transition"
            >
              <IconFileCode size={13} />
              <span>{t("Save")}</span>
            </button>
          </div>

          {/* Unisex Size */}
          <div className="space-y-1.5">
            <h3 className="text-[11px] uppercase tracking-[0.16em] font-semibold flex items-center gap-1.5">
              <IconRuler size={14} />
              <span>{t("Unisex Size")}</span>
            </h3>
            <div className="flex flex-wrap gap-1">
              {(Object.keys(SIZE_CHART) as SizeKey[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => handleSizeChange(k)}
                  className={`px-2 py-1 text-[11px] font-semibold border transition ${
                    sizeKey === k
                      ? "bg-silk-black text-white border-silk-black"
                      : "bg-silk-bg text-silk-charcoal border-silk-border hover:border-silk-black"
                  }`}
                >
                  {k}
                </button>
              ))}
            </div>
            <div className="bg-silk-cream/50 border border-silk-border px-2.5 py-1.5 text-[10.5px] text-silk-charcoal">
              <strong>{t("Size")} {sizeKey}</strong> · {t("Chest")} {SIZE_CHART[sizeKey].chest} · {t("Len")}{" "}
              {SIZE_CHART[sizeKey].length} · {t("Sleeve")} {SIZE_CHART[sizeKey].sleeve} {t("cm")}
            </div>
            <label className="flex items-center justify-between gap-2 text-[10.5px] text-silk-charcoal bg-silk-bg border border-silk-border px-2 py-1 cursor-pointer select-none">
              <span>{t("Auto-adjust & upscale on size change")}</span>
              <input
                type="checkbox"
                checked={autoUpscale}
                onChange={(e) => setAutoUpscale(e.target.checked)}
                className="accent-[#22C55E]"
              />
            </label>
          </div>

          {/* Garment Color */}
          <div className="border-t border-silk-border pt-2.5 space-y-1.5">
            <h3 className="text-[11px] uppercase tracking-[0.16em] font-semibold">
              {t("Garment Color")}
            </h3>
            <div className="flex items-center gap-2">
              {GARMENT_COLORS.map((sw) => (
                <button
                  key={sw.hex}
                  type="button"
                  title={t(sw.name)}
                  onClick={() => setGarmentColor(sw.hex)}
                  className={`w-6 h-6 rounded-full border border-silk-border transition ${
                    garmentColor.toLowerCase() === sw.hex.toLowerCase()
                      ? "ring-2 ring-silk-black ring-offset-2"
                      : ""
                  }`}
                  style={{ backgroundColor: sw.hex }}
                />
              ))}
            </div>
          </div>

          {!inAnyPreview ? (
            <>
              {/* Quick Positions */}
              <div className="border-t border-silk-border pt-2.5 space-y-1.5">
                <h3 className="text-[11px] uppercase tracking-[0.16em] font-semibold">
                  {t("Quick Positions")}
                </h3>
                <div className="grid grid-cols-2 gap-1">
                  {POSITION_PRESETS[activeMeta.group].map(([label, x, y, w, h]) => (
                    <button
                      key={label}
                      type="button"
                      disabled={!selectedLayer}
                      onClick={() =>
                        updateSelectedLayer((l) => ({ ...l, x, y, width: w, height: h }))
                      }
                      className="px-1.5 py-1 text-[10.5px] border border-silk-border bg-silk-bg hover:border-silk-black disabled:opacity-40 disabled:cursor-not-allowed transition"
                    >
                      {t(label)}
                    </button>
                  ))}
                </div>
              </div>

              {/* Exact Design Size (cm) */}
              <div className="border-t border-silk-border pt-2.5 space-y-1.5">
                <h3 className="text-[11px] uppercase tracking-[0.16em] font-semibold">
                  {t("Exact Size & Position (cm)")}
                </h3>
                <div className="grid grid-cols-2 gap-1.5">
                  <div>
                    <label className="text-[9.5px] uppercase tracking-wider text-silk-grey">
                      {t("Width (cm)")}
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="0.5"
                      disabled={!selectedLayer}
                      value={selectedLayer ? fmtCm(selW) : ""}
                      onChange={(e) => handleCmChange("w", e.target.value)}
                      className="w-full mt-0.5 border border-silk-border bg-silk-bg px-2 py-0.5 text-xs disabled:opacity-50"
                    />
                  </div>
                  <div>
                    <label className="text-[9.5px] uppercase tracking-wider text-silk-grey">
                      {t("Height (cm)")}
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="0.5"
                      disabled={!selectedLayer}
                      value={selectedLayer ? fmtCm(selH) : ""}
                      onChange={(e) => handleCmChange("h", e.target.value)}
                      className="w-full mt-0.5 border border-silk-border bg-silk-bg px-2 py-0.5 text-xs disabled:opacity-50"
                    />
                  </div>
                  <div>
                    <label className="text-[9.5px] uppercase tracking-wider text-silk-grey">
                      {t("From top (cm)")}
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      disabled={!selectedLayer}
                      value={selectedLayer ? fmtCm(selTop) : ""}
                      onChange={(e) => handleCmChange("top", e.target.value)}
                      className="w-full mt-0.5 border border-silk-border bg-silk-bg px-2 py-0.5 text-xs disabled:opacity-50"
                    />
                  </div>
                  <div>
                    <label className="text-[9.5px] uppercase tracking-wider text-silk-grey">
                      {t("From center")}
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      disabled={!selectedLayer}
                      value={selectedLayer ? fmtCm(selCx) : ""}
                      onChange={(e) => handleCmChange("cx", e.target.value)}
                      className="w-full mt-0.5 border border-silk-border bg-silk-bg px-2 py-0.5 text-xs disabled:opacity-50"
                    />
                  </div>
                </div>
              </div>

              {/* Adjust Selected */}
              <div className="border-t border-silk-border pt-2.5 space-y-1.5">
                <h3 className="text-[11px] uppercase tracking-[0.16em] font-semibold">
                  {t("Adjust Selected")}
                </h3>
                <div className="grid grid-cols-3 gap-1">
                  <button
                    type="button"
                    disabled={!selectedLayer}
                    onClick={() =>
                      updateSelectedLayer((l) => ({
                        ...l,
                        width: clamp(l.width * 0.92, 2, 200),
                        height: clamp(l.height * 0.92, 2, 200),
                      }))
                    }
                    className="inline-flex items-center justify-center gap-1 py-1 text-[10.5px] border border-silk-border bg-silk-bg hover:border-silk-black disabled:opacity-40"
                  >
                    <IconZoomOut size={12} /> -8%
                  </button>
                  <button
                    type="button"
                    disabled={!selectedLayer}
                    onClick={() =>
                      updateSelectedLayer((l) => ({
                        ...l,
                        width: clamp(l.width * 1.08, 2, 200),
                        height: clamp(l.height * 1.08, 2, 200),
                      }))
                    }
                    className="inline-flex items-center justify-center gap-1 py-1 text-[10.5px] border border-silk-border bg-silk-bg hover:border-silk-black disabled:opacity-40"
                  >
                    <IconZoomIn size={12} /> +8%
                  </button>
                  <button
                    type="button"
                    disabled={!selectedLayer}
                    onClick={() =>
                      updateSelectedLayer((l) => ({ ...l, x: 50, y: 50 }))
                    }
                    className="inline-flex items-center justify-center gap-1 py-1 text-[10.5px] border border-silk-border bg-silk-bg hover:border-silk-black disabled:opacity-40"
                  >
                    <IconCrosshair size={12} /> {t("Center")}
                  </button>
                  <button
                    type="button"
                    disabled={!selectedLayer}
                    onClick={() =>
                      updateSelectedLayer((l) => ({ ...l, rotation: l.rotation - 15 }))
                    }
                    className="inline-flex items-center justify-center gap-1 py-1 text-[10.5px] border border-silk-border bg-silk-bg hover:border-silk-black disabled:opacity-40"
                  >
                    <IconRotate2 size={12} /> -15°
                  </button>
                  <button
                    type="button"
                    disabled={!selectedLayer}
                    onClick={() =>
                      updateSelectedLayer((l) => ({ ...l, rotation: l.rotation + 15 }))
                    }
                    className="inline-flex items-center justify-center gap-1 py-1 text-[10.5px] border border-silk-border bg-silk-bg hover:border-silk-black disabled:opacity-40"
                  >
                    <IconRotateClockwise2 size={12} /> +15°
                  </button>
                  <button
                    type="button"
                    disabled={!selectedLayer}
                    onClick={() =>
                      updateSelectedLayer((l) => ({ ...l, flip: !l.flip }))
                    }
                    className="inline-flex items-center justify-center gap-1 py-1 text-[10.5px] border border-silk-border bg-silk-bg hover:border-silk-black disabled:opacity-40"
                  >
                    <IconFlipHorizontal size={12} /> {t("Flip")}
                  </button>
                  <button
                    type="button"
                    disabled={!selectedLayer}
                    onClick={() => setCropModalOpen(true)}
                    className="col-span-3 inline-flex items-center justify-center gap-1.5 py-1 text-[10.5px] border border-silk-border bg-silk-bg hover:border-silk-black disabled:opacity-40"
                  >
                    <IconCrop size={12} /> {t("Crop Selected Artwork")}
                  </button>
                </div>
                {selectedLayer && (
                  <RotationScale
                    rotation={selectedLayer.rotation}
                    onChange={(deg) =>
                      updateSelectedLayer((l) => ({ ...l, rotation: deg }))
                    }
                  />
                )}
                <label className="flex items-center gap-2 text-[11px] text-silk-charcoal pt-0.5">
                  <input
                    type="checkbox"
                    checked={ratioLock}
                    onChange={(e) => setRatioLock(e.target.checked)}
                    className="accent-silk-black"
                  />
                  <span>{t("Keep proportions")}</span>
                </label>
              </div>
            </>
          ) : (
            /* 2D/3D Preview Options & Export */
            <div className="border-t border-silk-border pt-4 space-y-3">
              {in2DPreview && (
                <>
                  <h3 className="text-xs uppercase tracking-[0.16em] font-semibold">
                    {t("2D Model Style")}
                  </h3>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPvStyle("open")}
                      className={`py-2 px-1 text-[10px] uppercase tracking-wider border ${
                        pvStyle === "open"
                          ? "bg-silk-black text-white border-silk-black"
                          : "bg-silk-bg text-silk-charcoal border-silk-border"
                      }`}
                    >
                      {t("Open Sleeves")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPvStyle("closed")}
                      className={`py-2 px-1 text-[10px] uppercase tracking-wider border ${
                        pvStyle === "closed"
                          ? "bg-silk-black text-white border-silk-black"
                          : "bg-silk-bg text-silk-charcoal border-silk-border"
                      }`}
                    >
                      {t("Closed Sleeves")}
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => trigger2DFlip("front")}
                      className={`py-1.5 text-[10.5px] uppercase tracking-wider border ${
                        pvView === "front"
                          ? "bg-silk-black text-white border-silk-black"
                          : "bg-silk-bg text-silk-charcoal border-silk-border"
                      }`}
                    >
                      {t("Front View")}
                    </button>
                    <button
                      type="button"
                      onClick={() => trigger2DFlip("back")}
                      className={`py-1.5 text-[10.5px] uppercase tracking-wider border ${
                        pvView === "back"
                          ? "bg-silk-black text-white border-silk-black"
                          : "bg-silk-bg text-silk-charcoal border-silk-border"
                      }`}
                    >
                      {t("Back View")}
                    </button>
                  </div>
                  <label className="flex items-center gap-2 text-xs text-silk-charcoal">
                    <input
                      type="checkbox"
                      checked={showFoldGuides}
                      onChange={(e) => setShowFoldGuides(e.target.checked)}
                      className="accent-silk-black"
                    />
                    <span>{t("Show center fold guides")}</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs text-silk-charcoal">
                    <input
                      type="checkbox"
                      checked={showDims}
                      onChange={(e) => setShowDims(e.target.checked)}
                      className="accent-silk-black"
                    />
                    <span>{t("Show cm measurements")}</span>
                  </label>
                </>
              )}

              <div className="space-y-2 pt-2">
                {in2DPreview && (
                  <button
                    type="button"
                    onClick={export2DPng}
                    className="w-full inline-flex items-center justify-center gap-2 bg-silk-black text-white py-2.5 text-xs uppercase tracking-[0.16em] font-semibold hover:bg-black transition"
                  >
                    <IconDownload size={14} />
                    <span>{t("Download 2D PNG")}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={exportProjectJson}
                  className="w-full inline-flex items-center justify-center gap-2 border border-silk-black text-silk-black py-2.5 text-xs uppercase tracking-[0.16em] font-semibold hover:bg-silk-cream/50 transition"
                >
                  <IconFileCode size={14} />
                  <span>{t("Export Project (.json)")}</span>
                </button>
                {!in3DPreview && (
                  <button
                    type="button"
                    onClick={() => goToStep(5)}
                    className="w-full inline-flex items-center justify-center gap-2 bg-silk-black text-white py-2.5 text-xs uppercase tracking-[0.16em] font-semibold hover:bg-black transition"
                  >
                    <IconBox size={14} />
                    <span>{t("Open 3D Hoodie Model")}</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={addingToCart}
                  onClick={handleAddToCart}
                  className={`w-full inline-flex items-center justify-center gap-2 bg-[#22C55E] text-black py-2.5 text-xs uppercase tracking-[0.16em] font-bold hover:bg-[#16A34A] active:scale-[0.98] disabled:opacity-50 transition ${
                    in3DPreview ? "ring-2 ring-[#22C55E]/50 shadow-[0_0_20px_rgba(34,197,94,0.35)]" : ""
                  }`}
                >
                  <IconShoppingBag size={15} />
                  <span>{addingToCart ? t("Saving Design...") : t("Finish & Order (89 TND)")}</span>
                </button>
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* Mobile Bottom Tools Sidebar Trigger Bar */}
      <div className="lg:hidden grid grid-cols-3 gap-1.5 px-2.5 py-2 bg-silk-surface border-t border-silk-border shrink-0">
        <button
          type="button"
          onClick={() => setMobileDrawer((d) => (d === "left" ? "none" : "left"))}
          className="inline-flex items-center justify-center gap-1.5 py-2 text-[11px] uppercase tracking-wider font-semibold border border-silk-black bg-silk-black text-white rounded-sm"
        >
          <IconPhotoPlus size={14} className="text-[#22C55E]" />
          <span>{t("Tools & Art")}</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileDrawer((d) => (d === "right" ? "none" : "right"))}
          className="inline-flex items-center justify-center gap-1.5 py-2 text-[11px] uppercase tracking-wider font-semibold border border-silk-border bg-silk-bg text-silk-black rounded-sm"
        >
          <IconRuler size={14} />
          <span>{t("Size & Adjust")}</span>
        </button>
        <button
          type="button"
          disabled={addingToCart}
          onClick={handleAddToCart}
          className="inline-flex items-center justify-center gap-1.5 py-2 text-[11px] uppercase tracking-wider font-bold bg-[#22C55E] text-black rounded-sm disabled:opacity-50"
        >
          <IconShoppingBag size={14} />
          <span>{addingToCart ? "..." : t("Order")}</span>
        </button>
      </div>

      {/* Welcome Modal */}
      {showWelcome && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm grid place-items-center p-4">
          <div className="bg-silk-surface border border-silk-border max-w-lg w-full p-6 sm:p-8 space-y-5 shadow-2xl">
            <div>
              <span className="text-[10px] uppercase tracking-[0.22em] text-silk-grey">
                {t("SILK Atelier")}
              </span>
              <h2 className="font-display text-2xl text-silk-black mt-1">
                {t("Welcome to SILK Design Studio")}
              </h2>
              <p className="text-xs text-silk-grey mt-1">
                {t(
                  "Design your custom 450GSM hoodie piece-by-piece in real centimeters, then preview it live on the 3D GLB model."
                )}
              </p>
            </div>
            <div className="space-y-3 text-xs">
              <div className="p-3 bg-silk-bg border border-silk-border">
                <strong>{t("1. Pick Size & Add Artwork:")}</strong>{" "}
                {t(
                  "Choose M–XL and drop any transparent PNG, add Arabic/Latin text, or pick a built-in SILK DTF artwork."
                )}
              </div>
              <div className="p-3 bg-silk-bg border border-silk-border">
                <strong>{t("2. Transform in Real cm:")}</strong>{" "}
                {t(
                  "Drag, resize, rotate, or type exact centimeter dimensions."
                )}
              </div>
              <div className="p-3 bg-silk-bg border border-silk-border">
                <strong>{t("3. Inspect in 2D & 3D:")}</strong>{" "}
                {t("Check the stitched flat pattern and orbit the live 3D")}{" "}
                <code className="text-silk-black">hoodie.glb</code> {t("model.")}
              </div>
            </div>
            <button
              type="button"
              onClick={closeWelcome}
              className="w-full bg-silk-black text-white py-3 text-xs uppercase tracking-[0.2em] font-semibold hover:bg-black transition"
            >
              {t("Start Designing")}
            </button>
          </div>
        </div>
      )}

      {/* Design Mode Picker — guided step right after the welcome guide */}
      {showModePicker && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm grid place-items-center p-4">
          <div className="bg-silk-surface border border-silk-border max-w-2xl w-full max-h-[calc(100dvh-2rem)] overflow-y-auto p-6 sm:p-8 space-y-5 shadow-2xl">
            <div>
              <span className="text-[10px] uppercase tracking-[0.22em] text-silk-grey">
                {t("SILK Atelier")}
              </span>
              <h2 className="font-display text-2xl text-silk-black mt-1">
                {t("Choose Your Design Mode")}
              </h2>
              <p className="text-xs text-silk-grey mt-1">
                {t("Pick one mode — the studio will only show the tools for it.")}
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {/* Couples collage */}
              <button
                type="button"
                onClick={() => chooseStudioMode("collage")}
                className="group flex flex-col gap-3 text-left p-4 border border-silk-border bg-silk-bg hover:border-silk-black hover:shadow-lg transition"
              >
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-silk-black text-white">
                  <IconUsers size={20} />
                </span>
                <span className="block">
                  <span className="block text-sm font-bold uppercase tracking-[0.12em] text-silk-black">
                    {t("Couples Collage")}
                  </span>
                  <span className="block text-[11.5px] text-silk-grey mt-1 leading-relaxed">
                    {t("Put your photos together on one hoodie.")}
                  </span>
                </span>
                <ul className="flex-1 space-y-1.5 text-[11.5px] text-silk-charcoal">
                  {[
                    t("Pick a collage template"),
                    t("Upload the photos it asks for"),
                    t("Front & back only — no extra steps"),
                  ].map((line) => (
                    <li key={line} className="flex gap-2">
                      <IconCheck size={13} className="mt-0.5 shrink-0 text-[#22C55E]" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
                <span className="inline-flex items-center justify-between gap-2 border-t border-silk-border pt-2.5 text-[11px] uppercase tracking-[0.14em] font-semibold text-silk-black">
                  {t("Design a Couples Piece")}
                  <IconArrowRight size={14} className="text-[#22C55E]" />
                </span>
              </button>

              {/* Custom artwork */}
              <button
                type="button"
                onClick={() => chooseStudioMode("custom")}
                className="group flex flex-col gap-3 text-left p-4 border border-silk-border bg-silk-bg hover:border-silk-black hover:shadow-lg transition"
              >
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-silk-black text-white">
                  <IconShirt size={20} />
                </span>
                <span className="block">
                  <span className="block text-sm font-bold uppercase tracking-[0.12em] text-silk-black">
                    {t("Custom Artwork")}
                  </span>
                  <span className="block text-[11.5px] text-silk-grey mt-1 leading-relaxed">
                    {t("Build your own print, text and layout.")}
                  </span>
                </span>
                <ul className="flex-1 space-y-1.5 text-[11.5px] text-silk-charcoal">
                  {[
                    t("Upload PNG/SVG or add Arabic/Latin text"),
                    t("Place artwork in real cm on 4 panels"),
                    t("Preview in 2D and 3D before ordering"),
                  ].map((line) => (
                    <li key={line} className="flex gap-2">
                      <IconCheck size={13} className="mt-0.5 shrink-0 text-[#22C55E]" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
                <span className="inline-flex items-center justify-between gap-2 border-t border-silk-border pt-2.5 text-[11px] uppercase tracking-[0.14em] font-semibold text-silk-black">
                  {t("Design Custom Artwork")}
                  <IconArrowRight size={14} className="text-[#22C55E]" />
                </span>
              </button>
            </div>

            <p className="text-[10.5px] text-silk-grey text-center">
              {t("You can switch mode later from the left panel.")}
            </p>
          </div>
        </div>
      )}

      {/* Couples Collage Builder — guided: style, then the N photos, then place it on the hoodie */}
      {showCollageWizard && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm grid place-items-center p-4">
          <div className="bg-silk-surface border border-silk-border w-full max-w-2xl max-h-[calc(100dvh-2rem)] overflow-y-auto shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-silk-border p-5 sm:p-6">
              <div>
                <span className="text-[10px] uppercase tracking-[0.22em] text-silk-grey">
                  {t("Couples Collage")}
                </span>
                <h2 className="font-display text-xl text-silk-black mt-1">
                  {t("Build your collage")}
                </h2>
                <p className="text-[11.5px] text-silk-grey mt-1 leading-relaxed">
                  {t("Two quick steps: pick a style, then upload the photos it asks for.")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCollageWizard(false)}
                className="p-1 text-silk-grey hover:text-silk-black"
                aria-label={t("Close")}
              >
                <IconX size={18} />
              </button>
            </div>

            {/* Guided step bar */}
            <div className="flex items-center gap-2 px-5 sm:px-6 pt-4 text-[10.5px] uppercase tracking-wider font-semibold">
              {[
                { n: 1 as const, label: t("1. Choose a style") },
                { n: 2 as const, label: t("2. Upload the photos") },
              ].map((s) => (
                <span
                  key={s.n}
                  className={`inline-flex items-center gap-1.5 rounded-sm border px-2 py-1 ${
                    collageWizardStep === s.n
                      ? "border-silk-black bg-silk-black text-white"
                      : collageWizardStep > s.n
                      ? "border-[#22C55E] bg-emerald-50 text-emerald-700"
                      : "border-silk-border bg-silk-bg text-silk-grey"
                  }`}
                >
                  {collageWizardStep > s.n ? <IconCheck size={11} /> : null}
                  {s.label}
                </span>
              ))}
              <span className="ml-auto text-[10px] normal-case tracking-normal text-silk-grey">
                {t("Then resize & place it on the hoodie.")}
              </span>
            </div>

            {collageWizardStep === 1 ? (
              <div className="p-5 sm:p-6 space-y-3">
                <input
                  type="search"
                  value={templateSearch}
                  onChange={(e) => setTemplateSearch(e.target.value)}
                  placeholder={t("Search templates...")}
                  className="w-full border border-silk-border bg-silk-bg px-2.5 py-2 text-xs text-silk-black focus:outline-none focus:border-silk-black rounded-sm"
                />

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-[46vh] overflow-y-auto pr-0.5">
                  {filteredTemplates.length === 0 ? (
                    <p className="col-span-2 sm:col-span-3 text-center text-[11px] text-silk-grey py-3">
                      {t("No templates match")}
                    </p>
                  ) : (
                    filteredTemplates.map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => {
                          setSelectedTemplateId(tpl.id);
                          setCollagePhotos((prev) =>
                            Array.from({ length: tpl.photoCount }, (_, i) => prev[i] ?? null)
                          );
                        }}
                        className={`relative text-left p-1.5 border rounded-sm transition flex flex-col gap-1 ${
                          activeTemplate.id === tpl.id
                            ? "border-silk-black ring-1 ring-[#22C55E] bg-silk-cream/60"
                            : "border-silk-border bg-silk-bg hover:border-silk-black"
                        }`}
                      >
                        {activeTemplate.id === tpl.id && (
                          <span className="absolute right-1 top-1 z-10 grid h-4 w-4 place-items-center rounded-full bg-[#22C55E] text-black">
                            <IconCheck size={10} />
                          </span>
                        )}
                        <div className="aspect-[6/7] w-full bg-[#eae6df] overflow-hidden flex items-center justify-center rounded-[2px]">
                          {templatePreviews[tpl.id] ? (
                            <img
                              src={templatePreviews[tpl.id]}
                              alt={tpl.name}
                              className="w-full h-full object-contain"
                            />
                          ) : (
                            <span className="text-[10px] text-silk-grey">{tpl.photoCount}×</span>
                          )}
                        </div>
                        <div className="text-[10.5px] font-semibold text-silk-black truncate w-full">
                          {lang === "tn" ? tpl.nameTn : tpl.name}
                        </div>
                        <div className="text-[9.5px] text-silk-grey">
                          {tpl.photoCount} {t("Photo")}
                        </div>
                      </button>
                    ))
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setCollageWizardStep(2)}
                  className="w-full inline-flex items-center justify-center gap-2 bg-[#22C55E] text-black px-4 py-2.5 text-xs uppercase tracking-[0.14em] font-bold rounded-sm hover:bg-[#16A34A] active:scale-[0.98] transition-all"
                >
                  <span>{t("2. Upload the photos")}</span>
                  <IconArrowRight size={15} />
                </button>
                <p className="text-[10px] text-silk-grey text-center">
                  {t("Pick the layout that fits your photos.")}
                </p>
              </div>
            ) : (
              <div className="p-5 sm:p-6 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[11.5px] font-semibold text-silk-black truncate">
                      {lang === "tn" ? activeTemplate.nameTn : activeTemplate.name}
                    </p>
                    <p className="text-[10.5px] text-silk-grey">
                      {t("This style needs")} {activeTemplate.photoCount} {t("photos")} ·{" "}
                      {collagePhotos.filter(Boolean).length} {t("uploaded")}
                    </p>
                  </div>
                  <label className="shrink-0 text-[10.5px] underline cursor-pointer text-silk-black font-semibold">
                    <span>+ {t("Multi")}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      multiple
                      hidden
                      onChange={(e) => {
                        handleCollageSlotFile(0, e.target.files);
                        e.target.value = "";
                      }}
                    />
                  </label>
                </div>

                <div
                  className={`grid gap-2 ${
                    activeTemplate.photoCount > 4 ? "grid-cols-3 sm:grid-cols-4" : "grid-cols-2 sm:grid-cols-4"
                  }`}
                >
                  {Array.from({ length: activeTemplate.photoCount }).map((_, idx) => {
                    const src = collagePhotos[idx];
                    return (
                      <label
                        key={idx}
                        className="relative aspect-square border border-dashed border-silk-border bg-silk-bg hover:border-silk-black flex flex-col items-center justify-center cursor-pointer overflow-hidden rounded-sm transition"
                      >
                        {src ? (
                          <img src={src} alt={`Collage slot ${idx + 1}`} className="w-full h-full object-cover" />
                        ) : (
                          <span className="text-[10.5px] text-silk-grey font-medium">
                            + {t("Photo")} {idx + 1}
                          </span>
                        )}
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          hidden
                          onChange={(e) => {
                            handleCollageSlotFile(idx, e.target.files);
                            e.target.value = "";
                          }}
                        />
                      </label>
                    );
                  })}
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <button
                    type="button"
                    onClick={() => setCollageWizardStep(1)}
                    className="sm:w-32 inline-flex items-center justify-center gap-2 border border-silk-border bg-silk-bg text-silk-black px-4 py-2.5 text-xs uppercase tracking-[0.14em] font-semibold rounded-sm hover:border-silk-black transition"
                  >
                    {t("Previous step")}
                  </button>
                  <button
                    type="button"
                    disabled={renderingCollage}
                    onClick={applyCollageFromWizard}
                    className="flex-1 inline-flex items-center justify-center gap-2 bg-[#22C55E] text-black px-4 py-2.5 text-xs uppercase tracking-[0.14em] font-bold rounded-sm hover:bg-[#16A34A] active:scale-[0.98] disabled:opacity-50 transition-all"
                  >
                    <IconPhotoPlus size={15} />
                    <span>
                      {renderingCollage ? t("Rendering Collage...") : t("Place collage on hoodie")}
                    </span>
                  </button>
                </div>
                <p className="text-[10px] text-silk-grey text-center">
                  {t("After placing, drag the handles on the hoodie to resize and position it.")}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Crop Artwork Modal */}
      {cropModalOpen && selectedLayer && (
        <CropArtworkModal
          src={selectedLayer.src}
          name={selectedLayer.name}
          onApply={(croppedSrc, newAspectRatio) => {
            updateSelectedLayer((l) => {
              const newH = clamp(l.width / newAspectRatio, 2, 200);
              srcRegistryRef.current.set(l.id, croppedSrc);
              return { ...l, src: croppedSrc, height: newH };
            });
            setCropModalOpen(false);
            showToast(t("Artwork cropped"));
          }}
          onClose={() => setCropModalOpen(false)}
        />
      )}

      {/* Add Text Modal (Arabic & Latin Fonts) */}
      {textModalOpen && (
        <AddTextModal
          onAdd={(dataUrl, label) => {
            addImageSource(dataUrl, label);
            setTextModalOpen(false);
          }}
          onClose={() => setTextModalOpen(false)}
        />
      )}

      {/* Toast */}
      {toastMsg && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-silk-black text-white px-5 py-2.5 text-xs uppercase tracking-[0.15em] shadow-lg">
          {toastMsg}
        </div>
      )}
    </div>
  );
}
