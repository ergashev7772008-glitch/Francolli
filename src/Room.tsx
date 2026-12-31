import { fittingSlot as slot } from "./departments";
import { slots } from "./fitSlots";
import RoomGuide from "./RoomGuide";
import PhotoStage from "./PhotoStage";
import MannequinAI from "./MannequinAI";
import GarmentRack from "./GarmentRack";
import { useState, useRef, useEffect } from "react";
import type { Product, ProductColor } from "./types";
import type { Lang } from "./i18n/translations";
import { formatUZS } from "./utils/format";
import "./room.css";
import "./rack.css";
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
  initialPick,
}: {
  initialPick?: Pick;
  lang: Lang;
  products: Product[];
  close: () => void;
  add: (p: Product, s: string, c: ProductColor) => void;
  cart: () => void;
}) {
  const ru = lang === "ru",
    labels = slots.map((s) => s[lang]);
  const list = products.filter(
    (p) =>
      p.inStock !== false && p.colors.length && p.sizes.length && slot(p) >= 0,
  );
  const initialProduct = list.find((p) => p.id === initialPick?.id);
  const [i, tab] = useState(initialProduct ? slot(initialProduct) : slotSafe());
  function slotSafe() {
    return list.length ? Math.min(...list.map(slot)) : 0;
  }
  const photoDialog = useRef<HTMLDialogElement>(null);
  const [personal, mode] = useState(false);
  const [person, setPerson] = useState("");
  const [height, setHeight] = useState("");
  const [weight, setWeight] = useState("");
  const validHeight = +height >= 80 && +height <= 250;
  const validWeight = +weight >= 15 && +weight <= 350;
  // Keep the last complete value while the customer types a multi-digit
  // measurement. Clearing the field restores the default.
  const [previewHeight, showHeight] = useState(177);
  const [previewWeight, showWeight] = useState<number>();

  const [picks, set] = useState<Record<number, Pick>>(() => {
    const initial: Record<number, Pick> = {};
    if (initialProduct && initialPick) {
      initial[slot(initialProduct)] = initialPick;
      return initial;
    }
    return initial;
  });
  const items = labels.map((_, j) =>
    list.find((p) => p.id === picks[j]?.id && slot(p) === j),
  );
  const current = items[i],
    pick = picks[i];
  const name = (p: Product) => (ru ? p.nameRu : p.nameUz);
  const money = (n: number) => formatUZS(n, lang);
  const colors = items.map(
    (p, j) => p?.colors[picks[j].color]?.hex || "#393632",
  );
  const urls = items.map((p, j) => photo(p, picks[j]?.color) || p?.image);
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
    el.focus({ preventScroll: true });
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
        <RoomGuide ru={ru} />
        {items.some(Boolean) && (
          <button className="resetPicks" onClick={() => set({})}>
            {ru ? "Снять всё" : "Tozalash"}
          </button>
        )}
        <button onClick={close} aria-label={ru ? "Закрыть" : "Yopish"}>
          ×
        </button>
      </div>
      {personal ? (
        <PhotoStage
          ru={ru}
          colors={colors}
          urls={urls}
          person={person}
          setPerson={setPerson}
        />
      ) : (
        <MannequinAI
          ru={ru}
          photos={urls}
          colors={colors}
          height={previewHeight}
          weight={previewWeight}
          valid={(!height || validHeight) && (!weight || validWeight)}
        />
      )}
      <section>
        <div className="photoMode">
          <button aria-pressed={!personal} onClick={() => mode(false)}>
            {ru ? "Манекен" : "Maneken"}
          </button>
          <button aria-pressed={personal} onClick={() => mode(true)}>
            {ru ? "Моё фото" : "Mening suratim"}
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
                  onChange={(e) => {
                    setHeight(e.target.value);
                    if (!e.target.value || e.target.validity.valid)
                      showHeight(e.target.valueAsNumber || 177);
                  }}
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
                  onChange={(e) => {
                    setWeight(e.target.value);
                    if (!e.target.value || e.target.validity.valid)
                      showWeight(e.target.valueAsNumber || undefined);
                  }}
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
          </>
        )}
        <div className="categories">
          {labels.map(
            (l, j) =>
              list.some((p) => slot(p) === j) && (
                <button key={l} aria-pressed={i === j} onClick={() => tab(j)}>
                  {l}
                  {items[j] ? " ✓" : ""}
                </button>
              ),
          )}
        </div>
        <GarmentRack
          ru={ru}
          slot={i}
          garments={list.filter((p) => slot(p) === i)}
          current={current}
          variant={urls[i]}
          money={money}
          select={(p) => {
            if (current !== p)
              update({
                id: p.id,
                color: 0,
                size: p.sizes.length === 1 ? p.sizes[0] : "",
              });
          }}
        />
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
              {!photo(current, pick.color) && (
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
                <p className="sizeTitle">{ru ? "Размер" : "O‘lcham"}</p>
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
              requestAnimationFrame(() => {
                const size = dialog.current?.querySelector<HTMLButtonElement>(
                  ".sizeTitle + button",
                );
                size?.scrollIntoView({ block: "center" });
                size?.focus({ preventScroll: true });
              });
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
            ? labels[missing] +
              (ru ? " · Выбрать размер" : " · O‘lcham tanlash")
            : ru
              ? "В корзину"
              : "Savatga qo‘shish"}
        </button>
      </div>
    </dialog>
  );
}
