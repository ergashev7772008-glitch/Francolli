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
function Hanger({ i, color }: { i: number; color: string }) {
  return (
    <svg viewBox="0 0 100 108" aria-hidden>
      {i !== 2 && (
        <path
          d="M44 10a6 6 0 1 1 8 6l-2 5 -38 16h76L50 21"
          stroke="#876e53"
          strokeWidth="2"
          fill="none"
        />
      )}
      <path
        fill={color}
        stroke="#0002"
        d={
          i === 1
            ? "M27 32H73L78 102H55L50 56L45 102H22Z"
            : i === 0
              ? "M39 24Q50 35 61 24L80 31L95 86L83 90L72 54V96H28V54L17 90L5 86L20 31Z"
              : "M9 75L15 48Q33 63 45 43Q62 64 88 66L94 79H9Z"
        }
      />
      <path
        d={
          i === 0
            ? "M50 30V96M29 89H71M31 72l9-6M69 72l-9-6"
            : i === 1
              ? "M27 39H73M50 39V56M36 40L33 100M64 40L67 100"
              : "M9 75H92M44 54L53 50M52 60L61 56"
        }
        stroke="#8889"
        fill="none"
      />
    </svg>
  );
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
  const [picks, set] = useState<Record<number, Pick>>({});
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
      className="fit"
      onCancel={close}
      aria-labelledby="roomtitle"
    >
      <div className="fitTitle">
        <h2 id="roomtitle">{ru ? "Примерочная" : "Kiyinish xonasi"}</h2>
        <button onClick={close} aria-label={ru ? "Закрыть" : "Yopish"}>
          ×
        </button>
      </div>
      <div className="studio">
        <Suspense fallback={<span>3D …</span>}>
          <Model colors={colors} style={items[0]?.nameUz || ""} ru={ru} />
        </Suspense>
      </div>
      <section>
        <p>
          {ru
            ? "3D передаёт примерный цвет и фасон. Размер не меняет модель."
            : "3D rang va bichimni taxminan ko‘rsatadi. O‘lcham manekenni o‘zgartirmaydi."}
        </p>
        <div className="categories">
          {labels.map((l, j) => (
            <button key={l} aria-pressed={i === j} onClick={() => tab(j)}>
              {l}
              {items[j] ? " ✓" : ""}
            </button>
          ))}
        </div>
        <div className="rail" key={i}>
          {list
            .filter((p) => slot(p) === i)
            .map((p) => (
              <button
                key={p.id}
                aria-pressed={current === p}
                onClick={() =>
                  update(
                    current === p
                      ? pick
                      : {
                          id: p.id,
                          color: 0,
                          size: p.sizes.length === 1 ? p.sizes[0] : "",
                        },
                  )
                }
              >
                <Hanger
                  i={i}
                  color={current === p ? colors[i] : p.colors[0].hex}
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
              <img
                alt=""
                src={current.colors[pick.color]?.image || current.image}
              />
            )}
            <div>
              <strong>{name(current)}</strong>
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
