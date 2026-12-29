import { useEffect, useRef, useState } from "react";
import { Camera, SwitchCamera, Timer, X } from "lucide-react";
import { compress } from "./fitClient";

export default function FitCamera({
  ru,
  onCapture,
  close,
  native,
}: {
  ru: boolean;
  onCapture: (data: string) => void;
  close: () => void;
  native: () => void;
}) {
  const t = (uz: string, rs: string) => (ru ? rs : uz);
  const [front, face] = useState(true),
    [ready, setReady] = useState(false),
    [failed, fail] = useState(false);
  const [delay, timer] = useState(false),
    [remaining, count] = useState(0);
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = video.current!;
    let closed = false,
      stream: MediaStream | undefined;
    const stop = () => stream?.getTracks().forEach((track) => track.stop());
    setReady(false);
    fail(false);
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: front ? "user" : "environment" },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
        if (closed) {
          stop();
          return;
        }
        el.srcObject = stream;
        await el.play();
        if (!closed) setReady(true);
      } catch {
        stop();
        if (!closed) fail(true);
      }
    })();
    return () => {
      closed = true;
      stop();
      el.srcObject = null;
    };
  }, [front]);
  function take() {
    try {
      onCapture(compress(video.current!));
    } catch {
      fail(true);
      setReady(false);
    }
  }
  useEffect(() => {
    if (!remaining) return;
    const id = window.setTimeout(() => {
      if (remaining === 1) take();
      count(remaining - 1);
    }, 1000);
    return () => window.clearTimeout(id);
  }, [remaining]);
  return (
    <>
      <div className="photoArea">
        <video
          ref={video}
          hidden={failed}
          muted
          autoPlay
          playsInline
          style={{ transform: front ? "scaleX(-1)" : undefined }}
        />
        {!ready && !failed && (
          <span role="status">
            {t("Kameraga ruxsat bering", "Разрешите доступ к камере")}
          </span>
        )}
        {failed && (
          <div className="cameraProblem">
            <p role="alert">
              {t(
                "Kamera ochilmadi. Brauzerda kameraga ruxsat bering yoki telefon kamerasini sinang.",
                "Нет доступа к камере. Разрешите его в браузере или откройте камеру телефона.",
              )}
            </p>
            <button onClick={native}>
              {t("Telefon kamerasini ochish", "Открыть камеру телефона")}
            </button>
          </div>
        )}
        {!!remaining && (
          <span className="timer" role="status">
            {remaining}
          </span>
        )}
      </div>
      <div className="cameraActions">
        <button onClick={close} aria-label={t("Bekor qilish", "Отменить")}>
          <X size={20} />
        </button>
        <button
          disabled={!ready || !!remaining}
          aria-pressed={delay}
          onClick={() => timer(!delay)}
        >
          <Timer size={18} /> 5 {ru ? "с" : "s"}
        </button>
        <button
          className="shutter"
          disabled={!ready || !!remaining}
          onClick={() => (delay ? count(5) : take())}
          aria-label={t("Suratga olish", "Сделать фото")}
        >
          <Camera size={24} />
        </button>
        <button
          disabled={!!remaining}
          onClick={() => face(!front)}
          aria-label={t("Kamerani aylantirish", "Сменить камеру")}
        >
          <SwitchCamera size={22} />
        </button>
      </div>
    </>
  );
}
