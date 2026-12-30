import { useEffect, useState, useRef } from "react";
import {
  fittingMessage,
  requestFit,
  methodLabel,
  fitProblem,
  type Method,
} from "./fitClient";
export default function MannequinAI({
  ru,
  photos,
  colors,
  ready,
  capture,
}: {
  ru: boolean;
  photos: (string | undefined)[];
  colors: string[];
  ready: boolean;
  capture: () => string | undefined;
}) {
  const [image, setImage] = useState(""),
    [method, setMethod] = useState<Method>("cloud"),
    [busy, setBusy] = useState(false),
    [error, report] = useState("");
  const ref = useRef<AbortController | null>(null);
  const t = (uz: string, rs: string) => (ru ? rs : uz);
  useEffect(() => () => ref.current?.abort(), []);
  useEffect(
    () => () => {
      if (image) URL.revokeObjectURL(image);
    },
    [image],
  );
  function close() {
    ref.current?.abort();
    setBusy(false);
    report("");
    setImage("");
  }
  async function run() {
    if (busy || !ready) return;
    const controller = (ref.current = new AbortController());
    report("");
    setBusy(true);
    try {
      const frame = capture();
      if (!frame) throw Error("loading");
      const { blob, method } = await requestFit(
        frame,
        photos,
        colors,
        "mannequin",
        controller.signal,
      );
      if (!controller.signal.aborted) {
        setImage(URL.createObjectURL(blob));
        setMethod(method);
      }
    } catch (e) {
      if (!controller.signal.aborted)
        report(fitProblem(e instanceof Error ? e.message : "failed", ru));
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  if (!busy && !image && !error)
    return (
      <button className="renderFit" disabled={!ready} onClick={run}>
        {ready
          ? t("Kiyib ko‘rish", "Примерить")
          : t("Yuklanmoqda…", "Загрузка…")}
      </button>
    );
  return (
    <div className="renderSheet">
      {image ? (
        <>
          <img
            src={image}
            alt={t("Manekenning AI tasviri", "Фото манекена с ИИ")}
          />
          <p role="status">{methodLabel(method, ru)}</p>
        </>
      ) : (
        <p
          className={busy ? "fittingProgress" : undefined}
          role={error ? "alert" : "status"}
        >
          {error || fittingMessage(ru)}
        </p>
      )}
      <div>
        <button onClick={close}>{t("3D ga qaytish", "Вернуться к 3D")}</button>
        {error && (
          <button onClick={run}>{t("Qayta urinish", "Повторить")}</button>
        )}
        {image && (
          <a href={image} download="Francolli-mannequin">
            {t("Saqlash", "Скачать")}
          </a>
        )}
      </div>
    </div>
  );
}
