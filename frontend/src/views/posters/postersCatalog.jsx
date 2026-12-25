import { useEffect, useRef } from "preact/hooks";
import { formatDaysSummary, joinList } from "../../lib/format.js";
import { paintHalftone } from "../../lib/halftone.js";
import { getAvailability } from "../../store.js";

export const FONT = '"Bagel Fat One"';
let cachedCtx = null;

function getMeasureCtx() {
  if (!cachedCtx && typeof document !== "undefined") {
    cachedCtx = document.createElement("canvas").getContext("2d");
  }
  return cachedCtx;
}

export function fitFont(text, targetW, maxSize = Infinity) {
  const ctx = getMeasureCtx();
  if (!ctx) return Math.min(maxSize, 48);
  ctx.font = `100px ${FONT}`;
  const w = ctx.measureText(text).width || 1;
  return Math.min(maxSize, (targetW / w) * 100);
}

export function measureGlyph(ch, size) {
  const ctx = getMeasureCtx();
  if (!ctx) return { left: 0, width: size * 0.6, height: size * 0.7, dip: size * 0.1 };
  ctx.font = `100px ${FONT}`;
  const m = ctx.measureText(ch);
  const scale = size / 100;
  return {
    left: -m.actualBoundingBoxLeft * scale,
    width: (m.actualBoundingBoxLeft + m.actualBoundingBoxRight) * scale,
    height: (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) * scale,
    dip: m.actualBoundingBoxDescent * scale,
  };
}

export function textWidth(text, size) {
  const ctx = getMeasureCtx();
  if (!ctx) return text.length * size * 0.55;
  ctx.font = `${size}px ${FONT}`;
  return ctx.measureText(text).width;
}

export const PALETTE = {
  red: "#ff4a2e",
  blue: "#2a33cf",
  sun: "#ffc91f",
  pink: "#ff9fcd",
  green: "#007a55",
  mint: "#9fe6c6",
  black: "#1a1418",
  white: "#ffffff",
};
const { red: R, blue: B, sun: S, pink: PK, green: G, mint: MN, black: K, white: WH } = PALETTE;
export const DARK_FLOODS = new Set([B, K, G]);

export function BreadCanvas({ id, x, y, width, turn = 0, cell = 5, angle = 22, flat, ink, slip = 3, ready = true, style }) {
  const ref = useRef();
  useEffect(() => {
    if (ready && ref.current) {
      paintHalftone(ref.current, { id, width, cell, angle, flat, ink, slip });
    }
  }, [ready, id, width, cell, angle, flat, ink, slip]);

  return (
    <canvas
      ref={ref}
      class="bread"
      aria-hidden="true"
      style={{
        left: `${x}px`,
        top: `${y}px`,
        width: `${width + 24}px`,
        transform: `translate(-50%, -50%) rotate(${turn}deg)`,
        ...style,
      }}
    />
  );
}

export function FatText({ children, x, y, size, ink, turn = 0, mid, over, style }) {
  return (
    <span
      class={`fat${over ? " is-over" : ""}`}
      aria-hidden="true"
      style={{
        left: `${x}px`,
        top: `${y}px`,
        fontSize: `${size}px`,
        color: ink,
        transform: `${turn ? `rotate(${turn}deg) ` : ""}${mid ? "translate(-50%, -.936em)" : "translate(0, -.936em)"}`,
        ...style,
      }}
    >
      {children}
    </span>
  );
}

function RingText({ words, cx, cy, r, size, ink, from = 0, times }) {
  let str = words;
  let fs = size;
  if (times) {
    str = words.repeat(times);
    const gap = 0.012;
    const sum = [...str].reduce((acc, ch) => acc + textWidth(ch, 100) / 100 + gap, 0);
    fs = (2 * Math.PI * r) / sum;
  }
  let deg = from;
  return (
    <>
      {[...str].map((ch, idx) => {
        const w = textWidth(ch, fs);
        const half = (w / 2 / r) * (180 / Math.PI);
        const at = deg + half;
        deg += half * 2 + ((fs * 0.012) / r) * 57.3;
        const rad = ((at - 90) * Math.PI) / 180;
        return (
          <span
            key={idx}
            class="fat"
            aria-hidden="true"
            style={{
              left: `${cx + r * Math.cos(rad)}px`,
              top: `${cy + r * Math.sin(rad)}px`,
              fontSize: `${fs}px`,
              color: ink,
              transform: `translate(-50%, -.936em) rotate(${at}deg)`,
              transformOrigin: "50% .936em",
            }}
          >
            {ch === " " ? "\u00a0" : ch}
          </span>
        );
      })}
    </>
  );
}

export const POSTERS = [
  {
    id: "country", flood: R, type: K,
    art: ({ W, H, tall, ready }) => {
      const topSize = tall ? fitFont("Country", W * 0.95) : Math.min(fitFont("Country", W * 0.8), H * 0.62);
      const topY = tall ? Math.max(H * 0.2, topSize * 0.8) : topSize * 0.84;
      const botY = tall ? Math.min(topY + (H - topY) * 0.78, H - 112) : H * 0.985;
      const mult = tall ? 1.45 : 1.1;
      const lBox = measureGlyph("l", 1);
      const oScale = (lBox.height * mult) / measureGlyph("o", 1).height;
      const lafW = textWidth("l", 1) + textWidth("af", 1);
      const loSize = Math.min((W * 0.95) / (lafW + textWidth("o", oScale)), ((botY - topY) * 0.93) / (lBox.height * mult));
      const oSize = loSize * oScale;
      const oBox = measureGlyph("o", oSize);
      let startX = W * (tall ? 0.5 : 0.975) - (loSize * lafW + textWidth("o", oSize)) / (tall ? 2 : 1);
      const oY = botY - oBox.dip + lBox.dip * loSize;
      const oCX = startX + textWidth("l", loSize) + oBox.left + oBox.width / 2;
      if (!tall) {
        const yBox = measureGlyph("y", topSize);
        const target = { x: W * 0.02 + textWidth("Countr", topSize) + yBox.left + topSize * 0.12, y: topY + yBox.dip - topSize * 0.12 };
        const rad = oBox.height / 2 + topSize * 0.16;
        const dy = oY + oBox.dip - oBox.height / 2 - target.y;
        if (dy < rad) startX -= Math.max(0, oCX + Math.sqrt(rad * rad - dy * dy) - target.x);
      }
      const oX = startX + textWidth("l", loSize);
      return (
        <>
          <FatText x={W * 0.02} y={topY} size={topSize} ink={K}>Country</FatText>
          <FatText x={startX} y={botY} size={loSize} ink={K}>l</FatText>
          <FatText x={oX} y={oY} size={oSize} ink={K}>o</FatText>
          <FatText x={oX + textWidth("o", oSize)} y={botY} size={loSize} ink={K}>af</FatText>
          <BreadCanvas id="country" x={oX + oBox.left + oBox.width / 2} y={oY + oBox.dip - oBox.height / 2} width={Math.min(oBox.width, oBox.height) * 0.87} flat={S} ink={K} cell={tall ? 3.6 : 4.6} ready={ready} />
        </>
      );
    },
  },
  {
    id: "rye", flood: MN, type: K,
    art: ({ W, H, tall, ready }) => {
      const seeds = Array.from({ length: tall ? 90 : 150 }, (_, i) => ({
        x: ((i * 0.61803) % 1) * W,
        y: ((((i * 0.7548776 + 0.3) % 1) * 1.1) - 0.1) * H,
        r: (i * 137) % 360,
        k: 7 + ((i * 29) % 9),
      }));
      const sz = tall ? fitFont("Seeded", W * 0.94) : Math.min(H * 0.42, W * 0.2);
      return (
        <>
          <svg class="drawn" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
            {seeds.map((s, i) => (
              <path key={i} d={`M0 ${-s.k * 1.5}C${s.k} ${-s.k * 0.4} ${s.k * 0.8} ${s.k} 0 ${s.k}S${-s.k} ${-s.k * 0.4} 0 ${-s.k * 1.5}Z`} transform={`translate(${s.x} ${s.y}) rotate(${s.r})`} fill={i % 4 ? G : WH} />
            ))}
          </svg>
          <BreadCanvas id="rye" x={tall ? W * 0.5 : W * 0.6} y={H * 0.52} width={tall ? H * 0.98 : W * 0.78} turn={tall ? -62 : -19} flat={WH} ink={G} cell={tall ? 4.3 : 5.8} ready={ready} />
          <FatText x={W * 0.03} y={sz * (tall ? 0.82 : 0.86)} size={sz} ink={R}>Seeded</FatText>
          <FatText x={tall ? W * 0.96 - textWidth("rye", sz * 1.5) : W * 0.03} y={tall ? H * 0.92 : H * 0.95} size={sz * (tall ? 1.5 : 1.3)} ink={R}>rye</FatText>
        </>
      );
    },
  },
  {
    id: "baguette", flood: S, type: K,
    art: ({ W, H, tall, ready }) => {
      const ang = tall ? 68 : Math.atan2(H * 0.78, W) * 57.3;
      const bw = tall ? H * 1.12 : Math.hypot(W, H) * 1.06;
      const unit = bw * (tall ? 0.128 : 0.135);
      return (
        <div class="turned" style={{ left: `${W / 2}px`, top: `${H / 2 + (tall ? 20 : 0)}px`, transform: `rotate(${-ang}deg)` }}>
          <FatText x={0} y={-unit * 0.62} size={unit * 1.2} ink={R} mid>baguette, baguette</FatText>
          <BreadCanvas id="baguette" x={0} y={0} width={bw} flat={WH} ink={K} cell={tall ? 3.6 : 4.3} ready={ready} />
          <FatText x={0} y={unit * 1.42} size={unit * 1.2} ink={R} mid>baguette, baguette</FatText>
        </div>
      );
    },
  },
  {
    id: "milk", flood: PK, type: K, strip: K,
    art: ({ W, H, tall, ready }) => {
      if (tall) {
        const bw = H * 0.98;
        const sz = W * 0.46;
        return (
          <>
            <BreadCanvas id="milk" x={W / 2} y={H / 2} width={bw} turn={-90} flat={WH} ink={R} cell={4.2} ready={ready} />
            {[-1, 0, 1].map((d) => <FatText key={d} x={W / 2} y={H / 2 + d * bw * 0.322 + sz * 0.27} size={sz} ink={WH} mid>milk</FatText>)}
          </>
        );
      }
      const bw = W * 0.9;
      const sz = bw * 0.17;
      return (
        <>
          <BreadCanvas id="milk" x={W / 2} y={H * 0.64} width={bw} flat={WH} ink={R} cell={6.8} ready={ready} />
          {[-1, 0, 1].map((d) => <FatText key={d} x={W / 2 + d * bw * 0.322} y={H * 0.62 + sz * 0.3} size={sz} ink={WH} mid>milk</FatText>)}
        </>
      );
    },
  },
  {
    id: "focaccia", flood: G, type: WH, strip: K,
    art: ({ W, H, tall, ready }) => {
      const sz = fitFont(tall ? "Foca" : "Focaccia", W * 0.94);
      return (
        <>
          <BreadCanvas id="focaccia" x={W / 2} y={H * 0.5} width={tall ? H * 1.34 : W * 1.12} turn={tall ? 90 : 0} flat={S} ink={G} cell={tall ? 4.7 : 6.5} ready={ready} />
          {tall ? (
            <>
              <FatText x={W * 0.03} y={H * 0.5} size={sz} ink={WH}>Foca</FatText>
              <FatText x={W * 0.03} y={H * 0.5 + sz * 0.8} size={fitFont("ccia", W * 0.94)} ink={WH}>ccia</FatText>
            </>
          ) : (
            <FatText x={W * 0.03} y={H * 0.62} size={sz} ink={WH}>Focaccia</FatText>
          )}
        </>
      );
    },
  },
  {
    id: "challah", flood: B, type: WH,
    art: ({ W, H, tall, ready }) => {
      const sz = tall ? fitFont("Fri", W * 0.9) : Math.min(fitFont("Fridays", W * 0.94), H * 0.82);
      return (
        <>
          {tall ? (
            <>
              <FatText x={W * 0.04} y={H * 0.36} size={sz} ink={PK}>Fri</FatText>
              <FatText x={W * 0.04} y={H * 0.87} size={fitFont("days", W * 0.9)} ink={PK}>days</FatText>
            </>
          ) : (
            <FatText x={W * 0.03} y={H * 0.57} size={sz} ink={PK}>Fridays</FatText>
          )}
          <BreadCanvas id="challah" x={W * (tall ? 0.5 : 0.47)} y={H * (tall ? 0.53 : 0.79)} width={tall ? W * 1.16 : W * 0.64} turn={tall ? -16 : -5} flat={WH} ink={B} cell={tall ? 3.9 : 5.8} ready={ready} />
          <FatText x={W * (tall ? 0.05 : 0.79)} y={H * (tall ? 0.975 : 0.96)} size={tall ? W * 0.13 : H * 0.13} ink={WH}>challah</FatText>
        </>
      );
    },
  },
  {
    id: "croissant", flood: WH, type: B, strip: K,
    art: ({ W, H, tall, ready }) => {
      const cols = tall ? 2 : 4;
      const cw = W / (cols - (tall ? 0.4 : 0.6));
      const rows = Math.ceil(H / (cw * 0.56)) + 1;
      const sz = tall ? W * 0.37 : Math.min(H * 0.5, fitFont("Croissant", W * 0.95));
      return (
        <>
          {Array.from({ length: cols * rows }, (_, i) => {
            const r = Math.floor(i / cols);
            const c = i % cols;
            return <BreadCanvas key={i} id="croissant" x={(c + (r % 2 ? 0.5 : 0)) * cw} y={r * cw * 0.56} width={cw * 0.86} turn={r % 2 ? 14 : -12} flat={S} ink={R} cell={tall ? 3.6 : 4.3} slip={2} ready={ready} />;
          })}
          {tall ? (
            ["Crois", "sant"].map((word, idx) => (
              <FatText key={word} x={W * 0.03} y={H * (0.5 + idx * 0.22)} size={fitFont("Crois", W * 0.94)} ink={B} over>{word}</FatText>
            ))
          ) : (
            <FatText x={W * 0.025} y={H * 0.66} size={sz} ink={B} over>Croissant</FatText>
          )}
        </>
      );
    },
  },
  {
    id: "cardamom", flood: S, type: K,
    art: ({ W, H, tall, ready }) => {
      const sz = tall ? fitFont("mom", W * 0.9) * 0.9 : H * 0.41;
      return tall ? (
        <>
          <BreadCanvas id="cardamom" x={W * 0.59} y={H * 0.47} width={Math.min(W * 0.8, H * 0.86)} flat={PK} ink={B} cell={3.6} ready={ready} />
          {["Car", "da", "mom"].map((p, i) => <FatText key={p} x={W * [0.03, 0.03, 0.05][i]} y={H * [0.28, 0.57, 0.94][i]} size={sz} ink={B} over>{p}</FatText>)}
        </>
      ) : (
        <>
          <BreadCanvas id="cardamom" x={W * 0.73} y={H * 0.5} width={Math.min(H * 0.98, W * 0.48)} flat={PK} ink={B} cell={4.8} ready={ready} />
          {["Car", "da", "mom"].map((p, i) => <FatText key={p} x={W * [0.03, 0.2, 0.09][i]} y={H * [0.34, 0.65, 0.95][i]} size={sz} ink={B} over>{p}</FatText>)}
        </>
      );
    },
  },
  {
    id: "pistachio", flood: PK, type: K,
    art: ({ W, H, tall, ready }) => {
      const cx = W * 0.5;
      const cy = H * 0.54;
      const r = tall ? W * 0.42 : H * 0.47;
      return (
        <>
          <RingText words="pistachio swirl " times={1} cx={cx} cy={cy} r={r * (tall ? 0.94 : 0.86)} ink={G} from={-100} />
          <RingText words="pistachio swirl " times={1} cx={cx} cy={cy} r={r * (tall ? 1.68 : 1.56)} ink={G} from={-74} />
          <BreadCanvas id="pistachio" x={cx} y={cy} width={r * (tall ? 1.72 : 1.58)} flat={MN} ink={G} cell={tall ? 3.9 : 5} ready={ready} />
        </>
      );
    },
  },
  {
    id: "danish", flood: MN, type: B,
    art: ({ W, H, tall, ready }) => {
      const r = tall ? W * 0.58 : Math.min(H * 0.6, W * 0.25);
      const sz = r * 0.34;
      const unit = (lx, ly, rot) => (
        <div key={`${lx}-${ly}`} class="turned" style={{ left: `${lx}px`, top: `${ly}px`, transform: `rotate(${rot}deg)` }}>
          {["plum", "danish", "plum", "danish"].map((word, idx) => (
            <div key={idx} class="turned" style={{ transform: `rotate(${idx * 90}deg)` }}>
              <FatText x={0} y={-r * 0.52} mid size={word === "plum" ? sz * 1.16 : sz * 0.96} ink={B}>{word}</FatText>
            </div>
          ))}
          <BreadCanvas id="danish" x={0} y={0} width={r} flat={PK} ink={B} cell={tall ? 3.6 : 4.3} ready={ready} />
        </div>
      );
      return tall
        ? <>{unit(W * 0.5, H * 0.5, -12)}{unit(W * 1.02, H * 1.06, 9)}{unit(W * -0.02, H * -0.06, 9)}</>
        : <>{unit(W * 0.17, H * 0.56, -9)}{unit(W * 0.5, H * 0.52, 6)}{unit(W * 0.83, H * 0.58, -5)}</>;
    },
  },
  {
    id: "handpie", flood: B, type: WH, strip: K,
    art: ({ W, H, tall, ready }) => {
      const bw = tall ? W * 1.06 : Math.min(W * 0.86, H * 1.42);
      const cx = W / 2;
      const cy = H;
      const rr = bw * 0.56;
      const base = W * 0.3;
      return (
        <>
          <svg class="drawn" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
            {Array.from({ length: 13 }, (_, i) => {
              const ang = Math.PI * (1 + i / 12);
              const d = Math.hypot(W, H);
              return <path key={i} d={`M${cx} ${cy}L${cx + d * Math.cos(ang - 0.055)} ${cy + d * Math.sin(ang - 0.055)}L${cx + d * Math.cos(ang + 0.055)} ${cy + d * Math.sin(ang + 0.055)}Z`} fill={R} />;
            })}
          </svg>
          {tall ? (
            <>
              <FatText x={W * 0.03} y={base * 0.8} size={fitFont("Leek &", W * 0.94)} ink={WH}>Leek &amp;</FatText>
              <FatText x={W * 0.03} y={base * 1.55} size={fitFont("cheddar", W * 0.94)} ink={WH}>cheddar</FatText>
            </>
          ) : (
            <RingText words="Leek & cheddar" cx={cx} cy={cy} r={rr} size={rr * 0.315} ink={WH} from={-74} />
          )}
          <BreadCanvas id="handpie" x={cx} y={cy - bw * 0.245} width={bw} flat={S} ink={B} cell={tall ? 4.3 : 6.5} ready={ready} />
        </>
      );
    },
  },
  {
    id: "cookie", flood: K, type: WH,
    art: ({ W, H, tall, ready }) => {
      if (tall) {
        const bw = W * 0.66;
        return (
          <>
            <FatText x={W * 0.03} y={H * 0.3} size={W * 0.62} ink={PK}>C</FatText>
            <BreadCanvas id="cookie" x={W * 0.7} y={H * 0.3} width={bw} flat={PK} ink={K} cell={3.8} ready={ready} />
            <BreadCanvas id="cookie" x={W * 0.32} y={H * 0.6} width={bw} turn={130} flat={PK} ink={K} cell={3.8} ready={ready} />
            <FatText x={W * 0.04} y={H * 0.98} size={fitFont("kie", W * 0.9) * 0.9} ink={PK}>kie</FatText>
          </>
        );
      }
      const sz = (W * 0.94) / (textWidth("Ckie", 100) / 100 + 1.86);
      const bw = sz * 0.92;
      const y = H * 0.72;
      const cW = textWidth("C", sz);
      return (
        <>
          <FatText x={W * 0.03} y={y} size={sz} ink={PK}>C</FatText>
          <BreadCanvas id="cookie" x={W * 0.03 + cW + bw * 0.5} y={y - bw * 0.42} width={bw} flat={PK} ink={K} cell={5.3} ready={ready} />
          <BreadCanvas id="cookie" x={W * 0.03 + cW + bw * 1.5} y={y - bw * 0.42} width={bw} turn={130} flat={PK} ink={K} cell={5.3} ready={ready} />
          <FatText x={W * 0.03 + cW + bw * 2.02} y={y} size={sz} ink={PK}>kie</FatText>
        </>
      );
    },
  },
  {
    id: "lemon", flood: S, type: K,
    art: ({ W, H, tall, ready }) => (
      <>
        <BreadCanvas id="lemon" x={tall ? W * 0.78 : W * 0.74} y={tall ? H * 0.24 : H * 0.4} width={tall ? W * 1.5 : H * 1.62} turn={tall ? 10 : 38} flat={WH} ink={R} cell={tall ? 5.1 : 7.2} ready={ready} />
        {tall ? (
          <>
            <FatText x={W * 0.03} y={H * 0.76} size={fitFont("Lemon", W * 0.94)} ink={R} over>Lemon</FatText>
            <FatText x={W * 0.03} y={H * 0.98} size={fitFont("cake", W * 0.94) * 0.78} ink={R} over>cake</FatText>
          </>
        ) : (
          <>
            <FatText x={W * 0.025} y={H * 0.5} size={H * 0.5} ink={R} over>Lemon</FatText>
            <FatText x={W * 0.025} y={H * 0.95} size={H * 0.5} ink={R} over>cake</FatText>
          </>
        )}
      </>
    ),
  },
  {
    id: "tart", flood: R, type: K,
    art: ({ W, H, tall, ready }) => {
      const bw = tall ? Math.min(W * 0.9, H * 0.62) : H * 1.02;
      const cx = tall ? W * 0.5 : W * 0.765;
      const cy = tall ? bw * 0.52 : H * 0.52;
      const a1 = -78;
      const a2 = -33;
      const pt = (deg, rad) => `${50 + rad * Math.cos((deg * Math.PI) / 180)}% ${50 + rad * Math.sin((deg * Math.PI) / 180)}%`;
      const mid = (((a1 + a2) / 2) * Math.PI) / 180;
      const shift = bw * 0.17;
      const slice = `polygon(50% 50%, ${pt(a1, 80)}, ${pt((a1 + a2) / 2, 90)}, ${pt(a2, 80)})`;
      const rest = `polygon(50% 50%, ${[a2, a2 + 60, a2 + 120, a2 + 180, a2 + 240, a1 + 360].map((a) => pt(a, 110)).join(", ")})`;
      return (
        <>
          <BreadCanvas id="tart" x={cx} y={cy} width={bw} flat={WH} ink={K} cell={tall ? 3.9 : 5} style={{ clipPath: rest }} ready={ready} />
          <BreadCanvas id="tart" x={cx + shift * Math.cos(mid)} y={cy + shift * Math.sin(mid)} width={bw} flat={WH} ink={K} cell={tall ? 3.9 : 5} style={{ clipPath: slice }} ready={ready} />
          {tall ? (
            <>
              <FatText x={W * 0.03} y={H * 0.79} size={fitFont("Pear &", W * 0.9)} ink={S}>Pear &amp;</FatText>
              <FatText x={W * 0.03} y={H * 0.98} size={fitFont("almond", W * 0.94)} ink={S}>almond</FatText>
            </>
          ) : (
            <>
              <FatText x={W * 0.025} y={H * 0.47} size={Math.min(H * 0.46, W * 0.17)} ink={S}>Pear &amp;</FatText>
              <FatText x={W * 0.025} y={H * 0.88} size={Math.min(H * 0.46, W * 0.17)} ink={S}>almond</FatText>
            </>
          )}
        </>
      );
    },
  },
  {
    id: "chocolate", flood: PK, type: K, strip: S,
    art: ({ W, H, tall, ready }) => {
      const bw = tall ? Math.min(W * 1.04, H * 0.98) : H * 1.02;
      const cx = W * 0.5;
      const cy = H * 0.51;
      const sz = fitFont(tall ? "Choco" : "Chocolate", W * 0.95);
      const label = (ink) =>
        tall ? (
          <>
            <FatText x={W * 0.025} y={H * 0.5} size={sz} ink={ink}>Choco</FatText>
            <FatText x={W * 0.12} y={H * 0.5 + sz * 0.86} size={sz} ink={ink}>late</FatText>
          </>
        ) : (
          <FatText x={W * 0.025} y={H * 0.51 + sz * 0.3} size={sz} ink={ink}>Chocolate</FatText>
        );
      return (
        <>
          {label(R)}
          <BreadCanvas id="chocolate" x={cx} y={cy} width={bw} flat={R} ink={K} cell={tall ? 4 : 5.5} ready={ready} />
          <div class="inside" style={{ clipPath: `circle(${bw * 0.485}px at ${cx}px ${cy}px)` }}>
            {label(WH)}
          </div>
        </>
      );
    },
  },
];

export function posterBlockReason(product, store, findNextDayForProduct) {
  const day = store.days.find((d) => d.key === store.day);
  if (!day || !product) return null;
  const inv = getAvailability(product.id, store.day, store);
  const heldBySelf = store.editing && store.was?.day === store.day ? (store.was.basket?.[product.id] ?? 0) : 0;
  const rem = inv ? (inv.soldOut ? 0 : inv.remaining + heldBySelf) : 1;
  const baked = product.days.includes(day.dow);
  const noticeOk = !product.notice || day.ahead >= product.notice;
  if (baked && noticeOk && (store.menuStatus !== "ready" || rem > 0)) return null;
  const next = findNextDayForProduct(product.id, store);
  const otherGone = next?.gone.filter((n) => n !== day.name) ?? [];
  const goneTail = otherGone.length ? ` Sold out on ${joinList(otherGone)}.` : "";
  if (!noticeOk) {
    return { say: "Needs two days", line: `Whole cakes need ${product.notice} days\u2019 notice.${goneTail}`, to: next?.day };
  }
  if (baked) {
    return { say: "All gone", line: `Sold out for ${day.name}.${goneTail}`, to: next?.day };
  }
  return { say: `Not ${day.name}`, line: `Baked ${formatDaysSummary(product)}.${goneTail}`, to: next?.day };
}
