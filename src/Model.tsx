import * as T from "three";
import { useEffect, useRef, useState } from "react";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// Elliptical cross sections, from hem to shoulder. Units in centimetres.
function outfit(top: string, leg: string, shoe: string, style: string) {
  const parts: T.BufferGeometry[] = [];
  function add(g: T.BufferGeometry, color: string) {
    const mesh = g.index ? g.toNonIndexed() : g;
    const c = new T.Color(color);
    const a = new Float32Array(mesh.attributes.position.count * 3);
    for (let i = 0; i < a.length; i += 3) c.toArray(a, i);
    mesh.setAttribute("color", new T.BufferAttribute(a, 3));
    mesh.deleteAttribute("uv");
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
    oval(shoe, 10 * s, 5, 5, 8, 4, 15);
    oval(shoe, 10 * s, 7, 1, 7.6, 5, 10);
    oval("#aaa193", 10 * s, 2, 5, 8.3, 2, 15.5);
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
    oval(ivory, 32 * s, 77, 2, 3.5, 9, 5);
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
  oval(leg, 0, 94, 0, 18, 9, 10);
  const hem = long ? 68 : /pidjak/i.test(style) ? 84 : 94;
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
  if (puff) for (let y = 102; y < 142; y += 8) oval(top, 0, y, 0, 26, 7, 16);
  if (!/sviter|knit/i.test(style)) {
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
  const merged = mergeGeometries(parts)!;
  parts.forEach((g) => g.dispose());
  return merged;
}
export default function Model({
  colors,
  style,
  ru,
}: {
  colors: string[];
  style: string;
  ru: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const api = useRef<{
    paint: (g: T.BufferGeometry) => void;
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
      new T.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.86,
        side: T.DoubleSide,
      }),
    );
    mesh.rotation.y = -0.26;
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
      cam.right = (98 * w) / h;
      cam.left = -cam.right;
      cam.updateProjectionMatrix();
      request();
    });
    observer.observe(el);
    api.current = {
      paint(g) {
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
    let prev = 0;
    el.onpointerdown = (e) => {
      el.setPointerCapture(e.pointerId);
      prev = e.clientX;
    };
    el.onpointermove = (e) => {
      if (el.hasPointerCapture(e.pointerId)) {
        api.current?.turn((e.clientX - prev) * 0.019);
        prev = e.clientX;
      }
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
      mesh.material.dispose();
      renderer.dispose();
      api.current = null;
      el.onpointerdown = el.onpointermove = null;
    };
  }, []);
  const [a, b, c] = colors;
  useEffect(() => {
    api.current?.paint(outfit(a, b, c, style));
  }, [a, b, c, style]);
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
