import { useEffect, useState, useRef } from "react";
import {
  ImagePlus,
  Download,
  Trash2,
  Maximize2,
  Minimize2,
} from "lucide-react";

async function jpeg(url: string, side: number, limit: number) {
  const image = new Image();
  image.crossOrigin = "anonymous";
  image.src = url;
  await image.decode();
  const canvas = document.createElement("canvas"),
    ratio = Math.min(1, side / Math.max(image.width, image.height));
  canvas.width = Math.round(image.width * ratio);
  canvas.height = Math.round(image.height * ratio);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  for (const q of [0.94, 0.87, 0.78, 0.68, 0.55]) {
    const data = canvas.toDataURL("image/jpeg", q);
    if (data.length < limit) return data;
  }
  throw Error("file");
}
export default function PhotoStage({
  ru,
  urls,
  colors,
}: {
  ru: boolean;
  urls: (string | undefined)[];
  colors: string[];
}) {
  const t = (uz: string, rs: string) => (ru ? rs : uz);
  const input = useRef<HTMLInputElement>(null);
  const [person, setPerson] = useState(""),
    [result, setResult] = useState(""),
    [before, original] = useState(false),
    [large, expand] = useState(false);
  const [busy, working] = useState(false);
  const [notice, setNotice] = useState("");
  const request = useRef<AbortController | null>(null),
    version = useRef(0);
  const signature = JSON.stringify([urls, colors]);
  const messages: Record<string, string> = {
    file: t(
      "JPG, PNG yoki WebP tanlang. Hajmi 20 MB gacha.",
      "Выберите JPG, PNG или WebP до 20 МБ.",
    ),
    credits: t(
      "AI limiti tugadi. 3D manekenni sinab ko‘ring.",
      "Примерка с ИИ временно недоступна. Попробуйте 3D-манекен.",
    ),
    setup: t(
      "AI vaqtincha ishlamayapti. 3D manekenni sinab ko‘ring.",
      "ИИ временно недоступен. Попробуйте 3D-манекен.",
    ),
    failed: t(
      "Natija olinmadi. So‘rov avtomatik takrorlanmaydi.",
      "Нет результата. Повторного запроса не будет.",
    ),
    busy: t("Xizmat band. Biroz kuting.", "Сервис занят. Подождите немного."),

    reference: t(
      "Kiyim surati ochilmadi. Boshqa mahsulot tanlang.",
      "Не удалось открыть фото товара. Выберите другой товар.",
    ),
    unverified: t(
      "Kredit holatini tekshirib bo‘lmadi.",
      "Не удалось проверить баланс.",
    ),
  };
  useEffect(() => {
    return () => {
      version.current++;
      request.current?.abort();
    };
  }, []);
  useEffect(
    () => () => {
      if (result) URL.revokeObjectURL(result);
    },
    [result],
  );
  function clear() {
    version.current++;
    request.current?.abort();
    working(false);
    setResult("");
    original(false);

    setNotice("");
  }
  useEffect(() => {
    clear();
  }, [signature]);
  async function upload(file: File) {
    clear();
    const token = version.current;
    setPerson("");
    const url = URL.createObjectURL(file);
    try {
      if (
        file.size > 20 * 1024 * 1024 ||
        !/^image\/(jpeg|png|webp)$/i.test(file.type)
      )
        throw Error();
      const data = await jpeg(url, 1536, 1800000);
      if (token === version.current) setPerson(data);
    } catch {
      if (token === version.current) setNotice("file");
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  const count = urls.filter(Boolean).length;
  async function run() {
    if (!person || !count || busy) return;
    working(true);
    setNotice("");

    const token = ++version.current,
      controller = new AbortController();
    request.current = controller;
    let reason = "reference";
    try {
      const items = await Promise.all(
        urls.flatMap((url, slot) =>
          url
            ? [
                jpeg(url, 880, 730000).then((photo) => ({
                  photo,
                  slot,
                  color: colors[slot],
                })),
              ]
            : [],
        ),
      );
      if (token !== version.current) return;
      reason = "failed";
      const r = await fetch("/api/try-on", {
        method: "POST",
        headers: { "content-type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          person,
          action: "try-on",
          items,
        }),
      });
      if (!r.ok || !r.headers.get("content-type")?.startsWith("image/")) {
        reason = (await r.json()).state;
        throw Error();
      }
      const blob = await r.blob();
      if (token === version.current) {
        setResult(URL.createObjectURL(blob));
        original(false);
      }
    } catch {
      if (token === version.current) setNotice(reason);
    } finally {
      if (token === version.current) working(false);
    }
  }
  return (
    <div className={"photoStage aiStage" + (large ? " large" : "")}>
      <input
        type="file"
        hidden
        ref={input}
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void upload(f);
        }}
      />
      {!person ? (
        <div className="intro">
          <ImagePlus size={35} strokeWidth={1.2} />
          <h3>{t("AI bilan kiyib ko‘ring", "Примерка с ИИ")}</h3>
          <p>
            {t(
              "Old tomondan olingan, bo‘yingiz to‘liq ko‘rinadigan surat tanlang.",
              "Выберите фото в полный рост, лицом к камере.",
            )}
          </p>
          <button onClick={() => input.current?.click()}>
            {t("Surat tanlash", "Выбрать фото")}
          </button>
          <p>
            {t(
              "Surat faqat «AI bilan kiyib ko‘rish» tugmasini bosganda yuboriladi.",
              "Фото отправится только при нажатии «Примерить с ИИ».",
            )}
          </p>
        </div>
      ) : (
        <>
          <div className="photoTools">
            <button disabled={busy} onClick={() => input.current?.click()}>
              {t("Almashtirish", "Заменить")}
            </button>
            {result && (
              <>
                <button onClick={() => original(!before)}>
                  {before ? t("Natija", "После") : t("Avval", "До")}
                </button>
                <a
                  href={result}
                  download="Francolli"
                  aria-label={t("Saqlash", "Скачать")}
                >
                  <Download size={18} />
                </a>
              </>
            )}
            <button
              aria-label={t("Kattalashtirish", "Увеличить")}
              onClick={() => expand(!large)}
            >
              {large ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
            </button>
            <button
              aria-label={t("O‘chirish", "Удалить")}
              onClick={() => {
                clear();
                setPerson("");
                expand(false);
              }}
            >
              <Trash2 size={18} />
            </button>
          </div>
          <div className="photoArea">
            <img
              src={result && !before ? result : person}
              alt={
                result && !before
                  ? t("AI natijasi", "Результат ИИ")
                  : t("Asl surat", "Оригинал")
              }
            />
            {busy && (
              <span role="status">
                {t("AI kiyimni moslayapti…", "Идёт примерка…")}
              </span>
            )}
          </div>
          {count > 0 && (
            <p className="aiPrivacy">
              {t(
                "Tugmani bossangiz, suratlar Vercel orqali AI xizmatlariga yuboriladi. Natija taxminiy.",
                "При нажатии фото отправятся сервисам ИИ через Vercel. Посадка примерная.",
              )}
            </p>
          )}
          <button className="fitAction" disabled={!count || busy} onClick={run}>
            {busy
              ? t("Tayyorlanmoqda…", "Создаём…")
              : count
                ? t("AI bilan kiyib ko‘rish", "Примерить с ИИ") + " · " + count
                : t("Kiyim tanlang", "Выберите вещь")}
          </button>
        </>
      )}
      {notice && <p role="alert">{messages[notice] || messages.failed}</p>}
    </div>
  );
}
