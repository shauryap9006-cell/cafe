import { useEffect, useRef, useState } from "preact/hooks";
import { ATLAS } from "../lib/traysLayout.js";
import "./preloader.css";

const MAX_WAIT_MS = 9000;
const SHOW_SKIP_MS = 3500;
const MIN_SHOW_MS = 1650;
const READY_HOLD_MS = 860;
const ZOOM_EXIT_MS = 820;

const WORDMARK = [..."Osgood"];

// 30 distinct real bakery photos from /img/trays.webp (-1, -2, -3 variants)
// `tier`: 0 = corner/edge anchors arrive first, 1 = mid breads frame Osgood, 2 = small pastries tuck in last
// `edge`: direct straight-in arrival from the item's OWN nearest screen edge (zero crossing over neighbors!)
const SPREAD_ITEMS = [
  // Top band
  { key: "baguette-1", x: 19, y: 8, w: 23, rot: -10, depth: 1.05, tier: 0, edge: "top" },
  { key: "country-1", x: 37, y: 11, w: 11.2, rot: -14, depth: 1.15, tier: 1, edge: "top" },
  { key: "croissant-2", x: 52, y: 12, w: 10.6, rot: 16, depth: 0.95, tier: 2, edge: "top" },
  { key: "focaccia-1", x: 66, y: 9, w: 9.6, rot: -8, depth: 1.0, tier: 1, edge: "top" },
  { key: "challah-1", x: 82, y: 11, w: 15.8, rot: 14, depth: 1.12, tier: 0, edge: "top" },
  { key: "country-3", x: 96, y: 6, w: 10.8, rot: 22, depth: 0.92, tier: 0, edge: "right" },

  // Upper-mid band
  { key: "danish-1", x: 6, y: 24, w: 8.6, rot: -18, depth: 0.96, tier: 2, edge: "left" },
  { key: "milk-1", x: 21, y: 27, w: 11.6, rot: 11, depth: 1.1, tier: 1, edge: "left" },
  { key: "pistachio-2", x: 35, y: 29, w: 7.4, rot: -12, depth: 0.88, tier: 2, edge: "top" },
  { key: "cookie-3", x: 49, y: 27, w: 6.4, rot: -10, depth: 0.85, tier: 2, edge: "top" },
  { key: "cookie-1", x: 63, y: 27, w: 6.8, rot: 19, depth: 0.9, tier: 2, edge: "top" },
  { key: "tart-1", x: 77, y: 29, w: 11.2, rot: -9, depth: 1.16, tier: 1, edge: "right" },
  { key: "cardamom-2", x: 95, y: 23, w: 7.6, rot: 24, depth: 0.94, tier: 2, edge: "right" },

  // Center flanks framing Osgood tightly
  { key: "croissant-3", x: 5, y: 38, w: 9.8, rot: -32, depth: 0.98, tier: 2, edge: "left" },
  { key: "rye-1", x: 8, y: 54, w: 14.5, rot: -74, depth: 1.08, tier: 0, edge: "left" },
  { key: "lemon-1", x: 24, y: 49, w: 11.0, rot: 12, depth: 1.18, tier: 1, edge: "left" },
  { key: "chocolate-1", x: 76, y: 50, w: 11.0, rot: -11, depth: 1.18, tier: 1, edge: "right" },
  { key: "rye-2", x: 92, y: 42, w: 14.2, rot: 72, depth: 1.08, tier: 0, edge: "right" },
  { key: "handpie-1", x: 92, y: 63, w: 11.6, rot: -26, depth: 1.04, tier: 1, edge: "right" },

  // Lower-mid band
  { key: "cookie-2", x: 19, y: 69, w: 7.0, rot: -22, depth: 0.88, tier: 2, edge: "left" },
  { key: "challah-2", x: 32, y: 74, w: 15.2, rot: -14, depth: 1.12, tier: 1, edge: "bottom" },
  { key: "croissant-1", x: 48, y: 74, w: 11.2, rot: 8, depth: 1.0, tier: 2, edge: "bottom" },
  { key: "cardamom-1", x: 63, y: 72, w: 7.8, rot: -16, depth: 0.92, tier: 2, edge: "bottom" },
  { key: "milk-2", x: 76, y: 72, w: 11.4, rot: 15, depth: 1.08, tier: 1, edge: "right" },

  // Bottom band
  { key: "focaccia-2", x: 6, y: 79, w: 9.8, rot: 14, depth: 0.96, tier: 1, edge: "left" },
  { key: "pistachio-1", x: 18, y: 90, w: 7.6, rot: 22, depth: 0.9, tier: 2, edge: "bottom" },
  { key: "country-2", x: 38, y: 92, w: 11.8, rot: 16, depth: 1.15, tier: 0, edge: "bottom" },
  { key: "danish-2", x: 56, y: 90, w: 8.6, rot: -16, depth: 0.96, tier: 2, edge: "bottom" },
  { key: "baguette-2", x: 79, y: 90, w: 24, rot: -11, depth: 1.06, tier: 0, edge: "bottom" },
  { key: "handpie-2", x: 95, y: 84, w: 10.6, rot: 26, depth: 0.98, tier: 0, edge: "right" },
];

// Deterministic soft flour-dust motes drifting up through the morning light
const FLOUR_MOTES = Array.from({ length: 22 }, (_, i) => ({
  x: `${((i * 47 + 13) % 96) + 2}%`,
  size: `${2 + (i % 4)}px`,
  dur: `${5.5 + (i % 5) * 1.4}s`,
  delay: `${-((i * 0.7) % 6).toFixed(1)}s`,
  driftX: `${(i % 2 === 0 ? 1 : -1) * (16 + (i % 4) * 12)}px`,
  opacity: (0.2 + (i % 4) * 0.09).toFixed(2),
  color: i % 3 === 0 ? "rgba(255, 201, 31, 0.78)" : "rgba(255, 255, 255, 0.72)",
}));

// Deterministic micro specular sparkles riding along the lead water wave
const WAVE_SPARKLES = Array.from({ length: 42 }, (_, i) => ({
  angle: (i / 42) * Math.PI * 2 + ((i * 19) % 7) * 0.04,
  offset: ((i * 13) % 11) - 5,
  size: 1.3 + (i % 3) * 0.85,
  gold: i % 4 === 0,
  alpha: 0.35 + (i % 5) * 0.12,
}));

// Organic liquid ripple waves (delay s, duration s, peak alpha, crest width px, warm sun tint)
const WATER_WAVES = [
  { delay: 0.0, dur: 1.38, width: 34, alpha: 0.95, gold: true },
  { delay: 0.14, dur: 1.48, width: 26, alpha: 0.72, gold: false },
  { delay: 0.3, dur: 1.56, width: 20, alpha: 0.5, gold: false },
  { delay: 0.48, dur: 1.62, width: 15, alpha: 0.32, gold: false },
];

function getAtlasSpriteCss(atlasKey) {
  const coords = ATLAS.at[atlasKey];
  if (!coords) return {};
  const [x, y, cw, ch] = coords;
  return {
    aspectRatio: `${cw} / ${ch}`,
    backgroundSize: `${(ATLAS.w / cw) * 100}% ${(ATLAS.h / ch) * 100}%`,
    backgroundPosition: `${(x / (ATLAS.w - cw)) * 100}% ${(y / (ATLAS.h - ch)) * 100}%`,
  };
}

function preloadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = "async";
    const done = () => resolve();
    img.onload = () => {
      if (typeof img.decode === "function") {
        img.decode().catch(() => {}).finally(done);
      } else {
        done();
      }
    };
    img.onerror = done;
    img.src = src;
  });
}

function waitForFonts() {
  if (!document.fonts?.ready) return Promise.resolve();
  return Promise.race([
    document.fonts.ready.catch(() => {}),
    new Promise((resolve) => setTimeout(resolve, 2600)),
  ]);
}

const easeOutExpo = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
const easeInCubic = (t) => t * t * t;

// Renders organic multi-harmonic liquid ripples with trough shadows, refracted aqua body,
// directional top-left specular sunlight glints, and drifting droplets on a Retina Canvas2D.
function drawWaterWaves(ctx, vw, vh, maxDist, waveSec) {
  ctx.clearRect(0, 0, vw, vh);
  if (waveSec <= 0) return;

  const cx = vw * 0.5;
  const cy = vh * 0.5;
  const segments = 128;

  // Soft expanding luminous center pool on initial water drop
  const poolP = Math.min(1, waveSec / 0.55);
  if (poolP < 1) {
    const pr = 40 + easeOutCubic(poolP) * 260;
    const pg = ctx.createRadialGradient(cx, cy, pr * 0.1, cx, cy, pr);
    pg.addColorStop(0, `rgba(255, 255, 255, ${0.26 * (1 - poolP)})`);
    pg.addColorStop(0.45, `rgba(255, 218, 108, ${0.14 * (1 - poolP)})`);
    pg.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.arc(cx, cy, pr, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let wIdx = 0; wIdx < WATER_WAVES.length; wIdx++) {
    const cfg = WATER_WAVES[wIdx];
    const t = (waveSec - cfg.delay) / cfg.dur;
    if (t <= 0 || t >= 1) continue;

    const r = easeOutCubic(t) * maxDist * 1.32;
    // Fade in swiftly off the drop, then gently dissolve as the wave flattens out
    const env = Math.min(1, t * 6.5) * Math.pow(1 - t, 1.18) * cfg.alpha;
    const wobbleAmp = (4 + wIdx * 1.6) * (0.35 + t * 0.85);
    const freqA = 4 + wIdx;
    const freqB = 7 - (wIdx % 3);
    const phaseA = waveSec * (2.2 + wIdx * 0.4) + wIdx * 1.7;
    const phaseB = -waveSec * (1.8 + wIdx * 0.3) + wIdx * 2.3;

    const buildPath = (radiusOffset) => {
      ctx.beginPath();
      for (let s = 0; s <= segments; s++) {
        const ang = (s / segments) * Math.PI * 2;
        const wob =
          Math.sin(ang * freqA + phaseA) * wobbleAmp +
          Math.cos(ang * freqB + phaseB) * wobbleAmp * 0.45;
        const rr = Math.max(1, r + radiusOffset + wob);
        const px = cx + Math.cos(ang) * rr;
        const py = cy + Math.sin(ang) * rr;
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    };

    ctx.lineJoin = "round";

    // 1) Deep trailing trough shadow (creates genuine 3D height on cobalt water)
    buildPath(-cfg.width * 0.72);
    ctx.strokeStyle = `rgba(4, 18, 66, ${(0.34 * env).toFixed(3)})`;
    ctx.lineWidth = cfg.width * 1.2;
    ctx.stroke();

    // 2) Broad translucent aqua-blue wave body
    buildPath(-cfg.width * 0.08);
    ctx.strokeStyle = `rgba(128, 206, 255, ${(0.22 * env).toFixed(3)})`;
    ctx.lineWidth = cfg.width * 1.05;
    ctx.stroke();

    // 3) Warm sun-gold inner caustic band on the lead wave
    if (cfg.gold) {
      buildPath(cfg.width * 0.14);
      ctx.strokeStyle = `rgba(255, 212, 86, ${(0.34 * env).toFixed(3)})`;
      ctx.lineWidth = 6.5;
      ctx.stroke();
    }

    // 4) Crisp sunlit directional specular crest (brightest along the upper-left light source)
    const sheen = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    sheen.addColorStop(0, `rgba(255, 255, 255, ${(0.92 * env).toFixed(3)})`);
    sheen.addColorStop(0.32, `rgba(220, 240, 255, ${(0.55 * env).toFixed(3)})`);
    sheen.addColorStop(0.55, `rgba(255, 255, 255, ${(0.18 * env).toFixed(3)})`);
    sheen.addColorStop(0.82, `rgba(196, 232, 255, ${(0.42 * env).toFixed(3)})`);
    sheen.addColorStop(1, `rgba(255, 242, 190, ${(0.68 * env).toFixed(3)})`);

    buildPath(0);
    ctx.strokeStyle = sheen;
    ctx.lineWidth = Math.max(1.8, cfg.width * 0.18);
    ctx.stroke();

    // 5) Micro specular sparkle droplets drifting right along the leading wave crest
    if (wIdx === 0) {
      for (let d = 0; d < WAVE_SPARKLES.length; d++) {
        const sp = WAVE_SPARKLES[d];
        const ang = sp.angle + t * 0.16 * (d % 2 === 0 ? 1 : -1);
        const wob =
          Math.sin(ang * freqA + phaseA) * wobbleAmp +
          Math.cos(ang * freqB + phaseB) * wobbleAmp * 0.45;
        const sr = r + wob + sp.offset * (1 + t * 1.6);
        const sx = cx + Math.cos(ang) * sr;
        const sy = cy + Math.sin(ang) * sr;
        ctx.fillStyle = sp.gold
          ? `rgba(255, 224, 120, ${(sp.alpha * env).toFixed(3)})`
          : `rgba(255, 255, 255, ${(sp.alpha * env).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, sp.size * (0.85 + 0.5 * (1 - t)), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

export function Preloader({ menuStatus, view, onDone }) {
  const [fontsDone, setFontsDone] = useState(false);
  const [spriteDone, setSpriteDone] = useState(false);
  const [minElapsed, setMinElapsed] = useState(false);
  const [showSkip, setShowSkip] = useState(false);
  const [forcedExit, setForcedExit] = useState(false);
  const [phase, setPhase] = useState("gather"); // "gather" -> "ready" -> "zoom" -> "gone"

  const itemRefs = useRef([]);
  const centerRef = useRef(null);
  const waveCanvasRef = useRef(null);
  const phaseRef = useRef("gather");
  const spriteReadyRef = useRef(false);
  const readyAtRef = useRef(0);
  const zoomAtRef = useRef(0);

  const menuDone = menuStatus === "ready" || menuStatus === "error";
  const reducedMotion =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

  phaseRef.current = phase;
  spriteReadyRef.current = spriteDone;

  useEffect(() => {
    document.getElementById("boot-loader")?.remove();

    let alive = true;
    waitForFonts().then(() => alive && setFontsDone(true));
    preloadImage("/img/trays.webp").then(() => alive && setSpriteDone(true));

    const minTimer = setTimeout(() => alive && setMinElapsed(true), reducedMotion ? 160 : MIN_SHOW_MS);
    const skipTimer = setTimeout(() => alive && setShowSkip(true), SHOW_SKIP_MS);
    const capTimer = setTimeout(() => alive && setForcedExit(true), MAX_WAIT_MS);

    return () => {
      alive = false;
      clearTimeout(minTimer);
      clearTimeout(skipTimer);
      clearTimeout(capTimer);
    };
  }, []);

  // Single 60/120fps rAF loop:
  // 1) Crisp edge-in entry (each item glides straight from its own nearest screen edge — zero crossing, real movement)
  // 2) Living figure-8 float + cursor parallax & playful nudge
  // 3) High-DPI Canvas2D organic water waves synced to real crest lift & trough dip across all 30 pastries
  useEffect(() => {
    let raf = 0;
    let lastTs = performance.now();
    let vw = window.innerWidth;
    let vh = window.innerHeight;
    let maxDist = Math.hypot(vw, vh) * 0.54;
    let spriteShownAt = 0;
    let layoutCache = [];
    let waveCtx = null;

    let targetPx = 0;
    let targetPy = 0;
    let curPx = 0;
    let curPy = 0;
    let mouseX = -9999;
    let mouseY = -9999;

    const pushState = SPREAD_ITEMS.map(() => ({ x: 0, y: 0, r: 0 }));

    const computeLayout = () => {
      vw = window.innerWidth;
      vh = window.innerHeight;
      maxDist = Math.hypot(vw, vh) * 0.54;
      const mobile = vw < 640;
      const boost = mobile ? 1.55 : 1;

      const canvas = waveCanvasRef.current;
      if (canvas) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.round(vw * dpr);
        canvas.height = Math.round(vh * dpr);
        waveCtx = canvas.getContext("2d");
        if (waveCtx) waveCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }

      layoutCache = SPREAD_ITEMS.map((item, i) => {
        const tx = (item.x / 100) * vw;
        const ty = (item.y / 100) * vh;

        const dx = tx - vw * 0.5;
        const dy = ty - vh * 0.5;
        const dist = Math.hypot(dx, dy) || 1;
        const nx = dx / dist;
        const ny = dy / dist;

        const wPx = Math.min(vw * (mobile ? 0.46 : 0.3), (item.w * boost * vw) / 100);
        const el = itemRefs.current[i];
        if (el) el.style.width = `${wPx.toFixed(1)}px`;

        // Exact straight-in offset so every item starts cleanly outside its assigned edge (never crosses neighbors)
        const pad = wPx * 0.85 + 90;
        let inX = 0;
        let inY = 0;
        if (item.edge === "top") inY = -(ty + pad);
        else if (item.edge === "bottom") inY = vh - ty + pad;
        else if (item.edge === "left") inX = -(tx + pad);
        else inX = vw - tx + pad;

        // Clean tiered arrival rhythm: corners/anchors (0) -> mid breads (1) -> small pastries (2)
        const tierDelay = item.tier * 0.13 + (i % 4) * 0.035;

        return {
          tx,
          ty,
          nx,
          ny,
          dist,
          inX,
          inY,
          enterDelay: tierDelay,
          tiltIn: (i % 2 === 0 ? 1 : -1) * 14,
          exitPush: Math.max(vw, vh) * 0.62 + 240,
        };
      });
    };

    const onPointerMove = (e) => {
      mouseX = e.clientX;
      mouseY = e.clientY;
      targetPx = (e.clientX / Math.max(1, vw) - 0.5) * 2;
      targetPy = (e.clientY / Math.max(1, vh) - 0.5) * 2;
    };
    const onPointerLeave = () => {
      mouseX = -9999;
      mouseY = -9999;
      targetPx = 0;
      targetPy = 0;
    };

    computeLayout();
    window.addEventListener("resize", computeLayout, { passive: true });
    if (!reducedMotion) {
      window.addEventListener("pointermove", onPointerMove, { passive: true });
      window.addEventListener("pointerleave", onPointerLeave, { passive: true });
    }

    const tick = (now) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      const curPhase = phaseRef.current;

      if (spriteReadyRef.current && !spriteShownAt) spriteShownAt = now;
      if ((curPhase === "ready" || curPhase === "zoom") && !readyAtRef.current) readyAtRef.current = now;
      if (curPhase === "zoom" && !zoomAtRef.current) zoomAtRef.current = now;

      const damp = Math.min(1, dt * 6);
      curPx += (targetPx - curPx) * damp;
      curPy += (targetPy - curPy) * damp;

      // Render real organic water wave ripples onto Retina canvas once `ready` starts
      const waveSec = readyAtRef.current ? (now - readyAtRef.current) / 1000 : 0;
      if (waveCtx && !reducedMotion && waveSec > 0) {
        drawWaterWaves(waveCtx, vw, vh, maxDist, waveSec);
      }

      // Sync physical buoyancy radii with WATER_WAVES[0] and WATER_WAVES[1]
      const waveR1 = easeOutCubic(Math.min(1, waveSec / WATER_WAVES[0].dur)) * maxDist * 1.32;
      const waveR2 =
        waveSec > WATER_WAVES[1].delay
          ? easeOutCubic(Math.min(1, (waveSec - WATER_WAVES[1].delay) / WATER_WAVES[1].dur)) * maxDist * 1.32
          : -9999;
      const waveFade = Math.max(0, 1 - waveSec / 1.65);

      const zoomP =
        curPhase === "zoom"
          ? Math.min(1, (now - zoomAtRef.current) / ZOOM_EXIT_MS)
          : 0;
      const zoomEase = reducedMotion ? 0 : easeInCubic(zoomP);
      const tSec = now / 1000;

      if (centerRef.current && !reducedMotion && curPhase !== "zoom") {
        const cx = -curPx * 9;
        const cy = -curPy * 7;
        const cs = curPhase === "ready" ? 1.06 : 1;
        centerRef.current.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0) scale(${cs})`;
      } else if (centerRef.current && curPhase === "zoom") {
        centerRef.current.style.transform = "";
      }

      const repelRadius = Math.max(120, Math.min(vw, vh) * 0.2);

      for (let i = 0; i < SPREAD_ITEMS.length; i++) {
        const el = itemRefs.current[i];
        const slot = layoutCache[i];
        if (!el || !slot) continue;
        const item = SPREAD_ITEMS[i];

        if (!spriteShownAt) {
          el.style.opacity = "0";
          continue;
        }

        // 1) Crisp direct edge-in glide (easeOutExpo: fast purposeful arrival -> velvety rest, zero bounce/crossing)
        const elapsed = (now - spriteShownAt) / 1000 - slot.enterDelay;
        const enterRaw = Math.min(1, Math.max(0, elapsed / 0.78));
        const enter = reducedMotion ? 1 : easeOutExpo(enterRaw);
        const fadeIn = Math.min(1, enterRaw * 4.5);

        // 2) Living figure-8 float + slow organic sway
        const settle = Math.max(0, 1 - zoomP * 2);
        const driftX = reducedMotion
          ? 0
          : (Math.sin(tSec * 1.08 + i * 1.37) * 6 + Math.sin(tSec * 0.5 + i) * 3) * enter * settle;
        const driftY = reducedMotion
          ? 0
          : (Math.cos(tSec * 0.86 + i * 1.91) * 7 + Math.sin(tSec * 1.32 + i * 0.7) * 2.5) * enter * settle;
        const driftR = reducedMotion
          ? 0
          : Math.sin(tSec * 0.84 + i * 1.1) * 3.4 * enter * settle;

        // 3) Depth parallax + playful magnetic cursor nudge
        const parX = reducedMotion ? 0 : curPx * 16 * item.depth * settle;
        const parY = reducedMotion ? 0 : curPy * 13 * item.depth * settle;

        let targetRepX = 0;
        let targetRepY = 0;
        let targetRepR = 0;
        if (!reducedMotion && curPhase === "gather" && enterRaw > 0.75 && mouseX > -1000) {
          const rx = slot.tx + parX - mouseX;
          const ry = slot.ty + parY - mouseY;
          const dist = Math.hypot(rx, ry);
          if (dist < repelRadius && dist > 1) {
            const strength = Math.pow(1 - dist / repelRadius, 2);
            targetRepX = (rx / dist) * strength * 38;
            targetRepY = (ry / dist) * strength * 38;
            targetRepR = (rx > 0 ? 1 : -1) * strength * 12;
          }
        }
        const ps = pushState[i];
        ps.x += (targetRepX - ps.x) * Math.min(1, dt * 10);
        ps.y += (targetRepY - ps.y) * Math.min(1, dt * 10);
        ps.r += (targetRepR - ps.r) * Math.min(1, dt * 10);

        // 4) Real water-wave physics: swell on crest, slight dip in trough behind it, soft secondary echo wave
        let waveLift = 0;
        let waveTrough = 0;
        if (!reducedMotion && waveSec > 0 && waveFade > 0) {
          const d1 = slot.dist - waveR1;
          const crest1 = Math.exp(-Math.pow(d1 / 120, 2));
          const trough1 = Math.exp(-Math.pow((d1 + 115) / 100, 2)) * 0.35;
          const d2 = slot.dist - waveR2;
          const crest2 = waveR2 > 0 ? Math.exp(-Math.pow(d2 / 145, 2)) * 0.55 : 0;
          waveLift = (crest1 + crest2) * waveFade;
          waveTrough = trough1 * waveFade;
        }

        const inRem = 1 - enter;
        const exitDist = slot.exitPush * zoomEase * (0.9 + item.depth * 0.24);
        const radialWave = waveLift * 34 - waveTrough * 10;

        const x = slot.tx + slot.inX * inRem + slot.nx * (radialWave + exitDist) + driftX + parX + ps.x;
        const y = slot.ty + slot.inY * inRem + slot.ny * (radialWave + exitDist) + driftY + parY + ps.y;
        const rot =
          item.rot +
          slot.tiltIn * inRem +
          driftR +
          ps.r +
          (i % 2 === 0 ? 1 : -1) * waveLift * 8.5;

        const alivePulse = reducedMotion ? 1 : 1 + Math.sin(tSec * 1.4 + i * 0.9) * 0.025 * enter * settle;
        const scale =
          (reducedMotion ? 1 : 1.08 - 0.08 * enter) *
          alivePulse *
          (1 + waveLift * 0.2 - waveTrough * 0.06 + zoomEase * 0.92 * item.depth);
        const opacity = fadeIn * (1 - Math.max(0, (zoomP - 0.45) / 0.55));

        el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%) rotate(${rot.toFixed(1)}deg) scale(${scale.toFixed(3)})`;
        el.style.opacity = opacity.toFixed(3);
      }

      if (curPhase !== "gone") {
        raf = requestAnimationFrame(tick);
      }
    };

    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", computeLayout);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerleave", onPointerLeave);
    };
  }, [reducedMotion]);

  const assetsReady =
    forcedExit || (menuDone && fontsDone && (spriteDone || view !== "trays") && minElapsed);

  useEffect(() => {
    if (!assetsReady || phase !== "gather") return;
    if (reducedMotion) {
      setPhase("zoom");
      return;
    }
    setPhase("ready");
  }, [assetsReady, phase, reducedMotion]);

  useEffect(() => {
    if (phase !== "ready") return;
    const t = setTimeout(() => setPhase("zoom"), READY_HOLD_MS);
    return () => clearTimeout(t);
  }, [phase]);

  useEffect(() => {
    if (phase !== "zoom") return;
    const t = setTimeout(
      () => {
        setPhase("gone");
        onDone?.();
      },
      reducedMotion ? 220 : ZOOM_EXIT_MS,
    );
    return () => clearTimeout(t);
  }, [phase, onDone, reducedMotion]);

  if (phase === "gone") return null;

  const progress = Math.min(
    1,
    0.1 +
      (fontsDone ? 0.18 : 0) +
      (menuDone ? 0.34 : 0) +
      (spriteDone ? 0.28 : 0) +
      (assetsReady ? 0.1 : 0),
  );

  const statusText =
    phase === "ready" || phase === "zoom"
      ? menuStatus === "error"
        ? "Couldn\u2019t reach the oven"
        : "Fresh out of the oven"
      : !spriteDone
        ? "Setting out the bake\u2026"
        : !menuDone
          ? "Checking the trays\u2026"
          : "Almost ready\u2026";

  const isReady = phase === "ready" || phase === "zoom";
  const isZoom = phase === "zoom";

  return (
    <div
      class={`osgood-loader${isReady ? " is-ready" : ""}${isZoom ? " is-zoom" : ""}`}
      role="status"
      aria-live="polite"
      aria-label="Loading Osgood Bakery"
    >
      <div class="ol-aura" aria-hidden="true" />
      <canvas ref={waveCanvasRef} class="ol-wave-canvas" aria-hidden="true" />

      <div class="ol-motes" aria-hidden="true">
        {FLOUR_MOTES.map((m, i) => (
          <span
            key={i}
            class="ol-mote"
            style={{
              "--mx": m.x,
              "--ms": m.size,
              "--md": m.dur,
              "--ml": m.delay,
              "--mx2": m.driftX,
              "--mo": m.opacity,
              "--mc": m.color,
            }}
          />
        ))}
      </div>

      <div class="ol-field" aria-hidden="true">
        {SPREAD_ITEMS.map((item, idx) => (
          <span
            key={item.key}
            ref={(el) => {
              itemRefs.current[idx] = el;
            }}
            class="ol-item"
            style={getAtlasSpriteCss(item.key)}
          />
        ))}
      </div>

      <div ref={centerRef} class="ol-cushion">
        <div class="ol-wordmark" aria-label="Osgood">
          {WORDMARK.map((ch, i) => (
            <span key={i} class="ol-char" style={{ "--ci": String(i) }} aria-hidden="true">
              {ch}
            </span>
          ))}
        </div>
        <div class="ol-tagline">Bread &middot; Pastry &middot; Cakes</div>
        <div class="ol-progress" aria-hidden="true">
          <div class="ol-progress-fill" style={{ transform: `scaleX(${progress.toFixed(3)})` }} />
        </div>
        <p class="ol-status">{statusText}</p>
      </div>

      {showSkip && phase === "gather" && (
        <button type="button" class="ol-skip" onClick={() => setPhase("zoom")}>
          Skip
        </button>
      )}
    </div>
  );
}
