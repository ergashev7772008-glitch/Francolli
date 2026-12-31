import { useEffect, useState, useRef } from "react";
import { Expand, X, Download, Sparkles, RotateCcw } from "lucide-react";
import { fittingMessage, requestFit, fitProblem } from "./fitClient";
import {
  studioPortrait,
  mannequinProfile,
  studioBase as neutral,
} from "./mannequinPreview";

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
  const [image, setImage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, report] = useState("");
  const ref = useRef<AbortController | null>(null);
  const viewer = useRef<HTMLDialogElement>(null);
  const [enlarged, enlarge] = useState(false);
  const t = (uz: string, rs: string) => (ru ? rs : uz);
  const alt = t("Manekenning AI tasviri", "Фото манекена с ИИ");
  const zoom = t("Kattalashtirish", "Увеличить");
  const hasItems = photos.some(Boolean);
  const [preview, setPreview] = useState("");
  const profile = mannequinProfile(height, weight);
  useEffect(() => {
    const controller = new AbortController();
    studioPortrait(mannequinProfile(height, weight), controller.signal)
      .then((url) => {
        if (!controller.signal.aborted) setPreview(url);
      })
      .catch(() => {
        if (!controller.signal.aborted) report(fitProblem("service", ru));
      });
    return () => controller.abort();
  }, [height, weight, ru]);
  useEffect(() => () => ref.current?.abort(), []);
  useEffect(
    () => () => {
      if (image.startsWith("blob:")) URL.revokeObjectURL(image);
    },
    [image],
  );

  function cancel() {
    ref.current?.abort();
    ref.current = null;
    report("");
    setBusy(false);
  }
  async function run() {
    if (ref.current || !valid || !hasItems || image) return;
    const cached = renders.get(frameKey);
    if (cached) {
      setImage(URL.createObjectURL(cached));
      return;
    }
    const controller = (ref.current = new AbortController());
    report("");
    setBusy(true);
    try {
      // Send the exact preview. Applying the proportions twice would
      // exaggerate the customer's chosen build.
      const base =
        preview || (await studioPortrait(profile, controller.signal));
      if (!preview) setPreview(base);
      const { blob } = await requestFit(
        base,
        photos,
        colors,
        "mannequin",
        controller.signal,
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
        {image ? (
          <img
            className="studioPortrait"
            src={image}
            alt={alt}
            onError={() => {
              renders.delete(frameKey);
              setImage("");
              report(fitProblem("service", ru));
            }}
          />
        ) : (
          <>
            {preview && (
              <img
                src={preview}
                className="studioPortrait bodyPreview"
                alt={t(
                  "Maneken, taxminiy ko‘rinish",
                  "Манекен, примерные пропорции",
                )}
              />
            )}
            {preview && valid && (height !== 177 || weight !== undefined) && (
              <div className="bodyMeasureFrame" aria-hidden="true">
                <div
                  className="bodyMeasure"
                  style={{ top: profile.headY / 12 + "%" }}
                >
                  <span>
                    {height} {ru ? "см" : "sm"}
                    {weight !== undefined && (
                      <small>
                        {weight} {ru ? "кг" : "kg"}
                      </small>
                    )}
                  </span>
                </div>
              </div>
            )}
          </>
        )}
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
            <button
              className="renderFit"
              disabled={!valid || !preview}
              onClick={run}
            >
              <Sparkles size={17} />
              {t("AI bilan moslash", "Примерить с ИИ")}
            </button>
          )}
        </>
      )}
    </div>
  );
}
