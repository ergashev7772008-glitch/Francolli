import { useEffect, useState, useRef } from "react";
import { Expand, X, Download, Sparkles } from "lucide-react";
import { fittingMessage, requestFit, fitProblem } from "./fitClient";

// Only cache studio frames, never customers' photos. Keep the cache in memory.
const renders = new Map<string, Blob>();
const formal = [
  "taupe_knit_blazer",
  "brown_wool_trousers",
  "black_oxford_shoe",
];
const formalColors = ["#7c6e63", "#4b403b", "#171719"];

export default function MannequinAI({
  ru,
  photos,
  colors,
  ready,
  capture,
  frameKey,
  angle,
  standardFront,
}: {
  ru: boolean;
  photos: (string | undefined)[];
  colors: string[];
  ready: boolean;
  capture: () => string | undefined;
  frameKey: string;
  angle: number;
  standardFront: boolean;
}) {
  // This first look was rendered with Cloudflare from these exact product shots.
  const initial =
    standardFront &&
    formal.every(
      (name, i) =>
        photos[i] === "/assets/studio/prod_" + name + ".jpg" &&
        colors[i].toLowerCase() === formalColors[i],
    );
  const [image, setImage] = useState(
    initial ? "/assets/studio-formal.jpg" : "",
  );
  const [visible, show] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, report] = useState("");
  const ref = useRef<AbortController | null>(null);
  const viewer = useRef<HTMLDialogElement>(null);
  const [enlarged, enlarge] = useState(false);
  const t = (uz: string, rs: string) => (ru ? rs : uz);
  const alt = t("Manekenning AI tasviri", "Фото манекена с ИИ");
  const zoom = t("Kattalashtirish", "Увеличить");

  useEffect(() => {
    const cached = renders.get(frameKey);
    if (cached) setImage(URL.createObjectURL(cached));
    return () => ref.current?.abort();
  }, [frameKey]);
  useEffect(
    () => () => {
      if (image.startsWith("blob:")) URL.revokeObjectURL(image);
    },
    [image],
  );

  async function run() {
    if (busy || !ready) return;
    if (image) return show(true);
    const controller = (ref.current = new AbortController());
    report("");
    setBusy(true);
    try {
      const frame = capture();
      if (!frame) throw Error("loading");
      const { blob } = await requestFit(
        frame,
        photos,
        colors,
        "mannequin",
        controller.signal,
        angle,
      );
      if (!controller.signal.aborted) {
        if (renders.size >= 8) renders.delete(renders.keys().next().value!);
        renders.set(frameKey, blob);
        setImage(URL.createObjectURL(blob));
        show(true);
      }
    } catch (e) {
      if (!controller.signal.aborted)
        report(fitProblem(e instanceof Error ? e.message : "failed", ru));
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  if (busy || error)
    return (
      <div className="renderSheet">
        <p
          className={busy ? "fittingProgress" : undefined}
          role={error ? "alert" : "status"}
        >
          {error || fittingMessage(ru)}
        </p>
        <div>
          <button
            onClick={() => {
              ref.current?.abort();
              setBusy(false);
              report("");
            }}
          >
            {t("3D ga qaytish", "Вернуться к 3D")}
          </button>
          {error && (
            <button onClick={run}>{t("Qayta urinish", "Повторить")}</button>
          )}
        </div>
      </div>
    );

  if (!visible || !image)
    return (
      <button className="renderFit" disabled={!ready} onClick={run}>
        <Sparkles size={16} aria-hidden />
        {!ready
          ? t("Yuklanmoqda…", "Загрузка…")
          : image
            ? t("AI natijasi", "Фото с ИИ")
            : t("AI bilan moslash", "Примерить с ИИ")}
      </button>
    );

  return (
    <div className="studioResult">
      <img
        className="studioPortrait"
        src={image}
        alt={alt}
        onError={() => {
          renders.delete(frameKey);
          setImage("");
        }}
      />
      <button className="backToModel" onClick={() => show(false)}>
        3D · 360°
      </button>
      <button
        className="expandFit"
        aria-label={zoom}
        onClick={() => viewer.current?.showModal()}
      >
        <Expand size={19} />
      </button>
      <div className="studioCaption">
        <span role="status">
          {t("AI tasviri · Taxminiy ko‘rinish", "ИИ · Примерный вид")}
        </span>
        <a
          href={image}
          download="Francolli-mannequin"
          aria-label={t("Saqlash", "Скачать")}
        >
          <Download size={18} />
        </a>
      </div>
      <dialog
        ref={viewer}
        className="portraitViewer"
        aria-label={alt}
        onCancel={(e) => e.stopPropagation()}
        onClose={() => enlarge(false)}
      >
        <button
          aria-label={t("Yopish", "Закрыть")}
          onClick={() => viewer.current?.close()}
        >
          <X size={22} />
        </button>
        <button
          aria-label={zoom}
          aria-pressed={enlarged}
          onClick={() => enlarge(!enlarged)}
        >
          <img src={image} alt={alt} />
        </button>
      </dialog>
    </div>
  );
}
