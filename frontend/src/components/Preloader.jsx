import { useEffect, useRef, useState } from "preact/hooks";
import { ATLAS } from "../lib/traysLayout.js";
import "./preloader.css";

const MAX_WAIT_MS = 9000;
const SHOW_SKIP_MS = 3500;
const MIN_SHOW_MS = 1650;
const READY_HOLD_MS = 560;
const ZOOM_EXIT_MS = 820;

const WORDMARK = [..."Osgood"];

// 30 distinct real bakery photos from /img/trays.webp (-1, -2, -3 variants), art-directed edge-to-edge
const SPREAD_ITEMS = [
  // Top band
  { key: "baguette-1", x: 19, y: 8, w: 23, rot: -10, depth: 1.05, delay: 0.04, arc: -90 },
  { key: "country-1", x: 37, y: 11, w: 11.2, rot: -14, depth: 1.15, delay: 0.1, arc: 80 },
  { key: "croissant-2", x: 52, y: 12, w: 10.6, rot: 16, depth: 0.95, delay: 0.16, arc: -70 },
  { key: "focaccia-1", x: 66, y: 9, w: 9.6, rot: -8, depth: 1.0, delay: 0.08, arc: 85 },
  { key: "challah-1", x: 82, y: 11, w: 15.8, rot: 14, depth: 1.12, delay: 0.14, arc: -85 },
  { key: "country-3", x: 96, y: 6, w: 10.8, rot: 22, depth: 0.92, delay: 0.22, arc: 65 },

  // Upper-mid band
  { key: "danish-1", x: 6, y: 24, w: 8.6, rot: -18, depth: 0.96, delay: 0.12, arc: 95 },
  { key: "milk-1", x: 21, y: 27, w: 11.6, rot: 11, depth: 1.1, delay: 0.06, arc: -95 },
  { key: "pistachio-2", x: 35, y: 29, w: 7.4, rot: -12, depth: 0.88, delay: 0.2, arc: 72 },
  { key: "cookie-3", x: 49, y: 27, w: 6.4, rot: -10, depth: 0.85, delay: 0.24, arc: -64 },
  { key: "cookie-1", x: 63, y: 27, w: 6.8, rot: 19, depth: 0.9, delay: 0.18, arc: 76 },
  { key: "tart-1", x: 77, y: 29, w: 11.2, rot: -9, depth: 1.16, delay: 0.08, arc: -88 },
  { key: "cardamom-2", x: 95, y: 23, w: 7.6, rot: 24, depth: 0.94, delay: 0.26, arc: 70 },

  // Center flanks framing Osgood tightly
  { key: "croissant-3", x: 5, y: 38, w: 9.8, rot: -32, depth: 0.98, delay: 0.28, arc: -82 },
  { key: "rye-1", x: 8, y: 54, w: 14.5, rot: -74, depth: 1.08, delay: 0.06, arc: 100 },
  { key: "lemon-1", x: 24, y: 49, w: 11.0, rot: 12, depth: 1.18, delay: 0.12, arc: -92 },
  { key: "chocolate-1", x: 76, y: 50, w: 11.0, rot: -11, depth: 1.18, delay: 0.1, arc: 92 },
  { key: "rye-2", x: 92, y: 42, w: 14.2, rot: 72, depth: 1.08, delay: 0.16, arc: -100 },
  { key: "handpie-1", x: 92, y: 63, w: 11.6, rot: -26, depth: 1.04, delay: 0.22, arc: 84 },

  // Lower-mid band
  { key: "cookie-2", x: 19, y: 69, w: 7.0, rot: -22, depth: 0.88, delay: 0.2, arc: 72 },
  { key: "challah-2", x: 32, y: 74, w: 15.2, rot: -14, depth: 1.12, delay: 0.08, arc: -94 },
  { key: "croissant-1", x: 48, y: 74, w: 11.2, rot: 8, depth: 1.0, delay: 0.16, arc: 80 },
  { key: "cardamom-1", x: 63, y: 72, w: 7.8, rot: -16, depth: 0.92, delay: 0.24, arc: -68 },
  { key: "milk-2", x: 76, y: 72, w: 11.4, rot: 15, depth: 1.08, delay: 0.14, arc: 90 },

  // Bottom band
  { key: "focaccia-2", x: 6, y: 79, w: 9.8, rot: 14, depth: 0.96, delay: 0.18, arc: -76 },
  { key: "pistachio-1", x: 18, y: 90, w: 7.6, rot: 22, depth: 0.9, delay: 0.26, arc: 74 },
  { key: "country-2", x: 38, y: 92, w: 11.8, rot: 16, depth: 1.15, delay: 0.04, arc: -86 },
  { key: "danish-2", x: 56, y: 90, w: 8.6, rot: -16, depth: 0.96, delay: 0.2, arc: 82 },
  { key: "baguette-2", x: 79, y: 90, w: 24, rot: -11, depth: 1.06, delay: 0.06, arc: -96 },
  { key: "handpie-2", x: 95, y: 84, w: 10.6, rot: 26, depth: 0.98, delay: 0.12, arc: 78 },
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

const easeOutBackSoft = (t) => {
  const c1 = 1.35;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};
const easeInCubic = (t) => t * t * t;

export function Preloader({ menuStatus, view, onDone }) {
  const [fontsDone, setFontsDone] = useState(false);
  const [spriteDone, setSpriteDone] = useState(false);
  const [minElapsed, setMinElapsed] = useState(false);
  const [showSkip, setShowSkip] = useState(false);
  const [forcedExit, setForcedExit] = useState(false);
  const [phase, setPhase] = useState("gather"); // "gather" -> "ready" -> "zoom" -> "gone"

  const itemRefs = useRef([]);
  const centerRef = useRef(null);
  const phaseRef = useRef("gather");
  const spriteReadyRef = useRef(false);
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

  // Single 60/120fps rAF loop: curved edge swoop -> figure-8 float + cursor parallax/repulsion -> spiral zoom exit
  useEffect(() => {
    let raf = 0;
    let lastTs = performance.now();
    let vw = window.innerWidth;
    let vh = window.innerHeight;
    let spriteShownAt = 0;
    let layoutCache = [];

    // Smooth pointer state (normalized -1..1 for parallax, raw px for playful proximity nudge)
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
      const mobile = vw < 640;
      const boost = mobile ? 1.55 : 1;
      const maxEdgePush = Math.max(vw, vh) * 0.44 + 260;

      layoutCache = SPREAD_ITEMS.map((item, i) => {
        const tx = (item.x / 100) * vw;
        const ty = (item.y / 100) * vh;

        const dx = item.x - 50;
        const dy = item.y - 50;
        const len = Math.hypot(dx, dy) || 1;
        const nx = dx / len;
        const ny = dy / len;

        const wPx = Math.min(vw * (mobile ? 0.46 : 0.3), (item.w * boost * vw) / 100);
        const el = itemRefs.current[i];
        if (el) el.style.width = `${wPx.toFixed(1)}px`;

        return {
          tx,
          ty,
          nx,
          ny,
          // Perpendicular unit vector gives each swoop a graceful curved arc instead of a stiff straight line
          px: -ny,
          py: nx,
          ox: nx * maxEdgePush,
          oy: ny * maxEdgePush,
          spinIn: (i % 2 === 0 ? 1 : -1) * (24 + (i % 5) * 8),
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

      if (spriteReadyRef.current && !spriteShownAt) {
        spriteShownAt = now;
      }
      if (curPhase === "zoom" && !zoomAtRef.current) {
        zoomAtRef.current = now;
      }

      // Smoothly damp global parallax tilt
      const damp = Math.min(1, dt * 6);
      curPx += (targetPx - curPx) * damp;
      curPy += (targetPy - curPy) * damp;

      const zoomP =
        curPhase === "zoom"
          ? Math.min(1, (now - zoomAtRef.current) / ZOOM_EXIT_MS)
          : 0;
      const zoomEase = reducedMotion ? 0 : easeInCubic(zoomP);
      const tSec = now / 1000;

      // Subtle opposite parallax shift on the wordmark cushion while floating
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

        const elapsed = (now - spriteShownAt) / 1000 - item.delay;
        const enterRaw = Math.min(1, Math.max(0, elapsed / (0.68 / item.depth)));
        const enter = reducedMotion ? 1 : easeOutBackSoft(enterRaw);
        const arcAmount = reducedMotion ? 0 : item.arc * Math.sin(Math.min(1, enterRaw) * Math.PI);

        // Richer living figure-8 float + playful slow sway once landed
        const settle = Math.max(0, 1 - zoomP * 2);
        const driftX = reducedMotion
          ? 0
          : (Math.sin(tSec * 1.15 + i * 1.37) * 8 + Math.sin(tSec * 0.55 + i) * 4) * enterRaw * settle;
        const driftY = reducedMotion
          ? 0
          : (Math.cos(tSec * 0.92 + i * 1.91) * 9 + Math.sin(tSec * 1.4 + i * 0.7) * 3) * enterRaw * settle;
        const driftR = reducedMotion
          ? 0
          : (Math.sin(tSec * 0.9 + i * 1.1) * 4.8) * enterRaw * settle;

        // Global depth parallax + magnetic playful nudge away from cursor
        const parX = reducedMotion ? 0 : curPx * 18 * item.depth * settle;
        const parY = reducedMotion ? 0 : curPy * 14 * item.depth * settle;

        let targetRepX = 0;
        let targetRepY = 0;
        let targetRepR = 0;
        if (!reducedMotion && curPhase !== "zoom" && enterRaw > 0.7 && mouseX > -1000) {
          const rx = slot.tx + parX - mouseX;
          const ry = slot.ty + parY - mouseY;
          const dist = Math.hypot(rx, ry);
          if (dist < repelRadius && dist > 1) {
            const strength = Math.pow(1 - dist / repelRadius, 2);
            targetRepX = (rx / dist) * strength * 42;
            targetRepY = (ry / dist) * strength * 42;
            targetRepR = ((rx > 0 ? 1 : -1) * strength) * 14;
          }
        }
        const ps = pushState[i];
        ps.x += (targetRepX - ps.x) * Math.min(1, dt * 10);
        ps.y += (targetRepY - ps.y) * Math.min(1, dt * 10);
        ps.r += (targetRepR - ps.r) * Math.min(1, dt * 10);

        // Swoop in on curved arc -> live floating spread -> spiral zoom outward past camera
        const fromX = slot.ox * (1 - enter) + slot.px * arcAmount;
        const fromY = slot.oy * (1 - enter) + slot.py * arcAmount;
        const outMult = 1.18 * item.depth;
        const spiralOut = reducedMotion ? 0 : (i % 2 === 0 ? 1 : -1) * 90 * zoomEase;
        const outX = slot.ox * zoomEase * outMult + slot.px * spiralOut;
        const outY = slot.oy * zoomEase * outMult + slot.py * spiralOut;

        const x = slot.tx + fromX + outX + driftX + parX + ps.x;
        const y = slot.ty + fromY + outY + driftY + parY + ps.y;
        const rot =
          item.rot +
          slot.spinIn * (1 - enter) +
          driftR +
          ps.r +
          slot.spinIn * 0.65 * zoomEase;

        // Soft squash-free breathing pulse + depth zoom exit
        const alivePulse = reducedMotion ? 1 : 1 + Math.sin(tSec * 1.45 + i * 0.9) * 0.035 * enterRaw * settle;
        const scale =
          (reducedMotion ? 1 : 0.68 + 0.32 * Math.min(1.08, enter)) *
          alivePulse *
          (1 + zoomEase * 1.38 * item.depth);

        const opacity =
          Math.min(1, enterRaw * 1.55) *
          (1 - Math.max(0, (zoomP - 0.5) / 0.5));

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
      <div class="ol-burst" aria-hidden="true" />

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
