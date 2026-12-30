import type {
  Scene,
  Mesh,
  MeshStandardMaterial,
  OrthographicCamera,
  Vector2,
} from "three";

// Orthographic rasterizer for the fitting room on devices without WebGL2.
// The model only rotates around Y, and uses unindexed, textured triangles.
export class SoftwareStudio {
  private ctx: CanvasRenderingContext2D;
  private w = 1;
  private h = 1;
  private opaque = false;
  private textures = new WeakMap<HTMLCanvasElement, ImageData>();
  constructor(private canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw Error("Canvas unavailable");
    this.ctx = ctx;
  }
  private ratio = 1;
  setPixelRatio(ratio: number) {
    const next = Math.min(2, ratio);
    if (next === this.ratio) return;
    const width = this.w / this.ratio,
      height = this.h / this.ratio;
    this.ratio = next;
    this.setSize(width, height, false);
  }
  getPixelRatio() {
    return this.ratio;
  }
  setSize(w: number, h: number, _css: boolean) {
    this.w = this.canvas.width = Math.round(w * this.ratio);
    this.h = this.canvas.height = Math.round(h * this.ratio);
  }
  getSize(v: Vector2) {
    return v.set(this.w / this.ratio, this.h / this.ratio);
  }
  setClearColor(_color: number, alpha: number) {
    this.opaque = !!alpha;
  }
  dispose() {
    this.textures = new WeakMap();
  }
  render(scene: Scene, cam: OrthographicCamera) {
    const mesh = scene.children[0] as Mesh;
    const { position, normal, uv, color } = mesh.geometry.attributes;
    if (!position) return;
    const w = this.w,
      h = this.h;
    const out = this.ctx.createImageData(w, h),
      pixels = out.data;
    const depth = new Float32Array(w * h).fill(-Infinity);
    if (this.opaque) new Uint32Array(pixels.buffer).fill(0xffe2e9ee);
    const scale = h / (cam.top - cam.bottom),
      top = cam.top + cam.position.y;
    const c = Math.cos(mesh.rotation.y),
      s = Math.sin(mesh.rotation.y);
    const px = new Float32Array(3),
      py = new Float32Array(3),
      z = new Float32Array(3),
      light = new Float32Array(3);
    for (const group of mesh.geometry.groups) {
      const mat = (mesh.material as MeshStandardMaterial[])[
        group.materialIndex || 0
      ];
      const src = mat.map?.image as HTMLCanvasElement | undefined;
      let tex = src && this.textures.get(src);
      if (src && !tex) {
        tex = src.getContext("2d")!.getImageData(0, 0, src.width, src.height);
        this.textures.set(src, tex);
      }
      for (let i = group.start; i < group.start + group.count; i += 3) {
        for (let k = 0; k < 3; k++) {
          const j = i + k,
            x = position.getX(j),
            d = position.getZ(j);
          px[k] = w * 0.5 + (x * c + d * s) * scale;
          py[k] = (top - position.getY(j)) * scale;
          z[k] = d * c - x * s;
          const nx = normal.getX(j),
            nz = normal.getZ(j);
          light[k] =
            0.76 +
            0.37 *
              Math.max(
                0,
                -0.47 * (nx * c + nz * s) +
                  0.63 * normal.getY(j) +
                  0.61 * (nz * c - nx * s),
              );
        }
        const ax = px[1] - px[0],
          ay = py[1] - py[0],
          bx = px[2] - px[0],
          by = py[2] - py[0];
        const det = ax * by - ay * bx;
        if (Math.abs(det) < 1e-6) continue;
        const left = Math.max(0, Math.floor(Math.min(px[0], px[1], px[2]))),
          right = Math.min(w - 1, Math.ceil(Math.max(px[0], px[1], px[2])));
        const first = Math.max(0, Math.floor(Math.min(py[0], py[1], py[2]))),
          last = Math.min(h - 1, Math.ceil(Math.max(py[0], py[1], py[2])));
        const red = 255 * Math.pow(color.getX(i), 1 / 2.2),
          green = 255 * Math.pow(color.getY(i), 1 / 2.2),
          blue = 255 * Math.pow(color.getZ(i), 1 / 2.2);
        for (let y = first; y <= last; y++)
          for (let x = left; x <= right; x++) {
            const dx = x + 0.5 - px[0],
              dy = y + 0.5 - py[0];
            const b = (dx * by - dy * bx) / det,
              d = (dy * ax - dx * ay) / det,
              a = 1 - b - d;
            if (a < 0 || b < 0 || d < 0) continue;
            const index = y * w + x,
              value = a * z[0] + b * z[1] + d * z[2];
            if (depth[index] >= value) continue;
            depth[index] = value;
            const shade = a * light[0] + b * light[1] + d * light[2];
            let r = red,
              g = green,
              bl = blue;
            if (tex) {
              const u =
                  a * uv.getX(i) + b * uv.getX(i + 1) + d * uv.getX(i + 2),
                v = a * uv.getY(i) + b * uv.getY(i + 1) + d * uv.getY(i + 2);
              const off =
                4 *
                (Math.floor(u * tex.width) +
                  Math.floor((1 - v) * tex.height) * tex.width);
              r = tex.data[off];
              g = tex.data[off + 1];
              bl = tex.data[off + 2];
            }
            const p = index * 4;
            pixels[p] = r * shade;
            pixels[p + 1] = g * shade;
            pixels[p + 2] = bl * shade;
            pixels[p + 3] = 255;
          }
      }
    }
    this.ctx.putImageData(out, 0, 0);
  }
}
