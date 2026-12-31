// Landmarks of the front-facing, clothed 800 × 1200 studio portrait.
// Keep the soles on the floor. Reserve headroom so taller figures remain
// visibly taller instead of being scaled back to fill the same frame.
const width = 800,
  height = 1200,
  crown = 59,
  floor = 1154;
const center = width / 2;
export function mannequinProfile(cm: number, kg?: number) {
  const relative = cm / 177;
  const range = cm < 177 ? 0.42 : 0.123;
  const scale = 0.9 + range * Math.tanh((relative - 1) / range);
  const headY = floor - (floor - crown) * scale;
  // Bound the visual estimate for measurements far from the studio sample.
  const density = kg === undefined ? 0 : Math.log(kg / (72 * relative ** 2));
  const limit = density < 0 ? 0.48 : 0.74;
  const build = limit * Math.tanh(density / limit);
  const frame = 0.9 + 0.45 * (scale - 0.9);
  const extremity = 0.9 + 0.33 * (scale - 0.9);
  const chinY = headY + (196 - crown) * extremity;
  const ankleY = floor - (floor - 1067) * extremity;
  // Linear dimensions are illustrative. The waist varies more than the
  // shoulders, and a change in weight should barely affect head or shoe size.
  return {
    headY,
    chinY,
    ankleY,
    frame,
    build,
    head: extremity * (1 + 0.045 * build),
    shoulders: frame * (1 + 0.34 * build),
    chest: frame * (1 + 0.56 * build),
    waist: frame * (1 + 0.84 * build),
    hips: frame * (1 + 0.57 * build),
    thigh: frame * (1 + 0.45 * build),
    calf: frame * (1 + 0.28 * build),
    foot: extremity * (1 + 0.04 * build),
  };
}

let pixels: Uint8ClampedArray | undefined;
let loading: Promise<void> | undefined;
export const studioBase = "/assets/studio-base.jpg";
function loadStudioBase() {
  if (!loading) {
    const image = new Image();
    image.src = studioBase;
    loading = image
      .decode()
      .then(() => {
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d")!;
        ctx.drawImage(image, 0, 0, width, height);
        pixels = ctx.getImageData(0, 0, width, height).data;
      })
      .catch((error) => {
        loading = undefined;
        throw error;
      });
  }
  return loading;
}

function mix(a: number, b: number, t: number) {
  return a + (b - a) * t;
}
type Profile = ReturnType<typeof mannequinProfile>;
// The joint separating torso from arms moves with the body. The outer
// segment controls arm thickness independently of the waist.
function bands(p: Profile) {
  const arm = p.frame * (1 + 0.32 * p.build);
  return [
    [0, 60, p.head, p.head],
    [170, 60, p.head, p.head],
    [209, 60, p.head, p.head],
    [265, 116, p.shoulders, arm],
    [357, 103, p.chest, arm],
    [465, 98, p.waist, arm],
    [516, 100, p.waist, arm],
    [612, 118, p.hips, arm],
    [722, 115, p.thigh, arm],
    [805, 110, p.thigh, p.thigh],
    [985, 105, p.calf, p.calf],
    [1100, 110, p.foot, p.foot],
    [height, 110, p.foot, p.foot],
  ];
}

// Render only on measurement changes. Inverse sampling keeps seams smooth
// and avoids stretching the background at the edges of the studio.
function drawMannequin(canvas: HTMLCanvasElement, p: Profile) {
  if (!pixels) throw Error("file");
  const ctx = canvas.getContext("2d")!;
  const output = ctx.createImageData(width, height);
  const dst = output.data;
  const rows = bands(p);
  const vertical = [
    [0, 0],
    [p.headY, crown],
    [p.chinY, 196],
    [p.ankleY, 1067],
    [floor, floor],
    [height, height],
  ];
  let segment = 0,
    band = 0;
  for (let y = 0; y < height; y++) {
    while (y > vertical[segment + 1][0]) segment++;
    const [top, from] = vertical[segment],
      [bottom, to] = vertical[segment + 1];
    const sy = mix(from, to, (y - top) / (bottom - top));
    const row = Math.min(height - 2, Math.floor(sy));
    const v = sy - row;
    while (sy > rows[band + 1][0]) band++;
    const a = rows[band],
      b = rows[band + 1];
    const t = (sy - a[0]) / (b[0] - a[0]);
    const ease = t * t * (3 - 2 * t);
    const joint = mix(a[1], b[1], ease);
    const body = mix(a[2], b[2], ease);
    const arm = mix(a[3], b[3], ease);
    const inner = joint * body,
      outer = inner + (210 - joint) * arm;
    const edge = (center - 210) / (center - outer);
    for (let x = 0; x < width; x++) {
      const distance = Math.abs(x - center);
      const offset =
        distance < inner
          ? distance / body
          : distance < outer
            ? joint + (distance - inner) / arm
            : 210 + (distance - outer) * edge;
      const sx = Math.min(
        width - 1,
        Math.max(0, center + (x < center ? -offset : offset)),
      );
      const col = Math.min(width - 2, Math.floor(sx)),
        u = sx - col;
      const i = 4 * (row * width + col),
        j = i + 4 * width;
      const target = 4 * (y * width + x);
      for (let k = 0; k < 3; k++) {
        dst[target + k] = mix(
          mix(pixels[i + k], pixels[i + 4 + k], u),
          mix(pixels[j + k], pixels[j + 4 + k], u),
          v,
        );
      }
      dst[target + 3] = 255;
    }
  }
  ctx.putImageData(output, 0, 0);
}

// Reuse the last portrait across product and color changes. It contains
// only the neutral store mannequin. Customer photos never enter this path.
let previous: { profile: Profile; url: string } | undefined;
export async function studioPortrait(profile: Profile, signal: AbortSignal) {
  await loadStudioBase();
  signal.throwIfAborted();
  if (
    previous &&
    previous.profile.headY === profile.headY &&
    previous.profile.build === profile.build
  )
    return previous.url;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  drawMannequin(canvas, profile);
  const url = canvas.toDataURL("image/jpeg", 0.94);
  previous = { profile, url };
  return url;
}
