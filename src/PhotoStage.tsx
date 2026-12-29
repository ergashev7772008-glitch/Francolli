import { useEffect, useRef, useState } from "react";
import {
  ImagePlus,
  Download,
  Trash2,
  Maximize2,
  Minimize2,
} from "lucide-react";
import { detect, guide, readPhoto, paint, type Adjustment } from "./TryOn";
import { studioPhoto } from "./StudioPhoto";

const init = () => [0, 1, 2].map(() => ({ x: 0, y: 0, scale: 1 }));
export default function PhotoStage({
  ru,
  urls,
  long,
  slot,
}: {
  ru: boolean;
  urls: (string | undefined)[];
  long: boolean;
  slot: number;
}) {
  const input = useRef<HTMLInputElement>(null),
    output = useRef<HTMLCanvasElement>(null);
  const [src, setSrc] = useState<HTMLCanvasElement>(),
    [pts, setPts] = useState<ReturnType<typeof guide>>();
  const [raw, original] = useState(false),
    [busy, loading] = useState(false),
    [msg, message] = useState(""),
    [bad, error] = useState(false);
  const [large, expand] = useState(false);
  const layer = useRef<HTMLCanvasElement | null>(null);
  const [adjust, change] = useState(init);
  const token = useRef(0);
  const dragging = useRef<{ x: number; y: number; a: Adjustment } | undefined>(
    undefined,
  );
  const t = (uz: string, rus: string) => (ru ? rus : uz);
  const [a, b, c] = urls;
  const enabled = !!src && !!pts && urls.some(Boolean);
  function clear() {
    token.current++;
    setSrc(undefined);
    expand(false);
    layer.current = null;
    setPts(undefined);
    change(init());
    message("");
    original(false);
    loading(false);
    error(false);
  }
  async function open(file: File) {
    clear();
    const id = token.current;
    loading(true);
    try {
      const img = await readPhoto(file);
      if (token.current !== id) return;
      setSrc(img);
      const pose = await Promise.race([
        detect(img).catch(() => null),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 30000)),
      ]);
      if (token.current !== id) return;
      if (!pose)
        message(
          t(
            "Tana aniqlanmadi. Kiyimni surib moslang yoki boshqa surat tanlang.",
            "Фигура не найдена. Передвиньте одежду или выберите другое фото.",
          ),
        );
      setPts(pose || guide(img.width, img.height));
    } catch {
      if (token.current === id)
        message(
          t(
            "JPG, PNG yoki WebP tanlang (20 MB gacha).",
            "Выберите JPG, PNG или WebP до 20 МБ.",
          ),
        );
    } finally {
      if (token.current === id) loading(false);
    }
  }
  useEffect(
    () => () => {
      token.current++;
    },
    [],
  );
  useEffect(() => {
    const out = output.current;
    if (!src || !out) return;
    const ctx = out.getContext("2d")!;
    const reset = () => ctx.drawImage(src, 0, 0);
    reset();
    error(false);
    if (!pts || raw) return;
    let active = true;
    Promise.all([a, b, c].map((url) => (url ? studioPhoto(url) : undefined)))
      .then((images) => {
        if (!active) return;
        reset();
        for (const index of [2, 1, 0]) {
          const img = images[index];
          if (!img) continue;
          const overlay = (layer.current ??= document.createElement("canvas"));
          if (overlay.width !== src.width || overlay.height !== src.height) {
            overlay.width = src.width;
            overlay.height = src.height;
          }
          const canvas = overlay.getContext("2d")!;
          canvas.clearRect(0, 0, src.width, src.height);
          paint(canvas, pts, img, index, adjust[index], long);
          // Retain local shadows from the original without redrawing the face or backdrop.
          canvas.save();
          canvas.globalCompositeOperation = "source-atop";
          canvas.globalAlpha = 0.105;
          canvas.filter = "grayscale(1) blur(2px)";
          canvas.drawImage(src, 0, 0);
          canvas.restore();
          ctx.save();
          ctx.shadowColor = "rgba(28,17,9,.24)";
          ctx.shadowBlur = Math.max(1, src.width * 0.006);
          ctx.shadowOffsetY = src.width * 0.004;
          ctx.drawImage(overlay, 0, 0);
          ctx.restore();
        }
      })
      .catch(() => {
        if (active) error(true);
      });
    return () => {
      active = false;
    };
  }, [src, pts, raw, a, b, c, long, adjust]);
  function update(patch: Partial<Adjustment>) {
    change((old) => old.map((v, j) => (j === slot ? { ...v, ...patch } : v)));
  }
  const select = () => input.current?.click();
  return (
    <div className={large ? "photoStage large" : "photoStage"}>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void open(f);
          e.target.value = "";
        }}
      />
      {!src ? (
        <div className="intro">
          <ImagePlus size={38} strokeWidth={1.2} />
          <h3>{t("Suratingizda sinab ko‘ring", "Примерьте на фото")}</h3>
          <p>
            {t(
              "Old tomondan olingan, bo‘yingiz to‘liq ko‘rinadigan surat tanlang. Qo‘llar yoningizda bo‘lsin.",
              "Выберите фото в полный рост, лицом к камере. Руки вдоль тела.",
            )}
          </p>
          <button disabled={busy} onClick={select}>
            {t("Surat tanlash", "Выбрать фото")}
          </button>
          <p>
            {t("Surat qurilmangizda qoladi.", "Фото остаётся на устройстве.")}
          </p>
        </div>
      ) : (
        <>
          <div className="photoTools">
            <button onClick={select}>{t("Almashtirish", "Заменить")}</button>
            {enabled && (
              <button aria-pressed={raw} onClick={() => original(!raw)}>
                {raw ? t("Natija", "Результат") : t("Avval", "До")}
              </button>
            )}
            {enabled && !raw && !bad && (
              <button
                aria-label={t("Saqlash", "Сохранить")}
                onClick={() => {
                  const link = document.createElement("a");
                  link.download = "Francolli.png";
                  link.href = output.current!.toDataURL();
                  link.click();
                }}
              >
                <Download size={18} />
              </button>
            )}
            <button
              aria-pressed={large}
              aria-label={t("Kattalashtirish", "Увеличить")}
              onClick={() => expand(!large)}
            >
              {large ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
            </button>
            <button aria-label={t("O‘chirish", "Удалить")} onClick={clear}>
              <Trash2 size={18} />
            </button>
          </div>
          <div className="photoArea">
            <canvas
              ref={output}
              width={src.width}
              height={src.height}
              aria-label={t("Suratdagi ko‘rinish", "Примерка на фото")}
              onPointerDown={(e) => {
                if (raw || !urls[slot]) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                dragging.current = {
                  x: e.clientX,
                  y: e.clientY,
                  a: adjust[slot],
                };
              }}
              onPointerMove={(e) => {
                const drag = dragging.current,
                  el = e.currentTarget;
                if (!drag || !el.hasPointerCapture(e.pointerId)) return;
                update({
                  x:
                    drag.a.x +
                    ((e.clientX - drag.x) * el.width) / el.clientWidth,
                  y:
                    drag.a.y +
                    ((e.clientY - drag.y) * el.height) / el.clientHeight,
                });
              }}
            />
            {busy && (
              <span role="status">
                {t("Tana holati aniqlanmoqda…", "Определяем позу…")}
              </span>
            )}
          </div>
          {enabled && urls[slot] && !raw && (
            <div className="photoTune">
              <label>
                {t("Kattalik", "Масштаб")}{" "}
                <input
                  type="range"
                  min=".55"
                  max="1.55"
                  step=".01"
                  value={adjust[slot].scale}
                  onChange={(e) => update({ scale: +e.target.value })}
                />
              </label>
              <button onClick={() => update({ x: 0, y: 0, scale: 1 })}>
                {t("Tiklash", "Сброс")}
              </button>
            </div>
          )}
        </>
      )}
      {(msg || bad) && (
        <p role="alert">
          {bad
            ? t("Kiyim rasmi ochilmadi.", "Не удалось открыть фото вещи.")
            : msg}
        </p>
      )}
    </div>
  );
}
