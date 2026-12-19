// 이미지 무대의 옷 색 바꾸기 (브라우저 전용)
// 옷 영역(가림판 PNG의 투명도)마다, 원래 옷의 밝고 어두운 차이(주름·명암)는 살리고 색만 바꾼다.

export type RegionData = {
  /** 0~255, 이미지 크기와 같다 */
  alpha: Uint8ClampedArray;
  box: { x0: number; y0: number; x1: number; y1: number } | null;
  /** 옷의 평균 밝기(0~1) */
  mean: number;
};

export type SceneAssets = {
  width: number;
  height: number;
  base: ImageData;
  regions: RegionData[];
};

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image_load_failed"));
    img.src = src;
  });
}

function pixels(img: HTMLImageElement | ImageBitmap, w: number, h: number): ImageData {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);
  return ctx.getImageData(0, 0, w, h);
}

const lum = (r: number, g: number, b: number) => (0.299 * r + 0.587 * g + 0.114 * b) / 255;

/** 가림판(0~255)에서 테두리 상자와 평균 밝기를 구한다 */
export function describeRegion(alpha: Uint8ClampedArray, base: ImageData): RegionData {
  const { width: w, height: h, data } = base;
  let x0 = w, y0 = h, x1 = -1, y1 = -1, sum = 0, weight = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const a = alpha[y * w + x];
      if (a === 0) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      const p = (y * w + x) * 4;
      sum += lum(data[p], data[p + 1], data[p + 2]) * a;
      weight += a;
    }
  }
  return { alpha, box: x1 < 0 ? null : { x0, y0, x1, y1 }, mean: weight ? sum / weight : 0.5 };
}

const cache = new Map<string, Promise<SceneAssets>>();

/** 이미지와 옷 가림판들을 읽어 둔다(같은 무대는 한 번만) */
export function loadSceneAssets(imageUrl: string, maskUrls: string[]): Promise<SceneAssets> {
  const key = [imageUrl, ...maskUrls].join("|");
  let p = cache.get(key);
  if (!p) {
    p = (async () => {
      const img = await loadImage(imageUrl);
      const w = img.naturalWidth;
      const h = img.naturalHeight;
      const base = pixels(img, w, h);
      const masks = await Promise.all(maskUrls.map(loadImage));
      const regions = masks.map((m) => {
        const d = pixels(m, w, h).data;
        const alpha = new Uint8ClampedArray(w * h);
        for (let i = 0; i < alpha.length; i++) alpha[i] = d[i * 4 + 3];
        return describeRegion(alpha, base);
      });
      return { width: w, height: h, base, regions };
    })();
    p.catch(() => cache.delete(key));
    cache.set(key, p);
  }
  return p;
}

function hexToRgb(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHsl(r: number, g: number, b: number) {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h /= 6;
  return [h, s, l];
}

function hue2rgb(p: number, q: number, t: number) {
  if (t < 0) t += 1;
  if (t > 1) t -= 1;
  if (t < 1 / 6) return p + (q - p) * 6 * t;
  if (t < 1 / 2) return q;
  if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
  return p;
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s === 0) return [l * 255, l * 255, l * 255];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [hue2rgb(p, q, h + 1 / 3) * 255, hue2rgb(p, q, h) * 255, hue2rgb(p, q, h - 1 / 3) * 255];
}

/**
 * 색을 바꾼 그림을 만든다. colors[i] 가 null 이면 그 옷은 원래 색.
 * 옷의 원래 밝기와 평균 밝기의 차이(주름·그림자)를 새 색의 밝기에 더해 질감을 살린다.
 */
export function renderRecolor(assets: SceneAssets, colors: (string | null)[]): ImageData {
  const { width: w, base } = assets;
  const out = new ImageData(new Uint8ClampedArray(base.data), base.width, base.height);
  const src = base.data;
  const dst = out.data;
  assets.regions.forEach((region, i) => {
    const hex = colors[i];
    if (!hex || !region.box) return;
    const [th, ts, tl] = rgbToHsl(...(hexToRgb(hex) as [number, number, number]));
    const { x0, y0, x1, y1 } = region.box;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const idx = y * w + x;
        const a = region.alpha[idx];
        if (a === 0) continue;
        const p = idx * 4;
        const L = lum(src[p], src[p + 1], src[p + 2]);
        const nl = Math.min(0.97, Math.max(0.03, tl + (L - region.mean)));
        const [r, g, b] = hslToRgb(th, ts, nl);
        const k = a / 255;
        dst[p] = dst[p] * (1 - k) + r * k;
        dst[p + 1] = dst[p + 1] * (1 - k) + g * k;
        dst[p + 2] = dst[p + 2] * (1 - k) + b * k;
      }
    }
  });
  return out;
}

/** 정규화한 위치(0~1)에 있는 옷 번호. 없으면 null (나중에 정한 옷이 위) */
export function regionAt(assets: SceneAssets, nx: number, ny: number): number | null {
  const x = Math.min(assets.width - 1, Math.max(0, Math.floor(nx * assets.width)));
  const y = Math.min(assets.height - 1, Math.max(0, Math.floor(ny * assets.height)));
  for (let i = assets.regions.length - 1; i >= 0; i--) {
    if (assets.regions[i].alpha[y * assets.width + x] > 127) return i;
  }
  return null;
}

/** 고른 옷의 테두리를 그린다(노란 점선 느낌의 굵은 선) */
export function drawOutline(ctx: CanvasRenderingContext2D, assets: SceneAssets, i: number) {
  const region = assets.regions[i];
  if (!region?.box) return;
  const { width: w } = assets;
  const { x0, y0, x1, y1 } = region.box;
  const img = ctx.getImageData(0, 0, assets.width, assets.height);
  const d = img.data;
  const inside = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < assets.width && y < assets.height && region.alpha[y * w + x] > 127;
  const thick = Math.max(2, Math.round(Math.max(assets.width, assets.height) / 400));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (!inside(x, y)) continue;
      let edge = false;
      for (let k = 1; k <= thick && !edge; k++) {
        edge = !inside(x - k, y) || !inside(x + k, y) || !inside(x, y - k) || !inside(x, y + k);
      }
      if (!edge) continue;
      const p = (y * w + x) * 4;
      const stripe = ((x + y) >> 3) % 2 === 0;
      d[p] = stripe ? 255 : 20;
      d[p + 1] = stripe ? 196 : 20;
      d[p + 2] = stripe ? 0 : 20;
    }
  }
  ctx.putImageData(img, 0, 0);
}
