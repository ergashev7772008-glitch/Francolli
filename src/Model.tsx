import { SoftwareStudio } from "./SoftwareStudio";
import MannequinAI from "./MannequinAI";
import { fitBody } from "./Proportions";
import { fabric } from "./StudioPhoto";
import * as T from "three";
import { useEffect, useRef, useState } from "react";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// Elliptical cross sections, from hem to shoulder. Units in centimetres.
function outfit(
  top: string,
  leg: string,
  shoe: string,
  style: string,
  maps: (T.Texture | null)[],
) {
  let legSide = 0,
    slot = -1,
    sleeve = false;
  const materials: number[] = [];
  const hem = /palto/i.test(style) ? 68 : /pidjak/i.test(style) ? 84 : 94;
  const parts: T.BufferGeometry[] = [];
  function add(g: T.BufferGeometry, color: string) {
    const mesh = g.index ? g.toNonIndexed() : g;
    const pos = mesh.attributes.position;
    const textured = !!maps[slot];
    const c = new T.Color(textured ? "#ffffff" : color);
    const uv = new Float32Array(pos.count * 2);
    for (let j = 0; j < pos.count; j++) {
      const x = pos.getX(j),
        y = pos.getY(j),
        z = pos.getZ(j);
      const clamp = (n: number) => T.MathUtils.clamp(n, 0.025, 0.975);
      // Keep the front photo on front-facing triangles only. Across the
      // side seam sample fabric, never stretch the zipper over the back.
      const tri = j - (j % 3);
      const back = pos.getZ(tri) + pos.getZ(tri + 1) + pos.getZ(tri + 2) < 0;
      let u = 0.5 + x / 68,
        v = (y - hem) / (153 - hem);
      if (slot === 0) {
        if (sleeve) {
          const center = 32 - 11 * T.MathUtils.smoothstep(y, 94, 149);
          const outer = 0.09 - (Math.abs(x) - center) / 135;
          u = x < 0 ? outer : 1 - outer;
          v = (y - 82) / 93;
        } else {
          u = 0.5 + x / 76;
          v = 0.07 + 0.93 * v;
        }
        if (back && !sleeve) {
          u = 0.295 + x / 380;
          v = 0.33 + v * 0.38;
        }
      } else if (slot === 1) {
        u = 0.5 + x / 44;
        v = (y - 6) / 93;
        if (legSide) {
          const center = legSide * 10;
          const local = (x - center) / 75;
          const blend = T.MathUtils.smoothstep(y, 70, 92);
          u = T.MathUtils.lerp((legSide < 0 ? 0.22 : 0.78) + local, u, blend);
        }
        if (back && y > 72) v = 0.61 + (y - 72) / 200;
      } else if (slot === 2) {
        u = 0.18 + (0.62 * (z + 10)) / 30;
        v = 0.16 + (y - 1) / 20;
      }
      uv[j * 2] = clamp(u);
      uv[j * 2 + 1] = clamp(v);
    }
    materials.push(textured ? slot + 1 : 0);
    mesh.setAttribute("uv", new T.BufferAttribute(uv, 2));
    const a = new Float32Array(mesh.attributes.position.count * 3);
    for (let i = 0; i < a.length; i += 3) c.toArray(a, i);
    mesh.setAttribute("color", new T.BufferAttribute(a, 3));

    parts.push(mesh);
  }
  function oval(
    c: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) {
    add(new T.SphereGeometry(1, 24, 16).scale(w, h, d).translate(x, y, z), c);
  }
  function cloth(c: string, rows: number[][], side = 1) {
    const p: number[] = [],
      indices: number[] = [];
    rows.forEach(([y, w, d, x = 0, z = 0], j) => {
      for (let i = 0; i < 40; i++) {
        const a = (i * Math.PI) / 20;
        // Small longitudinal folds, smoothed out near the neckline.
        const folds =
          slot === 0 || slot === 1
            ? (0.013 * Math.sin(7 * a + y * 0.07) +
                0.008 * Math.sin(11 * a - y * 0.11)) *
              (1 - T.MathUtils.smoothstep(y, 130, 148))
            : 0;
        p.push(
          side * x + w * (1 + folds) * Math.sin(a),
          y,
          z + d * (1 + folds) * Math.cos(a),
        );
        const k = j * 40 + i,
          l = j * 40 + ((i + 1) % 40);
        if (j) indices.push(k - 40, l - 40, k, k, l - 40, l);
      }
    });
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(p, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    add(g, c);
  }
  const ivory = "#dfcdb4",
    trim = "#bda37b",
    dark = "#302c29";
  const vest = /jilet/i.test(style),
    long = /palto/i.test(style),
    puff = /puffer/i.test(style);
  // Sculpted display head, jaw and ears.
  cloth(ivory, [
    [154, 1, 1, 0, 6],
    [154.6, 3, 4, 0, 5],
    [156, 5.1, 6.7, 0, 3],
    [159, 6.8, 8.5, 0, 1],
    [162, 7.4, 9.5],
    [165, 7.6, 9.9, 0, -0.6],
    [168, 7.9, 10, 0, -0.8],
    [171, 7.6, 9.4, 0, -0.7],
    [173, 6.8, 8.6, 0, -0.7],
    [175, 5.4, 6.5, 0, -0.8],
    [176.5, 3, 3.9],
    [177, 0, 0],
  ]);
  for (const s of [-1, 1]) oval(ivory, 7.45 * s, 163, -0.6, 1, 2.65, 1.65);

  cloth(ivory, [
    [140, 7, 7],
    [153, 5, 6],
    [162, 6, 6],
  ]);
  for (const s of [-1, 1]) {
    slot = 2;
    oval(shoe, 10 * s, 5, 5, 8, 4, 15);
    oval(shoe, 10 * s, 7, 1, 7.6, 5, 10);
    slot = -1;
    oval("#aaa193", 10 * s, 2, 5, 8.3, 2, 15.5);
    legSide = s;
    slot = 1;
    cloth(
      leg,
      [
        [6, 6, 6, 10],
        [8, 8, 9, 10],
        [11, 8.1, 9.2, 10],
        [14, 7.8, 9, 10],
        [37, 8.2, 9.6, 10],
        [43, 8.6, 10, 10, 1],
        [45, 8.4, 9.6, 10, 1],
        [46, 8.8, 10, 10, 1],
        [49, 9, 10.5, 10],
        [56, 9, 10, 10],
        [66, 9.6, 11, 10],
        [78, 10.15, 12, 10],
        [91, 10.5, 12, 9],
        [99, 9, 10, 8],
      ],
      s,
    );
    slot = -1;
    cloth(
      ivory,
      [
        [73, 1.8, 3, 31, 3],
        [75, 2.7, 4.3, 31, 3],
        [80, 2.6, 4, 32, 2],
        [85, 2.5, 3, 32, 2],
      ],
      s,
    );
    for (let f = 0; f < 4; f++)
      oval(
        ivory,
        31 * s,
        72 + Math.abs(f - 1.4) * 0.8,
        5.6 - f * 1.8,
        1.25,
        4.8,
        0.94,
      );
    oval(ivory, 29.5 * s, 76, 6, 1.55, 3.7, 1.5);
    sleeve = true;
    slot = vest ? -1 : 0;
    cloth(
      vest ? "#ede6da" : top,
      [
        [82, 3, 4, 32, 2],
        [83, 5, 6, 32, 2],
        [88, 5, 6, 32, 2],
        [89, 6, 7, 32, 2],
        [98, 6.65, 7.6, 31, 1],
        [104, 7, 8, 30.4, -0.4],
        [107, 6.65, 7.5, 30, -1],
        [108, 7, 8, 30, -1],
        [111, 6.8, 8, 30, -1],
        [116, 7.3, 8.4, 29, -1],
        [128, 7.8, 9.5, 26],
        [136, 8, 10, 24],
        [141, 7, 9, 22],
        [145, 4, 6, 20],
        [146, 0, 0, 18],
      ],
      s,
    );
  }
  sleeve = false;
  legSide = 0;
  slot = 1;
  oval(leg, 0, 94, 0, 18, 9, 10);
  slot = 0;
  cloth(top, [
    [hem, 21, 14],
    [hem + 1, 22, 15],
    [hem + 5, 22, 15],
    [hem + 6, 23, 15.5],
    [104, 22.6, 14.4],
    [108, 22, 14.5],
    [113, 21.6, 14],
    [121, 22.7, 14.5],
    [131, 25, 15],
    [138, 24.8, 14],
    [141, 24, 13],
    [144, 21.5, 12],
    [146, 17, 10],
    [148, 9, 8],
    [153, 8, 8],
    [153, 5, 5],
  ]);
  if (puff && !maps[0])
    for (let y = 102; y < 142; y += 8) oval(top, 0, y, 0, 26, 7, 16);
  slot = -1;
  if (!maps[0] && !/sviter|knit/i.test(style)) {
    cloth(dark, [
      [hem, 0.35, 0.4, 0, 15],
      [hem + 6, 0.35, 0.4, 0, 15.5],
      [113, 0.35, 0.4, 0, 14],
      [131, 0.35, 0.4, 0, 15],
      [141, 0.35, 0.4, 0, 13],
      [148, 0.35, 0.4, 0, 8],
      [153, 0.35, 0.4, 0, 8],
    ]);
    for (let y = hem + 9; y < 142; y += 10)
      oval(trim, 0, y, y < 124 ? 14.8 : 15, 0.75, 0.75, 0.75);
  }
  const merged = mergeGeometries(parts, true)!;
  merged.groups.forEach((group, j) => (group.materialIndex = materials[j]));
  parts.forEach((g) => g.dispose());
  return merged;
}
export default function Model({
  colors,
  height,
  weight,
  photos,
  cloud,
  tints,
  style,
  ru,
}: {
  colors: string[];
  height: number;
  weight?: number;
  cloud: boolean;
  photos: (string | undefined)[];
  tints: (string | undefined)[];
  style: string;
  ru: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const api = useRef<{
    capture: (front: boolean) => string;
    paint: (g: T.BufferGeometry, maps: (T.Texture | null)[]) => void;
    resize: (h: number, w: number | undefined, zoom: boolean) => void;
    turn: (n: number) => void;
  } | null>(null);
  const [failed, fail] = useState(false);
  useEffect(() => {
    const el = canvas.current!;
    let renderer: T.WebGLRenderer | SoftwareStudio;
    try {
      renderer = el.getContext("webgl2", { alpha: true, antialias: true })
        ? new T.WebGLRenderer({
            canvas: el,
            antialias: true,
            alpha: true,
          })
        : new SoftwareStudio(el);
    } catch {
      fail(true);
      return;
    }
    renderer.setPixelRatio(Math.min(Math.max(devicePixelRatio, 1.65), 2.5));
    const scene = new T.Scene(),
      cam = new T.OrthographicCamera(-100, 100, 100, -100, 1, 800);
    cam.position.set(0, 89, 390);
    cam.lookAt(0, 89, 0);
    const mesh = new T.Mesh(
      new T.BufferGeometry(),
      Array.from(
        { length: 4 },
        () =>
          new T.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.86,
            side: T.DoubleSide,
          }),
      ),
    );
    mesh.rotation.y = 0;
    const key = new T.DirectionalLight(0xfff6ea, 2.25);
    key.position.set(-4, 6, 4);
    const rim = new T.DirectionalLight(0xffffff, 2);
    rim.position.set(3, 4, -3);
    scene.add(mesh, key, rim, new T.HemisphereLight(0xffffff, 0xcfc2b7, 1.65));
    let frame = 0,
      target = mesh.rotation.y;
    function draw() {
      frame = 0;
      mesh.rotation.y += (target - mesh.rotation.y) * 0.3;
      renderer.render(scene, cam);
      if (Math.abs(target - mesh.rotation.y) > 0.001) request();
    }
    function request() {
      if (!frame) frame = requestAnimationFrame(draw);
    }
    let stature = 177,
      mass: number | undefined,
      closeUp = false;
    function layout() {
      const w = el.clientWidth,
        h = el.clientHeight;
      if (!w || !h) return;
      const span = Math.max(206, stature + 18);
      const size = mesh.geometry.boundingBox?.getSize(new T.Vector3());
      const requiredWidth = (size ? Math.max(size.x, size.z) : 80) + 8;
      const visible = Math.max(
        closeUp ? stature * 0.5 : span,
        (requiredWidth * h) / w,
      );
      el.parentElement?.style.setProperty(
        "--ruler",
        (100 * stature) / visible + "%",
      );
      cam.top = visible * (closeUp ? 0.5 : 0.95);
      cam.bottom = cam.top - visible;
      cam.right = (visible * w) / h / 2;
      cam.left = -cam.right;
      cam.position.y = closeUp ? stature * 0.615 : 0;
      cam.updateProjectionMatrix();

      request();
    }
    const observer = new ResizeObserver(() => {
      if (!el.clientWidth || !el.clientHeight) return;
      renderer.setSize(el.clientWidth, el.clientHeight, false);
      layout();
    });
    observer.observe(el);
    api.current = {
      capture(front) {
        if (!mesh.geometry.boundingBox) throw Error("loading");
        // Render a clean full-body frame at the selected angle, even when zoomed.
        const size = renderer.getSize(new T.Vector2());
        const ratio = renderer.getPixelRatio();
        const camera = cam.clone();
        const dimensions = mesh.geometry.boundingBox.getSize(new T.Vector3());
        const frame = Math.max(
          stature * 1.12,
          Math.hypot(dimensions.x, dimensions.z) * 1.7,
        );
        camera.position.y = stature / 2;
        camera.top = frame / 2;
        camera.bottom = -frame / 2;
        camera.right = frame / 3;
        camera.left = -frame / 3;
        camera.updateProjectionMatrix();
        const angle = mesh.rotation.y;
        try {
          if (front) mesh.rotation.y = 0;
          renderer.setSize(800 / ratio, 1200 / ratio, false);
          renderer.setClearColor(0xeee9e2, 1);
          renderer.render(scene, camera);
          return el.toDataURL("image/jpeg", 0.94);
        } finally {
          mesh.rotation.y = angle;
          renderer.setClearColor(0, 0);
          renderer.setSize(size.x, size.y, false);
          request();
        }
      },
      resize(h, w, zoom) {
        stature = h;
        mass = w;
        closeUp = zoom;
        fitBody(mesh.geometry, stature, mass);
        layout();
      },
      paint(g, maps) {
        maps.forEach((map, j) => {
          const mat = mesh.material[j + 1];
          mat.map?.dispose();
          mat.map = map;
          mat.needsUpdate = true;
        });
        mesh.geometry.dispose();
        mesh.geometry = g;
        fitBody(g, stature, mass);
        layout();
      },
      turn(n) {
        target += n;
        if (matchMedia("(prefers-reduced-motion: reduce)").matches)
          mesh.rotation.y = target;
        request();
      },
    };
    let prev = 0,
      time = 0,
      velocity = 0;
    el.onpointerdown = (e) => {
      el.setPointerCapture(e.pointerId);
      time = e.timeStamp;
      velocity = 0;
      prev = e.clientX;
    };
    el.onpointermove = (e) => {
      if (el.hasPointerCapture(e.pointerId)) {
        const delta = (e.clientX - prev) * 0.019;
        velocity =
          0.6 * velocity + (0.4 * delta) / Math.max(8, e.timeStamp - time);
        time = e.timeStamp;
        api.current?.turn(delta);
        prev = e.clientX;
      }
    };
    el.onpointerup = (e) => {
      if (
        e.timeStamp - time < 85 &&
        !matchMedia("(prefers-reduced-motion: reduce)").matches
      )
        api.current?.turn(T.MathUtils.clamp(velocity * 95, -1.2, 1.2));
    };
    el.addEventListener("webglcontextlost", lost);
    function lost() {
      fail(true);
    }
    return () => {
      el.removeEventListener("webglcontextlost", lost);
      observer.disconnect();
      cancelAnimationFrame(frame);
      mesh.geometry.dispose();
      mesh.material.forEach((m) => {
        m.map?.dispose();
        m.dispose();
      });
      renderer.dispose();
      api.current = null;
      el.onpointerdown = el.onpointermove = el.onpointerup = null;
    };
  }, []);
  const [a, b, c] = colors;
  const [zoom, setZoom] = useState(false);

  useEffect(() => {
    api.current?.resize(height, weight, zoom);
  }, [height, weight, zoom]);
  const [top, pants, shoes] = photos;
  const [ta, tb, tc] = tints;
  const outfitKey = JSON.stringify([colors, photos, tints, style]);
  const [painted, ready] = useState("");
  useEffect(() => {
    let active = true;
    const prepare = async (url: string | undefined, index: number) => {
      if (!url) return null;
      try {
        return await fabric(url, [ta, tb, tc][index]);
      } catch {
        return null;
      }
    };
    Promise.all([top, pants, shoes].map(prepare)).then((images) => {
      if (!active || !api.current) return;
      const maps = images.map((img) => {
        if (!img) return null;
        const texture = new T.CanvasTexture(img);
        texture.colorSpace = T.SRGBColorSpace;
        texture.anisotropy = 4;
        return texture;
      });
      api.current.paint(outfit(a, b, c, style, maps), maps);
      ready(outfitKey);
    });
    return () => {
      active = false;
    };
  }, [a, b, c, style, top, pants, shoes, ta, tb, tc, outfitKey]);
  return failed ? (
    <p>
      {ru
        ? "3D недоступно. Выберите вещи по фото."
        : "3D ochilmadi. Kiyimlarni rasmdan tanlang."}
    </p>
  ) : (
    <>
      {photos.some(Boolean) && (
        <MannequinAI
          key={JSON.stringify([height, weight, outfitKey, cloud])}
          cloud={cloud}
          ready={painted === outfitKey}
          tints={tints}
          ru={ru}
          photos={photos}
          colors={colors}
          capture={(front) => api.current?.capture(front)}
        />
      )}
      <canvas ref={canvas} aria-label={ru ? "Манекен" : "Maneken"} />
      {!zoom && (
        <div
          className="scaleLine"
          aria-hidden
          style={{
            height: "var(--ruler)",
            backgroundSize: "100% " + 1000 / height + "%",
          }}
        >
          <b>
            {height} {ru ? "см" : "sm"}
          </b>
        </div>
      )}
      <button
        className="detailZoom"
        aria-pressed={zoom}
        onClick={() => setZoom(!zoom)}
      >
        {zoom ? (ru ? "Весь рост" : "To‘liq") : ru ? "Увеличить" : "Yaqinroq"}{" "}
        {zoom ? "−" : "+"}
      </button>
      {[-1, 1].map((s) => (
        <button
          key={s}
          className="rotateBody"
          aria-label={
            s < 0 ? (ru ? "Влево" : "Chapga") : ru ? "Вправо" : "O‘ngga"
          }
          onClick={() => api.current?.turn((s * Math.PI) / 4)}
        >
          {s < 0 ? "↶" : "↷"}
        </button>
      ))}
      <small hidden={zoom}>
        {ru ? "Проведите для поворота" : "Aylantirish uchun suring"} · 360°
      </small>
    </>
  );
}
