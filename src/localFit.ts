import { detectPose, type Joint } from "./pose";
import { studioPhoto } from "./StudioPhoto";

type Point = { x: number; y: number };
type Row = [
  v: number,
  u: number,
  span: number,
  center: Point,
  width: number,
  tilt: number,
];
const between = (p: Point, q: Point, t = 0.5) => ({
  x: p.x + (q.x - p.x) * t,
  y: p.y + (q.y - p.y) * t,
});
const shift = (p: Point, x: number, y: number) => ({ x: p.x + x, y: p.y + y });
const length = (p: Point, q: Point) => Math.hypot(q.x - p.x, q.y - p.y);
const tilt = (a: Point, b: Point) => Math.atan2(a.x - b.x, b.y - a.y);

// Map successive strips of the real product onto a bent sleeve or trouser leg.
// The endpoints share the same cross section so elbows and knees stay joined.
function drape(
  ctx: CanvasRenderingContext2D,
  src: HTMLCanvasElement,
  rows: Row[],
) {
  const w = src.width,
    h = src.height;
  ctx.save();
  for (let i = 1; i < rows.length; i++) {
    const [v, u, span, p, width, a] = rows[i - 1];
    const [v1, u1, span1, q, width1, b] = rows[i];
    const steps = Math.max(2, Math.ceil(length(p, q)));
    const twist = Math.atan2(Math.sin(b - a), Math.cos(b - a));
    for (let j = 0; j < steps; j++) {
      const t = j / steps,
        pos = between(p, q, t),
        angle = a + twist * t;
      const sw = (span + (span1 - span) * t) * w;
      const dw = width + (width1 - width) * t;
      ctx.setTransform(
        Math.cos(angle),
        Math.sin(angle),
        -Math.sin(angle),
        Math.cos(angle),
        pos.x,
        pos.y,
      );
      ctx.drawImage(
        src,
        (u + (u1 - u) * t) * w - sw / 2,
        (v + (v1 - v) * t) * h,
        sw,
        Math.max(1, ((v1 - v) * h) / steps),
        -dw / 2,
        -1,
        dw,
        2.5 + (Math.abs(twist) * dw) / steps,
      );
    }
  }
  ctx.restore();
}

async function garment(url: string, tint?: string) {
  const src = await studioPhoto(url).catch(() => {
    throw Error("reference");
  });
  if (!tint || !/^#[0-9a-f]{6}$/i.test(tint)) return src;
  const out = document.createElement("canvas");
  out.width = src.width;
  out.height = src.height;
  const ctx = out.getContext("2d")!;
  ctx.drawImage(src, 0, 0);
  const pixels = ctx.getImageData(0, 0, out.width, out.height);
  const data = pixels.data;
  const rgb = [1, 3, 5].map((n) => parseInt(tint.slice(n, n + 2), 16));
  let light = 0,
    count = 0;
  for (let n = 0; n < data.length; n += 4)
    if (data[n + 3] > 128) {
      light += data[n + 1];
      count++;
    }
  const mean = Math.max(10, light / Math.max(count, 1));
  for (let n = 0; n < data.length; n += 4) {
    if (!data[n + 3] || data[n + 1] > 195) continue;
    const luminosity = (data[n + 1] / mean) ** 0.72;
    for (let c = 0; c < 3; c++) data[n + c] = rgb[c] * luminosity;
  }
  ctx.putImageData(pixels, 0, 0);
  return out;
}

export type FitInput = {
  person: string;
  urls: (string | undefined)[];
  colors: string[];
  tints: (string | undefined)[];
  source: "photo" | "mannequin";
  signal: AbortSignal;
};

export async function localFit({
  person,
  urls,
  tints,
  source,
  signal,
}: FitInput) {
  const base = new Image();
  base.src = person;
  await base.decode();
  const canvas = document.createElement("canvas");
  const w = (canvas.width = base.naturalWidth),
    h = (canvas.height = base.naturalHeight);
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(base, 0, 0);
  const joints = await detectPose(base, signal);
  signal.throwIfAborted();
  const pts = joints.map((j: Joint) => ({ ...j, x: j.x * w, y: j.y * h }));
  if (!pts.length || pts[11].visibility < 0.4 || pts[12].visibility < 0.4)
    throw Error("pose");
  const order = pts[11].x < pts[12].x ? [0, 1] : [1, 0];
  const pair = (n: number) => order.map((i) => pts[n + i]);
  const mannequin = source === "mannequin";
  if (mannequin) {
    // The front-facing display is symmetrical. Blend the detected joints with
    // its known straight stance so the two trouser legs never collapse together.
    const span = length(pts[11], pts[12]);
    const half = (n: number) => Math.abs(pair(n)[1].x - pair(n)[0].x) / 2;
    const waist = Math.max(span * 0.224, half(23));
    const arm = Math.max(span * 0.71, half(15));
    for (const [joint, dx] of [
      [11, span * 0.5],
      [13, Math.max(span * 0.68, half(13))],
      [15, arm],
      [23, waist],
      [25, span * 0.239],
      [27, span * 0.239],
      [31, span * 0.255],
    ]) {
      const [a, b] = pair(joint);
      a.x = w / 2 - dx;
      b.x = w / 2 + dx;
      a.y = b.y = (a.y + b.y) / 2;
    }
  }
  const [left, right] = pair(11),
    [hipL, hipR] = pair(23);
  const neck = between(left, right),
    hips = between(hipL, hipR);
  const trunk = length(neck, hips);
  const shoulders = length(left, right);
  if (
    trunk < 32 ||
    shoulders < trunk * 0.35 ||
    Math.abs(left.y - right.y) > trunk * 0.5
  )
    throw Error("pose");
  if (
    (urls[1] || urls[2]) &&
    pair(27).some((p) => p.visibility < 0.32 || p.y > h * 1.03)
  )
    throw Error("feet");
  const [top, pants, shoes] = await Promise.all(
    urls.map((u, i) => (u ? garment(u, tints[i]) : undefined)),
  );
  signal.throwIfAborted();
  const across = Math.max(shoulders, trunk * 0.64, length(hipL, hipR) * 1.42);
  const chestAngle = Math.atan2(right.y - left.y, right.x - left.x);
  const scale = mannequin ? 1.07 : 1.14;
  const breadth = across * scale;
  if (mannequin && shoes) {
    // Remove the placeholder sole below the hem on the plain studio backdrop.
    const pixel = ctx.getImageData(0, 0, 1, 1).data;
    ctx.fillStyle = "rgb(" + pixel[0] + "," + pixel[1] + "," + pixel[2] + ")";
    ctx.fillRect(0, Math.min(pair(27)[0].y + breadth * 0.04, h * 0.91), w, h);
  }
  for (const [side, n] of order.entries()) {
    const s = side ? 1 : -1;
    const ankle = pts[n + 27],
      knee = pts[n + 25],
      toe = pts[n + 31];
    if (shoes) {
      const heel = pts[n + 29];
      const dw = mannequin
        ? breadth * 0.51
        : Math.max(breadth * 0.49, length(heel, toe) * 1.3);
      const dh = Math.min(
        dw * 0.67,
        Math.max(dw * 0.52, (dw * shoes.height) / shoes.width),
      );
      ctx.save();
      const floor = mannequin
        ? h * 0.948
        : Math.max(
            ankle.y + 0.21 * breadth,
            toe.y + dh * 0.19,
            heel.y + dh * 0.28,
          );
      const dx = mannequin ? s * dw * 0.105 : (toe.x - ankle.x) * 0.34;
      ctx.translate(ankle.x + dx, floor - dh * 0.5);
      ctx.scale(
        (/grey_suede_runner|navy_baldinini/.test(urls[2]!) ? -1 : 1) * s,
        1,
      );
      ctx.drawImage(shoes, -dw / 2, -dh / 2, dw, dh);
      ctx.restore();
    }
    if (pants) {
      const start = shift(pts[n + 23], s * breadth * 0.039, -trunk * 0.155);
      const legWidth = mannequin ? breadth * 1.18 : breadth;
      const u = side ? 0.75 : 0.25,
        u1 = side ? 0.81 : 0.19;
      const a = tilt(start, knee),
        b = tilt(knee, ankle);
      drape(ctx, pants, [
        [0, u, 0.5, start, breadth * 0.55, 0],
        [0.24, u, 0.5, between(start, knee, 0.36), breadth * 0.55, a],
        [0.56, u1, 0.36, knee, legWidth * 0.412, (a + b) / 2],
        [0.99, u1, 0.36, shift(ankle, 0, breadth * 0.045), legWidth * 0.372, b],
      ]);
    }
  }
  if (top) {
    const vest = urls[0]!.includes("vest");
    const coat = urls[0]!.includes("car_coat");
    const hem = coat ? 1.48 : urls[0]!.includes("blazer") ? 1.16 : 1.055;
    const end = coat ? 0.835 : 0.985;
    if (!vest)
      for (const [side, n] of order.entries()) {
        const s = side ? 1 : -1;
        const a = shift(pts[n + 11], s * breadth * 0.063, -trunk * 0.094);
        const elbow = shift(pts[n + 13], s * breadth * 0.024, 0),
          wrist = shift(pts[n + 15], 0, mannequin ? trunk * 0.07 : 0);
        const upper = tilt(a, elbow),
          lower = tilt(elbow, wrist);
        const u = (x: number) => (side ? 1 - x : x);
        drape(ctx, top, [
          [0.14, u(0.18), 0.23, a, breadth * 0.31, upper],
          [
            0.28,
            u(0.136),
            0.212,
            between(a, elbow, 0.34),
            breadth * 0.385,
            upper,
          ],
          [0.56, u(0.094), 0.184, elbow, breadth * 0.356, (upper + lower) / 2],
          [end, u(0.084), 0.165, wrist, breadth * 0.299, lower],
        ]);
      }
    const at = (d: number) => between(neck, hips, d);
    if (vest)
      drape(ctx, top, [
        [0, 0.5, 1, at(-0.2), breadth * 1.12, chestAngle],
        [0.5, 0.5, 1, at(0.4), breadth * 1.05, chestAngle * 0.5],
        [0.99, 0.5, 1, at(1.05), breadth, 0],
      ]);
    else
      drape(ctx, top, [
        [0, 0.5, 0.66, at(-0.25), breadth * 0.94, chestAngle],
        [0.16, 0.5, 0.66, at(-0.055), breadth * 1.13, chestAngle],
        [0.37, 0.5, 0.636, at(0.29), breadth * 1.03, chestAngle * 0.65],
        [0.67, 0.5, 0.624, at(hem * 0.64), breadth * 0.97, chestAngle * 0.3],
        [coat ? 0.999 : 0.98, 0.5, 0.658, at(hem), breadth * 1.04, 0],
      ]);
  }
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(Error("file"))),
      "image/jpeg",
      0.93,
    ),
  );
}
