import type { BufferGeometry } from "three";

// Coordinates in cm. Shape is an illustration, not a size recommendation.
// The same vertical profile moves the jacket, sleeves and waistband together.
const profile = [
  // y, lateral response, front/back response
  [0, 0, 0],
  [10, 0, 0],
  [38, 0.45, 0.5],
  [50, 0.48, 0.56],
  [78, 0.83, 0.92],
  [92, 0.9, 1.05],
  [107, 1.05, 1.32],
  [118, 0.94, 1.18],
  [131, 0.68, 0.86],
  [141, 0.49, 0.54],
  [148, 0.24, 0.28],
  [154, 0.1, 0.13],
  [160, 0, 0],
  [177, 0, 0],
];
export function fitBody(g: BufferGeometry, cm: number, kg?: number) {
  const p = g.getAttribute("position"),
    normal = g.getAttribute("normal");
  if (!p) return;
  const rest = (g.userData.rest ??= {
    pos: p.array.slice(),
    norm: normal.array.slice(),
  });
  const height = cm / 177;
  const frame = height ** 0.54;
  // Volume follows mass. Smoothly limit extreme estimates without hard cutoffs.
  const change =
    kg === undefined
      ? 0
      : 0.52 * Math.tanh(Math.log(kg / (72 * height ** 2)) * 0.98);
  for (let i = 0; i < p.count; i++) {
    const j = i * 3,
      x = rest.pos[j],
      y = rest.pos[j + 1],
      z = rest.pos[j + 2];
    let k = 1;
    while (k < profile.length - 1 && profile[k][0] < y) k++;
    const a = profile[k - 1],
      b = profile[k],
      t = (y - a[0]) / (b[0] - a[0]);
    const width = frame * (1 + change * (a[1] + t * (b[1] - a[1])));
    const depth = frame * (1 + change * (a[2] + t * (b[2] - a[2])));
    // Keep the head and hands close to their natural proportions.
    const skull = Math.max(0, Math.min(1, (y - 151) / 5));
    const head = height ** 0.4;
    const sx = width * (1 - skull) + head * skull,
      sz = depth * (1 - skull) + head * skull;
    const sy = y > 154 ? head : (cm - 23 * head) / 154;
    const py = y > 154 ? cm - (177 - y) * head : y * sy;
    p.setXYZ(i, x * sx, py, z * sz);
    const nx = rest.norm[j] / sx,
      ny = rest.norm[j + 1] / sy,
      nz = rest.norm[j + 2] / sz;
    const length = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    normal.setXYZ(i, nx / length, ny / length, nz / length);
  }
  p.needsUpdate = normal.needsUpdate = true;
  g.computeBoundingBox();
  g.computeBoundingSphere();
}
