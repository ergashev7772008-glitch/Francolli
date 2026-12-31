import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Check } from "lucide-react";
import { advance, suspension, focusScale } from "./rackMotion";
import { slots } from "./fitSlots";
import textures from "./rackTextures.json";
import type { RackLayer } from "./RackLayer";
import type { Product } from "./types";

const available = new Set(textures);
function texture(url?: string) {
  const name = url?.match(/^\/assets\/studio\/prod_(\w+)\.jpg$/)?.[1];
  return name && available.has(name) ? "/assets/rack/" + name + ".webp" : url;
}

type Props = {
  ru: boolean;
  slot: number;
  garments: Product[];
  current?: Product;
  variant?: string;
  select: (p: Product) => void;
  money: (price: number) => string;
};

export default function GarmentRack({
  ru,
  slot,
  garments,
  current,
  variant,
  select,
  money,
}: Props) {
  const rail = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const layer = useRef<RackLayer | null>(null);
  const wake = useRef<() => void>(() => {});
  const suppressClick = useRef(false);
  const [edges, setEdges] = useState(0);
  const ids = garments.map((p) => p.id).join("\n");
  const selected = current?.id;
  useEffect(() => {
    const el = canvas.current!;
    let stopped = false;
    const lost = () => {
      el.style.visibility = "hidden";
      layer.current?.dispose();
      layer.current = null;
      wake.current();
    };
    el.addEventListener("webglcontextlost", lost);
    // The interactive CSS rack paints first, including on phones without WebGL.
    const handle = window.setTimeout(async () => {
      try {
        if (stopped || !window.WebGL2RenderingContext) return;
        const { createRack } = await import("./RackLayer");
        if (!stopped) {
          layer.current = createRack(el);
          el.style.visibility = "visible";
          wake.current();
        }
      } catch {
        lost();
      }
    }, 100);
    return () => {
      stopped = true;
      clearTimeout(handle);
      el.removeEventListener("webglcontextlost", lost);
      layer.current?.dispose();
      layer.current = null;
    };
  }, []);

  useLayoutEffect(() => {
    const row = rail.current!;
    const el = canvas.current!;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const cards = Array.from(row.querySelectorAll("button"));
    const elements = cards.map((card, i) => ({
      card,
      pivot: card.querySelector<HTMLElement>(".hanger")!,
      image: card.querySelector("img")!,
      x: 0,
      spring: suspension(card.getAttribute("aria-pressed") === "true"),
      frequency: (slot === 1 ? 9.7 : 11.5) + (i % 4) * 0.48,
    }));
    let width = 0,
      height = 0,
      pitch = 0,
      max = 0;
    let frame = 0,
      lastTime = 0,
      previous = 0,
      velocity = 0,
      edge = -1;
    let slowFrames = 0;
    let drag: {
      id: number;
      start: number;
      left: number;
      x: number;
      time: number;
      speed: number;
    } | null = null;
    function schedule() {
      if (!frame) frame = requestAnimationFrame(paint);
    }
    function measure() {
      const lastWidth = width;
      width = row.clientWidth;
      height = el.clientHeight;
      if (!width || !height) return;
      pitch = cards[0]?.offsetWidth || 1;
      max = row.scrollWidth - width;
      for (const part of elements) part.x = part.card.offsetLeft + pitch / 2;
      const active = elements.find(
        (p) => p.card.getAttribute("aria-pressed") === "true",
      );
      if (lastWidth !== width)
        row.scrollLeft = active
          ? active.x - width / 2
          : cards.length >= 3
            ? pitch
            : 0;
      previous = row.scrollLeft;
      velocity = 0;
      schedule();
    }
    function paint(time: number) {
      frame = 0;
      if (!width || !height) return;
      const dt = lastTime
        ? Math.max(0.001, Math.min((time - lastTime) / 1000, 0.05))
        : 1 / 60;
      lastTime = time;
      // Keep the native scroll surface fluid on devices with slow WebGL.
      // Lower the drawing resolution before switching to the CSS 3D rack.
      if (layer.current) {
        slowFrames = Math.max(0, slowFrames + (dt >= 0.04 ? 2 : -1));
        if (slowFrames >= 10) {
          slowFrames = 0;
          if (!layer.current.lowerResolution()) {
            el.style.visibility = "hidden";
            layer.current.dispose();
            layer.current = null;
            for (const part of elements) part.pivot.hidden = false;
          }
        }
      }
      const pos = row.scrollLeft;
      const nextEdge = (pos > 2 ? 1 : 0) + (max - pos > 2 ? 2 : 0);
      if (nextEdge !== edge) {
        edge = nextEdge;
        setEdges(edge);
      }
      const rate = Math.min(9, Math.max(-9, (pos - previous) / (pitch * dt)));
      previous = pos;
      const before = velocity;
      velocity += (rate - velocity) * (1 - Math.exp(-28 * dt));
      if (Math.abs(velocity) < 0.01) velocity = 0;
      let active = Math.abs(velocity) > 0;
      const gpu = layer.current;
      gpu?.begin(width, height);
      for (const part of elements) {
        const x = part.x - pos;
        if (x < -pitch || x > width + pitch) {
          if (!gpu && part.pivot.hidden) part.pivot.hidden = false;
          continue;
        }
        const chosen = part.card.getAttribute("aria-pressed") === "true";
        const spring = part.spring;
        if (motion.matches) Object.assign(spring, suspension(chosen));
        else if (
          advance(
            spring,
            dt,
            slot >= 2 ? 0 : velocity - before,
            part.frequency,
            chosen,
          )
        )
          active = true;

        const side = Math.max(-1, Math.min(1, (x / width - 0.5) * 2.5));
        const angle = slot >= 2 ? 0 : spring.angle;
        const yaw = motion.matches
          ? 0
          : -side * (0.4 - spring.depth * 0.3) + velocity * 0.021;
        const scale = focusScale(x - width / 2, pitch, spring.depth);
        const img = part.image;
        const rendered =
          img?.complete &&
          img.naturalWidth &&
          img.dataset.texture === "true" &&
          gpu?.draw(img, slot, x, pitch, angle, yaw, scale, spring.hem - angle);
        if (rendered) {
          if (!part.pivot.hidden) part.pivot.hidden = true;
        } else {
          if (part.pivot.hidden) part.pivot.hidden = false;
          part.pivot.style.transform =
            "perspective(440px) rotateZ(" +
            -angle +
            "rad) rotateY(" +
            yaw +
            "rad) scale(" +
            scale +
            ")";
        }
      }
      gpu?.end();
      if (active && !motion.matches) schedule();
      else lastTime = 0;
    }
    // Touch and trackpad momentum stay native. Capture the mouse only once it
    // has crossed the drag threshold, so taps and keyboard clicks still work.
    function down(e: PointerEvent) {
      suppressClick.current = false;
      if (e.pointerType !== "mouse" || e.button !== 0 || !max) return;
      drag = {
        id: e.pointerId,
        start: e.clientX,
        left: row.scrollLeft,
        x: e.clientX,
        time: e.timeStamp,
        speed: 0,
      };
    }
    function move(e: PointerEvent) {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.start;
      if (!suppressClick.current && Math.abs(dx) < 5) return;
      if (!suppressClick.current) {
        suppressClick.current = true;
        row.setPointerCapture(e.pointerId);
        row.classList.add("dragging");
      }
      const elapsed = e.timeStamp - drag.time;
      if (elapsed > 0)
        drag.speed =
          0.45 * drag.speed + (0.55 * (drag.x - e.clientX)) / elapsed;
      drag.time = e.timeStamp;
      drag.x = e.clientX;
      row.scrollLeft = drag.left - dx;
    }
    function up(e?: PointerEvent) {
      row.classList.remove("dragging");
      if (
        e?.type === "pointerup" &&
        drag &&
        !motion.matches &&
        suppressClick.current &&
        e.timeStamp - drag.time < 80
      ) {
        const glide = Math.max(
          -2 * pitch,
          Math.min(2 * pitch, drag.speed * 120),
        );
        const target = Math.round((row.scrollLeft + glide) / pitch) * pitch;
        row.scrollTo({ left: target, behavior: "smooth" });
      }
      drag = null;
    }
    function leave() {
      if (!suppressClick.current) drag = null;
    }
    wake.current = schedule;
    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(el);
    motion.addEventListener("change", schedule);
    row.addEventListener("scroll", schedule, { passive: true });
    row.addEventListener("pointerdown", down);
    row.addEventListener("pointermove", move);
    row.addEventListener("pointerup", up);
    row.addEventListener("pointercancel", up);
    row.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(frame);
      wake.current = () => {};
      resize.disconnect();
      motion.removeEventListener("change", schedule);
      row.removeEventListener("scroll", schedule);
      row.removeEventListener("pointerdown", down);
      row.removeEventListener("pointermove", move);
      row.removeEventListener("pointerup", up);
      row.removeEventListener("pointercancel", up);
      row.removeEventListener("pointerleave", leave);
      up();
    };
  }, [slot, ids]);

  useLayoutEffect(() => {
    wake.current();
  }, [selected, variant]);

  function slide(dir: number) {
    const el = rail.current!;
    el.scrollBy({
      left: dir * (el.querySelector("button")?.offsetWidth || 0),
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }

  return (
    <div
      className={
        "rackWindow " + (slot >= 2 ? "shelf" : slot === 1 ? "clips" : "jackets")
      }
    >
      <canvas className="rackLayer" ref={canvas} aria-hidden="true" />
      <div
        className="rail"
        ref={rail}
        role="group"
        aria-label={slots[slot][ru ? "ru" : "uz"]}
        onKeyDown={(e) => {
          if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key))
            return;
          const buttons = Array.from(rail.current!.querySelectorAll("button"));
          const index = buttons.indexOf(e.target as HTMLButtonElement);
          const next =
            e.key === "Home"
              ? 0
              : e.key === "End"
                ? buttons.length - 1
                : index + (e.key === "ArrowLeft" ? -1 : 1);
          e.preventDefault();
          buttons[next]?.focus({ preventScroll: true });
          buttons[next]?.scrollIntoView({
            block: "nearest",
            inline: "center",
            behavior: "instant",
          });
        }}
      >
        {garments.map((p) => {
          const chosen = p.id === selected;
          const original = (chosen && variant) || p.colors[0]?.image || p.image;
          const src = texture(original);
          return (
            <button
              type="button"
              key={p.id}
              aria-pressed={chosen}
              onClick={(e) => {
                if (suppressClick.current && e.detail !== 0) return;
                select(p);
                rail.current!.scrollTo({
                  left:
                    e.currentTarget.offsetLeft +
                    (e.currentTarget.offsetWidth - rail.current!.clientWidth) /
                      2,
                  behavior: matchMedia("(prefers-reduced-motion: reduce)")
                    .matches
                    ? "instant"
                    : "smooth",
                });
              }}
            >
              <div className="hanger" aria-hidden>
                {slot < 2 && (
                  <svg viewBox="0 0 100 40" fill="none">
                    <path
                      d="M43 10C42 -1 61 0 56 11L50 17V23"
                      stroke="#8a6038"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                    <path
                      d={
                        slot === 0
                          ? "M8 38 Q8 32 14 31L44 20 Q50 18 56 20L86 31Q92 32 92 38L50 26Z"
                          : "M24 27H76V32H24Z"
                      }
                      fill="#895531"
                    />
                    {slot === 1 && (
                      <path
                        d="M31 28V38M69 28V38"
                        stroke="#9e753c"
                        strokeWidth="5"
                      />
                    )}
                  </svg>
                )}
                {src && (
                  <img
                    src={src}
                    data-texture={src !== original}
                    alt=""
                    decoding="async"
                    draggable={false}
                    onLoad={() => wake.current()}
                    onError={(e) => {
                      if (
                        e.currentTarget.dataset.texture === "true" &&
                        original
                      ) {
                        e.currentTarget.dataset.texture = "false";
                        e.currentTarget.src = original;
                      }
                      wake.current();
                    }}
                  />
                )}
              </div>
              <span className="rackInfo">
                <span>{ru ? p.nameRu : p.nameUz}</span>
                <b>{money(p.price)}</b>
              </span>
              {chosen && (
                <span className="picked">
                  <Check size={14} strokeWidth={2.6} />
                </span>
              )}
            </button>
          );
        })}
        {!garments.length && (
          <p>{ru ? "Нет в наличии" : "Hozircha mavjud emas"}</p>
        )}
      </div>
      {[-1, 1].map((dir, i) => (
        <button
          key={dir}
          type="button"
          className={"railStep " + (i ? "next" : "prev")}
          hidden={!(edges & (i + 1))}
          onClick={() => slide(dir)}
          aria-label={
            i ? (ru ? "Следующие" : "Keyingi") : ru ? "Предыдущие" : "Oldingi"
          }
        >
          {i ? <ChevronRight size={19} /> : <ChevronLeft size={19} />}
        </button>
      ))}
    </div>
  );
}
