// Trim the white studio surround once per source. Keep processing on this device.
const photos = new Map<string, Promise<HTMLCanvasElement>>();
export function studioPhoto(url: string, keepCollar = false) {
  const key = keepCollar ? "shirt:" + url : url;
  const cached = photos.get(key);
  if (cached) return cached;
  const task = new Promise<HTMLCanvasElement>((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onerror = reject;
    image.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        const scale = Math.min(1, 1400 / Math.max(image.width, image.height));
        const w = (canvas.width = Math.round(image.width * scale)),
          h = (canvas.height = Math.round(image.height * scale));
        const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
        ctx.drawImage(image, 0, 0, w, h);
        const data = ctx.getImageData(0, 0, w, h).data;
        let l = w,
          r = 0,
          t = h,
          b = 0;
        for (let y = 0; y < h; y++)
          for (let x = 0; x < w; x++) {
            const n = (y * w + x) * 4;
            if (
              data[n + 3] > 100 &&
              Math.min(data[n], data[n + 1], data[n + 2]) < 211
            ) {
              l = Math.min(l, x);
              r = Math.max(r, x);
              t = Math.min(t, y);
              b = Math.max(b, y);
            }
          }
        if (r <= l || b <= t) throw Error("No subject");
        if (url.includes("cream_vest_set")) b = t + Math.floor((b - t) * 0.69);
        const crop = ctx.getImageData(l, t, r - l + 1, b - t + 1);
        const studioWhite = [0, w - 1, w * (h - 1), w * h - 1].every(
          (i) => Math.min(data[4 * i], data[4 * i + 1], data[4 * i + 2]) > 239,
        );
        if (studioWhite || url.includes("/assets/studio/")) {
          for (let n = 0; n < crop.data.length; n += 4) {
            const white = Math.min(
              crop.data[n],
              crop.data[n + 1],
              crop.data[n + 2],
            );
            if (keepCollar) {
              const x = (n / 4) % crop.width,
                y = Math.floor(n / 4 / crop.width);
              if (
                Math.abs(x / crop.width - 0.5) < 0.115 &&
                y / crop.height < 0.48 &&
                y > 0.045 * crop.height
              )
                continue;
            }
            if (white > 210) crop.data[n + 3] = Math.max(0, (244 - white) * 7);
          }
        }
        canvas.width = crop.width;
        canvas.height = crop.height;
        ctx.putImageData(crop, 0, 0);
        resolve(canvas);
      } catch (e) {
        reject(e);
      }
    };
    image.src = url;
  });
  if (photos.size >= 32) photos.delete(photos.keys().next().value!);
  photos.set(key, task);
  task.catch(() => {
    if (photos.get(key) === task) photos.delete(key);
  });
  return task;
}
// Extend the fabric at cut edges into the unphotographed seams.
export async function fabric(url: string, tint?: string) {
  const src = await studioPhoto(
    url,
    /prod_(taupe_knit_blazer|terracotta_puffer)\.jpg$/.test(url),
  );
  const out = document.createElement("canvas");
  const w = (out.width = src.width),
    h = (out.height = src.height);
  const ctx = out.getContext("2d")!;
  ctx.drawImage(src, 0, 0);
  const pixels = ctx.getImageData(0, 0, w, h),
    p = pixels.data;
  // Use a central patch, avoiding the white studio edge and drop shadow.
  const source = p.slice();
  const usable = (i: number) =>
    source[i + 3] > 225 &&
    Math.min(source[i], source[i + 1], source[i + 2]) < 184;
  let base = 0;
  for (let i = 4 * Math.floor(w * h * 0.45); i < source.length; i += 4)
    if (usable(i)) {
      base = i;
      break;
    }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      // Keep the light stripes, stitching and buttons inside the garment.
      if (source[i + 3] > 225) continue;
      const sample =
        (Math.floor(h * 0.39 + y * 0.16) * w +
          Math.floor(w * 0.24 + x * 0.08)) *
        4;
      const from = usable(sample) ? sample : base;
      p[i] = source[from];
      p[i + 1] = source[from + 1];
      p[i + 2] = source[from + 2];
      p[i + 3] = 255;
    }
  // When a variant has no photo, preserve highlights and weave in the base garment.
  if (tint && /^#[a-f0-9]{6}$/i.test(tint)) {
    const rgb = [1, 3, 5].map((n) => parseInt(tint.slice(n, n + 2), 16));
    let sum = 0;
    for (let i = 0; i < p.length; i += 4)
      sum += p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11;
    const mean = Math.max(1, (sum * 4) / p.length);
    for (let i = 0; i < p.length; i += 4) {
      const luminance = p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11;
      for (let c = 0; c < 3; c++)
        p[i + c] = rgb[c] * (luminance / mean) ** 0.78;
    }
  }
  ctx.putImageData(pixels, 0, 0);
  return out;
}
