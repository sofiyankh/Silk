"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import { useLang } from "@/lib/i18n";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { DecalGeometry } from "three/examples/jsm/geometries/DecalGeometry.js";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  ArtworkLayer,
  GLB_REFERENCE,
  getSizeTransform,
  PANEL_META,
  PANEL_ORDER,
  PanelsMap,
  PanelKey,
  RIB_CM,
  SizeKey,
  SIZE_CHART,
  CUFF_CM,
  transformDesignDimensions,
  transformDesignPoint,
} from "@/lib/studio-types";
import { IconBox, IconEye, IconRotateClockwise2 } from "@tabler/icons-react";
import { RefreshCw } from "@/components/icons";

export interface MeshUvStat {
  name: string;
  sizeCm: [string, string, string];
  u0: number;
  u1: number;
  v0: number;
  v1: number;
  realRatio: number;
  uvRatio: number;
  correctionFactor: number;
}

interface GarmentCalibration {
  torsoMinX: number;
  torsoMaxX: number;
  torsoWidth: number;
  collarTopY: number;
  hemBottomY: number;
  torsoHeight: number;
  rightShoulder: THREE.Vector3;
  rightWrist: THREE.Vector3;
  leftShoulder: THREE.Vector3;
  leftWrist: THREE.Vector3;
  sleeveLength: number;
  boxSize: THREE.Vector3;
  rawCenter: THREE.Vector3;
  normScale: number;
}

// Measured mirror-plane symmetry & top outer-arm fold lines from hoodie.glb (raw model cm units).
// Note: model +X is viewer's right (wearer's left sleeve); model -X is viewer's left (wearer's right sleeve).
const SLEEVE_FOLD_DATA = {
  // Wearer's left sleeve (+X)
  left: {
    planeNormal: new THREE.Vector3(0.077, 0.35579, 0.93139).normalize(),
    pointsCm: [
      [24.1, 155.72, -9.81], [25.53, 154.62, -9.51], [27.03, 153.43, -9.17],
      [28.66, 152.06, -8.79], [30.06, 150.84, -8.44], [31.58, 149.46, -8.04],
      [33.02, 148.11, -7.64], [34.83, 146.37, -7.12], [36.27, 144.94, -6.7],
      [37.56, 143.63, -6.3], [38.96, 142.19, -5.87], [41.04, 140.01, -5.21],
      [42.03, 138.96, -4.89], [43.44, 137.47, -4.43], [44.82, 136.0, -3.99],
      [46.45, 134.28, -3.47], [48.09, 132.57, -2.95], [49.51, 131.11, -2.51],
      [50.85, 129.76, -2.1], [53.32, 127.34, -1.38], [55.52, 125.3, -0.79],
      [55.67, 125.16, -0.75], [56.82, 124.14, -0.45], [58.36, 122.82, -0.07],
    ] as Array<[number, number, number]>,
  },
  // Wearer's right sleeve (-X)
  right: {
    planeNormal: new THREE.Vector3(-0.0618, 0.34781, 0.93553).normalize(),
    pointsCm: [
      [-24.21, 156.14, -9.63], [-25.45, 155.2, -9.36], [-27.02, 153.94, -8.99],
      [-28.61, 152.59, -8.6], [-29.87, 151.49, -8.27], [-31.61, 149.89, -7.79],
      [-33.26, 148.3, -7.31], [-34.99, 146.58, -6.78], [-36.11, 145.43, -6.43],
      [-37.36, 144.13, -6.03], [-38.81, 142.59, -5.55], [-41.13, 140.08, -4.77],
      [-42.32, 138.77, -4.36], [-46.08, 134.61, -3.07], [-46.26, 134.42, -3.01],
      [-47.89, 132.63, -2.45], [-49.41, 131.0, -1.94], [-51.03, 129.27, -1.41],
      [-52.86, 127.38, -0.83], [-54.53, 125.71, -0.32], [-56.87, 123.5, 0.35],
      [-57.42, 123.0, 0.5], [-58.38, 122.15, 0.76],
    ] as Array<[number, number, number]>,
  },
};

interface Hoodie3DViewerProps {
  panels: PanelsMap;
  garmentColor: string;
  sizeKey: SizeKey;
}

type CameraPreset = "studio" | "front" | "back" | "left" | "right";

async function createLayerTexture(layer: ArtworkLayer): Promise<THREE.CanvasTexture> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const w = Math.min(1024, Math.max(256, img.naturalWidth || 512));
      const h = Math.min(1024, Math.max(256, img.naturalHeight || 512));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.clearRect(0, 0, w, h);
        if (layer.flip) {
          ctx.translate(w, 0);
          ctx.scale(-1, 1);
        }
        ctx.drawImage(img, 0, 0, w, h);
      }
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
      resolve(tex);
    };
    img.onerror = (err) => reject(err);
    img.src = layer.src;
  });
}

/**
 * Measure exact anatomical regions of the normalized hoodie.glb
 * (chest width, shoulder-to-hem height, and left/right shoulder-to-wrist axes)
 * so 2D cm measurements map 1:1 onto the 3D geometry.
 */
function calibrateGarmentFromGLB(
  meshes: THREE.Mesh[],
  normBox: THREE.Box3,
  rawCenter: THREE.Vector3,
  normScale: number
): GarmentCalibration {
  const boxSize = normBox.getSize(new THREE.Vector3());
  const hemBottomY = normBox.min.y;

  const verts: THREE.Vector3[] = [];
  const tmp = new THREE.Vector3();

  for (const m of meshes) {
    const pos = m.geometry.attributes.position;
    if (!pos) continue;
    for (let i = 0; i < pos.count; i += 2) {
      tmp.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
      verts.push(tmp.clone());
    }
  }

  // Torso X bounds at mid-chest (between rib hem and armpits, excluding sleeves)
  let torsoMinX = -0.41;
  let torsoMaxX = 0.41;
  const chestSlice = verts.filter(
    (v) =>
      v.y > hemBottomY + 0.24 &&
      v.y < hemBottomY + 0.65 &&
      Math.abs(v.x) < 0.48 &&
      Math.abs(v.z) > 0.04
  );
  if (chestSlice.length > 50) {
    torsoMinX = Math.min(...chestSlice.map((v) => v.x));
    torsoMaxX = Math.max(...chestSlice.map((v) => v.x));
  }

  // High shoulder point (exclude hood by checking |x| between 0.14 and 0.34)
  let collarTopY = hemBottomY + 0.96;
  const shoulderBand = verts.filter(
    (v) => Math.abs(v.x) >= 0.14 && Math.abs(v.x) <= 0.34 && v.z > -0.15
  );
  if (shoulderBand.length > 20) {
    collarTopY = Math.max(...shoulderBand.map((v) => v.y));
  }

  const avgVec = (pts: THREE.Vector3[], fallback: THREE.Vector3) => {
    if (pts.length === 0) return fallback.clone();
    const sum = new THREE.Vector3();
    for (const p of pts) sum.add(p);
    return sum.divideScalar(pts.length);
  };

  // Right sleeve (-X) shoulder & wrist
  const rShoulderPts = verts.filter(
    (v) => v.x > torsoMinX - 0.08 && v.x < torsoMinX + 0.04 && v.y > 0.0 && v.y < collarTopY
  );
  const rWristPts = verts.filter((v) => v.x < normBox.min.x + 0.12);
  const rightShoulder = avgVec(rShoulderPts, new THREE.Vector3(-0.39, 0.16, 0.0));
  const rightWrist = avgVec(rWristPts, new THREE.Vector3(-1.02, -0.31, 0.09));

  // Left sleeve (+X) shoulder & wrist
  const lShoulderPts = verts.filter(
    (v) => v.x < torsoMaxX + 0.08 && v.x > torsoMaxX - 0.04 && v.y > 0.0 && v.y < collarTopY
  );
  const lWristPts = verts.filter((v) => v.x > normBox.max.x - 0.12);
  const leftShoulder = avgVec(lShoulderPts, new THREE.Vector3(0.39, 0.16, 0.0));
  const leftWrist = avgVec(lWristPts, new THREE.Vector3(1.02, -0.31, 0.09));

  const sleeveLength = rightShoulder.distanceTo(rightWrist);

  return {
    torsoMinX,
    torsoMaxX,
    torsoWidth: Math.max(0.4, torsoMaxX - torsoMinX),
    collarTopY,
    hemBottomY,
    torsoHeight: Math.max(0.5, collarTopY - hemBottomY),
    rightShoulder,
    rightWrist,
    leftShoulder,
    leftWrist,
    sleeveLength,
    boxSize,
    rawCenter,
    normScale,
  };
}

const DEBUG_PERF = true;

export function Hoodie3DViewer({
  panels,
  garmentColor,
  sizeKey,
}: Hoodie3DViewerProps) {
  const { t } = useLang();
  const containerRef = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [autoRotate, setAutoRotate] = useState(false);
  const [activePreset, setActivePreset] = useState<CameraPreset>("studio");
  const [meshStats, setMeshStats] = useState<MeshUvStat[]>([]);
  const [calibration, setCalibration] = useState<GarmentCalibration | null>(null);
  const [showInspector, setShowInspector] = useState(false);

  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const hoodieMeshesRef = useRef<THREE.Mesh[]>([]);
  const decalsGroupRef = useRef<THREE.Group | null>(null);
  const fabricMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const calibrationRef = useRef<GarmentCalibration | null>(null);
  const autoRotateRef = useRef(autoRotate);
  autoRotateRef.current = autoRotate;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || 720;
    const height = container.clientHeight || 560;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#F4F2ED");
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.05, 50);
    camera.position.set(0.65, 0.15, 2.55);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      preserveDrawingBuffer: true,
    });
    renderer.setSize(width, height, false);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = "";
    // CSS owns the display size so the canvas can never keep a stale pixel height
    // and paint over the surrounding studio controls when the panel shrinks.
    renderer.domElement.className = "block w-full h-full";
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 1.0;
    controls.maxDistance = 5.0;
    controls.target.set(0, -0.05, 0);
    controlsRef.current = controls;

    // Studio 3-point + soft hemisphere wrap lighting for smooth fabric shading
    scene.add(new THREE.AmbientLight(0xffffff, 0.6));
    scene.add(new THREE.HemisphereLight(0xffffff, 0xe8e2d8, 0.65));

    const keyLight = new THREE.DirectionalLight(0xfffaf2, 1.05);
    keyLight.position.set(2.5, 3.2, 3.0);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xeef2f6, 0.65);
    fillLight.position.set(-2.8, 1.4, 2.0);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xffffff, 0.65);
    rimLight.position.set(0, 2.5, -3.2);
    scene.add(rimLight);

    const floorGeo = new THREE.CircleGeometry(1.45, 48);
    const floorMat = new THREE.ShadowMaterial({ opacity: 0.08 });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.75;
    floor.receiveShadow = true;
    scene.add(floor);

    const decalsGroup = new THREE.Group();
    scene.add(decalsGroup);
    decalsGroupRef.current = decalsGroup;

    // Tiny lightweight 128x128 procedural matte cotton roughness texture (zero GPU overhead)
    const weaveCanvas = document.createElement("canvas");
    weaveCanvas.width = 128;
    weaveCanvas.height = 128;
    const wCtx = weaveCanvas.getContext("2d");
    if (wCtx) {
      wCtx.fillStyle = "#ebebeb";
      wCtx.fillRect(0, 0, 128, 128);
      for (let y = 0; y < 128; y += 2) {
        for (let x = 0; x < 128; x += 2) {
          const v = 228 + Math.floor(Math.random() * 18);
          wCtx.fillStyle = `rgb(${v},${v},${v})`;
          wCtx.fillRect(x, y, 2, 2);
        }
      }
    }
    const weaveTex = new THREE.CanvasTexture(weaveCanvas);
    weaveTex.wrapS = THREE.RepeatWrapping;
    weaveTex.wrapT = THREE.RepeatWrapping;
    weaveTex.repeat.set(24, 24);

    const fabricMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(garmentColor),
      roughness: 0.94,
      roughnessMap: weaveTex,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    fabricMatRef.current = fabricMat;

    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    loader.load(
      "/models/hoodie.optimized.glb", // rollback: "/models/hoodie.glb"
      (gltf) => {
        const root = gltf.scene;
        root.updateMatrixWorld(true);

        const stats: MeshUvStat[] = [];
        const rawMeshes: THREE.Mesh[] = [];
        root.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) {
            const mesh = o as THREE.Mesh;
            rawMeshes.push(mesh);

            const mSize = new THREE.Box3()
              .setFromObject(mesh)
              .getSize(new THREE.Vector3());
            const uv = mesh.geometry.attributes.uv;
            let u0 = 1e9,
              u1 = -1e9,
              v0 = 1e9,
              v1 = -1e9;
            if (uv) {
              for (let i = 0; i < uv.count; i++) {
                const u = uv.getX(i);
                const v = uv.getY(i);
                u0 = Math.min(u0, u);
                u1 = Math.max(u1, u);
                v0 = Math.min(v0, v);
                v1 = Math.max(v1, v);
              }
            } else {
              u0 = 0;
              u1 = 1;
              v0 = 0;
              v1 = 1;
            }
            const realRatio = mSize.y > 0 ? mSize.x / mSize.y : 1;
            const uvRatio = v1 - v0 > 0 ? (u1 - u0) / (v1 - v0) : 1;
            stats.push({
              name: mesh.name || `Mesh_${stats.length + 1}`,
              sizeCm: [
                (mSize.x * 100).toFixed(1),
                (mSize.y * 100).toFixed(1),
                (mSize.z * 100).toFixed(1),
              ],
              u0: +u0.toFixed(3),
              u1: +u1.toFixed(3),
              v0: +v0.toFixed(3),
              v1: +v1.toFixed(3),
              realRatio: +realRatio.toFixed(3),
              uvRatio: +uvRatio.toFixed(3),
              correctionFactor: +(realRatio / (uvRatio || 1)).toFixed(3),
            });

            // Merge shared vertices and recompute smooth vertex normals once on load
            // (eliminates flat-faceted triangles and makes cloth folds silky smooth)
            mesh.geometry = mergeVertices(mesh.geometry, 1e-4);
            // The optimized GLB is KHR_mesh_quantization encoded: normals live in a
            // normalized Int8 buffer. computeVertexNormals() would write unit floats
            // into that Int8 array and truncate them all to 0, leaving the fabric
            // unlit (renders black) so garment colors never show. Convert to Float32
            // before recomputing.
            const srcNormals = mesh.geometry.getAttribute("normal");
            if (srcNormals && !(srcNormals.array instanceof Float32Array)) {
              const floatNormals = new THREE.BufferAttribute(
                new Float32Array(srcNormals.count * 3),
                3
              );
              for (let i = 0; i < srcNormals.count; i++) {
                floatNormals.setXYZ(
                  i,
                  srcNormals.getX(i),
                  srcNormals.getY(i),
                  srcNormals.getZ(i)
                );
              }
              mesh.geometry.setAttribute("normal", floatNormals);
            }
            mesh.geometry.computeVertexNormals();
            mesh.material = fabricMat;
            mesh.castShadow = true;
            mesh.receiveShadow = false; // Casts shadow on studio floor without self-shadow acne bands
          }
        });
        setMeshStats(stats);

        // Normalize position and scale to 2.2m span
        const box = new THREE.Box3().setFromObject(root);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        const scale = 2.2 / Math.max(size.x, size.y, size.z, 0.001);

        root.scale.setScalar(scale);
        root.position.set(-center.x * scale, -center.y * scale, -center.z * scale);
        root.updateMatrixWorld(true);

        const normBox = new THREE.Box3().setFromObject(root);
        floor.position.y = normBox.min.y - 0.04;

        const cal = calibrateGarmentFromGLB(rawMeshes, normBox, center.clone(), scale);
        calibrationRef.current = cal;
        setCalibration(cal);

        scene.add(root);
        hoodieMeshesRef.current = rawMeshes;
        setLoading(false);
      },
      undefined,
      (err) => {
        console.error("GLB load error:", err);
        setError("Could not load /models/hoodie.glb");
        setLoading(false);
      }
    );

    const applySize = () => {
      if (!container) return;
      const w = container.clientWidth || 720;
      const h = container.clientHeight || 560;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    // Track the actual container box (not just the window) so sidebar/tool inversions
    // and viewport height changes resize the drawing buffer instead of overflowing it.
    const resizeObserver = new ResizeObserver(applySize);
    resizeObserver.observe(container);
    window.addEventListener("resize", applySize);

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      controls.autoRotate = autoRotateRef.current;
      controls.autoRotateSpeed = 1.4;
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      window.removeEventListener("resize", applySize);
      controls.dispose();
      renderer.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const color = new THREE.Color(garmentColor);
    if (fabricMatRef.current) {
      fabricMatRef.current.color.copy(color);
    }
    // Keep every hoodie mesh (body + sleeves) in sync, handling single or array materials.
    for (const mesh of hoodieMeshesRef.current) {
      const materials = Array.isArray(mesh.material)
        ? (mesh.material as THREE.Material[])
        : [mesh.material as THREE.Material];
      for (const mat of materials) {
        const m = mat as { color?: THREE.Color; set?: (c: THREE.Color) => void };
        if (m && m.color && typeof m.color.set === "function") {
          m.color.copy(color);
        }
      }
    }
    // Sleeve wrap meshes use their own decal materials; only touch fabric-like ones
    // (no texture map) so artwork colors are not tinted.
    const decalsGroup = decalsGroupRef.current;
    if (decalsGroup) {
      decalsGroup.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh?.isMesh) return;
        const materials = Array.isArray(mesh.material)
          ? (mesh.material as THREE.Material[])
          : [mesh.material as THREE.Material];
        for (const mat of materials) {
          const m = mat as THREE.MeshStandardMaterial & { color?: THREE.Color };
          if (
            m &&
            m.color &&
            typeof m.color.set === "function" &&
            !m.map
          ) {
            m.color.copy(color);
          }
        }
      });
    }
  }, [garmentColor]);

  // Project every visible 2D panel layer onto the calibrated 3D GLB regions
  const rebuildDecals = useCallback(async () => {
    const perfTotalStart = DEBUG_PERF ? performance.now() : 0;
    let perfTextureMs = 0;
    let perfDecalMs = 0;
    let perfSleeveMs = 0;
    const decalsGroup = decalsGroupRef.current;
    const meshes = hoodieMeshesRef.current;
    const cal = calibrationRef.current;
    if (!decalsGroup || meshes.length === 0 || !cal || loading) {
      if (DEBUG_PERF) console.log("[perf] rebuildDecals skipped");
      return;
    }

    while (decalsGroup.children.length > 0) {
      const child = decalsGroup.children[0] as THREE.Mesh;
      decalsGroup.remove(child);
      child.geometry?.dispose();
      if (child.material) {
        const mat = child.material as THREE.MeshStandardMaterial;
        mat.map?.dispose();
        mat.dispose();
      }
    }

    const sizeTf = getSizeTransform(sizeKey);
    // Fixed Size M GLB reference scale (world units per cm on the M model)
    const worldPerCmM = cal.torsoWidth / GLB_REFERENCE.chest;

    // Hem rib & cuff heights on the fixed M GLB
    const ribWorld = RIB_CM * worldPerCmM;
    const cuffWorld = CUFF_CM * worldPerCmM;
    const bodyTopY = cal.collarTopY;
    const bodyBottomY = cal.hemBottomY + ribWorld;
    const bodySpanY = Math.max(0.2, bodyTopY - bodyBottomY);

    const raycaster = new THREE.Raycaster();
    const worldFront = new THREE.Vector3(0, 0, 1);

    const projectPanelLayer = async (panelKey: PanelKey, layer: ArtworkLayer) => {
      if (!layer.visible) return;
      // Sleeves are rendered via exact cylindrical UV wrap mesh below (zero stretching!)
      if (panelKey === "right" || panelKey === "left") return;
      const texStart = DEBUG_PERF ? performance.now() : 0;
      const tex = await createLayerTexture(layer);
      if (DEBUG_PERF) perfTextureMs += performance.now() - texStart;

      const panelScale = panelKey === "back" ? sizeTf.back : sizeTf.front;
      const scaledDims = transformDesignDimensions(
        layer.width,
        layer.height,
        panelScale.scaleX,
        panelScale.scaleY
      );
      const scaledPt = transformDesignPoint(
        layer.x,
        layer.y,
        50,
        50,
        panelScale.scaleX,
        panelScale.scaleY
      );

      // Approximate curved 3D torso surface width & exact collar-to-rib bodySpanY
      // so "Full front" / 2D % dimensions match the 3D hoodie surface 1:1.
      const decalW = (scaledDims.width / 100) * cal.torsoWidth * 1.12;
      const decalH = (scaledDims.height / 100) * bodySpanY;
      let decalDepth = 0.55;

      const rayOrigin = new THREE.Vector3();
      const rayDir = new THREE.Vector3(0, 0, -1);
      const upVec = new THREE.Vector3(0, 1, 0);

      const uFrac = scaledPt.x / 100; // 0 (left) .. 1 (right)
      const vFrac = scaledPt.y / 100; // 0 (top)  .. 1 (bottom)

      if (panelKey === "front") {
        const wx = cal.torsoMinX + uFrac * cal.torsoWidth;
        const wy = bodyTopY - vFrac * bodySpanY;
        rayOrigin.set(wx, wy, cal.boxSize.z * 2);
        rayDir.set(0, 0, -1);
        upVec.set(0, 1, 0);
        decalDepth = Math.min(cal.boxSize.z * 0.72, 0.55);
      } else if (panelKey === "back") {
        // Looking at the back: left of pattern is +X, right is -X
        const wx = cal.torsoMaxX - uFrac * cal.torsoWidth;
        const wy = bodyTopY - vFrac * bodySpanY;
        rayOrigin.set(wx, wy, -cal.boxSize.z * 2);
        rayDir.set(0, 0, 1);
        upVec.set(0, 1, 0);
        decalDepth = Math.min(cal.boxSize.z * 0.72, 0.55);
      } else if (panelKey === "pocket") {
        // Pocket sits on lower front above hem rib
        const pocketW_world = 38 * worldPerCmM;
        const pocketH_world = 22 * worldPerCmM;
        const wx = (uFrac - 0.5) * pocketW_world;
        const pocketTopY = bodyBottomY + pocketH_world;
        const wy = pocketTopY - vFrac * pocketH_world;
        rayOrigin.set(wx, wy, cal.boxSize.z * 2);
        rayDir.set(0, 0, -1);
        upVec.set(0, 1, 0);
        decalDepth = cal.boxSize.z * 0.5;
      }

      raycaster.set(rayOrigin, rayDir);
      const hits = raycaster.intersectObjects(meshes, false);
      if (hits.length === 0) {
        tex.dispose();
        return;
      }

      const hit = hits[0];
      const point = hit.point.clone();

      // Use clean projection direction (instead of a single noisy wrinkle triangle normal)
      // so logos never tilt sideways on cloth folds
      const projNormal = rayDir.clone().negate().normalize();

      const dummy = new THREE.Object3D();
      dummy.position.copy(point);
      dummy.up.copy(upVec);
      dummy.lookAt(point.clone().add(projNormal));
      dummy.rotateZ((-layer.rotation * Math.PI) / 180);

      const decalSize = new THREE.Vector3(
        Math.max(0.02, decalW),
        Math.max(0.02, decalH),
        decalDepth
      );

      // Project onto EVERY mesh chunk whose 3D bounding box overlaps the decal box
      // so large chest/back designs merge seamlessly across chunk boundaries without clipping
      const decalRadius = decalSize.length() * 0.6;
      const decalSphere = new THREE.Sphere(point, decalRadius);
      const decalMat = new THREE.MeshStandardMaterial({
        map: tex,
        transparent: true,
        depthTest: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -8,
        polygonOffsetUnits: -4,
        roughness: 0.88,
        metalness: 0.0,
      });

      const targetBox = new THREE.Box3();
      const tmpPos = new THREE.Vector3();
      const tmpNorm = new THREE.Vector3();
      let addedAny = false;
      for (const m of meshes) {
        targetBox.setFromObject(m);
        if (!targetBox.intersectsSphere(decalSphere)) continue;
        const decalGeoStart = DEBUG_PERF ? performance.now() : 0;
        const decalGeo = new DecalGeometry(m, point, dummy.rotation, decalSize);
        if (DEBUG_PERF) perfDecalMs += performance.now() - decalGeoStart;
        if (decalGeo.attributes.position && decalGeo.attributes.position.count > 0) {
          // Offset vertices slightly outward along normals to eliminate z-fighting on cloth folds
          const pAttr = decalGeo.attributes.position;
          const nAttr = decalGeo.attributes.normal;
          if (nAttr) {
            for (let i = 0; i < pAttr.count; i++) {
              tmpPos.fromBufferAttribute(pAttr, i);
              tmpNorm.fromBufferAttribute(nAttr, i).normalize();
              tmpPos.addScaledVector(tmpNorm, 0.0025);
              pAttr.setXYZ(i, tmpPos.x, tmpPos.y, tmpPos.z);
            }
            pAttr.needsUpdate = true;
          }
          const decalMesh = new THREE.Mesh(decalGeo, decalMat);
          decalsGroup.add(decalMesh);
          addedAny = true;
        } else {
          decalGeo.dispose();
        }
      }
      if (!addedAny) {
        decalMat.dispose();
        tex.dispose();
      }
    };

    for (const pk of PANEL_ORDER) {
      for (const layer of panels[pk].layers) {
        try {
          await projectPanelLayer(pk, layer);
        } catch (err) {
          console.warn("Decal projection skipped:", err);
        }
      }
    }

    // Build cylindrical UV-wrapped overlay meshes for Right & Left sleeves
    // using the exact mirror-plane symmetry & curved fold-line polylines from hoodie.glb
    const buildSleeveWrapMesh = async (side: "right" | "left") => {
      const visibleLayers = panels[side].layers.filter((l) => l.visible);
      if (visibleLayers.length === 0) return;

      const isRight = side === "right";
      const foldSpec = SLEEVE_FOLD_DATA[side];
      const planeNormal = foldSpec.planeNormal;

      // Transform cm fold-line polyline points (1 unit = 1 cm = 0.01 m in GLTF scene) into normalized space
      const foldPts = foldSpec.pointsCm.map(([x, y, z]) =>
        new THREE.Vector3(x * 0.01, y * 0.01, z * 0.01)
          .sub(cal.rawCenter)
          .multiplyScalar(cal.normScale)
      );
      const cumLen: number[] = [0];
      for (let i = 1; i < foldPts.length; i++) {
        cumLen.push(cumLen[i - 1] + foldPts[i].distanceTo(foldPts[i - 1]));
      }
      const totalFoldLen = cumLen[cumLen.length - 1] || 1;
      const sleeveRadius = 0.055 * cal.normScale; // ~5.5 cm half-thickness of sleeve

      // Paint all visible sleeve layers onto a 1024x1024 canvas matching 2D editor coordinates
      const canvas = document.createElement("canvas");
      canvas.width = 1024;
      canvas.height = 1024;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.clearRect(0, 0, 1024, 1024);

      const sleeveScale = isRight ? sizeTf.rightSleeve.scale : sizeTf.leftSleeve.scale;

      for (const l of visibleLayers) {
        await new Promise<void>((resolve) => {
          const img = new Image();
          img.crossOrigin = "anonymous";
          img.onload = () => {
            const pt = transformDesignPoint(l.x, l.y, 50, 0, sleeveScale, sleeveScale);
            const dims = transformDesignDimensions(
              l.width,
              l.height,
              sleeveScale,
              sleeveScale
            );
            ctx.save();
            ctx.translate((pt.x / 100) * 1024, (pt.y / 100) * 1024);
            ctx.rotate((l.rotation * Math.PI) / 180);
            ctx.scale(l.flip ? -1 : 1, 1);
            const w = (dims.width / 100) * 1024;
            const h = (dims.height / 100) * 1024;
            ctx.drawImage(img, -w / 2, -h / 2, w, h);
            ctx.restore();
            resolve();
          };
          img.onerror = () => resolve();
          img.src = l.src;
        });
      }

      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.flipY = false; // Canvas y=0 (top=shoulder) matches v=0
      tex.anisotropy = 4;
      tex.needsUpdate = true;

      const positions: number[] = [];
      const normals: number[] = [];
      const uvs: number[] = [];

      const vA = new THREE.Vector3();
      const vB = new THREE.Vector3();
      const vC = new THREE.Vector3();
      const nA = new THREE.Vector3();
      const nB = new THREE.Vector3();
      const nC = new THREE.Vector3();
      const segVec = new THREE.Vector3();
      const ptMinusA = new THREE.Vector3();
      const closestFold = new THREE.Vector3();
      const segDir = new THREE.Vector3();
      const outwardDir = new THREE.Vector3();
      const centerAtT = new THREE.Vector3();
      const radial = new THREE.Vector3();

      const calcCylUV = (pt: THREE.Vector3): [number, number] | null => {
        // Strictly restrict to this sleeve's X side past the shoulder seam (~24 cm)
        const startX = foldPts[0].x;
        if (isRight && pt.x > startX + 0.03) return null;
        if (!isRight && pt.x < startX - 0.03) return null;

        // Find closest point along the measured 3D fold-line polyline
        let bestDistSq = Infinity;
        let bestArcLen = 0;
        let bestSegIdx = 0;
        for (let i = 0; i < foldPts.length - 1; i++) {
          const a = foldPts[i];
          const b = foldPts[i + 1];
          segVec.subVectors(b, a);
          const lenSq = segVec.lengthSq() || 1e-8;
          ptMinusA.subVectors(pt, a);
          const s = Math.max(0, Math.min(1, ptMinusA.dot(segVec) / lenSq));
          const cx = a.x + segVec.x * s;
          const cy = a.y + segVec.y * s;
          const cz = a.z + segVec.z * s;
          const dSq = (pt.x - cx) ** 2 + (pt.y - cy) ** 2 + (pt.z - cz) ** 2;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            closestFold.set(cx, cy, cz);
            bestArcLen = cumLen[i] + s * (cumLen[i + 1] - cumLen[i]);
            bestSegIdx = i;
          }
        }

        // Exclude vertices far away from the sleeve tube (e.g. torso/hood)
        if (bestDistSq > (sleeveRadius * 3.4) ** 2) return null;

        const tAlong = bestArcLen / totalFoldLen;
        segDir.subVectors(foldPts[bestSegIdx + 1], foldPts[bestSegIdx]).normalize();
        outwardDir.crossVectors(planeNormal, segDir).normalize();
        if (outwardDir.y < 0) outwardDir.negate();

        centerAtT.copy(closestFold).addScaledVector(outwardDir, -sleeveRadius);
        radial.subVectors(pt, centerAtT);
        const rOut = radial.dot(outwardDir);
        const rFront = radial.dot(planeNormal);
        const phi = Math.atan2(rFront, rOut); // 0 = exact fold line, +PI/2 = Front, -PI/2 = Back
        const u = 0.5 - phi / (2 * Math.PI);
        return [u, Math.max(0, Math.min(1, tAlong))];
      };

      const normMat = new THREE.Matrix3();
      for (const m of meshes) {
        const posAttr = m.geometry.attributes.position;
        const normAttr = m.geometry.attributes.normal;
        const idxAttr = m.geometry.index;
        if (!posAttr) continue;
        normMat.getNormalMatrix(m.matrixWorld);

        const triCount = idxAttr ? idxAttr.count / 3 : posAttr.count / 3;
        for (let t = 0; t < triCount; t++) {
          const i0 = idxAttr ? idxAttr.getX(t * 3) : t * 3;
          const i1 = idxAttr ? idxAttr.getX(t * 3 + 1) : t * 3 + 1;
          const i2 = idxAttr ? idxAttr.getX(t * 3 + 2) : t * 3 + 2;

          vA.fromBufferAttribute(posAttr, i0).applyMatrix4(m.matrixWorld);
          vB.fromBufferAttribute(posAttr, i1).applyMatrix4(m.matrixWorld);
          vC.fromBufferAttribute(posAttr, i2).applyMatrix4(m.matrixWorld);

          const uv0 = calcCylUV(vA);
          const uv1 = calcCylUV(vB);
          const uv2 = calcCylUV(vC);
          if (!uv0 || !uv1 || !uv2) continue;

          // Unwrap triangles crossing the underarm seam (u = 0 / 1)
          let u0 = uv0[0],
            u1 = uv1[0],
            u2 = uv2[0];
          const maxU = Math.max(u0, u1, u2);
          const minU = Math.min(u0, u1, u2);
          if (maxU - minU > 0.5) {
            if (u0 < 0.5) u0 += 1;
            if (u1 < 0.5) u1 += 1;
            if (u2 < 0.5) u2 += 1;
          }

          positions.push(vA.x, vA.y, vA.z, vB.x, vB.y, vB.z, vC.x, vC.y, vC.z);
          if (normAttr) {
            nA.fromBufferAttribute(normAttr, i0).applyMatrix3(normMat).normalize();
            nB.fromBufferAttribute(normAttr, i1).applyMatrix3(normMat).normalize();
            nC.fromBufferAttribute(normAttr, i2).applyMatrix3(normMat).normalize();
            normals.push(nA.x, nA.y, nA.z, nB.x, nB.y, nB.z, nC.x, nC.y, nC.z);
          }
          uvs.push(u0, uv0[1], u1, uv1[1], u2, uv2[1]);
        }
      }

      if (positions.length === 0) {
        tex.dispose();
        return;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      if (normals.length === positions.length) {
        geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
      } else {
        geo.computeVertexNormals();
      }
      // Offset sleeve wrap vertices outward by 0.0025 along normals to eliminate z-fighting
      const spAttr = geo.attributes.position;
      const snAttr = geo.attributes.normal;
      if (snAttr) {
        const pTmp = new THREE.Vector3();
        const nTmp = new THREE.Vector3();
        for (let i = 0; i < spAttr.count; i++) {
          pTmp.fromBufferAttribute(spAttr, i);
          nTmp.fromBufferAttribute(snAttr, i).normalize();
          pTmp.addScaledVector(nTmp, 0.0025);
          spAttr.setXYZ(i, pTmp.x, pTmp.y, pTmp.z);
        }
        spAttr.needsUpdate = true;
      }
      geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));

      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        transparent: true,
        depthTest: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -8,
        polygonOffsetUnits: -4,
        roughness: 0.88,
        metalness: 0.0,
      });

      decalsGroup.add(new THREE.Mesh(geo, mat));
    };

    const sleeveStart = DEBUG_PERF ? performance.now() : 0;
    await buildSleeveWrapMesh("right");
    await buildSleeveWrapMesh("left");
    if (DEBUG_PERF) perfSleeveMs += performance.now() - sleeveStart;
    if (DEBUG_PERF) {
      console.log(
        `[perf] rebuildDecals total=${(performance.now() - perfTotalStart).toFixed(1)}ms texture/canvas=${perfTextureMs.toFixed(1)}ms DecalGeometry=${perfDecalMs.toFixed(1)}ms sleeveWrap=${perfSleeveMs.toFixed(1)}ms`
      );
    }
  }, [panels, sizeKey, loading]);

  useEffect(() => {
    rebuildDecals();
  }, [rebuildDecals]);

  const setPreset = (preset: CameraPreset) => {
    setActivePreset(preset);
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    ctrl.target.set(0, -0.05, 0);
    if (preset === "studio") cam.position.set(0.65, 0.15, 2.55);
    if (preset === "front") cam.position.set(0, -0.05, 2.65);
    if (preset === "back") cam.position.set(0, -0.05, -2.65);
    if (preset === "left") cam.position.set(2.35, 0.15, 1.15);
    if (preset === "right") cam.position.set(-2.35, 0.15, 1.15);
    ctrl.update();
  };

  const totalArtworks = PANEL_ORDER.reduce(
    (sum, k) => sum + panels[k].layers.filter((l) => l.visible).length,
    0
  );

  const chart = SIZE_CHART[sizeKey];

  return (
    <div className="flex flex-col flex-1 min-h-0">
      {/* 3D Viewport Controls Bar */}
      <div className="toolbar-row shrink-0 bg-silk-surface border border-silk-border px-2 py-1.5">
        <div className="flex flex-nowrap items-center gap-1.5 min-w-0 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {(
            [
              ["studio", "3/4 Studio"],
              ["front", "Front"],
              ["back", "Back"],
              ["right", "R. Sleeve"],
              ["left", "L. Sleeve"],
            ] as Array<[CameraPreset, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setPreset(id)}
              className={`shrink-0 whitespace-nowrap px-2.5 py-1 text-[11px] uppercase tracking-wider font-medium border rounded-sm active:scale-[0.98] transition-all ${
                activePreset === id
                  ? "bg-silk-black text-white border-silk-black border-b-2 border-b-[#22C55E]"
                  : "bg-silk-bg text-silk-charcoal border-silk-border hover:border-silk-black"
              }`}
            >
              {t(label)}
            </button>
          ))}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setAutoRotate((v) => !v)}
            className={`inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap px-2.5 py-1 text-[11px] uppercase tracking-wider border transition ${
              autoRotate
                ? "bg-silk-black text-white border-silk-black"
                : "bg-silk-bg text-silk-charcoal border-silk-border hover:border-silk-black"
            }`}
          >
            <IconRotateClockwise2 size={13} stroke={1.6} />
            <span>{t("Spin")}</span>
          </button>
        </div>
      </div>

      {/* 3D Canvas Stage */}
      <div className="relative w-full flex-1 min-h-[300px] border border-silk-border bg-[#F4F2ED] overflow-hidden">
        <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

        {loading && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-silk-bg/85 backdrop-blur-sm z-10 gap-2">
            <RefreshCw size={22} className="animate-spin text-silk-black" />
            <p className="text-xs uppercase tracking-[0.2em] text-silk-charcoal font-medium">
              {t("Loading 3D Hoodie Model...")}
            </p>
          </div>
        )}

        {error && (
          <div className="absolute inset-0 flex items-center justify-center bg-silk-bg/95 z-10 p-6 text-center">
            <p className="text-sm text-red-700 font-medium">{error}</p>
          </div>
        )}

        {/* HUD Badges */}
        <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap gap-2">
          <span className="bg-white/90 backdrop-blur-sm border border-silk-border px-2.5 py-1 text-[10px] uppercase tracking-[0.16em] text-silk-black font-semibold">
            <bdi>3D</bdi> · {t("Size")} {sizeKey} ({chart.chest} × {chart.length} {t("cm")})
          </span>
        </div>

        <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex justify-between items-center text-[11px] text-silk-grey">
          <span className="bg-white/85 backdrop-blur-sm border border-silk-border px-2.5 py-1">
            {t("Drag to orbit 360° · Scroll to zoom · Right-drag to pan")}
          </span>
        </div>
      </div>
    </div>
  );
}

function clamp01(v: number): number {
  return Math.max(0.02, Math.min(0.98, v));
}
