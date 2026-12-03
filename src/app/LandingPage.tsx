import React, { useState, useEffect, useLayoutEffect, useRef, lazy, Suspense } from "react";
import { AnimatePresence, motion, useScroll, useTransform } from "motion/react";
import {
  ArrowRight,
  BookOpen,
  Calendar,
  Check,
  ChevronDown,
  Clock,
  Cpu,
  FileText,
  FolderOpen,
  Menu,
  Mic,
  Moon,
  Palette,
  Shield,
  ShieldCheck,
  Sun,
  Target,
  Timer,
  Wallet,
  X,
} from "lucide-react";
const ThemeSelector = lazy(() => import("./components/ThemeSelector"));
import { useTheme } from "../lib/ThemeContext";
import { useThemeTransition } from "../lib/useThemeTransition";

/* ─── HOOKS ─── */

const usePrefersReducedMotion = () => {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    setPrefersReducedMotion(mediaQuery.matches);
    const handler = () => setPrefersReducedMotion(mediaQuery.matches);
    mediaQuery.addEventListener("change", handler);
    return () => mediaQuery.removeEventListener("change", handler);
  }, []);
  return prefersReducedMotion;
};

const useSupportsScrollTimeline = () => {
  const [supported, setSupported] = useState(() => {
    if (typeof CSS === "undefined" || typeof CSS.supports !== "function") return false;
    return CSS.supports("(animation-timeline: view()) and (animation-range: entry)");
  });
  useEffect(() => {
    if (typeof CSS !== "undefined" && typeof CSS.supports === "function") {
      setSupported(CSS.supports("(animation-timeline: view()) and (animation-range: entry)"));
    }
  }, []);
  return supported;
};

const useSupportsSvgBackdropFilter = () => {
  const [supported, setSupported] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined" || typeof navigator === "undefined") return;
    const isChromium = /Chrome\/|Edg\//.test(navigator.userAgent);
    const hasBackdrop =
      typeof CSS !== "undefined" &&
      typeof CSS.supports === "function" &&
      CSS.supports("backdrop-filter", "blur(10px)");
    const reducedTransparency = window.matchMedia("(prefers-reduced-transparency: reduce)").matches;
    setSupported(Boolean(isChromium && hasBackdrop && !reducedTransparency));
  }, []);
  return supported;
};

/* ─── LIQUID GLASS OPTICAL ENGINE (SVG Displacement Refraction + Specular Catchlights) ─── */

function buildCapsuleDisplacementMap(width: number, height: number): string {
  if (typeof document === "undefined") return "";
  // Compute displacement field at 0.5x grid: <feImage preserveAspectRatio="none"> + blur(2.5px)
  // interpolates smoothly while cutting pixel work & PNG payload by ~4x.
  const w = Math.max(180, Math.round(width * 0.5));
  const h = Math.max(24, Math.round(height * 0.5));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  const img = ctx.createImageData(w, h);
  const data = img.data;
  const halfW = w * 0.5;
  const halfH = h * 0.5;
  const r = halfH; // Full capsule pill radius
  const bx = Math.max(0, halfW - r);
  const bezel = r * 0.94;
  const invBezel = 1 / bezel;
  const spineScale = 0.25 / r;

  for (let y = 0; y < h; y++) {
    const py = y + 0.5 - halfH;
    const ay = Math.abs(py);
    const spineTerm = py * spineScale;
    const nySign = py >= 0 ? 1 : -1;
    const rowOffset = y * w * 4;

    for (let x = 0; x < w; x++) {
      const px = x + 0.5 - halfW;
      const dx = Math.abs(px) - bx;

      let vx = 0;
      let vy = -spineTerm;

      if (dx > 0) {
        const outDist = Math.hypot(dx, ay);
        const depthInside = r - outDist;
        if (depthInside < bezel) {
          const edgeU = depthInside <= 0 ? 1 : 1 - depthInside * invBezel;
          const bevelCurve = edgeU === 1 ? 1 : Math.pow(edgeU, 1.25);
          const invLen = outDist > 0 ? 1 / outDist : 1;
          const nx = (px >= 0 ? 1 : -1) * dx * invLen;
          const ny = nySign * ay * invLen;
          vx = -nx * bevelCurve;
          vy = -ny * bevelCurve - spineTerm;
        }
      } else {
        const depthInside = r - ay;
        if (depthInside < bezel) {
          const edgeU = depthInside <= 0 ? 1 : 1 - depthInside * invBezel;
          const bevelCurve = edgeU === 1 ? 1 : Math.pow(edgeU, 1.25);
          vy = -nySign * bevelCurve - spineTerm;
        }
      }

      if (vx > 1) vx = 1;
      else if (vx < -1) vx = -1;
      if (vy > 1) vy = 1;
      else if (vy < -1) vy = -1;

      const idx = rowOffset + x * 4;
      data[idx] = (128 + vx * 127 + 0.5) | 0;
      data[idx + 1] = (128 + vy * 127 + 0.5) | 0;
      data[idx + 2] = 128;
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL("image/png");
}

function LiquidGlassSvgFilters({
  barSize,
  onReady,
}: {
  barSize: { w: number; h: number };
  onReady?: () => void;
}) {
  const [dispMapUrl, setDispMapUrl] = useState("");
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;

  useEffect(() => {
    let cancelled = false;
    const url = buildCapsuleDisplacementMap(barSize.w, barSize.h);
    if (!url) return;

    const markReady = () => {
      if (cancelled) return;
      setDispMapUrl(url);
      requestAnimationFrame(() => {
        if (!cancelled) onReadyRef.current?.();
      });
    };

    const img = new Image();
    img.src = url;
    if (typeof img.decode === "function") {
      img.decode().then(markReady).catch(markReady);
    } else {
      img.onload = markReady;
    }

    return () => {
      cancelled = true;
    };
  }, [barSize.w, barSize.h]);

  if (!dispMapUrl) return null;

  return (
    <svg
      aria-hidden="true"
      width="0"
      height="0"
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        width: 0,
        height: 0,
        pointerEvents: "none",
        overflow: "hidden",
      }}
    >
      <defs>
        <filter
          id="liquid-glass-bezel"
          colorInterpolationFilters="sRGB"
          filterUnits="objectBoundingBox"
          x="0%"
          y="0%"
          width="100%"
          height="100%"
        >
          <feImage
            href={dispMapUrl}
            x="0"
            y="0"
            width="100%"
            height="100%"
            preserveAspectRatio="none"
            result="dispMap"
          />

          {/* Subtle chromatic prism dispersion across curved glass bezel */}
          <feDisplacementMap
            in="SourceGraphic"
            in2="dispMap"
            scale="34"
            xChannelSelector="R"
            yChannelSelector="G"
            result="dispR"
          />
          <feColorMatrix
            in="dispR"
            type="matrix"
            values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0"
            result="chanR"
          />

          <feDisplacementMap
            in="SourceGraphic"
            in2="dispMap"
            scale="41"
            xChannelSelector="R"
            yChannelSelector="G"
            result="dispG"
          />
          <feColorMatrix
            in="dispG"
            type="matrix"
            values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0"
            result="chanG"
          />

          <feDisplacementMap
            in="SourceGraphic"
            in2="dispMap"
            scale="48"
            xChannelSelector="R"
            yChannelSelector="G"
            result="dispB"
          />
          <feColorMatrix
            in="dispB"
            type="matrix"
            values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0"
            result="chanB"
          />

          <feBlend in="chanR" in2="chanG" mode="screen" result="chanRG" />
          <feBlend in="chanRG" in2="chanB" mode="screen" />
        </filter>
      </defs>
    </svg>
  );
}

function LiquidGlassSurface({
  children,
  className = "",
  prefersReducedMotion = false,
  isLight = false,
}: {
  children: React.ReactNode;
  className?: string;
  prefersReducedMotion?: boolean;
  isLight?: boolean;
}) {
  const surfaceRef = useRef<HTMLDivElement>(null);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (prefersReducedMotion || !surfaceRef.current) return;
    const rect = surfaceRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    surfaceRef.current.style.setProperty("--lg-x", `${x}px`);
    surfaceRef.current.style.setProperty("--lg-y", `${y}px`);
    surfaceRef.current.style.setProperty("--lg-sheen", "1");
  };

  const handlePointerLeave = () => {
    if (!surfaceRef.current) return;
    surfaceRef.current.style.setProperty("--lg-sheen", "0.55");
  };

  return (
    <div
      ref={surfaceRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`${isLight ? "liquid-glass-surface-light" : "liquid-glass-surface"} ${className}`.trim()}
    >
      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
}

/* ─── CLIP-PATH REVEAL SYSTEM ─── */

type ClipRevealVariant = "up" | "right" | "center" | "diagonal";

const CLIP_CLASS_MAP: Record<ClipRevealVariant, string> = {
  up: "clip-scroll-up",
  right: "clip-scroll-right",
  center: "clip-scroll-center",
  diagonal: "clip-scroll-diagonal",
};

const getClipFallbackVariants = (variant: ClipRevealVariant, delay = 0) => {
  const transition = {
    duration: 0.55,
    delay,
    ease: [0.22, 1, 0.36, 1] as const,
  };

  switch (variant) {
    case "right":
      return {
        hidden: { clipPath: "inset(-8px 100% -8px -8px round 16px)", opacity: 0.08, x: -12 },
        visible: { clipPath: "inset(-8px -8px -8px -8px round 16px)", opacity: 1, x: 0, transition },
      };
    case "center":
      return {
        hidden: { clipPath: "inset(8% 48% 8% 48% round 16px)", opacity: 0.08, scale: 0.98 },
        visible: { clipPath: "inset(-8px -8px -8px -8px round 16px)", opacity: 1, scale: 1, transition },
      };
    case "diagonal":
      return {
        hidden: { clipPath: "polygon(0% 100%, 0% 100%, 100% 100%, 0% 100%)", opacity: 0.08, y: 12 },
        visible: { clipPath: "polygon(-2% -2%, 102% -2%, 102% 102%, -2% 102%)", opacity: 1, y: 0, transition },
      };
    case "up":
    default:
      return {
        hidden: { clipPath: "inset(100% -8px -8px -8px round 16px)", opacity: 0.08, y: 12 },
        visible: { clipPath: "inset(-8px -8px -8px -8px round 16px)", opacity: 1, y: 0, transition },
      };
  }
};

function RevealBlock({
  children,
  className = "",
  delay = 0,
  variant = "up",
  style,
}: {
  children?: React.ReactNode;
  className?: string;
  delay?: number;
  variant?: ClipRevealVariant;
  style?: React.CSSProperties;
}) {
  const prefersReducedMotion = usePrefersReducedMotion();
  const supportsScrollTimeline = useSupportsScrollTimeline();

  if (prefersReducedMotion) {
    return (
      <div className={className} style={style}>
        {children}
      </div>
    );
  }

  if (supportsScrollTimeline) {
    const startPct = Math.min(20, Math.round(delay * 30));
    const endPct = Math.min(72, 52 + Math.round(delay * 28));
    const scrollStyle: React.CSSProperties = {
      ...(style || {}),
      ["--clip-range" as string]: `entry ${startPct}% entry ${endPct}%`,
    };
    return (
      <div className={`${CLIP_CLASS_MAP[variant]} ${className}`.trim()} style={scrollStyle}>
        {children}
      </div>
    );
  }

  const fallbackVariants = getClipFallbackVariants(variant, delay);
  return (
    <motion.div
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.18 }}
      variants={fallbackVariants as any}
      className={className}
      style={style}
    >
      {children}
    </motion.div>
  );
}

/* ─── INTERACTIVE ECLIPSE PARTICLE RING (TypedArray SOA + Batched Draw Calls) ─── */

const TWO_PI = Math.PI * 2;
const LUT_SIZE = 1024;
const LUT_MASK = LUT_SIZE - 1;
const LUT_RAD_SCALE = LUT_SIZE / TWO_PI;
const SIN_LUT = new Float32Array(LUT_SIZE);
const COS_LUT = new Float32Array(LUT_SIZE);
for (let i = 0; i < LUT_SIZE; i++) {
  const a = (i / LUT_SIZE) * TWO_PI;
  SIN_LUT[i] = Math.sin(a);
  COS_LUT[i] = Math.cos(a);
}

const ALPHA_TIERS = [0.42, 0.62, 0.82, 1.0] as const;
const NUM_BUCKETS = 24; // 6 colors * 4 alpha tiers
const DARK_RING_COLORS = ["#ffffff", "#dbeafe", "#93c5fd", "#60a5fa", "#3b82f6", "#2563eb"];
const LIGHT_RING_COLORS = ["#1e40af", "#1d4ed8", "#2563eb", "#3b82f6", "#60a5fa", "#0f172a"];

function EclipseParticleRing({
  isLight,
  prefersReducedMotion,
}: {
  isLight: boolean;
  prefersReducedMotion: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isLightRef = useRef(isLight);
  isLightRef.current = isLight;
  const redrawSyncRef = useRef<(() => void) | null>(null);
  const pulseRef = useRef<{ active: boolean; progress: number }>({ active: false, progress: 0 });
  const prevLightRef = useRef(isLight);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId = 0;
    let isVisible = true;
    let isPageVisible = !document.hidden;
    let width = 0;
    let height = 0;
    let count = 0;

    // Struct-of-Arrays (contiguous TypedArrays for cache-friendly zero-GC particle stepping)
    let px = new Float32Array(0);
    let py = new Float32Array(0);
    let pvx = new Float32Array(0);
    let pvy = new Float32Array(0);
    let pHomeX = new Float32Array(0);
    let pHomeY = new Float32Array(0);
    let pSize = new Float32Array(0);
    let pAlphaTier = new Uint8Array(0);
    let pColorIdx = new Uint8Array(0);
    let pPhaseX = new Float32Array(0);
    let pResp = new Float32Array(0);
    let pDriftX = new Float32Array(0);
    let pDriftY = new Float32Array(0);
    let pSpring = new Float32Array(0);

    // Pre-allocated bucket lists (batches 5,500 particles into <=24 canvas fills per frame)
    let buckets: Uint16Array[] = Array.from({ length: NUM_BUCKETS }, () => new Uint16Array(0));
    const bucketLens = new Uint16Array(NUM_BUCKETS);

    const pointer = { x: -9999, y: -9999, vx: 0, vy: 0, active: false };

    const buildParticles = () => {
      const rect = canvas.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      if (!width || !height) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Match the SVG eclipse geometry (viewBox 1200x780, cx=600, cy=18, r=490)
      const svgW = Math.min(1320, Math.max(width * (width < 640 ? 1.55 : width < 1024 ? 1.12 : 1), 320));
      const scale = svgW / 1200;
      const cx = width * 0.5;
      const cy = 18 * scale;
      const baseR = 490 * scale;
      const sizeScale = Math.max(0.8, Math.min(1.1, scale));

      count = width < 640 ? 2800 : 5500;
      px = new Float32Array(count);
      py = new Float32Array(count);
      pvx = new Float32Array(count);
      pvy = new Float32Array(count);
      pHomeX = new Float32Array(count);
      pHomeY = new Float32Array(count);
      pSize = new Float32Array(count);
      pAlphaTier = new Uint8Array(count);
      pColorIdx = new Uint8Array(count);
      pPhaseX = new Float32Array(count);
      pResp = new Float32Array(count);
      pDriftX = new Float32Array(count);
      pDriftY = new Float32Array(count);
      pSpring = new Float32Array(count);

      buckets = Array.from({ length: NUM_BUCKETS }, () => new Uint16Array(count));

      for (let i = 0; i < count; i++) {
        const theta = -0.06 + Math.random() * (Math.PI + 0.12);
        const radialOffset = (Math.random() + Math.random() + Math.random() - 1.5) * 16 * scale;
        const r = baseR + radialOffset;
        const hx = cx + Math.cos(theta) * r;
        const hy = cy + Math.sin(theta) * r;

        const angleOffset = (Math.random() - 0.5) * 0.9;
        const resp = 0.45 + Math.random();
        const alpha = 0.35 + Math.random() * 0.65;

        px[i] = hx;
        py[i] = hy;
        pHomeX[i] = hx;
        pHomeY[i] = hy;
        pSize[i] = (0.45 + Math.random() * 0.7) * sizeScale;
        pAlphaTier[i] = Math.min(3, ((alpha - 0.35) * 5.2) | 0);
        pColorIdx[i] = (Math.random() * 6) | 0;
        pPhaseX[i] = Math.random() * TWO_PI;
        pResp[i] = resp;
        pDriftX[i] = Math.cos(angleOffset);
        pDriftY[i] = Math.sin(angleOffset);
        pSpring[i] = 0.018 + resp * 0.008;
      }
    };

    buildParticles();

    const flushBuckets = () => {
      const palette = isLightRef.current ? LIGHT_RING_COLORS : DARK_RING_COLORS;
      for (let c = 0; c < 6; c++) {
        ctx.fillStyle = palette[c];
        const baseBucket = c * 4;
        for (let t = 0; t < 4; t++) {
          const b = baseBucket + t;
          const len = bucketLens[b];
          if (len === 0) continue;
          const list = buckets[b];
          ctx.globalAlpha = ALPHA_TIERS[t];
          ctx.beginPath();
          for (let j = 0; j < len; j++) {
            const idx = list[j];
            const x = px[idx];
            const y = py[idx];
            const r = pSize[idx];
            ctx.moveTo(x + r, y);
            ctx.arc(x, y, r, 0, TWO_PI);
          }
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    };

    const drawCurrentFrame = () => {
      if (!width || !height || count === 0) return;
      ctx.clearRect(0, 0, width, height);
      bucketLens.fill(0);
      for (let i = 0; i < count; i++) {
        const disp = Math.abs(px[i] - pHomeX[i]) + Math.abs(py[i] - pHomeY[i]);
        const tierBoost = disp > 22 ? 2 : disp > 10 ? 1 : 0;
        const tier = Math.min(3, pAlphaTier[i] + tierBoost);
        const b = pColorIdx[i] * 4 + tier;
        buckets[b][bucketLens[b]++] = i;
      }
      flushBuckets();
    };

    redrawSyncRef.current = drawCurrentFrame;

    if (prefersReducedMotion) {
      drawCurrentFrame();
      const ro = new ResizeObserver(() => {
        buildParticles();
        drawCurrentFrame();
      });
      ro.observe(canvas);
      return () => {
        redrawSyncRef.current = null;
        ro.disconnect();
      };
    }

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const nx = e.clientX - rect.left;
      const ny = e.clientY - rect.top;
      if (pointer.active) {
        pointer.vx = Math.max(-18, Math.min(18, nx - pointer.x));
        pointer.vy = Math.max(-18, Math.min(18, ny - pointer.y));
      } else {
        pointer.vx = 0;
        pointer.vy = 0;
      }
      pointer.x = nx;
      pointer.y = ny;
      pointer.active =
        nx >= -120 &&
        nx <= rect.width + 120 &&
        ny >= -120 &&
        ny <= rect.height + 120;
    };

    const onPointerLeave = () => {
      pointer.active = false;
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerleave", onPointerLeave);

    const ro = new ResizeObserver(buildParticles);
    ro.observe(canvas);

    const io = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0 }
    );
    io.observe(canvas);

    const onVisibilityChange = () => {
      isPageVisible = !document.hidden;
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    const radius = 130;
    const invRadius = 1 / radius;
    const radiusSq = radius * radius;
    let time = 0;

    const tick = () => {
      animId = requestAnimationFrame(tick);
      if (!isVisible || !isPageVisible || !width || !height || count === 0) return;

      time += 0.006;
      const time09 = time * 0.9;
      pointer.vx *= 0.88;
      pointer.vy *= 0.88;

      const pulseActive = pulseRef.current.active;
      if (pulseActive) {
        pulseRef.current.progress += 0.025;
        if (pulseRef.current.progress >= 1) {
          pulseRef.current.active = false;
          pulseRef.current.progress = 0;
        }
      }
      const pulseWaveX = pulseActive ? width * (1 - pulseRef.current.progress) : -9999;
      const ptrActive = pointer.active;
      const ptrX = pointer.x;
      const ptrY = pointer.y;
      const ptrVx = pointer.vx * 0.055;
      const ptrVy = pointer.vy * 0.055;

      ctx.clearRect(0, 0, width, height);
      bucketLens.fill(0);

      for (let i = 0; i < count; i++) {
        const phase = pPhaseX[i];
        const hx = pHomeX[i];
        const hy = pHomeY[i];
        const lutX = ((time + phase) * LUT_RAD_SCALE) & LUT_MASK;
        const lutY = ((time09 + phase) * LUT_RAD_SCALE) & LUT_MASK;
        const targetX = hx + COS_LUT[lutX] * 1.4;
        const targetY = hy + SIN_LUT[lutY] * 1.4;

        let x = px[i];
        let y = py[i];
        let vx = pvx[i];
        let vy = pvy[i];
        const resp = pResp[i];
        const dx0 = pDriftX[i];
        const dy0 = pDriftY[i];

        if (pulseActive) {
          const distWave = Math.abs(x - pulseWaveX);
          if (distWave < 90) {
            const impulse = (1 - distWave / 90) * 0.28 * resp;
            vx += dx0 * impulse;
            vy += (dy0 - 0.35) * impulse;
          }
        }

        if (ptrActive) {
          const dx = ptrX - x;
          const dy = ptrY - y;
          const distSq = dx * dx + dy * dy;
          if (distSq < radiusSq && distSq > 1) {
            const dist = Math.sqrt(distSq);
            const falloff = 1 - dist * invRadius;
            const pull = falloff * falloff * 0.36 * resp;
            const invDist = 1 / dist;
            const nx = dx * invDist;
            const ny = dy * invDist;
            const ptrScale = falloff * resp;
            vx += (nx * dx0 - ny * dy0 * 0.35) * pull + ptrVx * ptrScale;
            vy += (ny * dx0 + nx * dy0 * 0.35) * pull + ptrVy * ptrScale;
          }
        }

        const spring = pSpring[i];
        vx = (vx + (targetX - x) * spring) * 0.92;
        vy = (vy + (targetY - y) * spring) * 0.92;
        x += vx;
        y += vy;

        px[i] = x;
        py[i] = y;
        pvx[i] = vx;
        pvy[i] = vy;

        const disp = Math.abs(x - hx) + Math.abs(y - hy);
        const tierBoost = disp > 22 ? 2 : disp > 10 ? 1 : 0;
        const tier = Math.min(3, pAlphaTier[i] + tierBoost);
        const b = pColorIdx[i] * 4 + tier;
        buckets[b][bucketLens[b]++] = i;
      }

      flushBuckets();
    };

    animId = requestAnimationFrame(tick);

    return () => {
      redrawSyncRef.current = null;
      cancelAnimationFrame(animId);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerleave", onPointerLeave);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      ro.disconnect();
      io.disconnect();
    };
  }, [prefersReducedMotion]);

  // Synchronously paint the new palette during flushSync so View Transition snapshots match
  useLayoutEffect(() => {
    isLightRef.current = isLight;
    if (prevLightRef.current !== isLight) {
      prevLightRef.current = isLight;
      if (!prefersReducedMotion) {
        pulseRef.current = { active: true, progress: 0 };
      }
      redrawSyncRef.current?.();
    }
  }, [isLight, prefersReducedMotion]);

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 w-full h-full pointer-events-none"
      aria-hidden="true"
    />
  );
}

function ThemeToggleIcon({
  isLight,
  size = 15,
  strokeWidth = 1.75,
  reducedMotion = false,
}: {
  isLight: boolean;
  size?: number;
  strokeWidth?: number;
  reducedMotion?: boolean;
}) {
  if (reducedMotion) {
    return isLight ? <Moon size={size} strokeWidth={strokeWidth} /> : <Sun size={size} strokeWidth={strokeWidth} />;
  }

  return (
    <span className="relative flex items-center justify-center" style={{ width: size, height: size }}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={isLight ? "moon" : "sun"}
          initial={{ opacity: 0.65, rotate: isLight ? -90 : 90, scale: 0.65 }}
          animate={{ opacity: 1, rotate: 0, scale: 1 }}
          exit={{ opacity: 0, rotate: isLight ? 90 : -90, scale: 0.55 }}
          transition={{ type: "spring", stiffness: 320, damping: 20 }}
          className="absolute inset-0 flex items-center justify-center"
        >
          {isLight ? (
            <Moon size={size} strokeWidth={strokeWidth} />
          ) : (
            <Sun size={size} strokeWidth={strokeWidth} />
          )}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

/* ─── GEOMETRIC WORDMARK (Inspired by Modular Optical Typography) ─── */

function GeometricWordmark({
  compact = false,
  className = "",
}: {
  compact?: boolean;
  className?: string;
}) {
  // Modular wide geometric stencil letterforms in crisp #eef0f5
  return (
    <svg
      viewBox="0 0 840 84"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role={compact ? undefined : "img"}
      aria-label={compact ? undefined : "Dream It"}
      aria-hidden={compact ? "true" : undefined}
    >
      {/* D (architectural curved shell + detached left stem) */}
      <path
        d="M8 8H74C92.778 8 108 23.222 108 42C108 60.778 92.778 76 74 76H34V60H74C83.941 60 92 51.941 92 42C92 32.059 83.941 24 74 24H8V8ZM8 32H24V76H8V32Z"
        fill="currentColor"
      />
      {/* R */}
      <path
        d="M136 8H202C214.15 8 224 17.85 224 30C224 42.15 214.15 52 202 52H160V36H200C203.314 36 206 33.314 206 30C206 26.686 203.314 24 200 24H136V8ZM136 32H152V76H136V32ZM182 52H204L232 76H208L182 52Z"
        fill="currentColor"
      />
      {/* E (stencil split crossbar) */}
      <path
        d="M260 8H346V24H260V8ZM260 32H276V76H260V32ZM284 36H334V50H284V36ZM284 60H346V76H284V60Z"
        fill="currentColor"
      />
      {/* A */}
      <path
        d="M416 8H434L476 76H457L425 22L393 76H374L416 8ZM402 52H448V64H402V52Z"
        fill="currentColor"
      />
      {/* M */}
      <path
        d="M504 8H524L560 54L596 8H616V76H598V34L568 74H552L522 34V76H504V8Z"
        fill="currentColor"
      />
      {/* Precision Spacer Mark */}
      <rect x="646" y="34" width="14" height="14" rx="3" fill="currentColor" opacity="0.45" />
      {/* I */}
      <path d="M684 8H702V76H684V8Z" fill="currentColor" />
      {/* T */}
      <path d="M732 8H828V24H732V8ZM771 32H789V76H771V32Z" fill="currentColor" />
    </svg>
  );
}

/* ─── FAQ ITEM ─── */

function FaqItem({
  question,
  answer,
  prefersReducedMotion,
  isLight = false,
}: {
  question: string;
  answer: string;
  prefersReducedMotion: boolean;
  isLight?: boolean;
}) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className={`border-b ${isLight ? "border-slate-900/10" : "border-white/8"}`}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
        className={`flex w-full items-center justify-between py-5 text-left rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3b82f6] focus-visible:ring-offset-2 transition-colors cursor-pointer ${isLight
          ? "text-[#090d16] hover:text-[#2563eb] focus-visible:ring-offset-white"
          : "text-[#eef0f5] hover:text-white focus-visible:ring-offset-[#050507]"
          }`}
      >
        <span className="text-[15px] font-medium pr-6">{question}</span>
        <ChevronDown
          size={16}
          strokeWidth={1.5}
          className={`shrink-0 ${isLight ? "text-[#64748b]" : "text-[#7a8296]"}`}
          style={{
            transform: isOpen ? "rotate(180deg)" : "rotate(0deg)",
            transition: prefersReducedMotion ? "none" : "transform 200ms cubic-bezier(0.22, 1, 0.36, 1)",
          }}
        />
      </button>
      {isOpen && (
        <div className="pb-5 pr-8">
          <p className={`text-sm leading-relaxed ${isLight ? "text-[#475569]" : "text-[#a3a9b8]"}`}>{answer}</p>
        </div>
      )}
    </div>
  );
}

/* ─── MAIN EXPORT ─── */

export default function LandingPage({
  onGetStarted = () => { },
}: {
  onGetStarted?: () => void;
}) {
  const prefersReducedMotion = usePrefersReducedMotion();
  const supportsSvgBackdropFilter = useSupportsSvgBackdropFilter();
  const { themeConfig, setTheme } = useTheme();
  const isLight = !themeConfig.isDark;
  const triggerTransition = useThemeTransition();
  const setIsLight = (val: boolean | ((prev: boolean) => boolean)) => {
    const next = typeof val === "function" ? val(isLight) : val;
    setTheme(next ? "mono-light" : "mono-dark");
  };
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeNav, setActiveNav] = useState("Home");
  const [isThemeSelectorOpen, setIsThemeSelectorOpen] = useState(false);
  const navBarRef = useRef<HTMLDivElement>(null);
  const [barSize, setBarSize] = useState({ w: 1152, h: 52 });
  const [isFilterReady, setIsFilterReady] = useState(false);

  useEffect(() => {
    const el = navBarRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const nw = Math.round(rect.width);
        const nh = Math.round(rect.height);
        setBarSize((prev) =>
          Math.abs(prev.w - nw) >= 4 || Math.abs(prev.h - nh) >= 4 ? { w: nw, h: nh } : prev
        );
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // ─── SCROLL DRIVEN MOTION HOOKS (GPU Compositor Linked) ───
  const previewSectionRef = useRef<HTMLElement>(null);
  const autopilotSectionRef = useRef<HTMLElement>(null);
  const cadenceSectionRef = useRef<HTMLElement>(null);
  const financeSectionRef = useRef<HTMLElement>(null);

  const { scrollYProgress } = useScroll();

  // Hero Parallax on Scroll (receding optical arc, floating wordmark & bottom stack)
  const heroArcY = useTransform(scrollYProgress, [0, 0.22], [0, 72]);
  const heroArcScale = useTransform(scrollYProgress, [0, 0.22], [1, 1.06]);
  const heroArcOpacity = useTransform(scrollYProgress, [0, 0.2], [1, 0.2]);

  const heroWordmarkY = useTransform(scrollYProgress, [0, 0.16], [0, -32]);
  const heroWordmarkOpacity = useTransform(scrollYProgress, [0, 0.16], [1, 0.3]);

  const heroBottomY = useTransform(scrollYProgress, [0, 0.14], [0, -22]);
  const heroBottomOpacity = useTransform(scrollYProgress, [0, 0.13], [1, 0.15]);

  // Scrubbed 3D Preview Unfold & Drifting Cobalt Backlight
  const { scrollYProgress: previewProgress } = useScroll({
    target: previewSectionRef,
    offset: ["start end", "end start"],
  });
  const previewRotateX = useTransform(previewProgress, [0, 0.42], [10, 0]);
  const previewScale = useTransform(previewProgress, [0, 0.42], [0.94, 1]);
  const previewY = useTransform(previewProgress, [0, 0.42], [36, 0]);
  const previewGlowX = useTransform(previewProgress, [0, 1], [-90, 90]);

  // Scrubbed Multi-Plane Parallax on Autopilot Pipeline Cards
  const { scrollYProgress: autopilotProgress } = useScroll({
    target: autopilotSectionRef,
    offset: ["start end", "end start"],
  });
  const stage1Y = useTransform(autopilotProgress, [0, 1], [26, -12]);
  const stage2Y = useTransform(autopilotProgress, [0, 1], [48, -24]);
  const stage3Y = useTransform(autopilotProgress, [0, 1], [70, -12]);

  // Scrubbed Counter-Parallax on Cadence & Finance Split Sections
  const { scrollYProgress: cadenceProgress } = useScroll({
    target: cadenceSectionRef,
    offset: ["start end", "end start"],
  });
  const cadenceTextY = useTransform(cadenceProgress, [0, 1], [16, -8]);
  const cadenceCardY = useTransform(cadenceProgress, [0, 1], [42, -26]);

  const { scrollYProgress: financeProgress } = useScroll({
    target: financeSectionRef,
    offset: ["start end", "end start"],
  });
  const financeCardY = useTransform(financeProgress, [0, 1], [42, -26]);
  const financeTextY = useTransform(financeProgress, [0, 1], [16, -8]);

  useEffect(() => {
    document.body.style.overflow = mobileMenuOpen ? "hidden" : "unset";
    return () => {
      document.body.style.overflow = "unset";
    };
  }, [mobileMenuOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Scroll-spy for Liquid Glass morphing nav droplet
  useEffect(() => {
    const sectionMap: Array<{ id: string; name: string }> = [
      { id: "hero-sentinel", name: "Home" },
      { id: "autopilot", name: "Autopilot" },
      { id: "workspace", name: "Workspace" },
      { id: "cadence", name: "Cadence" },
      { id: "faq", name: "FAQ" },
    ];
    const elements = sectionMap
      .map((item) => ({ ...item, el: document.getElementById(item.id) }))
      .filter((item): item is { id: string; name: string; el: HTMLElement } => Boolean(item.el));

    if (!elements.length || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible) {
          const matched = sectionMap.find((s) => s.id === visible.target.id);
          if (matched) setActiveNav(matched.name);
        }
      },
      { rootMargin: "-25% 0px -55% 0px", threshold: [0.1, 0.4] }
    );

    elements.forEach(({ el }) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  const navLinks = [
    { name: "Home", href: "#top" },
    { name: "Autopilot", href: "#autopilot" },
    { name: "Workspace", href: "#workspace" },
    { name: "Cadence", href: "#cadence" },
    { name: "FAQ", href: "#faq" },
  ];

  const focusChartData = [
    { day: "Mon", hours: 2.1, pct: 46 },
    { day: "Tue", hours: 3.4, pct: 74 },
    { day: "Wed", hours: 2.8, pct: 61 },
    { day: "Thu", hours: 3.9, pct: 85 },
    { day: "Fri", hours: 1.9, pct: 41 },
    { day: "Sat", hours: 3.1, pct: 67 },
    { day: "Sun", hours: 4.5, pct: 98, active: true },
  ];

  const cadenceWaveformHeights = [18, 30, 52, 68, 44, 76, 84, 58, 36, 64, 72, 48, 28, 54, 62, 34, 22, 46, 30, 16];

  return (
    <div
      id="top"
      className={`min-h-screen font-[DM_Sans] antialiased transition-colors duration-300 selection:bg-[#3b82f6]/30 ${isLight
        ? "bg-[#ffffff] text-[#090d16] selection:text-[#090d16]"
        : "bg-[#000000] text-[#eef0f5] selection:text-white"
        }`}
      style={{ scrollBehavior: prefersReducedMotion ? "auto" : "smooth" }}
    >
      <LiquidGlassSvgFilters barSize={barSize} onReady={() => setIsFilterReady(true)} />

      {/* ─── FLOATING LIQUID GLASS NAVIGATION BAR (iOS 26 / Tahoe Optical Lens) ─── */}
      <header className="fixed top-3 inset-x-4 z-50 mx-auto max-w-6xl pointer-events-none">
        <div
          ref={navBarRef}
          className={`pointer-events-auto relative h-13 px-3 sm:px-5 rounded-full flex items-center justify-between gap-4 overflow-hidden ${isLight ? "liquid-glass-bar-light" : "liquid-glass-bar"
            } ${supportsSvgBackdropFilter && isFilterReady ? "liquid-glass-refract" : ""}`}
          style={
            supportsSvgBackdropFilter && isFilterReady
              ? {
                  WebkitBackdropFilter: isLight
                    ? "url(#liquid-glass-bezel) blur(2.5px) saturate(1.9) contrast(1.04)"
                    : "url(#liquid-glass-bezel) blur(2.5px) saturate(1.9) contrast(1.06) brightness(1.08)",
                  backdropFilter: isLight
                    ? "url(#liquid-glass-bezel) blur(2.5px) saturate(1.9) contrast(1.04)"
                    : "url(#liquid-glass-bezel) blur(2.5px) saturate(1.9) contrast(1.06) brightness(1.08)",
                }
              : undefined
          }
        >
          {/* Left Wordmark */}
          <a
            href="#top"
            onClick={() => setActiveNav("Home")}
            className={`relative z-10 flex items-center gap-2 pl-2 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3b82f6] ${isLight ? "text-[#090d16]" : "text-[#eef0f5]"
              }`}
            aria-label="Dream It Home"
          >
            <GeometricWordmark compact className="h-3.5 w-auto" />
          </a>

          {/* Center Navigation Links with Morphing Liquid Glass Active Droplet */}
          <nav
            aria-label="Primary navigation"
            className="relative z-10 hidden md:flex items-center gap-1"
          >
            {navLinks.map((link) => {
              const isActive = activeNav === link.name;
              return (
                <a
                  key={link.name}
                  href={link.href}
                  onClick={() => setActiveNav(link.name)}
                  className={`relative px-4 py-1.5 rounded-full text-[13px] font-medium transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3b82f6] ${isActive
                    ? isLight
                      ? "text-white"
                      : "text-[#05070c]"
                    : isLight
                      ? "text-[#475569] hover:text-[#090d16]"
                      : "text-[#c4cad8] hover:text-[#ffffff]"
                    }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId={prefersReducedMotion ? undefined : "nav-liquid-pill"}
                      transition={{ type: "spring", stiffness: 380, damping: 32 }}
                      className={`absolute inset-0 rounded-full ${isLight ? "liquid-glass-droplet-light" : "liquid-glass-droplet"
                        }`}
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative z-10">{link.name}</span>
                </a>
              );
            })}
          </nav>

          {/* Right Workspace Actions + Light/Dark Toggle */}
          <div className="relative z-10 hidden md:flex items-center gap-2.5">
            <button
              type="button"
              onClick={(e) => triggerTransition(e, () => setIsLight((prev) => !prev))}
              aria-label={isLight ? "Switch to dark theme" : "Switch to white theme"}
              title={isLight ? "Switch to dark theme" : "Switch to white theme"}
              className={`group/toggle relative size-8 rounded-full flex items-center justify-center transition-all duration-200 cursor-pointer active:scale-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3b82f6] ${isLight
                ? "text-[#475569] hover:text-[#090d16] hover:bg-slate-900/[0.06]"
                : "text-[#c4cad8] hover:text-[#ffffff] hover:bg-white/[0.08]"
                }`}
            >
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute inset-0 rounded-full opacity-0 group-hover/toggle:opacity-100 transition-opacity duration-300 ${isLight
                  ? "bg-[radial-gradient(circle,rgba(59,130,246,0.18)_0%,transparent_72%)]"
                  : "bg-[radial-gradient(circle,rgba(147,197,253,0.22)_0%,transparent_72%)]"
                  }`}
              />
              <ThemeToggleIcon isLight={isLight} size={15} strokeWidth={1.75} reducedMotion={prefersReducedMotion} />
            </button>
            <button
              type="button"
              onClick={onGetStarted}
              className={`px-3 py-1.5 text-[13px] font-medium transition-colors cursor-pointer rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3b82f6] ${isLight ? "text-[#475569] hover:text-[#090d16]" : "text-[#c4cad8] hover:text-[#ffffff]"
                }`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={onGetStarted}
              aria-label="Open workspace"
              title="Open workspace"
              className={`size-8 rounded-full flex items-center justify-center cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3b82f6] focus-visible:ring-offset-2 ${isLight
                ? "liquid-glass-pill-primary-light focus-visible:ring-offset-white"
                : "liquid-glass-pill-primary focus-visible:ring-offset-[#05060a]"
                }`}
            >
              <ArrowRight size={15} strokeWidth={1.75} />
            </button>
          </div>

          {/* Mobile Menu Button */}
          <div className="relative z-10 md:hidden flex items-center gap-1">
            <button
              type="button"
              onClick={(e) => triggerTransition(e, () => setIsLight((prev) => !prev))}
              aria-label={isLight ? "Switch to dark theme" : "Switch to white theme"}
              className={`relative p-2 rounded-full transition-transform active:scale-90 ${isLight ? "text-[#090d16] hover:bg-slate-900/5" : "text-[#eef0f5] hover:bg-white/10"
                }`}
            >
              <ThemeToggleIcon isLight={isLight} size={17} strokeWidth={1.5} reducedMotion={prefersReducedMotion} />
            </button>
            <button
              type="button"
              className={`p-2 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3b82f6] ${isLight ? "text-[#090d16] hover:bg-slate-900/5" : "text-[#eef0f5] hover:bg-white/10"
                }`}
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label="Toggle menu"
            >
              {mobileMenuOpen ? <X size={18} strokeWidth={1.5} /> : <Menu size={18} strokeWidth={1.5} />}
            </button>
          </div>
        </div>

        {/* Mobile Liquid Glass Drawer */}
        {mobileMenuOpen && (
          <div
            className={`pointer-events-auto md:hidden mt-2 rounded-2xl px-5 py-4 flex flex-col gap-2 ${isLight ? "liquid-glass-surface-light" : "liquid-glass-surface"
              }`}
          >
            {navLinks.map((link) => (
              <a
                key={link.name}
                href={link.href}
                onClick={() => {
                  setActiveNav(link.name);
                  setMobileMenuOpen(false);
                }}
                className={`py-2 text-sm font-medium ${isLight ? "text-[#475569] hover:text-[#090d16]" : "text-[#c4cad8] hover:text-[#eef0f5]"
                  }`}
              >
                {link.name}
              </a>
            ))}
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onGetStarted();
              }}
              className={`mt-2 h-11 rounded-full text-sm font-medium flex items-center justify-center gap-2 cursor-pointer ${isLight ? "liquid-glass-pill-primary-light" : "liquid-glass-pill-primary"
                }`}
            >
              <span>Open workspace</span>
              <ArrowRight size={16} strokeWidth={1.5} />
            </button>
          </div>
        )}
      </header>

      {/* ─── HERO SECTION (Optical Eclipse Arc + Liquid Glass Controls) ─── */}
      <section
        id="hero-sentinel"
        className={`relative min-h-[100dvh] flex flex-col justify-between items-center text-center overflow-hidden pt-14 pb-12 px-6 transition-colors duration-300 ${isLight ? "bg-[#ffffff]" : "bg-[#000000]"
          }`}
      >
        {/* Architectural Stepped Funnel Accents (Homage to layout wireframe geometry) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 overflow-hidden flex justify-center opacity-30 sm:opacity-40 select-none"
        >
          <svg
            viewBox="0 0 1200 700"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="w-full max-w-[1400px] h-full"
          >
            {/* Stepped staircases cascading inward */}
            <path
              d="M 60 60 H 180 V 155 H 300 V 250 H 420 V 345 H 540 V 430 H 660 V 345 H 780 V 250 H 900 V 155 H 1020 V 60 H 1140"
              stroke="url(#heroSteppedGrad)"
              strokeWidth="1"
              strokeDasharray="4 6"
              opacity="0.35"
            />
            <path
              d="M 120 60 H 220 V 135 H 340 V 220 H 460 V 305 H 600 V 305 H 740 V 220 H 860 V 135 H 980 V 60 H 1080"
              stroke="#3b82f6"
              strokeWidth="1"
              opacity="0.12"
            />
            <defs>
              <linearGradient id="heroSteppedGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.5" />
                <stop offset="70%" stopColor="#60a5fa" stopOpacity="0.15" />
                <stop offset="100%" stopColor="#1e3a8a" stopOpacity="0" />
              </linearGradient>
            </defs>
          </svg>
        </div>

        {/* Sweeping Cobalt-to-White Eclipse Light Ring (extends flush to y=0 behind the floating Liquid Glass bar) */}
        <motion.div
          aria-hidden="true"
          style={
            prefersReducedMotion
              ? undefined
              : {
                y: heroArcY,
                scale: heroArcScale,
                opacity: heroArcOpacity,
              }
          }
          className={`pointer-events-none select-none absolute inset-x-0 top-8 sm:top-0 lg:-top-10 bottom-0 overflow-hidden z-0 hero-arc-scroll ${prefersReducedMotion ? "" : "hero-arc-curtain"
            }`}
        >
          <svg
            viewBox="0 0 1200 780"
            preserveAspectRatio="xMidYMin meet"
            className="absolute left-1/2 top-0 -translate-x-1/2 w-[155vw] sm:w-[112vw] lg:w-full max-w-[1320px] h-auto opacity-35"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <defs>
              <filter id="eclipseBlurOuter" filterUnits="userSpaceOnUse" x="-300" y="-600" width="1800" height="1600">
                <feGaussianBlur stdDeviation="52" />
              </filter>
              <filter id="eclipseBlurMid" filterUnits="userSpaceOnUse" x="-300" y="-600" width="1800" height="1600">
                <feGaussianBlur stdDeviation="24" />
              </filter>
              <filter id="eclipseBlurTight" filterUnits="userSpaceOnUse" x="-300" y="-600" width="1800" height="1600">
                <feGaussianBlur stdDeviation="9" />
              </filter>
              <filter id="eclipseBlurCore" filterUnits="userSpaceOnUse" x="-300" y="-600" width="1800" height="1600">
                <feGaussianBlur stdDeviation="2.5" />
              </filter>
              <linearGradient id="eclipseRingGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={isLight ? "#2563eb" : "#ffffff"} stopOpacity={isLight ? "0.95" : "1"} />
                <stop offset="45%" stopColor={isLight ? "#3b82f6" : "#dbeafe"} stopOpacity={isLight ? "0.78" : "0.92"} />
                <stop offset="82%" stopColor={isLight ? "#60a5fa" : "#93c5fd"} stopOpacity="0.55" />
                <stop offset="100%" stopColor="#3b82f6" stopOpacity={isLight ? "0.22" : "0.35"} />
              </linearGradient>
              <linearGradient id="eclipseCobaltGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={isLight ? "#60a5fa" : "#2563eb"} stopOpacity={isLight ? "0.52" : "0.95"} />
                <stop offset="60%" stopColor={isLight ? "#93c5fd" : "#1d4ed8"} stopOpacity={isLight ? "0.38" : "0.82"} />
                <stop offset="100%" stopColor={isLight ? "#dbeafe" : "#1e3a8a"} stopOpacity={isLight ? "0.18" : "0.32"} />
              </linearGradient>
            </defs>

            {/* Layer 1: Wide Sapphire Atmospheric Bloom */}
            <circle
              cx="600"
              cy="18"
              r="490"
              stroke="url(#eclipseCobaltGrad)"
              strokeWidth="128"
              filter="url(#eclipseBlurOuter)"
              opacity={isLight ? "0.85" : "0.9"}
            />
            {/* Layer 2: Electric Cobalt Halo */}
            <circle
              cx="600"
              cy="18"
              r="490"
              stroke={isLight ? "#60a5fa" : "#3b82f6"}
              strokeWidth="62"
              filter="url(#eclipseBlurMid)"
              opacity={isLight ? "0.55" : "0.72"}
            />
            {/* Layer 3: Soft Light Corona */}
            <circle
              cx="600"
              cy="18"
              r="490"
              stroke={isLight ? "#3b82f6" : "#bfdbfe"}
              strokeWidth="32"
              filter="url(#eclipseBlurTight)"
              opacity={isLight ? "0.45" : "0.88"}
            />
            {/* Layer 4: Incandescent Crescent Core */}
            <circle
              cx="600"
              cy="18"
              r="490"
              stroke="url(#eclipseRingGrad)"
              strokeWidth="22"
              filter="url(#eclipseBlurCore)"
            />
          </svg>

          {/* Interactive Pointer-Reactive Particle Disintegration Ring */}
          <EclipseParticleRing isLight={isLight} prefersReducedMotion={prefersReducedMotion} />

          {/* Bottom Fade into Canvas to avoid hard edge */}
          <div
            className="absolute inset-x-0 bottom-0 h-44"
            style={{
              background: isLight
                ? "linear-gradient(to bottom, rgba(255,255,255,0) 0%, #ffffff 100%)"
                : "linear-gradient(to bottom, rgba(0,0,0,0) 0%, #000000 100%)",
            }}
          />
        </motion.div>

        <div className="h-4 shrink-0" aria-hidden="true" />

        {/* Centered Modular Geometric Wordmark over the Luminous Arc */}
        <div className="relative z-10 w-full max-w-4xl mx-auto flex flex-col items-center mt-[125px] sm:mt-[175px] mb-auto lg:my-auto pt-4 pb-4">
          <h1 className="sr-only">Dream It</h1>
          <motion.div
            style={
              prefersReducedMotion
                ? undefined
                : {
                  y: heroWordmarkY,
                  opacity: heroWordmarkOpacity,
                }
            }
            className={`w-[250px] sm:w-[440px] md:w-[560px] lg:w-[680px] transition-colors duration-300 ${isLight ? "text-[#090d16]" : "text-[#ffffff]"
              } ${prefersReducedMotion ? "" : "hero-wordmark-wipe"}`}
          >
            <GeometricWordmark className="w-full h-auto" />
          </motion.div>
        </div>

        {/* Calm Bottom Stack: Concise Summary + Primary & Secondary Action */}
        <motion.div
          style={
            prefersReducedMotion
              ? undefined
              : {
                y: heroBottomY,
                opacity: heroBottomOpacity,
              }
          }
          className="relative z-10 max-w-xl mx-auto flex flex-col items-center gap-6 pb-4"
        >
          <p
            className={`text-[15px] sm:text-base leading-relaxed ${isLight ? "text-[#475569]" : "text-[#a3a9b8]"
              } ${prefersReducedMotion ? "" : "clip-hero-curtain"}`}
            style={prefersReducedMotion ? undefined : ({ "--clip-delay": "0.55s" } as React.CSSProperties)}
          >
            Turn syllabi, notes, and voice into a balanced semester.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3.5">
            <button
              type="button"
              onClick={onGetStarted}
              className={`h-11 px-7 rounded-full text-sm font-medium inline-flex items-center gap-2 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3b82f6] focus-visible:ring-offset-2 ${isLight
                ? "liquid-glass-pill-primary-light focus-visible:ring-offset-white"
                : "liquid-glass-pill-primary focus-visible:ring-offset-[#000000]"
                }`}
            >
              <span>Open workspace</span>
              <ArrowRight size={16} strokeWidth={1.5} />
            </button>
            <a
              href="#preview"
              className={`h-11 px-7 rounded-full text-sm font-medium inline-flex items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3b82f6] focus-visible:ring-offset-2 ${isLight
                ? "liquid-glass-pill-light text-[#090d16] focus-visible:ring-offset-white"
                : "liquid-glass-pill text-[#eef0f5] focus-visible:ring-offset-[#000000]"
                }`}
            >
              Explore preview
            </a>
          </div>
        </motion.div>
      </section>

      {/* ─── WORKSPACE PREVIEW (Liquid Glass Showcase Frame + Plausible Academic Data) ─── */}
      <section
        ref={previewSectionRef}
        id="preview"
        className={`relative py-24 px-6 border-t overflow-hidden transition-colors duration-300 ${isLight ? "bg-[#f8fafc] border-slate-900/[0.08]" : "bg-[#000000] border-white/8"
          }`}
        style={{ scrollMarginTop: "72px" }}
      >
        {/* Ambient Cobalt Light Pool behind the Liquid Glass Frame for optical rim refraction */}
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 mx-auto w-[920px] h-[460px] rounded-full blur-3xl opacity-55"
          style={{
            x: prefersReducedMotion ? 0 : previewGlowX,
            background: isLight
              ? "radial-gradient(ellipse at center, rgba(59, 130, 246, 0.16) 0%, rgba(147, 197, 253, 0.08) 45%, transparent 72%)"
              : "radial-gradient(ellipse at center, rgba(37, 99, 235, 0.24) 0%, rgba(59, 130, 246, 0.08) 45%, transparent 72%)",
          }}
        />
        <div className="relative z-10 max-w-6xl mx-auto">
          <RevealBlock variant="up" className="max-w-2xl mb-12">
            <p className={`text-xs font-mono mb-3 ${isLight ? "text-[#64748b]" : "text-[#7a8296]"}`}>Overview</p>
            <h2 className={`text-3xl md:text-4xl font-medium tracking-[-0.02em] mb-4 ${isLight ? "text-[#090d16]" : "text-[#eef0f5]"}`}>
              Everything in one workspace
            </h2>
            <p className={`text-base leading-relaxed ${isLight ? "text-[#475569]" : "text-[#a3a9b8]"}`}>
              Daily priorities, focus timers, and calendar sync side by side.
            </p>
          </RevealBlock>

          <RevealBlock variant="center" delay={0.1}>
            <motion.div
              style={
                prefersReducedMotion
                  ? undefined
                  : {
                    perspective: 1200,
                    rotateX: previewRotateX,
                    scale: previewScale,
                    y: previewY,
                  }
              }
              className="will-change-transform"
            >
              <LiquidGlassSurface
                prefersReducedMotion={prefersReducedMotion}
                isLight={isLight}
                className="rounded-3xl p-3 sm:p-5"
              >
                <div
                  className={`rounded-2xl overflow-hidden border grid grid-cols-1 lg:grid-cols-12 ${isLight
                    ? "bg-white/95 border-slate-200/80"
                    : "bg-[#060608]/95 border-white/8"
                    }`}
                >
                  {/* Left Sidebar Mock */}
                  <div
                    className={`lg:col-span-3 border-b lg:border-b-0 lg:border-r p-4 flex flex-col gap-1 ${isLight ? "bg-[#f8fafc] border-slate-200/80" : "bg-[#050507] border-white/8"
                      }`}
                  >
                    <p className={`text-xs font-mono px-3 pt-1 pb-2 ${isLight ? "text-[#64748b]" : "text-[#7a8296]"}`}>Modules</p>
                    {[
                      { name: "Dashboard", active: true },
                      { name: "Today", active: false },
                      { name: "Schedule", active: false },
                      { name: "Notes (KaTeX)", active: false },
                      { name: "Flashcards", active: false },
                      { name: "Finance", active: false },
                    ].map((item) => (
                      <div
                        key={item.name}
                        className={`h-9 px-3 rounded-lg flex items-center text-[13px] font-medium ${item.active
                          ? isLight
                            ? "bg-white text-[#090d16] border border-slate-200 shadow-xs"
                            : "bg-[#18181c] text-[#eef0f5] border border-white/8"
                          : isLight
                            ? "text-[#64748b]"
                            : "text-[#7a8296]"
                          }`}
                        style={
                          item.active && !isLight
                            ? { boxShadow: "inset 0 1px 0 rgba(255,255,255,0.08)" }
                            : undefined
                        }
                      >
                        {item.name}
                      </div>
                    ))}
                  </div>

                  {/* Main App Area Mock */}
                  <div className="lg:col-span-9 p-5 sm:p-6 flex flex-col gap-6">
                    {/* Top Bar Inside App Preview */}
                    <div className={`flex flex-wrap items-center justify-between gap-4 pb-4 border-b ${isLight ? "border-slate-200/80" : "border-white/8"}`}>
                      <div>
                        <p className={`text-sm font-medium ${isLight ? "text-[#090d16]" : "text-[#eef0f5]"}`}>Autumn Semester · Week 8</p>
                        <p className={`text-xs mt-0.5 ${isLight ? "text-[#64748b]" : "text-[#7a8296]"}`}>PHYS 201, CS 304, MATH 210 synced</p>
                      </div>
                      <div className={`flex items-center gap-2 text-xs font-mono ${isLight ? "text-[#090d16]" : "text-[#eef0f5]"}`}>
                        <span className={`px-3 py-1 rounded-full ${isLight ? "liquid-glass-pill-light" : "liquid-glass-pill"}`}>Cmd+K</span>
                        <span className={`px-3 py-1 rounded-full ${isLight ? "liquid-glass-pill-light text-[#16a34a]" : "liquid-glass-pill text-[#4cc38a]"}`}>Autopilot ready</span>
                      </div>
                    </div>

                    {/* 4 Compact Tabular Stat Cards (Numbers, Label, Comparison) */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {[
                        { label: "Tasks complete", value: "12 / 15", delta: "+3 vs last week" },
                        { label: "Focused study", value: "4.5 hrs", delta: "+45m vs Tuesday" },
                        { label: "Daily streak", value: "7 days", delta: "Best 11 days" },
                        { label: "On-schedule rate", value: "92%", delta: "+4% this month" },
                      ].map((stat) => (
                        <div
                          key={stat.label}
                          className={`p-4 rounded-xl border ${isLight ? "bg-[#f8fafc] border-slate-200/80" : "bg-[#111114] border-white/6"
                            }`}
                        >
                          <p className={`text-xs ${isLight ? "text-[#64748b]" : "text-[#7a8296]"}`}>{stat.label}</p>
                          <p className={`text-2xl font-medium font-mono tabular-nums mt-2 ${isLight ? "text-[#090d16]" : "text-[#eef0f5]"}`}>
                            {stat.value}
                          </p>
                          <p className={`text-xs mt-1 ${isLight ? "text-[#475569]" : "text-[#a3a9b8]"}`}>{stat.delta}</p>
                        </div>
                      ))}
                    </div>

                    {/* Asymmetric Bottom Row: 2/3 Focus Chart + 1/3 Upcoming Tasks List */}
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                      <div
                        className={`md:col-span-7 p-4 rounded-xl border flex flex-col justify-between min-h-[200px] ${isLight ? "bg-[#f8fafc] border-slate-200/80" : "bg-[#111114] border-white/6"
                          }`}
                      >
                        <div className="flex items-center justify-between mb-4">
                          <p className={`text-xs font-medium ${isLight ? "text-[#090d16]" : "text-[#eef0f5]"}`}>Focused hours by day</p>
                          <span className={`text-xs font-mono tabular-nums ${isLight ? "text-[#64748b]" : "text-[#7a8296]"}`}>Goal: 4.0 hrs/day</span>
                        </div>
                        <div className={`flex items-end gap-2 h-28 pt-2 border-b ${isLight ? "border-slate-200/80" : "border-white/8"}`}>
                          {focusChartData.map((bar, idx) => (
                            <div key={bar.day} className="flex-1 h-full flex flex-col justify-end items-center gap-2">
                              <motion.div
                                initial={prefersReducedMotion ? false : { scaleY: 0 }}
                                whileInView={prefersReducedMotion ? false : { scaleY: 1 }}
                                viewport={{ once: true, amount: 0.35 }}
                                transition={{
                                  duration: 0.6,
                                  delay: idx * 0.05,
                                  ease: [0.22, 1, 0.36, 1],
                                }}
                                className="w-full rounded-t origin-bottom"
                                style={{
                                  height: `${bar.pct}%`,
                                  backgroundColor: bar.active
                                    ? isLight ? "#2563eb" : "#3b82f6"
                                    : isLight ? "#e2e8f0" : "#252a38",
                                  boxShadow: bar.active ? "0 0 16px rgba(59, 130, 246, 0.35)" : undefined,
                                }}
                                title={`${bar.day}: ${bar.hours} hrs`}
                              />
                            </div>
                          ))}
                        </div>
                        <div className="flex items-center gap-2 pt-2">
                          {focusChartData.map((bar) => (
                            <span
                              key={bar.day}
                              className={`flex-1 text-center text-[11px] font-mono ${bar.active
                                ? isLight ? "text-[#090d16]" : "text-[#eef0f5]"
                                : isLight ? "text-[#64748b]" : "text-[#7a8296]"
                                }`}
                            >
                              {bar.day}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div
                        className={`md:col-span-5 p-4 rounded-xl border flex flex-col justify-between ${isLight ? "bg-[#f8fafc] border-slate-200/80" : "bg-[#111114] border-white/6"
                          }`}
                      >
                        <p className={`text-xs font-medium mb-3 ${isLight ? "text-[#090d16]" : "text-[#eef0f5]"}`}>Next deadlines</p>
                        <div className="flex flex-col gap-2">
                          {[
                            { course: "PHYS 201", task: "Read Ch. 4 notes", due: "Thu 18:00" },
                            { course: "CS 304", task: "Graph traversal lab", due: "Fri 14:00" },
                            { course: "MATH 210", task: "Linear problem set", due: "Sat 12:00" },
                          ].map((row) => (
                            <div
                              key={row.task}
                              className={`p-2.5 rounded-lg border flex items-center justify-between gap-2 ${isLight ? "bg-white border-slate-200/80" : "bg-[#0a0a0c] border-white/6"
                                }`}
                            >
                              <div className="min-w-0">
                                <p className={`text-xs font-medium truncate ${isLight ? "text-[#090d16]" : "text-[#eef0f5]"}`}>{row.task}</p>
                                <p className={`text-[11px] font-mono ${isLight ? "text-[#64748b]" : "text-[#7a8296]"}`}>{row.course}</p>
                              </div>
                              <span className={`text-[11px] font-mono tabular-nums shrink-0 ${isLight ? "text-[#475569]" : "text-[#a3a9b8]"}`}>
                                {row.due}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </LiquidGlassSurface>
            </motion.div>
          </RevealBlock>
        </div>
      </section>

      {/* ─── AUTOPILOT (3-STAGE AGENTIC PIPELINE) ─── */}
      <section
        ref={autopilotSectionRef}
        id="autopilot"
        className={`py-24 px-6 border-t overflow-hidden transition-colors duration-300 ${isLight ? "bg-[#ffffff] border-slate-900/[0.08]" : "bg-[#050507] border-white/8"
          }`}
        style={{ scrollMarginTop: "56px" }}
      >
        <div className="max-w-6xl mx-auto">
          <RevealBlock variant="up" className="max-w-2xl mb-12">
            <p className={`text-xs font-mono mb-3 ${isLight ? "text-[#64748b]" : "text-[#7a8296]"}`}>Autopilot</p>
            <h2 className={`text-3xl md:text-4xl font-medium tracking-[-0.02em] mb-4 ${isLight ? "text-[#090d16]" : "text-[#eef0f5]"}`}>
              Paste text. Review the plan. Confirm.
            </h2>
            <p className={`text-base leading-relaxed ${isLight ? "text-[#475569]" : "text-[#a3a9b8]"}`}>
              Turns raw syllabi or emails into tasks and calendar blocks—nothing changes until you approve.
            </p>
          </RevealBlock>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
            <motion.div style={prefersReducedMotion ? undefined : { y: stage1Y }}>
              <RevealBlock
                variant="diagonal"
                delay={0}
                className={`p-6 rounded-2xl border h-full flex flex-col justify-between transition-colors ${isLight
                  ? "bg-[#f8fafc] border-slate-900/[0.08] hover:border-slate-900/15"
                  : "bg-[#0a0a0c] border-white/8 hover:border-white/16"
                  }`}
              >
                <div>
                  <p className={`text-xs font-mono mb-2 flex items-center gap-1.5 ${isLight ? "text-[#64748b]" : "text-[#7a8296]"}`}>
                    <span className={`size-1.5 rounded-full ${isLight ? "bg-[#64748b]" : "bg-[#7a8296]"}`} />
                    <span>01 · Extract</span>
                  </p>
                  <h3 className={`text-xl font-medium mb-3 ${isLight ? "text-[#090d16]" : "text-[#eef0f5]"}`}>Extract</h3>
                  <p className={`text-sm leading-relaxed mb-6 ${isLight ? "text-[#475569]" : "text-[#a3a9b8]"}`}>
                    Parses raw deadlines and course tags into structured JSON actions.
                  </p>
                </div>
                <pre
                  className={`p-3 rounded-lg border font-mono text-xs overflow-x-auto tabular-nums ${isLight
                    ? "bg-white border-slate-200/80 text-[#334155]"
                    : "bg-[#050507] border-white/6 text-[#a3a9b8]"
                    }`}
                >
                  {`{ "title": "Read Ch. 4", "confidence": 0.95 }`}
                </pre>
              </RevealBlock>
            </motion.div>

            <motion.div style={prefersReducedMotion ? undefined : { y: stage2Y }}>
              <RevealBlock variant="diagonal" delay={0.14} className="h-full">
                <LiquidGlassSurface prefersReducedMotion={prefersReducedMotion} isLight={isLight} className="p-6 rounded-2xl h-full">
                  <div className="flex flex-col justify-between h-full">
                    <div>
                      <p className={`text-xs font-mono mb-2 flex items-center gap-1.5 ${isLight ? "text-[#2563eb]" : "text-[#60a5fa]"}`}>
                        <span className="size-1.5 rounded-full bg-[#3b82f6] animate-pulse" />
                        <span>02 · Orchestrator</span>
                      </p>
                      <h3 className={`text-xl font-medium mb-3 ${isLight ? "text-[#090d16]" : "text-[#eef0f5]"}`}>Plan</h3>
                      <p className={`text-sm leading-relaxed mb-6 ${isLight ? "text-[#475569]" : "text-[#a3a9b8]"}`}>
                        Checks existing subjects and open slots to resolve conflicts.
                      </p>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {["create_task", "create_schedule", "create_subject", "flag_conflict", "skip_duplicate"].map((op) => (
                        <div
                          key={op}
                          className={`px-2.5 py-2 rounded-md border font-mono text-[11px] ${isLight
                            ? "bg-white/90 border-slate-200/90 text-[#1e293b]"
                            : "bg-[#050507]/80 border-white/10 text-[#c4cad8]"
                            }`}
                        >
                          {op}
                        </div>
                      ))}
                    </div>
                  </div>
                </LiquidGlassSurface>
              </RevealBlock>
            </motion.div>

            <motion.div style={prefersReducedMotion ? undefined : { y: stage3Y }}>
              <RevealBlock
                variant="diagonal"
                delay={0.28}
                className={`p-6 rounded-2xl border h-full flex flex-col justify-between transition-colors ${isLight
                  ? "bg-[#f8fafc] border-slate-900/[0.08] hover:border-slate-900/15"
                  : "bg-[#0a0a0c] border-white/8 hover:border-white/16"
                  }`}
              >
                <div>
                  <p className={`text-xs font-mono mb-2 flex items-center gap-1.5 ${isLight ? "text-[#16a34a]" : "text-[#4cc38a]"}`}>
                    <span className={`size-1.5 rounded-full ${isLight ? "bg-[#16a34a]" : "bg-[#4cc38a]"}`} />
                    <span>03 · Commit</span>
                  </p>
                  <h3 className={`text-xl font-medium mb-3 ${isLight ? "text-[#090d16]" : "text-[#eef0f5]"}`}>Execute</h3>
                  <p className={`text-sm leading-relaxed mb-6 ${isLight ? "text-[#475569]" : "text-[#a3a9b8]"}`}>
                    Writes approved tasks and Google Calendar events on confirm.
                  </p>
                </div>
                <div className={`flex items-center gap-3 pt-2 border-t text-xs ${isLight ? "border-slate-200/80 text-[#475569]" : "border-white/8 text-[#a3a9b8]"}`}>
                  <Calendar size={16} strokeWidth={1.5} className={isLight ? "text-[#64748b]" : "text-[#7a8296]"} />
                  <span>Calendar sync</span>
                  <span className={isLight ? "text-[#94a3b8]" : "text-[#7a8296]"}>·</span>
                  <span>Approval required</span>
                </div>
              </RevealBlock>
            </motion.div>
          </div>

          <RevealBlock variant="right" delay={0.1}>
            <div
              className={`px-5 py-4 rounded-xl border border-l-2 border-l-[#3b82f6] flex flex-wrap items-center justify-between gap-2 ${isLight ? "bg-[#f8fafc] border-slate-900/[0.08]" : "bg-[#0a0a0c] border-white/8"
                }`}
            >
              <span className={`text-sm font-medium ${isLight ? "text-[#090d16]" : "text-[#eef0f5]"}`}>Full audit trail</span>
              <span className={`text-sm ${isLight ? "text-[#475569]" : "text-[#a3a9b8]"}`}>Every run logs extracted steps—nothing writes without review.</span>
            </div>
          </RevealBlock>
        </div>
      </section>

      {/* ─── WORKSPACE MODULES ─── */}
      <section
        id="workspace"
        className={`py-24 px-6 border-t transition-colors duration-300 ${isLight ? "bg-[#f8fafc] border-slate-900/[0.08]" : "bg-[#000000] border-white/8"
          }`}
        style={{ scrollMarginTop: "56px" }}
      >
        <div className="max-w-6xl mx-auto">
          <RevealBlock variant="right" className="max-w-2xl mb-12">
            <p className={`text-xs font-mono mb-3 ${isLight ? "text-[#64748b]" : "text-[#7a8296]"}`}>Modules</p>
            <h2 className={`text-3xl md:text-4xl font-medium tracking-[-0.02em] mb-4 ${isLight ? "text-[#090d16]" : "text-[#eef0f5]"}`}>
              Eight modules, one store
            </h2>
            <p className={`text-base leading-relaxed ${isLight ? "text-[#475569]" : "text-[#a3a9b8]"}`}>
              Plan weeks, run focus timers, write KaTeX notes, and track finances.
            </p>
          </RevealBlock>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { name: "Today", icon: Clock, desc: "Daily priorities by deadline." },
              { name: "Planner", icon: Calendar, desc: "Synced Google Calendar blocks." },
              { name: "Projects", icon: FolderOpen, desc: "Coursework & subtasks." },
              { name: "Focus", icon: Timer, desc: "Pomodoro timers & logs." },
              { name: "Notes", icon: FileText, desc: "Markdown with native KaTeX." },
              { name: "Grades", icon: Target, desc: "Scores tracked against goals." },
              { name: "Cards", icon: BookOpen, desc: "Spaced repetition decks." },
              { name: "Money", icon: Wallet, desc: "Expenses, budgets & savings." },
            ].map((mod, i) => {
              const Icon = mod.icon;
              return (
                <RevealBlock key={mod.name} variant="up" delay={(i % 4) * 0.1}>
                  <div
                    className={`p-6 rounded-xl border h-full transition-all duration-150 ${isLight
                      ? "bg-white border-slate-900/[0.08] hover:border-slate-900/15 hover:shadow-xs"
                      : "bg-[#0a0a0c] border-white/8 hover:bg-[#111114]"
                      }`}
                  >
                    <div className={`mb-4 ${isLight ? "text-[#475569]" : "text-[#a3a9b8]"}`}>
                      <Icon size={18} strokeWidth={1.5} />
                    </div>
                    <h3 className={`text-base font-medium mb-2 ${isLight ? "text-[#090d16]" : "text-[#eef0f5]"}`}>{mod.name}</h3>
                    <p className={`text-sm leading-relaxed ${isLight ? "text-[#64748b]" : "text-[#7a8296]"}`}>{mod.desc}</p>
                  </div>
                </RevealBlock>
              );
            })}
          </div>
        </div>
      </section>

      {/* ─── CADENCE SPEECH SCREENING ─── */}
      <section
        ref={cadenceSectionRef}
        id="cadence"
        className={`py-24 px-6 border-t overflow-hidden transition-colors duration-300 ${isLight ? "bg-[#ffffff] border-slate-900/[0.08]" : "bg-[#050507] border-white/8"
          }`}
        style={{ scrollMarginTop: "56px" }}
      >
        <div className="max-w-6xl mx-auto grid md:grid-cols-12 gap-12 items-center">
          <motion.div style={prefersReducedMotion ? undefined : { y: cadenceTextY }} className="md:col-span-6">
            <RevealBlock variant="right">
              <p className={`text-xs font-mono mb-3 ${isLight ? "text-[#64748b]" : "text-[#7a8296]"}`}>Cadence</p>
              <h2 className={`text-3xl md:text-4xl font-medium tracking-[-0.02em] mb-4 ${isLight ? "text-[#090d16]" : "text-[#eef0f5]"}`}>
                Speech pacing & articulation
              </h2>
              <p className={`text-base leading-relaxed mb-8 ${isLight ? "text-[#475569]" : "text-[#a3a9b8]"}`}>
                Read passages aloud for real-time rhythm and pause feedback.
              </p>
            </RevealBlock>

            <div className="space-y-3">
              {[
                "35 standard clinical passages",
                "Word-level timing & clarity report",
                "Explicit consent before recording",
              ].map((line, i) => (
                <RevealBlock key={line} variant="right" delay={i * 0.08} className="flex items-center gap-3">
                  <div className={`w-5 shrink-0 ${isLight ? "text-[#2563eb]" : "text-[#a3a9b8]"}`}>
                    <Check size={16} strokeWidth={1.5} />
                  </div>
                  <span className={`text-sm ${isLight ? "text-[#090d16]" : "text-[#eef0f5]"}`}>{line}</span>
                </RevealBlock>
              ))}
            </div>

            <RevealBlock variant="up" delay={0.2} className="mt-8">
              <div
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs ${isLight ? "liquid-glass-pill-light text-[#334155]" : "liquid-glass-pill text-[#c4cad8]"
                  }`}
              >
                <ShieldCheck size={16} strokeWidth={1.5} className={isLight ? "text-[#16a34a]" : "text-[#4cc38a]"} />
                <span>Audio analyzed & discarded—never stored</span>
              </div>
            </RevealBlock>
          </motion.div>

          <motion.div style={prefersReducedMotion ? undefined : { y: cadenceCardY }} className="md:col-span-6">
            <RevealBlock variant="center" delay={0.15}>
              <LiquidGlassSurface prefersReducedMotion={prefersReducedMotion} isLight={isLight} className="p-6 rounded-2xl">
                <div className={`flex items-center justify-between mb-6 text-xs font-mono ${isLight ? "text-[#64748b]" : "text-[#7a8296]"}`}>
                  <span>Passage #12 · Phonemic pacing</span>
                  <span className={`tabular-nums ${isLight ? "text-[#090d16]" : "text-[#eef0f5]"}`}>142 WPM</span>
                </div>
                <div className="h-40 flex items-center justify-between gap-1.5 px-2">
                  {cadenceWaveformHeights.map((h, i) => {
                    const isHighlighted = i >= 5 && i <= 10;
                    return (
                      <motion.div
                        key={i}
                        initial={prefersReducedMotion ? false : { scaleY: 0.12, opacity: 0.3 }}
                        whileInView={prefersReducedMotion ? false : { scaleY: 1, opacity: 1 }}
                        viewport={{ once: true, amount: 0.35 }}
                        transition={{
                          duration: 0.5,
                          delay: i * 0.02,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                        className="flex-1 rounded-sm origin-center"
                        style={{
                          height: `${h}%`,
                          backgroundColor: isHighlighted
                            ? isLight ? "#2563eb" : "#3b82f6"
                            : isLight ? "#e2e8f0" : "#252a38",
                          boxShadow: isHighlighted ? "0 0 10px rgba(59, 130, 246, 0.35)" : undefined,
                        }}
                      />
                    );
                  })}
                </div>
                <div className={`mt-4 pt-4 border-t flex items-center justify-between text-xs font-mono tabular-nums ${isLight ? "border-slate-200/80 text-[#64748b]" : "border-white/8 text-[#7a8296]"
                  }`}>
                  <span>Pause clarity: 94%</span>
                  <span>Session retained: 0 bytes</span>
                </div>
              </LiquidGlassSurface>
            </RevealBlock>
          </motion.div>
        </div>
      </section>

      {/* ─── FINANCE COACH ─── */}
      <section
        ref={financeSectionRef}
        id="finance"
        className={`py-24 px-6 border-t overflow-hidden transition-colors duration-300 ${isLight ? "bg-[#f8fafc] border-slate-900/[0.08]" : "bg-[#000000] border-white/8"
          }`}
        style={{ scrollMarginTop: "72px" }}
      >
        <div className="max-w-6xl mx-auto grid md:grid-cols-12 gap-12 items-center">
          <motion.div style={prefersReducedMotion ? undefined : { y: financeCardY }} className="md:col-span-6 order-2 md:order-1">
            <RevealBlock variant="center" delay={0.15}>
              <LiquidGlassSurface prefersReducedMotion={prefersReducedMotion} isLight={isLight} className="p-6 rounded-2xl">
                <div className="flex items-center justify-between mb-6">
                  <span className={`text-xs font-mono ${isLight ? "text-[#64748b]" : "text-[#7a8296]"}`}>Monthly savings rate</span>
                  <span className={`text-sm font-mono tabular-nums ${isLight ? "text-[#090d16]" : "text-[#eef0f5]"}`}>+18.4% vs last term</span>
                </div>
                <div className={`h-44 flex items-end gap-3 px-2 border-b ${isLight ? "border-slate-200/80" : "border-white/8"}`}>
                  {[
                    { label: "Jun", pct: 42 },
                    { label: "Jul", pct: 58 },
                    { label: "Aug", pct: 48 },
                    { label: "Sep", pct: 74 },
                    { label: "Oct", pct: 66 },
                    { label: "Nov", pct: 92, active: true },
                  ].map((bar, idx) => (
                    <div key={bar.label} className="flex-1 h-full flex flex-col justify-end">
                      <motion.div
                        initial={prefersReducedMotion ? false : { scaleY: 0 }}
                        whileInView={prefersReducedMotion ? false : { scaleY: 1 }}
                        viewport={{ once: true, amount: 0.35 }}
                        transition={{
                          duration: 0.55,
                          delay: idx * 0.06,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                        className="w-full rounded-t origin-bottom"
                        style={{
                          height: `${bar.pct}%`,
                          backgroundColor: bar.active
                            ? isLight ? "#2563eb" : "#3b82f6"
                            : isLight ? "#e2e8f0" : "#252a38",
                          boxShadow: bar.active ? "0 0 16px rgba(59, 130, 246, 0.4)" : undefined,
                        }}
                      />
                    </div>
                  ))}
                </div>
                <div className="flex items-center gap-3 pt-3">
                  {["Jun", "Jul", "Aug", "Sep", "Oct", "Nov"].map((m, idx) => (
                    <span
                      key={m}
                      className={`flex-1 text-center text-xs font-mono ${idx === 5
                        ? isLight ? "text-[#090d16]" : "text-[#eef0f5]"
                        : isLight ? "text-[#64748b]" : "text-[#7a8296]"
                        }`}
                    >
                      {m}
                    </span>
                  ))}
                </div>
              </LiquidGlassSurface>
            </RevealBlock>
          </motion.div>

          <motion.div style={prefersReducedMotion ? undefined : { y: financeTextY }} className="md:col-span-6 order-1 md:order-2">
            <RevealBlock variant="right">
              <p className={`text-xs font-mono mb-3 ${isLight ? "text-[#64748b]" : "text-[#7a8296]"}`}>Finance</p>
              <h2 className={`text-3xl md:text-4xl font-medium tracking-[-0.02em] mb-4 ${isLight ? "text-[#090d16]" : "text-[#eef0f5]"}`}>
                Voice-logged student cash flow
              </h2>
              <p className={`text-base leading-relaxed mb-8 ${isLight ? "text-[#475569]" : "text-[#a3a9b8]"}`}>
                Log expenses by speech and track term budgets with gemma-4-31b-it.
              </p>
            </RevealBlock>
            <div className="space-y-3">
              {[
                "Natural spoken transaction entry",
                "Income vs. expense analytics",
                "Multi-account savings projections",
              ].map((line, i) => (
                <RevealBlock key={line} variant="right" delay={i * 0.08} className="flex items-center gap-3">
                  <div className={`w-5 shrink-0 ${isLight ? "text-[#2563eb]" : "text-[#a3a9b8]"}`}>
                    <Check size={16} strokeWidth={1.5} />
                  </div>
                  <span className={`text-sm ${isLight ? "text-[#090d16]" : "text-[#eef0f5]"}`}>{line}</span>
                </RevealBlock>
              ))}
            </div>
          </motion.div>
        </div>
      </section>

      {/* ─── ZERO COST MODEL & BUILT FOR ─── */}
      <section
        className={`py-24 px-6 border-t transition-colors duration-300 ${isLight ? "bg-[#ffffff] border-slate-900/[0.08]" : "bg-[#050507] border-white/8"
          }`}
      >
        <div className="max-w-5xl mx-auto">
          <RevealBlock variant="center" className="text-center max-w-2xl mx-auto mb-14">
            <p className={`text-xs font-mono mb-3 ${isLight ? "text-[#64748b]" : "text-[#7a8296]"}`}>Pricing</p>
            <motion.h2
              initial={prefersReducedMotion ? false : { scale: 0.9, opacity: 0.5 }}
              whileInView={prefersReducedMotion ? false : { scale: 1, opacity: 1 }}
              viewport={{ once: true, amount: 0.4 }}
              transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
              className={`text-5xl md:text-6xl font-medium font-mono tabular-nums tracking-[-0.03em] mb-4 ${isLight ? "text-[#090d16]" : "text-[#eef0f5]"
                }`}
            >
              ₹0
            </motion.h2>
            <p className={`text-lg ${isLight ? "text-[#475569]" : "text-[#a3a9b8]"}`}>
              Free forever. Open-weight Gemma 4 under Apache 2.0—no tiers or card required.
            </p>
          </RevealBlock>

          <div className="grid md:grid-cols-3 gap-6">
            {[
              {
                role: "Students",
                desc: "Manage syllabi, schedules, grades, and budgets in one place.",
              },
              {
                role: "Teachers",
                desc: "Map curriculums and share KaTeX notes with zero fees.",
              },
              {
                role: "Self-learners",
                desc: "Structure reading lists, flashcards, and focus blocks freely.",
              },
            ].map((card, i) => (
              <RevealBlock
                key={card.role}
                variant="diagonal"
                delay={i * 0.1}
                className={`p-6 rounded-xl border ${isLight ? "bg-[#f8fafc] border-slate-900/[0.08]" : "bg-[#0a0a0c] border-white/8"
                  }`}
              >
                <h3 className={`text-base font-medium mb-2 ${isLight ? "text-[#090d16]" : "text-[#eef0f5]"}`}>{card.role}</h3>
                <p className={`text-sm leading-relaxed ${isLight ? "text-[#64748b]" : "text-[#7a8296]"}`}>{card.desc}</p>
              </RevealBlock>
            ))}
          </div>
        </div>
      </section>

      {/* ─── ARCHITECTURE & PRIVACY ─── */}
      <section
        className={`py-24 px-6 border-t transition-colors duration-300 ${isLight ? "bg-[#f8fafc] border-slate-900/[0.08]" : "bg-[#000000] border-white/8"
          }`}
      >
        <div className="max-w-5xl mx-auto">
          <div className="grid md:grid-cols-12 gap-12 items-start">
            <RevealBlock variant="up" className="md:col-span-5">
              <p className={`text-xs font-mono mb-3 ${isLight ? "text-[#64748b]" : "text-[#7a8296]"}`}>Architecture</p>
              <h2 className={`text-2xl md:text-3xl font-medium tracking-[-0.02em] mb-4 ${isLight ? "text-[#090d16]" : "text-[#eef0f5]"}`}>
                Fast, private, yours
              </h2>
              <p className={`text-sm leading-relaxed mb-6 ${isLight ? "text-[#475569]" : "text-[#a3a9b8]"}`}>
                Clerk auth, PostgreSQL storage, and edge speech processing. Never sold or used to train external models.
              </p>
              <div className="flex flex-wrap gap-2">
                {["React 18", "TypeScript", "Vite 6", "KaTeX", "Clerk", "PostgreSQL"].map((tech) => (
                  <span
                    key={tech}
                    className={`px-2.5 py-1 rounded-md border font-mono text-xs ${isLight
                      ? "bg-white border-slate-200 text-[#475569]"
                      : "bg-[#0a0a0c] border-white/8 text-[#a3a9b8]"
                      }`}
                  >
                    {tech}
                  </span>
                ))}
              </div>
            </RevealBlock>

            <div className="md:col-span-7 grid sm:grid-cols-3 gap-4">
              {[
                { icon: Cpu, title: "gemini-3.6-flash", sub: "Coach & Autopilot" },
                { icon: Mic, title: "gemma-4-31b-it", sub: "Speech & finance" },
                { icon: Shield, title: "Zero tracking", sub: "Export anytime" },
              ].map((block, i) => {
                const Icon = block.icon;
                return (
                  <RevealBlock
                    key={block.title}
                    variant="up"
                    delay={i * 0.1}
                    className={`p-5 rounded-xl border ${isLight ? "bg-white border-slate-900/[0.08]" : "bg-[#0a0a0c] border-white/8"
                      }`}
                  >
                    <div className={`mb-3 ${isLight ? "text-[#475569]" : "text-[#a3a9b8]"}`}>
                      <Icon size={16} strokeWidth={1.5} />
                    </div>
                    <p className={`font-mono text-xs mb-1 ${isLight ? "text-[#090d16]" : "text-[#eef0f5]"}`}>{block.title}</p>
                    <p className={`text-xs leading-relaxed ${isLight ? "text-[#64748b]" : "text-[#7a8296]"}`}>{block.sub}</p>
                  </RevealBlock>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* ─── FAQ ─── */}
      <section
        id="faq"
        className={`py-24 px-6 border-t transition-colors duration-300 ${isLight ? "bg-[#ffffff] border-slate-900/[0.08]" : "bg-[#050507] border-white/8"
          }`}
        style={{ scrollMarginTop: "56px" }}
      >
        <div className="max-w-3xl mx-auto">
          <RevealBlock variant="up" className="mb-10">
            <p className={`text-xs font-mono mb-3 ${isLight ? "text-[#64748b]" : "text-[#7a8296]"}`}>FAQ</p>
            <h2 className={`text-2xl md:text-3xl font-medium tracking-[-0.02em] ${isLight ? "text-[#090d16]" : "text-[#eef0f5]"}`}>
              Questions
            </h2>
          </RevealBlock>

          <RevealBlock variant="up" delay={0.1} className={`border-t ${isLight ? "border-slate-900/10" : "border-white/8"}`}>
            <FaqItem
              prefersReducedMotion={prefersReducedMotion}
              isLight={isLight}
              question="Is it really free?"
              answer="Yes. Open-weight Gemma 4 under Apache 2.0 keeps core workspace access permanently free."
            />
            <FaqItem
              prefersReducedMotion={prefersReducedMotion}
              isLight={isLight}
              question="Are Cadence voice recordings stored?"
              answer="No. Audio is processed on the edge and discarded immediately."
            />
            <FaqItem
              prefersReducedMotion={prefersReducedMotion}
              isLight={isLight}
              question="Do I need Google Calendar?"
              answer="Only if you enable Calendar sync. All other modules work standalone."
            />
            <FaqItem
              prefersReducedMotion={prefersReducedMotion}
              isLight={isLight}
              question="Does Autopilot edit without asking?"
              answer="No. Every extracted plan waits for your explicit review and confirmation."
            />
          </RevealBlock>
        </div>
      </section>

      {/* ─── FINAL CTA ─── */}
      <section
        className={`py-24 px-6 border-t text-center transition-colors duration-300 ${isLight ? "bg-[#f8fafc] border-slate-900/[0.08]" : "bg-[#000000] border-white/8"
          }`}
      >
        <div className="max-w-xl mx-auto">
          <RevealBlock variant="center">
            <h2 className={`text-3xl md:text-4xl font-medium tracking-[-0.02em] mb-3 ${isLight ? "text-[#090d16]" : "text-[#eef0f5]"}`}>
              Ready for your next term
            </h2>
            <p className={`text-base mb-8 ${isLight ? "text-[#475569]" : "text-[#a3a9b8]"}`}>
              Open your free workspace in seconds.
            </p>
          </RevealBlock>
          <button
            type="button"
            onClick={onGetStarted}
            className={`h-11 px-8 rounded-full text-sm font-medium inline-flex items-center gap-2 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3b82f6] focus-visible:ring-offset-2 ${isLight
              ? "liquid-glass-pill-primary-light focus-visible:ring-offset-[#f8fafc]"
              : "liquid-glass-pill-primary focus-visible:ring-offset-[#000000]"
              }`}
          >
            <span>Open workspace</span>
            <ArrowRight size={16} strokeWidth={1.5} />
          </button>
        </div>
      </section>

      {/* ─── FOOTER (Discord-Inspired Atmospheric Cobalt Gradient + Giant Edge-to-Edge Wordmark) ─── */}
      <footer
        className={`relative overflow-hidden pb-8 sm:pb-10 px-6 ${isLight ? "pt-28 sm:pt-32" : "pt-20 sm:pt-24"
          }`}
        style={{
          background: isLight
            ? "linear-gradient(180deg var(--in-oklab), #f8fafc 0%, #e5eeff 12%, #9cbdfc 24%, #3b6ff5 40%, #1d4ed8 64%, #1e3a8a 100%)"
            : "linear-gradient(180deg var(--in-oklab), #000000 0%, #050711 22%, #152b6e 54%, #1e42a8 80%, #2956d4 100%)",
        }}
      >
        {/* Subtle bottom atmospheric glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-72 opacity-40"
          style={{
            background: "radial-gradient(ellipse at 50% 100%, rgba(147, 197, 253, 0.35) 0%, transparent 70%)",
          }}
        />

        <div className="relative z-10 max-w-6xl mx-auto">
          {/* Top Multi-Column Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 pb-14 sm:pb-16 items-start">
            {/* Left Column: Brand Pill + Theme Selector + Copyright */}
            <div className="lg:col-span-3 flex flex-col items-start gap-7">
              <a
                href="#top"
                className="h-9 px-4 rounded-full bg-[#eef0f5] text-[#05070c] shadow-[0_8px_24px_rgba(0,0,0,0.35)] hover:bg-white transition-colors inline-flex items-center"
                aria-label="Back to top"
              >
                <GeometricWordmark compact className="h-3 w-auto text-[#05070c]" />
              </a>

              <p className="text-xs font-mono tabular-nums text-[#c7d5f7]/75">
                © {new Date().getFullYear()} Dream It
              </p>
            </div>

            {/* Center 4 Link Columns (Evenly Spaced & Identical Typography) */}
            <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-8 pt-1">
              <div>
                <p className="text-xs font-medium text-[#b8c7eb]/75 mb-4">Product</p>
                <ul className="space-y-2.5 text-[13px] leading-5 font-normal text-[#eef0f5]/90">
                  <li><a href="#preview" className="block hover:text-white transition-colors">Overview</a></li>
                  <li><a href="#autopilot" className="block hover:text-white transition-colors">Autopilot</a></li>
                  <li><a href="#workspace" className="block hover:text-white transition-colors">Modules</a></li>
                  <li><a href="#cadence" className="block hover:text-white transition-colors">Cadence</a></li>
                  <li><a href="#finance" className="block hover:text-white transition-colors">Finance</a></li>
                </ul>
              </div>

              <div>
                <p className="text-xs font-medium text-[#b8c7eb]/75 mb-4">Modules</p>
                <ul className="space-y-2.5 text-[13px] leading-5 font-normal text-[#eef0f5]/90">
                  <li><button type="button" onClick={onGetStarted} className="block text-left font-normal hover:text-white transition-colors cursor-pointer">Today</button></li>
                  <li><button type="button" onClick={onGetStarted} className="block text-left font-normal hover:text-white transition-colors cursor-pointer">Planner</button></li>
                  <li><button type="button" onClick={onGetStarted} className="block text-left font-normal hover:text-white transition-colors cursor-pointer">Notes (KaTeX)</button></li>
                  <li><button type="button" onClick={onGetStarted} className="block text-left font-normal hover:text-white transition-colors cursor-pointer">Flashcards</button></li>
                  <li><button type="button" onClick={onGetStarted} className="block text-left font-normal hover:text-white transition-colors cursor-pointer">Grades</button></li>
                </ul>
              </div>

              <div>
                <p className="text-xs font-medium text-[#b8c7eb]/75 mb-4">Resources</p>
                <ul className="space-y-2.5 text-[13px] leading-5 font-normal text-[#eef0f5]/90">
                  <li><a href="#faq" className="block hover:text-white transition-colors">FAQ</a></li>
                  <li><a href="/contact" className="block hover:text-white transition-colors">Contact</a></li>
                  <li><a href="https://github.com" target="_blank" rel="noopener noreferrer" className="block hover:text-white transition-colors">Source</a></li>
                  <li>
                    <button
                      type="button"
                      onClick={() => setIsThemeSelectorOpen(true)}
                      className="block text-left font-normal hover:text-white transition-colors cursor-pointer"
                    >
                      Themes
                    </button>
                  </li>
                </ul>
              </div>

              <div>
                <p className="text-xs font-medium text-[#b8c7eb]/75 mb-4">Policies</p>
                <ul className="space-y-2.5 text-[13px] leading-5 font-normal text-[#eef0f5]/90">
                  <li><a href="/terms" className="block hover:text-white transition-colors">Terms</a></li>
                  <li><a href="/privacy" className="block hover:text-white transition-colors">Privacy</a></li>
                </ul>
              </div>
            </div>

            {/* Right Action Pill Flush with Top & Right Edge */}
            <div className="lg:col-span-2 flex lg:justify-end items-start">
              <button
                type="button"
                onClick={onGetStarted}
                className="h-9 px-5 rounded-full liquid-glass-pill-primary text-[13px] font-medium whitespace-nowrap cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                Log In
              </button>
            </div>
          </div>

          {/* Signature Edge-to-Edge Giant Wordmark at the Bottom */}
          <motion.div
            initial={prefersReducedMotion ? false : { y: 28, opacity: 0.4 }}
            whileInView={prefersReducedMotion ? false : { y: 0, opacity: 1 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
            className="w-full pt-2 select-none pointer-events-none"
          >
            <GeometricWordmark className="w-full h-auto text-[#dbeafe]" />
          </motion.div>
        </div>
      </footer>

      {/* ─── THEME SELECTOR MODAL ─── */}
      {isThemeSelectorOpen && (
        <Suspense fallback={null}>
          <ThemeSelector
            isOpen={isThemeSelectorOpen}
            onClose={() => setIsThemeSelectorOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
}
