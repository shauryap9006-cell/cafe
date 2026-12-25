import { useEffect, useRef, useState } from "preact/hooks";
import { ATLAS } from "../lib/traysLayout.js";
import "./preloader.css";

const MAX_WAIT_MS = 9000;
const SHOW_SKIP_MS = 3500;
const MIN_SHOW_MS = 1450;
const READY_HOLD_MS = 420;
const ZOOM_EXIT_MS = 780;

// 30 distinct real bakery photos from /img/trays.webp (-1, -2, -3 variants), art-directed edge-to-edge
// Positions (x, y) are viewport percentages; center pocket around (50, 50) stays clean for Osgood.
// `w` is desktop vw width (auto-boosted on portrait mobile). `depth` drives fly-in timing & exit parallax.
const SPREAD_ITEMS = [
  // Top band
  { key: "baguette-1", x: 19, y: 8, w: 23, rot: -10, depth: 1.05, delay: 0.04 },
  { key: "country-1", x: 37, y: 11, w: 11.2, rot: -14, depth: 1.15, delay: 0.1 },
  { key: "croissant-2", x: 52, y: 12, w: 10.6, rot: 16, depth: 0.95, delay: 0.16 },
  { key: "focaccia-1", x: 66, y: 9, w: 9.6, rot: -8, depth: 1.0, delay: 0.08 },
  { key: "challah-1", x: 82, y: 11, w: 15.8, rot: 14, depth: 1.12, delay: 0.14 },
  { key: "country-3", x: 96, y: 6, w: 10.8, rot: 22, depth: 0.92, delay: 0.22 },

  // Upper-mid band
  { key: "danish-1", x: 6, y: 24, w: 8.6, rot: -18, depth: 0.96, delay: 0.12 },
  { key: "milk-1", x: 21, y: 27, w: 11.6, rot: 11, depth: 1.1, delay: 0.06 },
  { key: "pistachio-2", x: 35, y: 29, w: 7.4, rot: -12, depth: 0.88, delay: 0.2 },
  { key: "cookie-3", x: 49, y: 27, w: 6.4, rot: -10, depth: 0.85, delay: 0.24 },
  { key: "cookie-1", x: 63, y: 27, w: 6.8, rot: 19, depth: 0.9, delay: 0.18 },
  { key: "tart-1", x: 77, y: 29, w: 11.2, rot: -9, depth: 1.16, delay: 0.08 },
  { key: "cardamom-2", x: 95, y: 23, w: 7.6, rot: 24, depth: 0.94, delay: 0.26 },

  // Center flanks framing Osgood tightly
  { key: "croissant-3", x: 5, y: 38, w: 9.8, rot: -32, depth: 0.98, delay: 0.28 },
  { key: "rye-1", x: 8, y: 54, w: 14.5, rot: -74, depth: 1.08, delay: 0.06 },
  { key: "lemon-1", x: 24, y: 49, w: 11.0, rot: 12, depth: 1.18, delay: 0.12 },
  { key: "chocolate-1", x: 76, y: 50, w: 11.0, rot: -11, depth: 1.18, delay: 0.1 },
  { key: "rye-2", x: 92, y: 42, w: 14.2, rot: 72, depth: 1.08, delay: 0.16 },
  { key: "handpie-1", x: 92, y: 63, w: 11.6, rot: -26, depth: 1.04, delay: 0.22 },

  // Lower-mid band
  { key: "cookie-2", x: 19, y: 69, w: 7.0, rot: -22, depth: 0.88, delay: 0.2 },
  { key: "challah-2", x: 32, y: 74, w: 15.2, rot: -14, depth: 1.12, delay: 0.08 },
  { key: "croissant-1", x: 48, y: 74, w: 11.2, rot: 8, depth: 1.0, delay: 0.16 },
  { key: "cardamom-1", x: 63, y: 72, w: 7.8, rot: -16, depth: 0.92, delay: 0.24 },
  { key: "milk-2", x: 76, y: 72, w: 11.4, rot: 15, depth: 1.08, delay: 0.14 },

  // Bottom band
  { key: "focaccia-2", x: 6, y: 79, w: 9.8, rot: 14, depth: 0.96, delay: 0.18 },
  { key: "pistachio-1", x: 18, y: 90, w: 7.6, rot: 22, depth: 0.9, delay: 0.26 },
  { key: "country-2", x: 38, y: 92, w: 11.8, rot: 16, depth: 1.15, delay: 0.04 },
  { key: "danish-2", x: 56, y: 90, w: 8.6, rot: -16, depth: 0.96, delay: 0.2 },
  { key: "baguette-2", x: 79, y: 90, w: 24, rot: -11, depth: 1.06, delay: 0.06 },
  { key: "handpie-2", x: 95, y: 84, w: 10.6, rot: 26, depth: 0.98, delay: 0.12 },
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

const easeOutBackSoft = (t) => {
  const c1 = 1.1;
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

  // Single 60/120fps rAF loop: fly in from all screen edges -> soft living flat-lay -> zoom out past edges
  useEffect(() => {
    let raf = 0;
    let vw = window.innerWidth;
    let vh = window.innerHeight;
    let spriteShownAt = 0;
    let layoutCache = [];

    const computeLayout = () => {
      vw = window.innerWidth;
      vh = window.innerHeight;
      const mobile = vw < 640;
      const boost = mobile ? 1.55 : 1;
      const maxEdgePush = Math.max(vw, vh) * 0.42 + 240;

      layoutCache = SPREAD_ITEMS.map((item, i) => {
        const tx = (item.x / 100) * vw;
        const ty = (item.y / 100) * vh;

        // Push outward past the nearest viewport edge so every item enters from outside its own direction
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
          ox: nx * maxEdgePush,
          oy: ny * maxEdgePush,
          spinIn: (i % 2 === 0 ? 1 : -1) * (18 + (i % 5) * 6),
        };
      });
    };

    computeLayout();
    window.addEventListener("resize", computeLayout, { passive: true });

    const tick = (now) => {
      const curPhase = phaseRef.current;
      if (spriteReadyRef.current && !spriteShownAt) {
        spriteShownAt = now;
      }
      if (curPhase === "zoom" && !zoomAtRef.current) {
        zoomAtRef.current = now;
      }

      const zoomP =
        curPhase === "zoom"
          ? Math.min(1, (now - zoomAtRef.current) / ZOOM_EXIT_MS)
          : 0;
      const zoomEase = reducedMotion ? 0 : easeInCubic(zoomP);
      const tSec = now / 1000;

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

        // Soft organic breathing float once landed, calming as zoom takes over
        const settleFactor = Math.max(0, 1 - zoomP * 2);
        const driftX = reducedMotion ? 0 : Math.sin(tSec * 0.9 + i * 1.37) * 5 * enterRaw * settleFactor;
        const driftY = reducedMotion ? 0 : Math.cos(tSec * 0.78 + i * 1.91) * 6 * enterRaw * settleFactor;
        const driftR = reducedMotion ? 0 : Math.sin(tSec * 0.72 + i * 1.1) * 2.2 * enterRaw * settleFactor;

        // Fly in from edge vector -> rest on spread -> zoom back out with depth parallax
        const fromX = slot.ox * (1 - enter);
        const fromY = slot.oy * (1 - enter);
        const outMult = 1.15 * item.depth;
        const outX = slot.ox * zoomEase * outMult;
        const outY = slot.oy * zoomEase * outMult;

        const x = slot.tx + fromX + outX + driftX;
        const y = slot.ty + fromY + outY + driftY;
        const rot = item.rot + slot.spinIn * (1 - enter) + driftR + slot.spinIn * 0.35 * zoomEase;
        const scale =
          (reducedMotion ? 1 : 0.72 + 0.28 * Math.min(1.06, enter)) *
          (1 + zoomEase * 1.25 * item.depth);

        const opacity =
          Math.min(1, enterRaw * 1.45) *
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

      <div class="ol-cushion">
        <div class="ol-wordmark">Osgood</div>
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
