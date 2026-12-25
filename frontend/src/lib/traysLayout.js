export const ATLAS = {
  w: 1680,
  h: 2398,
  edge: 1.1,
  at: {
    "country-1": [0, 0, 340, 334], "country-2": [344, 0, 340, 332], "country-3": [688, 0, 340, 331],
    "tart-1": [1032, 0, 308, 309], "lemon-1": [1344, 0, 304, 306], "chocolate-1": [0, 338, 301, 303],
    "danish-2": [305, 338, 256, 257], "danish-3": [565, 338, 256, 257], "danish-1": [825, 338, 256, 256],
    "pistachio-2": [1085, 338, 239, 242], "cardamom-3": [1328, 338, 236, 235],
    "cardamom-2": [0, 645, 236, 229], "handpie-1": [240, 645, 358, 229], "handpie-3": [602, 645, 358, 229],
    "cookie-1": [964, 645, 230, 229], "cardamom-1": [1198, 645, 236, 228],
    "handpie-2": [0, 878, 358, 228], "pistachio-1": [362, 878, 239, 226], "cookie-2": [605, 878, 230, 226],
    "cookie-3": [839, 878, 230, 225], "pistachio-3": [1073, 878, 239, 222],
    "rye-3": [1316, 878, 358, 197], "rye-1": [0, 1110, 358, 196], "rye-2": [362, 1110, 358, 195],
    "croissant-2": [724, 1110, 316, 195], "focaccia-1": [1044, 1110, 234, 190], "focaccia-2": [1282, 1110, 234, 187],
    "focaccia-3": [0, 1310, 234, 186], "milk-2": [238, 1310, 297, 178], "challah-1": [539, 1310, 375, 178],
    "challah-2": [918, 1310, 375, 177], "challah-3": [1297, 1310, 375, 177],
    "milk-1": [0, 1500, 297, 176], "milk-3": [301, 1500, 297, 176],
    "country-gone-1": [602, 1500, 170, 167], "country-gone-2": [776, 1500, 170, 167], "country-gone-3": [950, 1500, 170, 167],
    "croissant-3": [1124, 1500, 316, 162],
    "tart-gone-1": [1444, 1500, 154, 155], "tart-gone-2": [0, 1680, 154, 155], "tart-gone-3": [158, 1680, 154, 155],
    "lemon-gone-1": [316, 1680, 152, 153], "lemon-gone-2": [472, 1680, 152, 153], "lemon-gone-3": [628, 1680, 152, 153],
    "chocolate-gone-1": [784, 1680, 151, 152], "chocolate-gone-2": [939, 1680, 151, 152], "chocolate-gone-3": [1094, 1680, 151, 152],
    "croissant-1": [1249, 1680, 316, 146],
    "baguette-2": [0, 1839, 784, 132], "baguette-1": [788, 1839, 784, 127],
    "danish-gone-1": [0, 1975, 127, 127], "danish-gone-2": [131, 1975, 127, 127], "danish-gone-3": [262, 1975, 127, 127],
    "baguette-3": [393, 1975, 784, 125],
    "handpie-gone-1": [1181, 1975, 178, 114], "handpie-gone-2": [1363, 1975, 178, 114], "handpie-gone-3": [0, 2106, 178, 114],
    "cookie-gone-1": [182, 2106, 114, 114], "cookie-gone-2": [300, 2106, 114, 114], "cookie-gone-3": [418, 2106, 114, 114],
    "cardamom-gone-1": [536, 2106, 117, 113], "cardamom-gone-2": [657, 2106, 117, 113], "cardamom-gone-3": [778, 2106, 117, 113],
    "pistachio-gone-1": [899, 2106, 119, 113], "pistachio-gone-2": [1022, 2106, 119, 113], "pistachio-gone-3": [1145, 2106, 119, 113],
    "rye-gone-1": [1268, 2106, 179, 98], "rye-gone-2": [1451, 2106, 179, 98], "rye-gone-3": [0, 2224, 179, 98],
    "focaccia-gone-1": [183, 2224, 117, 95], "focaccia-gone-2": [304, 2224, 117, 95], "focaccia-gone-3": [425, 2224, 117, 95],
    "challah-gone-1": [546, 2224, 187, 89], "challah-gone-2": [737, 2224, 187, 89], "challah-gone-3": [928, 2224, 187, 89],
    "milk-gone-1": [1119, 2224, 149, 88], "milk-gone-2": [1272, 2224, 149, 88], "milk-gone-3": [1425, 2224, 149, 88],
    "croissant-gone-1": [0, 2326, 157, 72], "croissant-gone-2": [161, 2326, 157, 72], "croissant-gone-3": [322, 2326, 157, 72],
    "baguette-gone-1": [483, 2326, 392, 64], "baguette-gone-2": [879, 2326, 392, 64], "baguette-gone-3": [1275, 2326, 392, 64],
  },
};

export const TRAY_ORDER = [
  "country", "croissant", "cardamom", "danish", "baguette", "pistachio", "milk",
  "focaccia", "handpie", "cookie", "lemon", "tart", "chocolate", "rye", "challah",
];

const COLS_WIDE = {
  country: 4, rye: 2, baguette: 2, milk: 2, focaccia: 3, challah: 2, croissant: 3,
  cardamom: 4, pistachio: 3, danish: 3, handpie: 3, cookie: 6, lemon: 3, tart: 3, chocolate: 3,
};
const COLS_NARROW = { ...COLS_WIDE, focaccia: 4, cookie: 4 };
const PAN_HEIGHTS = { deep: 50, shallow: 30 };

export const variantCount = (product) => (product.group === "cake" ? 1 : 3);
export const itemScale = (product) => (product.group === "pastry" ? 1.35 : 1);

const hash01 = (s) => {
  let h = 7;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 2654435761);
  h ^= h >>> 15;
  return ((Math.imul(h, 48271) >>> 0) % 9973) / 9973;
};

export function spriteStyle(product, i, widthVal, unit = "px", gone = false) {
  const key = product.id + (gone ? `-gone-${1 + (i % 3)}` : `-${1 + (i % variantCount(product))}`);
  const coords = ATLAS.at[key] || ATLAS.at[`${product.id}-1`];
  if (!coords) return {};
  const [x, y, cw, ch] = coords;
  const padRatio = (product.w + 2 * ATLAS.edge) / product.w;
  return {
    width: unit === "px" ? `${widthVal * padRatio}px` : `calc(${unit} * ${(widthVal * padRatio).toFixed(2)})`,
    aspectRatio: `${cw} / ${ch}`,
    backgroundSize: `${(ATLAS.w / cw) * 100}% ${(ATLAS.h / ch) * 100}%`,
    backgroundPosition: `${(x / (ATLAS.w - cw)) * 100}% ${(y / (ATLAS.h - ch)) * 100}%`,
    "--edge": `${(ATLAS.edge / (product.h + 2 * ATLAS.edge)) * 100}% ${(ATLAS.edge / (product.w + 2 * ATLAS.edge)) * 100}%`,
  };
}

function tallestVariant(product) {
  let maxH = 0;
  for (let i = 0; i < variantCount(product); i++) {
    const coords = ATLAS.at[`${product.id}-${i + 1}`];
    if (!coords) continue;
    const [, , cw, ch] = coords;
    maxH = Math.max(maxH, (ch / cw) * (product.w + 2 * ATLAS.edge) - 2 * ATLAS.edge);
  }
  return maxH || product.h;
}

export function computeTrayLayout(product, narrow) {
  const cols = (narrow ? COLS_NARROW : COLS_WIDE)[product.id] || 3;
  const rows = Math.max(1, Math.ceil(product.tray / cols));
  const scale = itemScale(product);
  const cellW = product.w * scale + 1.4;
  const cellH = tallestVariant(product) * scale + (narrow ? 2 : 1.2);
  const shallow = Boolean(product.notice || product.id === "cookie");
  return {
    places: Array.from({ length: product.tray }, (_, i) => ({
      i,
      x: ((i % cols) + 0.5 + (hash01(`${product.id}x${i}`) - 0.5) * 0.05) / cols,
      y: (Math.floor(i / cols) + 0.5 + (hash01(`${product.id}y${i}`) - 0.5) * 0.06) / rows,
      turn: (hash01(`${product.id}t${i}`) - 0.5) * (cellW / cellH > 4 ? 2.4 : 13),
    })),
    w: cols * cellW + 3,
    h: narrow ? rows * cellH + 2 : PAN_HEIGHTS[shallow ? "shallow" : "deep"],
  };
}

export function pickVisibleIndices(product, dayKey, count) {
  return Array.from({ length: product.tray }, (_, i) => i)
    .sort((a, b) => hash01(`${product.id}${dayKey}${a}`) - hash01(`${product.id}${dayKey}${b}`))
    .slice(0, Math.max(0, Math.min(product.tray, count)))
    .sort((a, b) => a - b);
}

export function packBasketItems(basket, productsMap, boxW, boxH, maxScale) {
  const items = Object.entries(basket).flatMap(([id, qty]) => {
    const p = productsMap[id];
    if (!p) return [];
    return Array.from({ length: qty }, (_, i) => ({
      key: `${id}-${i}`,
      id,
      i,
      w: p.w,
      h: p.h,
    }));
  });
  items.sort((a, b) => b.h - a.h || b.w - a.w);
  for (let scale = maxScale; scale > 0.5; scale *= 0.96) {
    const rows = [];
    for (const item of items) {
      const iw = item.w * scale * 1.03;
      let row = rows.find((r) => r.w + iw <= boxW);
      if (!row) rows.push((row = { w: 0, h: 0, things: [] }));
      row.things.push({ ...item, at: row.w + iw / 2 });
      row.w += iw;
      row.h = Math.max(row.h, item.h * scale * 1.03);
    }
    const totalH = rows.reduce((acc, r) => acc + r.h, 0);
    if (totalH > boxH || rows.some((r) => r.w > boxW)) continue;
    let cursorY = (boxH - totalH) / 2;
    return rows.flatMap((row) => {
      cursorY += row.h;
      const y = cursorY - row.h / 2;
      const offsetX = (boxW - row.w) / 2;
      return row.things.map((thing) => ({
        key: thing.key,
        id: thing.id,
        i: thing.i,
        x: offsetX + thing.at,
        y,
        w: thing.w * scale,
        turn: (hash01(thing.key) - 0.5) * (thing.w / thing.h > 4 ? 2 : 14),
      }));
    });
  }
  return [];
}

export function flyElement(el, fromRect, onLand) {
  if (!el || !fromRect || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const toRect = el.getBoundingClientRect();
  const turn = el.style.getPropertyValue("--turn") || "0deg";
  const w = el.offsetWidth;
  const center = (r) => [r.left + r.width / 2, r.top + r.height / 2];
  const [tx, ty] = center(toRect);
  const [fx, fy] = center(fromRect);
  const dx = fx - tx;
  const dy = fy - ty;
  const s0 = fromRect.width / Math.max(1, toRect.width);
  const dist = Math.hypot(dx, dy);
  const frame = (t, lift, zoom) =>
    `translate(-50%, -50%) translate(${dx * (1 - t)}px, ${dy * (1 - t) - lift}px) rotate(${turn}) scale(${(s0 + (1 - s0) * t) * zoom})`;

  const clone = el.cloneNode(true);
  clone.removeAttribute("data-bun");
  clone.removeAttribute("data-packed");
  Object.assign(clone.style, {
    position: "fixed",
    left: `${tx}px`,
    top: `${ty}px`,
    width: `${w}px`,
    zIndex: 80,
    pointerEvents: "none",
    animation: "none",
  });
  document.body.append(clone);
  el.style.visibility = "hidden";
  const duration = Math.min(600, 300 + dist * 0.28);
  clone.animate(
    [
      { transform: frame(0, 0, 1), filter: "drop-shadow(0 0 0 rgb(4 18 62 / 0))", easing: "cubic-bezier(.3,0,.6,1)" },
      { transform: frame(0.42, Math.min(80, 24 + dist * 0.08), 1.16), filter: "drop-shadow(14px 30px 9px rgb(4 18 62 / .34))", offset: 0.42, easing: "cubic-bezier(.4,0,.85,.6)" },
      { transform: frame(1, 0, 1), filter: "drop-shadow(0 0 0 rgb(4 18 62 / 0))" },
    ],
    duration,
  ).onfinish = () => {
    clone.remove();
    el.style.visibility = "";
    onLand?.();
  };
}

export function sortTrayOrder(ids, dow, narrow, productsMap) {
  const offDay = (id) => !productsMap[id]?.days?.includes(dow);
  if (narrow) {
    return [...ids].sort((a, b) => {
      if (productsMap[a].group !== productsMap[b].group) return 0;
      return Number(offDay(a)) - Number(offDay(b));
    });
  }
  const ordered = [
    ...TRAY_ORDER.filter((id) => ids.includes(id)),
    ...ids.filter((id) => !TRAY_ORDER.includes(id)),
  ];
  return [...ordered.filter((id) => !offDay(id)), ...ordered.filter(offDay)];
}
