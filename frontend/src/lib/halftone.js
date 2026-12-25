const GAMMA = {
  country: 1.9, rye: 1.8, baguette: 1.7, milk: 1.6, focaccia: 1.6, challah: 1.5,
  croissant: 2, cardamom: 1.9, pistachio: 1.6, danish: 2, handpie: 1.7,
  cookie: 2.6, lemon: 1.2, tart: 1.7, chocolate: 1.1,
};

function computeToneCurve(rgba) {
  const hist = new Uint32Array(256);
  let count = 0;
  for (let i = 0; i < rgba.length; i += 16) {
    if (rgba[i + 3] > 200) {
      hist[rgba[i]]++;
      count++;
    }
  }
  const percentile = (p) => {
    let sum = 0;
    let idx = 0;
    while (idx < 255 && (sum += hist[idx]) < count * p) idx++;
    return idx;
  };
  const low = percentile(0.04);
  const high = Math.max(low + 1, percentile(0.95));
  return Uint8Array.from({ length: 256 }, (_, v) =>
    Math.max(0, Math.min(255, ((v - low) / (high - low)) * 255)),
  );
}

const sourceCache = new Map();
const plateCache = new Map();

export function loadToneSource(id) {
  if (!sourceCache.has(id)) {
    sourceCache.set(
      id,
      new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          const scale = Math.min(1, 700 / img.width);
          const canvas = document.createElement("canvas");
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
          resolve({ w: canvas.width, h: canvas.height, data, level: computeToneCurve(data) });
        };
        img.onerror = () => {
          sourceCache.delete(id);
          reject(new Error(`Could not load /img/${id}-tone.webp`));
        };
        img.src = `/img/${id}-tone.webp`;
      }),
    );
  }
  return sourceCache.get(id);
}

export function prefetchTone(id) {
  loadToneSource(id).catch(() => {});
}

async function renderPlate({ id, width, cell, angle, flat, ink, slip }) {
  const src = await loadToneSource(id);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const outW = Math.round(width * dpr);
  const outH = Math.round(((width * src.h) / src.w) * dpr);
  const pad = Math.ceil(12 * dpr);
  const canvas = document.createElement("canvas");
  canvas.width = outW + pad * 2;
  canvas.height = outH + pad * 2;
  const ctx = canvas.getContext("2d");
  const ratio = outW / src.w;

  if (flat) {
    const sil = document.createElement("canvas");
    sil.width = src.w;
    sil.height = src.h;
    const sctx = sil.getContext("2d");
    const imgData = sctx.createImageData(src.w, src.h);
    const [r, g, b] = [1, 3, 5].map((idx) => parseInt(flat.slice(idx, idx + 2), 16));
    for (let i = 0; i < imgData.data.length; i += 4) {
      imgData.data[i] = r;
      imgData.data[i + 1] = g;
      imgData.data[i + 2] = b;
      imgData.data[i + 3] = src.data[i + 3];
    }
    sctx.putImageData(imgData, 0, 0);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(sil, pad + slip * dpr, pad + slip * 0.6 * dpr, outW, outH);
  }

  const step = cell * dpr;
  const rad = (angle * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const span = Math.hypot(outW, outH) / 2;
  const gamma = GAMMA[id] ?? 1.7;

  ctx.fillStyle = ink;
  ctx.beginPath();
  for (let y = -span; y < span; y += step) {
    for (let x = -span; x < span; x += step) {
      const px = outW / 2 + x * cos - y * sin;
      const py = outH / 2 + x * sin + y * cos;
      if (px < 0 || py < 0 || px >= outW || py >= outH) continue;
      const idx = (((py / ratio) | 0) * src.w + ((px / ratio) | 0)) * 4;
      if (src.data[idx + 3] < 90) continue;
      const shade = Math.pow(1 - src.level[src.data[idx]] / 255, gamma);
      const radius = step * 0.74 * Math.sqrt(shade);
      if (radius < 0.35) continue;
      ctx.moveTo(px + pad + radius, py + pad);
      ctx.arc(px + pad, py + pad, radius, 0, Math.PI * 2);
    }
  }
  ctx.fill();
  return canvas;
}

export async function paintHalftone(canvasEl, params) {
  if (!canvasEl) return;
  const key = [params.id, Math.round(params.width), params.cell, params.angle, params.flat, params.ink, params.slip].join("|");
  if (canvasEl.dataset.plate === key) return;
  canvasEl.dataset.plate = key;
  if (!plateCache.has(key)) {
    plateCache.set(key, renderPlate(params));
    // Larger cache (20 plates) avoids thrashing while scrolling between posters
    if (plateCache.size > 20) {
      plateCache.delete(plateCache.keys().next().value);
    }
  }
  try {
    const rendered = await plateCache.get(key);
    if (canvasEl.dataset.plate === key) {
      canvasEl.width = rendered.width;
      canvasEl.height = rendered.height;
      canvasEl.getContext("2d").drawImage(rendered, 0, 0);
      canvasEl.classList.add("is-printed");
    }
  } catch {
    plateCache.delete(key);
    canvasEl.classList.add("is-fallback");
  }
}
