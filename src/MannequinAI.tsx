import { useEffect, useState, useRef } from "react";
import { Expand, X, Download, Sparkles, RotateCcw } from "lucide-react";
import { fittingMessage, requestFit, fitProblem, jpeg } from "./fitClient";
import { proportions } from "./Proportions";

const neutral = "/assets/studio-base.jpg";
const formal = [
  "taupe_knit_blazer",
  "brown_wool_trousers",
  "black_oxford_shoe",
];
const formalColors = ["#7c6e63", "#4b403b", "#171719"];
// A small in-memory cache exclusively for cloud-generated mannequin results.
const renders = new Map<string, Blob>();
type Props = {
  ru: boolean;
  photos: (string | undefined)[];
  colors: string[];
  height: number;
  weight?: number;
  valid: boolean;
};

export default function MannequinAI(props: Props) {
  const { photos, colors, height, weight } = props;
  const frameKey = JSON.stringify([
    photos,
    colors,
    height,
    weight,
    props.valid,
  ]);
  // A different selection immediately invalidates the old result and request.
  // A size change alone doesn't affect the visual fit.
  return <Portrait key={frameKey} frameKey={frameKey} {...props} />;
}

function Portrait({
  ru,
  photos,
  colors,
  height,
  weight,
  valid,
  frameKey,
}: Props & { frameKey: string }) {
  const initial =
    valid &&
    height === 177 &&
    (weight === undefined || weight === 72) &&
    !photos.slice(3).some(Boolean) &&
    formal.every(
      (name, i) =>
        photos[i] === "/assets/studio/prod_" + name + ".jpg" &&
        colors[i].toLowerCase() === formalColors[i],
    );
  const [image, setImage] = useState(
    initial ? "/assets/studio-formal.jpg" : "",
  );
  const [busy, setBusy] = useState(false);
  const [error, report] = useState("");
  const ref = useRef<AbortController | null>(null);
  const viewer = useRef<HTMLDialogElement>(null);
  const [enlarged, enlarge] = useState(false);
  const t = (uz: string, rs: string) => (ru ? rs : uz);
  const alt = t("Manekenning AI tasviri", "Фото манекена с ИИ");
  const zoom = t("Kattalashtirish", "Увеличить");
  const hasItems = photos.some(Boolean);

  useEffect(() => {
    const cached = renders.get(frameKey);
    if (cached) setImage(URL.createObjectURL(cached));
    // Portrait is keyed to the outfit, so a change clears both the pending
    // timer and the previous request. Never retry an error automatically.
    const timer =
      !cached && !initial && valid && photos.filter(Boolean).length >= 3
        ? window.setTimeout(() => {
            if (!attempted.current) void run();
          }, 950)
        : undefined;
    return () => {
      clearTimeout(timer);
      ref.current?.abort();
    };
  }, [frameKey]);
  useEffect(
    () => () => {
      if (image.startsWith("blob:")) URL.revokeObjectURL(image);
    },
    [image],
  );

  const attempted = useRef(false);
  function cancel() {
    ref.current?.abort();
    ref.current = null;
    report("");
    setBusy(false);
  }
  async function run() {
    if (ref.current || !valid || !hasItems || image) return;
    attempted.current = true;
    const controller = (ref.current = new AbortController());
    report("");
    setBusy(true);
    try {
      const base = await jpeg(neutral, 1200, 1800000);
      const { blob } = await requestFit(
        base,
        photos,
        colors,
        "mannequin",
        controller.signal,
        proportions(height, weight),
      );
      const url = URL.createObjectURL(blob);
      const result = new Image();
      result.src = url;
      try {
        await result.decode();
        controller.signal.throwIfAborted();
      } catch (err) {
        URL.revokeObjectURL(url);
        throw err;
      }
      if (renders.size >= 8) renders.delete(renders.keys().next().value!);
      renders.set(frameKey, blob);
      setImage(url);
    } catch (e) {
      if (!controller.signal.aborted)
        report(fitProblem(e instanceof Error ? e.message : "failed", ru));
    } finally {
      if (!controller.signal.aborted) {
        ref.current = null;
        setBusy(false);
      }
    }
  }

  return (
    <div className="studio" aria-busy={busy}>
      <div
        className="studioResult"
        style={{ backgroundImage: "url(" + (image || neutral) + ")" }}
      >
        <img
          key={image || neutral}
          className="studioPortrait"
          src={image || neutral}
          alt={image ? alt : t("Asosiy maneken", "Базовый манекен")}
          onError={() => {
            if (image) {
              renders.delete(frameKey);
              setImage("");
            }
            report(fitProblem("service", ru));
          }}
        />
      </div>
      {image ? (
        <>
          <span className="portraitTag" role="status">
            <Sparkles size={15} />
            {t("AI tasviri", "Фото с ИИ")}
          </span>
          <button
            className="expandFit"
            aria-label={zoom}
            onClick={() => viewer.current?.showModal()}
          >
            <Expand size={18} />
          </button>
          <a
            className="saveFit"
            href={image}
            download="Francolli-mannequin"
            aria-label={t("Saqlash", "Скачать")}
          >
            <Download size={19} />
          </a>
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
        </>
      ) : (
        <>
          {(!hasItems || busy || error) && (
            <span className="portraitTag">{t("Maneken", "Манекен")}</span>
          )}
          {busy ? (
            <div className="portraitStatus">
              <span role="status" className="fittingProgress">
                {fittingMessage(ru)}
              </span>
              <button
                onClick={cancel}
                aria-label={t("Bekor qilish", "Отменить")}
              >
                <X size={18} />
              </button>
            </div>
          ) : error ? (
            <div className="portraitError">
              <p role="alert">{error}</p>
              <button onClick={run}>
                <RotateCcw size={15} />
                {t("Qayta urinish", "Повторить")}
              </button>
            </div>
          ) : !hasItems ? null : (
            <button className="renderFit" disabled={!valid} onClick={run}>
              <Sparkles size={17} />
              {t("AI bilan moslash", "Примерить с ИИ")}
            </button>
          )}
        </>
      )}
    </div>
  );
}
