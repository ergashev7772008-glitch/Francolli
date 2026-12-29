import type { Pose, NormalizedLandmarkList } from "@mediapipe/pose";

type Point = { x: number; y: number };
let loading: Promise<typeof Pose> | undefined;
function loadPose() {
  if (!loading)
    loading = new Promise<typeof Pose>((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "/pose/pose.js";
      s.onload = () =>
        resolve((window as unknown as { Pose: typeof Pose }).Pose);
      s.onerror = () => {
        loading = undefined;
        reject(Error("pose"));
      };
      document.head.append(s);
    });
  return loading;
}

export async function detect(image: HTMLCanvasElement) {
  const Detector = await loadPose();
  const pose = new Detector({ locateFile: (file) => "/pose/" + file });
  let points: NormalizedLandmarkList = [];
  try {
    pose.setOptions({
      modelComplexity: 1,
      smoothLandmarks: false,
      minDetectionConfidence: 0.45,
    });
    pose.onResults((r) => {
      points = r.poseLandmarks || [];
    });
    await pose.send({ image });
    if (!points[24] || [11, 12].some((i) => (points[i].visibility ?? 0) < 0.45))
      return null;
    return points.map((p) => ({ x: p.x * image.width, y: p.y * image.height }));
  } finally {
    await pose.close();
  }
}

export async function readPhoto(file: File) {
  if (
    file.size > 20 * 1024 * 1024 ||
    !/^image\/(jpeg|png|webp)$/i.test(file.type)
  )
    throw Error("file");
  const img = new Image(),
    url = URL.createObjectURL(file);
  try {
    img.src = url;
    await img.decode();
    const c = document.createElement("canvas"),
      ratio = Math.min(1, 2000 / Math.max(img.width, img.height));
    c.width = Math.round(img.width * ratio);
    c.height = Math.round(img.height * ratio);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    return c;
  } finally {
    URL.revokeObjectURL(url);
  }
}
export function guide(w: number, h: number) {
  const p = Array.from({ length: 33 }, () => ({ x: 0, y: 0 }));
  for (const s of [-1, 1]) {
    const j = s === 1 ? 0 : 1;
    for (const [k, x, y] of [
      [11, 0.102, 0.23],
      [13, 0.14, 0.37],
      [15, 0.16, 0.51],
      [23, 0.07, 0.5],
      [25, 0.07, 0.72],
      [27, 0.075, 0.93],
      [31, 0.095, 0.96],
    ]) {
      p[k + j] = { x: w / 2 + s * h * x, y: y * h };
    }
  }
  return p;
}
const mix = (a: Point, b: Point, t = 0.5) => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
});
const d = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);
export type Adjustment = { x: number; y: number; scale: number };
export function paint(
  ctx: CanvasRenderingContext2D,
  p: Point[],
  img: HTMLCanvasElement,
  slot: number,
  adjust: Adjustment,
  long: boolean,
) {
  const L = p[11].x < p[12].x ? 11 : 12,
    R = 23 - L;
  const shoulder = mix(p[L], p[R]),
    hip = mix(p[23], p[24]),
    span = d(p[L], p[R]),
    body = d(shoulder, hip);
  const anchor = [shoulder, hip, p[27]][slot];
  if (body < 1 || span < 1) return;
  ctx.save();
  ctx.translate(anchor.x + adjust.x, anchor.y + adjust.y);
  ctx.scale(adjust.scale, adjust.scale);
  ctx.translate(-anchor.x, -anchor.y);
  // Map horizontal fabric bands to the joint chain. The projected width
  // changes continuously through elbows and knees.
  type Row = [number, number, number, Point, number];
  function strip(rows: Row[]) {
    for (let j = 1; j < rows.length; j++) {
      const [v0, l0, r0, a, w0] = rows[j - 1],
        [v1, l1, r1, b, w1] = rows[j];
      const n = Math.ceil(Math.max(d(a, b), 1));
      const axis = (from: Point, to: Point) =>
        Math.atan2(from.x - to.x, to.y - from.y);
      const angle = axis(a, b);
      const start = j > 1 ? axis(rows[j - 2][3], b) : angle;
      const end = j + 1 < rows.length ? axis(a, rows[j + 1][3]) : angle;
      ctx.save();
      const matrix = ctx.getTransform();
      for (let k = 0; k < n; k++) {
        const t = k / n,
          l = l0 + t * (l1 - l0),
          r = r0 + t * (r1 - r0),
          w = w0 + t * (w1 - w0);
        ctx.setTransform(matrix);
        ctx.translate(a.x + t * (b.x - a.x), a.y + t * (b.y - a.y));
        ctx.rotate(start + (end - start) * t);
        ctx.drawImage(
          img,
          l * img.width,
          (v0 + (v1 - v0) * t) * img.height,
          (r - l) * img.width,
          Math.max(1, ((v1 - v0) * img.height) / n),
          -w / 2,
          0,
          w,
          1.9,
        );
      }
      ctx.restore();
    }
  }
  for (const i of [L, R]) {
    const left = i === L;
    if (slot === 0) {
      const a = p[i],
        e = p[i + 2],
        w = p[i + 4];
      const arm = (
        v: number,
        l: number,
        r: number,
        q: Point,
        width: number,
      ): Row => [v, left ? l : 1 - r, left ? r : 1 - l, q, span * width];
      strip([
        arm(0.13, 0.09, 0.32, mix(a, e, -0.115), 0.31),
        arm(0.29, 0.04, 0.23, mix(a, e, 0.35), 0.37),
        arm(0.55, 0.01, 0.19, e, 0.32),
        arm(0.98, 0, 0.18, mix(e, w, 1.045), 0.27),
      ]);
    } else if (slot === 1) {
      const a = p[i + 12],
        k = p[i + 14],
        b = p[i + 16];
      const leg = (v: number, q: Point, width: number): Row => [
        v,
        left ? 0 : 0.5,
        left ? 0.5 : 1,
        q,
        span * width,
      ];
      strip([
        leg(0.08, a, 0.57),
        leg(0.34, mix(a, k, 0.52), 0.51),
        leg(0.58, k, 0.44),
        leg(0.999, mix(k, b, 1.04), 0.41),
      ]);
    } else {
      const ankle = p[i + 16],
        toe = p[i + 20],
        width = span * 0.53;
      ctx.save();
      ctx.translate(ankle.x, mix(ankle, toe).y);
      ctx.scale(left ? -1 : 1, 1);
      ctx.drawImage(
        img,
        -width * 0.39,
        -width * 0.24,
        width,
        (width * img.height) / img.width,
      );
      ctx.restore();
    }
  }
  if (slot === 0) {
    const at = (t: number) => mix(shoulder, hip, t);
    strip([
      [0, 0.18, 0.82, at(-0.215), span * 1.29],
      [0.17, 0.18, 0.82, at(-0.027), span * 1.33],
      [0.62, 0.19, 0.81, at(long ? 0.96 : 0.63), span * 1.16],
      [0.995, 0.18, 0.82, at(long ? 1.54 : 1.085), span * 1.2],
    ]);
  } else if (slot === 1) {
    strip([
      [0, 0, 1, mix(hip, shoulder, 0.15), span * 1.08],
      [0.2, 0, 1, mix(hip, shoulder, -0.19), span * 1.12],
    ]);
  }
  ctx.restore();
}
