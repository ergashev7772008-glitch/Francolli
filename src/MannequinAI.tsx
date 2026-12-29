import { useEffect, useState, useRef } from "react";
import { requestFit } from "./fitClient";
export default function MannequinAI({
  ru,
  photos,
  colors,
  capture,
}: {
  ru: boolean;
  photos: (string | undefined)[];
  colors: string[];
  capture: () => string | undefined;
}) {
  const [image, setImage] = useState(""),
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
    if (busy) return;
    const controller = (ref.current = new AbortController());
    setBusy(true);
    try {
      const frame = capture();
      if (!frame) throw Error("loading");
      const blob = await requestFit(
        frame,
        photos,
        colors,
        "mannequin",
        controller.signal,
      );
      if (!controller.signal.aborted) setImage(URL.createObjectURL(blob));
    } catch (e) {
      if (controller.signal.aborted) return;
      const reason = e instanceof Error ? e.message : "failed";
      report(
        reason === "credits"
          ? t(
              "AI limiti tugadi. 3D maneken ishlashda davom etadi.",
              "Лимит ИИ исчерпан. 3D-манекен доступен.",
            )
          : reason === "busy"
            ? t(
                "AI hozir band. Keyinroq urinib ko‘ring.",
                "ИИ занят. Попробуйте позже.",
              )
            : t(
                "AI tasviri olinmadi. 3D ko‘rinishga qayting.",
                "Не удалось получить фото. Вернитесь к 3D.",
              ),
      );
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  if (!busy && !image && !error)
    return (
      <button className="renderFit" onClick={run}>
        {t("AI tasvir", "Фото с ИИ")}
      </button>
    );
  return (
    <div className="renderSheet">
      {image ? (
        <img
          src={image}
          alt={t("Manekenning AI tasviri", "Фото манекена с ИИ")}
        />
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
