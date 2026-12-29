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
      const message = e instanceof Error ? e.message : "failed";
      const reason = message.split("/")[0];
      const description: Record<string, string> = {
        setup: t("AI xizmatiga kirish cheklangan.", "Доступ к ИИ ограничен."),
        allowance: t(
          "Bepul AI krediti hozir mavjud emas.",
          "Бесплатный кредит ИИ недоступен.",
        ),
        unverified: t(
          "AI kreditini tekshirib bo‘lmadi.",
          "Не удалось проверить баланс ИИ.",
        ),
        reference: t(
          "Mahsulot surati ochilmadi.",
          "Фото товара не загрузилось.",
        ),
        format: t(
          "AI surat formatini qabul qilmadi.",
          "ИИ не принял формат фото.",
        ),
        empty: t("AI tasvir qaytarmadi.", "ИИ не вернул изображение."),
        input: t("Surat ma’lumotlari mos kelmadi.", "Проверьте данные фото."),
      };
      report(
        (description[reason] ||
          (reason === "credits"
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
                ))) +
          (/^[a-z0-9 -]+(\/[0-9]+-[a-z ]+)?$/i.test(message)
            ? " (" + message + ")"
            : ""),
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
