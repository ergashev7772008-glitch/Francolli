import { useEffect, useState, useRef } from "react";
import {
  ImagePlus,
  Download,
  Trash2,
  Maximize2,
  Minimize2,
} from "lucide-react";
import { models, premium, allowance } from "./fitModels";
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
  const input = useRef<HTMLInputElement>(null),
    settings = useRef<HTMLDialogElement>(null);
  const [person, setPerson] = useState(""),
    [result, setResult] = useState(""),
    [before, original] = useState(false),
    [large, expand] = useState(false);
  const [busy, working] = useState(false),
    [model, choose] = useState(models[0][0]),
    [code, unlock] = useState(""),
    [agree, consent] = useState(false);
  const [notice, setNotice] = useState(""),
    [state, status] = useState("checking");
  const request = useRef<AbortController | null>(null),
    version = useRef(0);
  const signature = JSON.stringify([urls, colors]);
  const messages: Record<string, string> = {
    file: t(
      "JPG, PNG yoki WebP tanlang. Hajmi 20 MB gacha.",
      "Выберите JPG, PNG или WebP до 20 МБ.",
    ),
    first: t(
      "Bepul kredit birinchi mos so‘rovda faollashishi mumkin. Bepul tarifdagi modelni tanlang.",
      "Бесплатные кредиты могут активироваться при первом запросе. Выберите модель бесплатного тарифа.",
    ),
    credits: t(
      "Vercel AI Gateway krediti yetarli emas.",
      "Недостаточно кредитов Vercel AI Gateway.",
    ),
    setup: t("AI xizmatiga kirish sozlanmagan.", "Нет доступа к AI Gateway."),
    failed: t(
      "Natija olinmadi. So‘rov avtomatik takrorlanmaydi.",
      "Нет результата. Повторного запроса не будет.",
    ),
    busy: t("Xizmat band. Biroz kuting.", "Сервис занят. Подождите немного."),
    code: t("Sinov kodi noto‘g‘ri.", "Неверный код доступа."),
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
    fetch("/api/try-on", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => status(d.state))
      .catch(() => status("unverified"));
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
    consent(false);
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
  const paid = premium.some(([id]) => id === model);
  const count = urls.filter(Boolean).length;
  async function run() {
    if (!person || !count || !agree || busy || !code.trim()) return;
    settings.current?.close();
    working(true);
    setNotice("");
    consent(false);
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
          model,
          code: code.trim(),
          items,
          consent: true,
          paid,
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
              "Surat faqat tasdiqlaganingizdan so‘ng AI xizmatiga yuboriladi.",
              "Фото отправится сервису ИИ только после подтверждения.",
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
          <button
            className="fitAction"
            disabled={!count || busy}
            onClick={() => settings.current?.showModal()}
          >
            {busy
              ? t("Tayyorlanmoqda…", "Создаём…")
              : count
                ? t("AI bilan kiyib ko‘rish", "Примерить с ИИ") + " · " + count
                : t("Kiyim tanlang", "Выберите вещь")}
          </button>
        </>
      )}
      {notice && <p role="alert">{messages[notice] || messages.failed}</p>}
      <dialog
        ref={settings}
        className="fitSettings"
        onCancel={(e) => e.stopPropagation()}
      >
        <div className="fitTitle">
          <h2>{t("AI kiyinish xonasi", "Примерка с ИИ")}</h2>
          <button
            onClick={() => settings.current?.close()}
            aria-label={t("Yopish", "Закрыть")}
          >
            ×
          </button>
        </div>
        <div className="references">
          {[person, ...urls.filter(Boolean)].map(
            (url, i) => url && <img key={i} src={url} alt="" />,
          )}
        </div>
        <label>
          {t("AI modeli", "Модель ИИ")}
          <select
            value={model}
            onChange={(e) => {
              choose(e.target.value);
              consent(false);
            }}
          >
            {[allowance, premium].map((group, j) => (
              <optgroup
                key={j}
                label={
                  j
                    ? t("Pullik kredit", "Платные кредиты")
                    : t(
                        "Bepul tarif krediti bilan",
                        "Кредиты бесплатного тарифа",
                      )
                }
              >
                {group.map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <strong>
            {paid
              ? t(
                  "Pullik model • Xarid qilingan kredit kerak",
                  "Платная модель • Нужны купленные кредиты",
                )
              : t(
                  "Bepul tarifda oylik kreditdan foydalanadi",
                  "На бесплатном тарифе расходуется месячный лимит",
                )}
          </strong>
        </label>
        <label>
          {t("Sinov kodi", "Код доступа")}
          <input
            type="password"
            autoComplete="off"
            value={code}
            onChange={(e) => unlock(e.target.value)}
          />
        </label>
        <p>
          {t(
            "Bir urinishda bitta model ishlaydi. AI kiyim detallari va yuzni o‘zgartirishi mumkin. Natija aniq o‘lchamni kafolatlamaydi.",
            "Один запрос на одну модель. ИИ может изменить детали одежды и лицо. Точная посадка не гарантируется.",
          )}
        </p>
        {messages[state] && <p role="alert">{messages[state]}</p>}
        <label className="approval">
          <input
            type="checkbox"
            checked={agree}
            onChange={(e) => consent(e.target.checked)}
          />
          {t(
            "Suratlarni Vercel AI Gateway orqali tanlangan modelga yuborishga roziman. Loyiha kreditlari sarflanishini tasdiqlayman.",
            "Согласие на отправку фото выбранной модели через Vercel AI Gateway. Могут списаться кредиты проекта.",
          )}
        </label>
        <button
          className="fitAction"
          disabled={
            !agree ||
            !code.trim() ||
            busy ||
            (paid && state === "first") ||
            ["credits", "setup", "checking"].includes(state)
          }
          onClick={run}
        >
          {t("Natijani yaratish", "Создать результат")}
        </button>
      </dialog>
    </div>
  );
}
