import { useEffect, useState } from "preact/hooks";
import { ATLAS } from "../lib/traysLayout.js";
import "./preloader.css";

const MAX_WAIT_MS = 9000;
const SHOW_SKIP_MS = 3200;
const MIN_REVOLVE_MS = 950;
const CIRCLE_HOLD_MS = 760;
const ZOOM_EXIT_MS = 780;

// All 15 bakery items pulled straight from the shared /img/trays.webp atlas + Posters PALETTE
const ORBIT_ITEMS = [
  { id: "country", key: "country-1", bg: "#ff4a2e", rs: 0.88, tilt: -8, itilt: 0, sw: "92%" },
  { id: "croissant", key: "croissant-1", bg: "#ffc91f", rs: 1.18, tilt: 7, itilt: -12, sw: "102%" },
  { id: "cardamom", key: "cardamom-1", bg: "#ff9fcd", rs: 0.94, tilt: -6, itilt: 8, sw: "86%" },
  { id: "danish", key: "danish-1", bg: "#9fe6c6", rs: 1.24, tilt: 9, itilt: -6, sw: "88%" },
  { id: "baguette", key: "baguette-1", bg: "#ffffff", rs: 1.04, tilt: -5, itilt: -30, sw: "120%" },
  { id: "pistachio", key: "pistachio-1", bg: "#007a55", rs: 0.86, tilt: 8, itilt: 10, sw: "88%" },
  { id: "milk", key: "milk-1", bg: "#ffc91f", rs: 1.15, tilt: -9, itilt: -8, sw: "98%" },
  { id: "focaccia", key: "focaccia-1", bg: "#ff4a2e", rs: 1.26, tilt: 6, itilt: 6, sw: "90%" },
  { id: "handpie", key: "handpie-1", bg: "#9fe6c6", rs: 0.92, tilt: -7, itilt: -10, sw: "102%" },
  { id: "cookie", key: "cookie-1", bg: "#ff9fcd", rs: 1.16, tilt: 10, itilt: 4, sw: "84%" },
  { id: "lemon", key: "lemon-1", bg: "#2a33cf", rs: 0.96, tilt: -6, itilt: 0, sw: "88%" },
  { id: "tart", key: "tart-1", bg: "#ffffff", rs: 1.22, tilt: 7, itilt: -4, sw: "88%" },
  { id: "chocolate", key: "chocolate-1", bg: "#ffc91f", rs: 0.9, tilt: -8, itilt: 6, sw: "88%" },
  { id: "rye", key: "rye-1", bg: "#007a55", rs: 1.18, tilt: 6, itilt: -14, sw: "104%" },
  { id: "challah", key: "challah-1", bg: "#ff4a2e", rs: 1.02, tilt: -7, itilt: -16, sw: "106%" },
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

export function Preloader({ menuStatus, view, onDone }) {
  const [fontsDone, setFontsDone] = useState(false);
  const [spriteDone, setSpriteDone] = useState(false);
  const [minElapsed, setMinElapsed] = useState(false);
  const [showSkip, setShowSkip] = useState(false);
  const [forcedExit, setForcedExit] = useState(false);
  const [phase, setPhase] = useState("revolve"); // "revolve" -> "circle" -> "zoom" -> "gone"

  const menuDone = menuStatus === "ready" || menuStatus === "error";
  const reducedMotion =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

  useEffect(() => {
    // Seamlessly replace the instant HTML boot screen
    document.getElementById("boot-loader")?.remove();

    let alive = true;
    waitForFonts().then(() => {
      if (alive) setFontsDone(true);
    });
    preloadImage("/img/trays.webp").then(() => {
      if (alive) setSpriteDone(true);
    });

    const minTimer = setTimeout(() => {
      if (alive) setMinElapsed(true);
    }, reducedMotion ? 150 : MIN_REVOLVE_MS);

    const skipTimer = setTimeout(() => {
      if (alive) setShowSkip(true);
    }, SHOW_SKIP_MS);

    const capTimer = setTimeout(() => {
      if (alive) setForcedExit(true);
    }, MAX_WAIT_MS);

    return () => {
      alive = false;
      clearTimeout(minTimer);
      clearTimeout(skipTimer);
      clearTimeout(capTimer);
    };
  }, []);

  const assetsReady =
    forcedExit || (menuDone && fontsDone && (spriteDone || view !== "trays") && minElapsed);

  useEffect(() => {
    if (!assetsReady || phase !== "revolve") return;
    if (reducedMotion) {
      setPhase("zoom");
      return;
    }
    setPhase("circle");
  }, [assetsReady, phase, reducedMotion]);

  useEffect(() => {
    if (phase !== "circle") return;
    const t = setTimeout(() => setPhase("zoom"), CIRCLE_HOLD_MS);
    return () => clearTimeout(t);
  }, [phase]);

  useEffect(() => {
    if (phase !== "zoom") return;
    const t = setTimeout(
      () => {
        setPhase("gone");
        onDone?.();
      },
      reducedMotion ? 200 : ZOOM_EXIT_MS,
    );
    return () => clearTimeout(t);
  }, [phase, onDone, reducedMotion]);

  if (phase === "gone") return null;

  const progress = Math.min(
    1,
    0.12 +
      (fontsDone ? 0.18 : 0) +
      (menuDone ? 0.35 : 0) +
      (spriteDone ? 0.25 : 0) +
      (assetsReady ? 0.1 : 0),
  );
  const pct = Math.round(progress * 100);

  const statusText =
    phase === "circle" || phase === "zoom"
      ? menuStatus === "error"
        ? "Couldn\u2019t reach the oven"
        : "Fresh out of the oven"
      : !menuDone
        ? "Checking the ovens\u2026"
        : !spriteDone
          ? "Pulling the trays\u2026"
          : "Gathering the bake\u2026";

  const isCircle = phase === "circle" || phase === "zoom";
  const isZoom = phase === "zoom";

  return (
    <div
      class={`osgood-loader${spriteDone ? " has-sprite" : ""}${isCircle ? " is-circle" : ""}${isZoom ? " is-zoom" : ""}`}
      role="status"
      aria-live="polite"
      aria-label="Loading Osgood Bakery"
    >
      <span class="ol-stamp ol-stamp-tl" aria-hidden="true">
        Small-batch bakery
      </span>
      <span class="ol-stamp ol-stamp-tr" aria-hidden="true">
        15 daily bakes
      </span>

      <div class="ol-stage">
        <div class="ol-guide" aria-hidden="true" />

        <div class="ol-orbit" aria-hidden="true">
          {ORBIT_ITEMS.map((item, idx) => {
            const angle = (idx / ORBIT_ITEMS.length) * 360;
            return (
              <div
                key={item.id}
                class="ol-spoke"
                style={{
                  "--a": `${angle.toFixed(1)}deg`,
                  "--rs": String(item.rs),
                  "--tilt": `${item.tilt}deg`,
                  "--itilt": `${item.itilt}deg`,
                  "--bg": item.bg,
                  "--sw": item.sw,
                  "--d": `${idx * 34}ms`,
                }}
              >
                <div class="ol-arm">
                  <div class="ol-counter">
                    <div class="ol-chip">
                      <span class="ol-chip-dot" />
                      <span class="ol-sprite" style={getAtlasSpriteCss(item.key)} />
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div class="ol-center">
          <svg class="ol-ring-svg" viewBox="0 0 240 240" aria-hidden="true">
            <defs>
              <path
                id="ol-text-circle"
                d="M 120,120 m -92,0 a 92,92 0 1,1 184,0 a 92,92 0 1,1 -184,0"
              />
            </defs>
            <text>
              <textPath href="#ol-text-circle" startOffset="0%" textLength="562">
                BREAD • PASTRY • WHOLE CAKES • BAKED FRESH DAILY •
              </textPath>
            </text>
          </svg>
          <div class="ol-wordmark">Osgood</div>
          <div class="ol-sub">Bakery &amp; Caf&eacute;</div>
        </div>
      </div>

      <div class="ol-hud">
        <div class="ol-track" aria-hidden="true">
          <div class="ol-fill" style={{ transform: `scaleX(${progress.toFixed(3)})` }} />
        </div>
        <div class="ol-meta">
          <span>{statusText}</span>
          <span>{pct}%</span>
        </div>
        {showSkip && phase === "revolve" && (
          <button
            type="button"
            class="ol-skip"
            onClick={() => setPhase("zoom")}
          >
            Skip intro
          </button>
        )}
      </div>
    </div>
  );
}
