import { useEffect, useRef } from "react";
import { CircleHelp, X, MoveHorizontal, Ruler, Sparkles } from "lucide-react";

const preference = "francolli.skipFittingGuide.v2";
export default function RoomGuide({ ru }: { ru: boolean }) {
  const skip = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const t = (uz: string, rs: string) => (ru ? rs : uz);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      try {
        if (localStorage.getItem(preference) === "1") {
          if (skip.current) skip.current.checked = true;
          return;
        }
      } catch {}
      dialog.current?.showModal();
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  const title = t("Qanday kiyib ko‘riladi?", "Как примерить?");
  const steps = [
    [
      Ruler,
      t("Maneken yoki surat", "Манекен или фото"),
      t(
        "Bo‘y va vazningizni kiriting yoki «Mening suratim» orqali surat tanlang.",
        "Укажите рост и вес или добавьте снимок в разделе «Моё фото».",
      ),
    ],
    [
      MoveHorizontal,
      t("Kiyim tanlang", "Выберите вещи"),
      t(
        "Qatorni suring va yoqqan mahsulotingizni bosing. Sumka, kamar yoki kepka ham qo‘shishingiz mumkin.",
        "Листайте ряд и нажимайте на вещи. Добавьте сумку, ремень или кепку.",
      ),
    ],
    [
      Sparkles,
      t("Kiyib ko‘ring", "Примерьте образ"),
      t(
        "O‘zingizga kerakli buyumlarni tanlab bo‘lgach, «AI bilan moslash» tugmasini bosing. Bitta buyumni ham kiyib ko‘rishingiz mumkin.",
        "Выберите одну вещь или весь комплект, затем нажмите «Примерить с ИИ».",
      ),
    ],
  ] as const;
  return (
    <>
      <button
        className="guideOpen"
        onClick={() => dialog.current?.showModal()}
        aria-label={title}
      >
        <CircleHelp size={19} />
      </button>
      <dialog
        ref={dialog}
        className="roomGuide"
        aria-labelledby="guide-title"
        onCancel={(e) => e.stopPropagation()}
      >
        <header>
          <div>
            <small>FRANCOLLI</small>
            <h3 id="guide-title">{title}</h3>
          </div>
          <button
            aria-label={t("Yopish", "Закрыть")}
            onClick={() => dialog.current?.close()}
          >
            <X size={19} />
          </button>
        </header>
        <ol>
          {steps.map(([Icon, name, text]) => (
            <li key={name}>
              <Icon size={21} strokeWidth={1.6} />
              <div>
                <strong>{name}</strong>
                <p>{text}</p>
              </div>
            </li>
          ))}
        </ol>
        <button className="begin" onClick={() => dialog.current?.close()}>
          {t("Boshlash", "Начать")}
        </button>
        <label>
          <input
            type="checkbox"
            ref={skip}
            onChange={(e) => {
              try {
                localStorage.setItem(preference, e.target.checked ? "1" : "0");
              } catch {}
            }}
          />
          {t("Boshqa ko‘rsatilmasin", "Больше не показывать")}
        </label>
      </dialog>
    </>
  );
}
