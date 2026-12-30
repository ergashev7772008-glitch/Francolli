import { releasePose } from "./pose";
import PhotoStage from "./PhotoStage";
import { studioPhoto } from "./StudioPhoto";
import { useState, useRef, useEffect, lazy, Suspense } from "react";
import type { Product, ProductColor } from "./types";
import type { Lang } from "./i18n/translations";
import { formatUZS } from "./utils/format";
import "./room.css";
const Model = lazy(() => import("./Model"));
function slot(p: Product) {
  if (p.category === "footwear") return 2;
  if (p.category !== "clothing") return -1;
  return /jeans|jogger/.test(p.illustrationType || "") ||
    (!p.illustrationType && /shim|брюк|джинс/i.test(p.nameUz + p.nameRu))
    ? 1
    : 0;
}
function Hanger({ i, url }: { i: number; url?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [fallback, setFallback] = useState(false);
  useEffect(() => {
    let active = true;
    const el = ref.current!;
    if (!url || !el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        studioPhoto(url)
          .then((src) => {
            if (!active) return;
            el.width = src.width;
            el.height = src.height;
            el.getContext("2d")!.drawImage(src, 0, 0);
          })
          .catch(() => {
            if (active) setFallback(true);
          });
      },
      { rootMargin: "180px" },
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      active = false;
    };
  }, [url]);
  return (
    <div className="hanger" aria-hidden>
      {i !== 2 && (
        <svg viewBox="0 0 100 40">
          <path
            d="M44 8a6 6 0 1 1 8 6l-2 7"
            stroke="#765339"
            strokeWidth="1.7"
            fill="none"
          />
          <path
            d="M7 38Q6 33 10 32L50 18 90 32Q94 33 93 38L50 26Z"
            fill="#94603b"
          />
          {i === 1 && (
            <path
              d="M9 36H91M30 33v8M70 33v8"
              stroke="#6a4832"
              strokeWidth="3"
            />
          )}
        </svg>
      )}
      {!url ? "—" : fallback ? <img alt="" src={url} /> : <canvas ref={ref} />}
    </div>
  );
}
// Damped pendulum driven by a lateral impulse from selection or rail scrolling.
function swing(el: Element | null, speed: number) {
  if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  el.getAnimations().forEach((a) => a.cancel());
  const frames = Array.from({ length: 61 }, (_, j) => {
    const t = j / 40;
    return {
      transform:
        "rotate(" + speed * Math.exp(-3.4 * t) * Math.sin(13 * t) + "deg)",
    };
  });
  el.animate(frames, { duration: 1500 });
}
function dress(button: HTMLButtonElement, slot: number) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const room = button.closest("dialog"),
    src = button.querySelector("canvas");
  const stage = room?.querySelector(".studio");
  if (!room || !src || !stage || !src.width) return;
  const start = src.getBoundingClientRect(),
    end = stage.getBoundingClientRect(),
    origin = room.getBoundingClientRect();
  const copy = document.createElement("canvas");
  copy.width = src.width;
  copy.height = src.height;
  copy.getContext("2d")!.drawImage(src, 0, 0);
  copy.className = "flying";
  Object.assign(copy.style, {
    left: start.left - origin.left + "px",
    top: start.top - origin.top + "px",
    width: start.width + "px",
    height: start.height + "px",
  });
  room.querySelector(".flying")?.remove();
  room.append(copy);
  const dx = end.left + end.width / 2 - start.left - start.width / 2;
  const dy =
    end.top +
    end.height * [0.34, 0.68, 0.9][slot] -
    start.top -
    start.height / 2;
  const scale = (end.height * [0.32, 0.46, 0.09][slot]) / start.height;
  const frames = Array.from({ length: 31 }, (_, j) => {
    const t = j / 30;
    // Parabolic flight with a small damped settling motion at the end.
    const y = dy * t - 4 * 85 * t * (1 - t);
    const size =
      1 + (scale - 1) * t + 0.12 * Math.sin(t * 10) * Math.exp(-2 * t);
    return {
      transform: "translate(" + dx * t + "px," + y + "px) scale(" + size + ")",
      opacity: Math.min(1, (1 - t) * 4),
    };
  });
  copy.animate(frames, { duration: 490 }).finished.finally(() => copy.remove());
}
function photo(p: Product | undefined, index = 0) {
  return p?.colors[index]?.image || (index === 0 ? p?.image : undefined);
}
type Pick = { id: string; color: number; size: string };
export default function Room({
  lang,
  products,
  close,
  add,
  cart,
}: {
  lang: Lang;
  products: Product[];
  close: () => void;
  add: (p: Product, s: string, c: ProductColor) => void;
  cart: () => void;
}) {
  const ru = lang === "ru",
    labels = ru
      ? ["Верх", "Брюки", "Обувь"]
      : ["Ustki kiyim", "Shimlar", "Poyabzal"];
  const list = products.filter(
    (p) =>
      p.inStock !== false && p.colors.length && p.sizes.length && slot(p) >= 0,
  );
  const [i, tab] = useState(slotSafe());
  function slotSafe() {
    return list.length ? Math.min(...list.map(slot)) : 0;
  }
  const photoDialog = useRef<HTMLDialogElement>(null);
  const [personal, mode] = useState(true);
  const [person, setPerson] = useState("");
  const [cloud, setCloud] = useState(false);
  const [height, setHeight] = useState("");
  const [weight, setWeight] = useState("");
  const validHeight = +height >= 80 && +height <= 250;
  const validWeight = +weight >= 15 && +weight <= 350;
  const last = useRef(0);
  const [picks, set] = useState<Record<number, Pick>>({});
  const firstDisplay = useRef(true);
  function changeMode(next: boolean) {
    if (next === personal) return;
    if (
      !next &&
      firstDisplay.current &&
      !Object.keys(picks).length &&
      !person
    ) {
      const initial: Record<number, Pick> = {};
      [
        "francolli-taupe-knit-blazer",
        "francolli-brown-wool-trousers",
        "francolli-black-oxford-shoes",
      ].forEach((id, index) => {
        const p = list.find((p) => p.id === id && slot(p) === index);
        if (p)
          initial[index] = {
            id,
            color: 0,
            size: p.sizes.length === 1 ? p.sizes[0] : "",
          };
      });
      set(initial);
    }
    firstDisplay.current = false;
    setCloud(false);
    mode(next);
  }
  const items = labels.map((_, j) =>
    list.find((p) => p.id === picks[j]?.id && slot(p) === j),
  );
  const current = items[i],
    pick = picks[i];
  const name = (p: Product) => (ru ? p.nameRu : p.nameUz);
  const money = (n: number) => formatUZS(n, lang);
  const colors = items.map(
    (p, j) =>
      p?.colors[picks[j].color]?.hex || ["#eee7dd", "#68645e", "#393632"][j],
  );
  const urls = items.map((p, j) => photo(p, picks[j]?.color) || p?.image);
  const tints = items.map((p, j) =>
    p && !photo(p, picks[j]?.color) ? colors[j] : undefined,
  );
  const total = items.reduce((n, p) => n + (p?.price || 0), 0);
  const missing = items.findIndex(
    (p, j) =>
      p && (!p.sizes.includes(picks[j].size) || !p.colors[picks[j].color]),
  );
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current!,
      old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    el.showModal();
    return () => {
      releasePose();
      el.close();
      document.body.style.overflow = old;
    };
  }, []);
  function update(v: Pick) {
    set({ ...picks, [i]: v });
  }
  return (
    <dialog
      ref={dialog}
      className={personal ? "fit personal" : "fit"}
      onCancel={close}
      aria-labelledby="roomtitle"
    >
      <dialog
        className="photoZoom"
        ref={photoDialog}
        aria-label={ru ? "Фото товара" : "Mahsulot surati"}
        onCancel={(e) => e.stopPropagation()}
      >
        <button
          onClick={() => photoDialog.current?.close()}
          aria-label={ru ? "Закрыть" : "Yopish"}
        >
          ×
        </button>
        {current && (
          <>
            <img
              src={current.colors[pick.color]?.image || current.image}
              alt={name(current)}
            />
            <p>{name(current)}</p>
          </>
        )}
      </dialog>
      <div className="fitTitle">
        <h2 id="roomtitle">{ru ? "Примерочная" : "Kiyinish xonasi"}</h2>
        <button onClick={close} aria-label={ru ? "Закрыть" : "Yopish"}>
          ×
        </button>
      </div>
      {personal ? (
        <PhotoStage
          ru={ru}
          colors={colors}
          urls={urls}
          tints={tints}
          cloud={cloud}
          person={person}
          setPerson={setPerson}
        />
      ) : (
        <div className="studio">
          {[0, 1].map((n) => (
            <div className={"cabinet side" + n} key={n} aria-hidden>
              {list
                .filter((p) => slot(p) === 0)
                .slice(n * 3, n * 3 + 3)
                .map((p) => (
                  <Hanger key={p.id} i={0} url={photo(p)} />
                ))}
            </div>
          ))}
          <Suspense fallback={<span>3D …</span>}>
            <Model
              height={validHeight ? +height : 177}
              weight={validWeight ? +weight : undefined}
              photos={urls}
              tints={tints}
              cloud={cloud}
              colors={colors}
              style={items[0]?.nameUz || ""}
              ru={ru}
            />
          </Suspense>
        </div>
      )}
      <section>
        <div className="photoMode">
          <button aria-pressed={personal} onClick={() => changeMode(true)}>
            {ru ? "Моё фото" : "Mening suratim"}
          </button>
          <button aria-pressed={!personal} onClick={() => changeMode(false)}>
            {ru ? "Манекен 3D" : "3D maneken"}
          </button>
        </div>
        {personal ? (
          <p>
            {ru
              ? "Выберите по одной вещи из каждой нужной категории."
              : "Har bir bo‘limdan bittadan kiyim tanlashingiz mumkin."}
          </p>
        ) : (
          <>
            <div className="measure">
              <label>
                {ru ? "Рост" : "Bo‘y"}{" "}
                <input
                  type="number"
                  inputMode="decimal"
                  min="80"
                  max="250"
                  step="any"
                  placeholder="177"
                  value={height}
                  onChange={(e) => setHeight(e.target.value)}
                />{" "}
                {ru ? "см" : "sm"}
              </label>
              <label>
                {ru ? "Вес" : "Vazn"}{" "}
                <input
                  type="number"
                  inputMode="decimal"
                  min="15"
                  max="350"
                  step="any"
                  placeholder="—"
                  value={weight}
                  onChange={(e) => setWeight(e.target.value)}
                />{" "}
                {ru ? "кг" : "kg"}
              </label>
            </div>
            {((height && !validHeight) || (weight && !validWeight)) && (
              <p role="status">
                {ru
                  ? "Диапазон модели 80–250 см, 15–350 кг"
                  : "Model oralig‘i 80–250 sm, 15–350 kg"}
              </p>
            )}
            <p>
              {ru
                ? "Рост и вес меняют фигуру манекена. Посадка примерная."
                : "Bo‘y va vazn manekenni o‘zgartiradi. Kiyimning turishi taxminiy."}
            </p>
          </>
        )}
        {(!personal || person) && (
          <div className="aiSettings">
            <label>
              <input
                type="checkbox"
                checked={cloud}
                onChange={(e) => setCloud(e.target.checked)}
              />
              {ru
                ? "Реалистичное фото с облачным ИИ"
                : "Realistik surat uchun bulutli AI"}
            </label>
            <p>
              {cloud
                ? ru
                  ? "При запуске фото передаются на сервер и могут обрабатываться Cloudflare, OpenRouter и Vercel AI Gateway. При исчерпании лимита примерка продолжится на устройстве."
                  : "Tugmani bosganda suratlar serverga yuboriladi. Cloudflare, OpenRouter va Vercel AI Gateway ularni qayta ishlashi mumkin. Limit tugasa, qurilmada davom etadi."
                : ru
                  ? "Бесплатно на устройстве"
                  : "Qurilmada bepul"}
            </p>
          </div>
        )}
        <div className="categories">
          {labels.map((l, j) => (
            <button key={l} aria-pressed={i === j} onClick={() => tab(j)}>
              {l}
              {items[j] ? " ✓" : ""}
            </button>
          ))}
        </div>
        <div
          className="rail"
          key={i}
          onClickCapture={(e) => {
            if (i !== 2)
              swing(
                (e.target as Element)
                  .closest("button")
                  ?.querySelector(".hanger") || null,
                15,
              );
          }}
          onScroll={(e) => {
            const el = e.currentTarget,
              delta = el.scrollLeft - last.current;
            last.current = el.scrollLeft;
            if (i === 2 || Math.abs(delta) < 3) return;
            el.querySelectorAll(".hanger").forEach((h) => {
              if (!h.getAnimations().length) swing(h, Math.sign(delta) * 9);
            });
          }}
        >
          {list
            .filter((p) => slot(p) === i)
            .map((p) => (
              <button
                key={p.id}
                aria-pressed={current === p}
                onClick={(e) => {
                  if (!personal) dress(e.currentTarget, i);
                  update(
                    current === p
                      ? pick
                      : {
                          id: p.id,
                          color: 0,
                          size: p.sizes.length === 1 ? p.sizes[0] : "",
                        },
                  );
                }}
              >
                <Hanger
                  key={current === p ? pick.color : 0}
                  i={i}
                  url={photo(p, current === p ? pick.color : 0) || p.image}
                />
                <span>{name(p)}</span>
                <b>{money(p.price)}</b>
              </button>
            ))}
          {!list.some((p) => slot(p) === i) &&
            (ru ? "Нет в наличии" : "Hozircha mavjud emas")}
        </div>
        {current ? (
          <div className="choice">
            {(current.colors[pick.color]?.image || current.image) && (
              <button
                className="originalPhoto"
                onClick={() => photoDialog.current?.showModal()}
              >
                <img
                  alt={name(current)}
                  src={current.colors[pick.color]?.image || current.image}
                />
                {ru ? "Фото" : "Asl surat"} ↗
              </button>
            )}
            <div>
              <strong>{name(current)}</strong>
              {personal && !photo(current, pick.color) && (
                <p>
                  {ru
                    ? "ИИ оценит цвет по образцу."
                    : "AI rangni namuna asosida taxminan moslaydi."}
                </p>
              )}
              <div>
                {current.colors.map((c, j) => (
                  <button
                    key={j}
                    aria-pressed={pick.color === j}
                    onClick={() => update({ ...pick, color: j })}
                  >
                    <i style={{ background: c.hex }} />
                    {ru ? c.nameRu : c.nameUz}
                  </button>
                ))}
              </div>
              <div>
                {current.sizes.map((s) => (
                  <button
                    key={s}
                    aria-pressed={pick.size === s}
                    onClick={() => update({ ...pick, size: s })}
                  >
                    {s}
                  </button>
                ))}
              </div>
              <button
                className="underline"
                onClick={() => {
                  const next = { ...picks };
                  delete next[i];
                  set(next);
                }}
              >
                {ru ? "Снять" : "Yechish"}
              </button>
            </div>
          </div>
        ) : (
          <p>
            {ru
              ? "Выберите вещь для примерки"
              : "Kiyib ko‘rish uchun mahsulotni tanlang"}
          </p>
        )}
      </section>
      <div className="fitBuy">
        <span>
          {items.filter(Boolean).length} {ru ? "шт." : "ta"}
          <br />
          <b>{money(total)}</b>
        </span>
        <button
          disabled={!items.some(Boolean)}
          onClick={() => {
            if (missing >= 0) {
              tab(missing);
              dialog.current?.querySelector("section")?.scrollTo(0, 9999);
              return;
            }
            items.forEach((p, j) => {
              if (p) add(p, picks[j].size, p.colors[picks[j].color]);
            });
            close();
            cart();
          }}
        >
          {missing >= 0
            ? labels[missing] + (ru ? " · Размер" : " · O‘lcham tanlang")
            : ru
              ? "В корзину"
              : "Savatga qo‘shish"}
        </button>
      </div>
    </dialog>
  );
}
