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
      const back = z < 0;
      let u = 0.5 + x / 68,
        v = (y - hem) / (153 - hem);
      if (slot === 0) {
        if (sleeve) {
          const outer = 0.07 + (Math.abs(x) - 27) / 170;
          u = x < 0 ? outer : 1 - outer;
          v = (y - 82) / 72;
        } else {
          u = 0.5 + x / 76;
          v = 0.07 + 0.93 * v;
        }
        if (back && !sleeve) u = (x < 0 ? 0.24 : 0.76) + x / 400;
      } else if (slot === 1) {
        u = 0.5 + x / 44;
        if (legSide && y < 90)
          u = legSide < 0 ? Math.min(0.34, u) : Math.max(0.66, u);
        v = (y - 6) / 93;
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
        p.push(side * x + w * Math.sin(a), y, z + d * Math.cos(a));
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
  oval(ivory, 0, 165, 0, 9, 12, 10);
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
        [46, 8.8, 10, 10, 1],
        [49, 9, 10.5, 10],
        [78, 10.2, 12, 9],
        [91, 10.5, 12, 9],
        [99, 9, 10, 8],
      ],
      s,
    );
    slot = -1;
    oval(ivory, 32 * s, 77, 2, 3.5, 9, 5);
    sleeve = true;
    slot = vest ? -1 : 0;
    cloth(
      vest ? "#ede6da" : top,
      [
        [82, 3, 4, 32, 2],
        [83, 5, 6, 32, 2],
        [88, 5, 6, 32, 2],
        [89, 6, 7, 32, 2],
        [108, 7, 8, 30, -1],
        [111, 6.8, 8, 30, -1],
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
    [113, 22, 14],
    [131, 25, 15],
    [141, 26, 13],
    [145, 21, 11],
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
  style,
  ru,
}: {
  colors: string[];
  height: number;
  weight?: number;
  photos: (string | undefined)[];
  style: string;
  ru: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const api = useRef<{
    paint: (g: T.BufferGeometry, maps: (T.Texture | null)[]) => void;
    resize: (h: number, w: number) => void;
    turn: (n: number) => void;
  } | null>(null);
  const [failed, fail] = useState(false);
  useEffect(() => {
    const el = canvas.current!;
    let renderer: T.WebGLRenderer;
    try {
      renderer = new T.WebGLRenderer({
        canvas: el,
        antialias: true,
        alpha: true,
      });
    } catch {
      fail(true);
      return;
    }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
    const scene = new T.Scene(),
      cam = new T.OrthographicCamera(-100, 100, 100, -100, 1, 800);
    cam.position.set(0, 118, 390);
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
    mesh.rotation.y = -0.08;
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
    const observer = new ResizeObserver(() => {
      const w = el.clientWidth,
        h = el.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      const half = Math.max(98, (56 * h) / w);
      cam.top = half;
      cam.bottom = -half;
      cam.right = (half * w) / h;
      cam.left = -cam.right;
      cam.updateProjectionMatrix();
      request();
    });
    observer.observe(el);
    api.current = {
      resize(h, w) {
        mesh.scale.set(w, h, w);
        request();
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
        request();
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
  useEffect(() => {
    const h = T.MathUtils.clamp(1 + (height - 177) / 355, 0.76, 1.035);
    const w = weight
      ? T.MathUtils.clamp(
          Math.pow(((weight / 72) * 177) / height, 0.38),
          0.78,
          1.34,
        )
      : 1;
    api.current?.resize(h, w);
  }, [height, weight]);
  const [top, pants, shoes] = photos;
  useEffect(() => {
    let active = true;
    const prepare = async (url?: string) => {
      if (!url) return null;
      try {
        return await fabric(url);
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
    });
    return () => {
      active = false;
    };
  }, [a, b, c, style, top, pants, shoes]);
  return failed ? (
    <p>
      {ru
        ? "3D недоступно. Выберите вещи по фото."
        : "3D ochilmadi. Kiyimlarni rasmdan tanlang."}
    </p>
  ) : (
    <>
      <canvas ref={canvas} aria-label={ru ? "Манекен" : "Maneken"} />
      {[-1, 1].map((s) => (
        <button
          key={s}
          aria-label={
            s < 0 ? (ru ? "Влево" : "Chapga") : ru ? "Вправо" : "O‘ngga"
          }
          onClick={() => api.current?.turn((s * Math.PI) / 4)}
        >
          {s < 0 ? "↶" : "↷"}
        </button>
      ))}
      <small>
        {ru ? "Проведите для поворота" : "Aylantirish uchun suring"} · 360°
      </small>
    </>
  );
}
