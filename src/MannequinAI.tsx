import { useEffect, useState, useRef } from "react";
import { requestFit, methodLabel, fitProblem, type Method } from "./fitClient";
export default function MannequinAI({
  ru,
  photos,
  colors,
  tints,
  cloud,
  ready,
  capture,
}: {
  ru: boolean;
  photos: (string | undefined)[];
  colors: string[];
  tints: (string | undefined)[];
  cloud: boolean;
  ready: boolean;
  capture: (front: boolean) => string | undefined;
}) {
  const [image, setImage] = useState(""),
    [method, setMethod] = useState<Method>("device"),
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
    setBusy(true);
    try {
      const frame = capture(!cloud);
      if (!frame) throw Error("loading");
      const { blob, method } = await requestFit(
        {
          person: frame,
          urls: photos,
          colors,
          tints,
          source: "mannequin",
          signal: controller.signal,
        },
        cloud,
        cloud ? () => capture(true) : undefined,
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
        {ready ? t("AI tasvir", "Фото с ИИ") : t("Yuklanmoqda…", "Загрузка…")}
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
        <p role="status">
          {error ||
            t("AI kiyimni manekenga moslayapti…", "ИИ примеряет одежду…")}
        </p>
      )}
      <div>
        <button onClick={close}>{t("3D ga qaytish", "Вернуться к 3D")}</button>
        {image && (
          <a href={image} download="Francolli-mannequin">
            {t("Saqlash", "Скачать")}
          </a>
        )}
      </div>
    </div>
  );
}
