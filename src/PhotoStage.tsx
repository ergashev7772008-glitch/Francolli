import { useEffect, useState, useRef } from "react";
import {
  ImagePlus,
  Camera,
  Download,
  Trash2,
  Maximize2,
  Minimize2,
  ScanLine,
} from "lucide-react";
import {
  fittingMessage,
  jpeg,
  requestFit,
  fitProblem,
  methodLabel,
  type Method,
} from "./fitClient";
import FitCamera from "./FitCamera";

export default function PhotoStage({
  ru,
  urls,
  colors,
  person,
  setPerson,
  autoPhoto,
  allowPhoto,
}: {
  ru: boolean;
  urls: (string | undefined)[];
  colors: string[];
  person: string;
  setPerson: (p: string) => void;
  autoPhoto: boolean;
  allowPhoto: (v: boolean) => void;
}) {
  const t = (uz: string, rs: string) => (ru ? rs : uz);
  const gallery = useRef<HTMLInputElement>(null),
    native = useRef<HTMLInputElement>(null);
  const [camera, open] = useState(false),
    [result, setResult] = useState(""),
    [method, setMethod] = useState<Method>("cloud");
  const [before, original] = useState(false),
    [large, expand] = useState(false),
    [busy, working] = useState(false);
  const [notice, setNotice] = useState("");
  const request = useRef<AbortController | null>(null),
    fileVersion = useRef(0);
  const signature = JSON.stringify([urls, colors]);
  useEffect(
    () => () => {
      fileVersion.current++;
      request.current?.abort();
    },
    [],
  );
  useEffect(
    () => () => {
      if (result) URL.revokeObjectURL(result);
    },
    [result],
  );
  function clear() {
    clearTimeout(pending.current);
    request.current?.abort();
    working(false);
    setResult("");
    original(false);
    setNotice("");
  }
  useEffect(() => {
    clear();
  }, [signature]);
  function replace(data: string) {
    fileVersion.current++;
    clear();
    open(false);
    setPerson(data);
    if (!data) {
      expand(false);
      allowPhoto(false);
    }
  }
  async function upload(el: HTMLInputElement) {
    const file = el.files?.[0];
    el.value = "";
    if (!file) return;
    clear();
    const token = ++fileVersion.current;
    const url = URL.createObjectURL(file);
    try {
      if (
        file.size > 20 * 1024 * 1024 ||
        !/^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type)
      )
        throw Error();
      const data = await jpeg(url, 1536, 1800000);
      if (token === fileVersion.current) replace(data);
    } catch {
      if (token === fileVersion.current) setNotice("file");
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  function startCamera() {
    clearTimeout(pending.current);
    fileVersion.current++;
    setNotice("");
    if (typeof navigator.mediaDevices?.getUserMedia === "function") open(true);
    else native.current?.click();
  }
  const count = urls.filter(Boolean).length;
  const showPrivacy = !result && !busy && count > 0 && !notice;
  const pending = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!person || !autoPhoto || count < 3 || camera) return;
    pending.current = window.setTimeout(() => void run(), 950);
    return () => clearTimeout(pending.current);
  }, [signature, person, autoPhoto]);
  async function run() {
    clearTimeout(pending.current);
    if (!person || !count || busy) return;
    clear();
    working(true);
    const controller = new AbortController();
    request.current = controller;
    try {
      const { blob, method } = await requestFit(
        person,
        urls,
        colors,
        "photo",
        controller.signal,
      );
      if (!controller.signal.aborted) {
        setResult(URL.createObjectURL(blob));
        setMethod(method);
      }
    } catch (e) {
      if (!controller.signal.aborted)
        setNotice(e instanceof Error ? e.message : "failed");
    } finally {
      if (!controller.signal.aborted) working(false);
    }
  }
  return (
    <div className={"photoStage aiStage" + (large || camera ? " large" : "")}>
      <input
        ref={gallery}
        type="file"
        hidden
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
        onChange={(e) => void upload(e.target)}
      />
      <input
        ref={native}
        type="file"
        hidden
        capture="user"
        accept="image/*"
        onChange={(e) => void upload(e.target)}
      />
      {camera ? (
        <FitCamera
          ru={ru}
          onCapture={replace}
          close={() => open(false)}
          native={() => {
            open(false);
            native.current?.click();
          }}
        />
      ) : !person ? (
        <div className="intro">
          <ScanLine size={36} strokeWidth={1.2} />
          <h3>{t("Kiyib ko‘ring", "Виртуальная примерка")}</h3>
          <p>
            {t(
              "Kameraga qarab turing. Yelkangizdan poyabzalgacha to‘liq ko‘rining.",
              "Встаньте лицом к камере. В кадре должно быть видно всё тело до обуви.",
            )}
          </p>
          <div className="photoOptions">
            <button onClick={() => gallery.current?.click()}>
              <ImagePlus size={18} />
              {t("Surat tanlash", "Выбрать фото")}
            </button>
            <button onClick={startCamera}>
              <Camera size={18} />
              {t("Kamera", "Камера")}
            </button>
          </div>
          <label className="autoPhoto">
            <input
              type="checkbox"
              checked={autoPhoto}
              onChange={(e) => allowPhoto(e.target.checked)}
            />
            {t(
              "Kiyim tanlashda suratimni bulutli AI qayta ishlashiga roziman.",
              "Разрешаю облачному ИИ обрабатывать фото при подборе вещей.",
            )}
          </label>
        </div>
      ) : (
        <>
          <div className="photoTools">
            <button
              disabled={busy}
              aria-label={t("Almashtirish", "Заменить")}
              onClick={() => gallery.current?.click()}
            >
              <ImagePlus size={19} />
            </button>
            <button
              disabled={busy}
              aria-label={t("Kamera", "Камера")}
              onClick={startCamera}
            >
              <Camera size={19} />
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
              aria-label={
                large
                  ? t("Kichraytirish", "Уменьшить")
                  : t("Kattalashtirish", "Увеличить")
              }
              onClick={() => expand(!large)}
            >
              {large ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
            </button>
            <button
              aria-label={t("O‘chirish", "Удалить")}
              onClick={() => replace("")}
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
              <span className="fittingProgress" role="status">
                {fittingMessage(ru)}
              </span>
            )}
          </div>
          {showPrivacy && (
            <p className="aiPrivacy" id="try-on-privacy">
              {t(
                "Suratingizni bulutli AI qayta ishlaydi.",
                "Фото обработает облачный сервис ИИ.",
              )}
            </p>
          )}
          {result && (
            <p role="status" className="aiPrivacy">
              {methodLabel(method, ru)}
            </p>
          )}
          {(!large || count > 0) && (
            <button
              className="fitAction"
              aria-describedby={showPrivacy ? "try-on-privacy" : undefined}
              disabled={!count}
              onClick={busy ? clear : run}
            >
              {busy
                ? t("Bekor qilish", "Отменить")
                : count
                  ? (result
                      ? t("Qayta moslash", "Примерить снова")
                      : t("Kiyib ko‘rish", "Примерить")) +
                    " · " +
                    count
                  : t("Kiyim tanlang", "Выберите вещь")}
            </button>
          )}
        </>
      )}
      {notice && <p role="alert">{fitProblem(notice, ru)}</p>}
    </div>
  );
}
