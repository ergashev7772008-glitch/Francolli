import type { FitInput } from "./localFit";
export async function jpeg(url: string, side: number, limit: number) {
  const image = new Image();
  image.crossOrigin = "anonymous";
  image.src = url;
  await image.decode();
  return compress(image, side, limit);
}

export function compress(
  image: HTMLImageElement | HTMLVideoElement,
  side = 1536,
  limit = 1800000,
) {
  const w = "videoWidth" in image ? image.videoWidth : image.naturalWidth;
  const h = "videoHeight" in image ? image.videoHeight : image.naturalHeight;
  if (!w || !h) throw Error("file");
  const canvas = document.createElement("canvas"),
    ratio = Math.min(1, side / Math.max(w, h));
  canvas.width = Math.max(1, Math.round(w * ratio));
  canvas.height = Math.max(1, Math.round(h * ratio));
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  for (const q of [0.94, 0.87, 0.78, 0.68, 0.55]) {
    const data = canvas.toDataURL("image/jpeg", q);
    if (data.length < limit) return data;
  }
  throw Error("file");
}

async function cloudFit(
  person: string,
  urls: (string | undefined)[],
  colors: string[],
  source: "photo" | "mannequin",
  signal: AbortSignal,
) {
  const base = new Image();
  base.src = person;
  await base.decode();
  const aspect = base.naturalWidth / base.naturalHeight;
  const items = await Promise.all(
    urls.flatMap((url, slot) =>
      url
        ? [
            jpeg(url, 880, 730000).then((photo) => ({
              photo,
              slot,
              color: colors[slot],
            })),
          ]
        : [],
    ),
  ).catch(() => {
    throw Error("reference");
  });
  if (signal.aborted) throw Error("cancelled");
  const r = await fetch("/api/try-on", {
    method: "POST",
    headers: { "content-type": "application/json" },
    signal:
      typeof AbortSignal.any === "function" &&
      typeof AbortSignal.timeout === "function"
        ? AbortSignal.any([signal, AbortSignal.timeout(110000)])
        : signal,
    body: JSON.stringify({ action: "try-on", source, person, items, aspect }),
  });
  if (!r.ok || !r.headers.get("content-type")?.startsWith("image/")) {
    const problem = await r.json().catch(() => ({}));
    throw Error(problem.state || "service");
  }
  const provider = r.headers.get("X-Francolli-AI");
  const method: Method =
    provider === "Cloudflare" ||
    provider === "OpenRouter" ||
    provider === "Vercel"
      ? provider
      : "cloud";
  return { blob: await r.blob(), method };
}

export type Method =
  "Cloudflare" | "OpenRouter" | "Vercel" | "cloud" | "device" | "fallback";
export async function requestFit(
  input: FitInput,
  cloud: boolean,
  front?: () => string | undefined,
): Promise<{ blob: Blob; method: Method }> {
  const { person, urls, colors, source, signal } = input;
  if (cloud) {
    try {
      return await cloudFit(person, urls, colors, source, signal);
    } catch (e) {
      signal.throwIfAborted();
      // Explicit rejections and malformed input are terminal.
      if (
        !(e instanceof TypeError) &&
        !(e instanceof Error && e.name === "TimeoutError") &&
        !(
          e instanceof Error &&
          [
            "setup",
            "unverified",
            "allowance",
            "credits",
            "service",
            "busy",
            "next",
            "provider",
          ].includes(e.message)
        )
      )
        throw e;
    }
  }
  const { localFit } = await import("./localFit");
  signal.throwIfAborted();
  const blob = await localFit({ ...input, person: front?.() ?? person });
  return { blob, method: cloud ? "fallback" : "device" };
}
export function methodLabel(method: Method, ru: boolean) {
  if (method !== "device" && method !== "fallback") {
    const provider = method === "cloud" ? "" : " · " + method;
    return (
      (ru ? "Облачный ИИ" : "Bulutli AI") +
      provider +
      (ru ? " · Посадка примерная" : " · Kiyimning turishi taxminiy")
    );
  }
  if (method === "fallback")
    return ru
      ? "Облако недоступно. Примерка выполнена на устройстве."
      : "Bulut ishlamadi. Kiyim qurilmangizda moslandi.";
  return ru
    ? "На устройстве · Посадка примерная"
    : "Qurilmada · Kiyimning turishi taxminiy";
}

export function fitProblem(reason: string, ru: boolean) {
  const t = (uz: string, rs: string) => (ru ? rs : uz);
  const messages: Record<string, string> = {
    file: t(
      "JPG, PNG yoki WebP surat tanlang. Hajmi 20 MB gacha.",
      "Выберите фото JPG, PNG или WebP до 20 МБ.",
    ),
    pose: t(
      "Tana holati aniqlanmadi. Kameraga qarab, qo‘llaringizni yoningizga tushirib turing.",
      "Встаньте лицом к камере и опустите руки вдоль тела.",
    ),
    feet: t(
      "Shim yoki poyabzal uchun oyoqlar ham to‘liq ko‘rinsin.",
      "Для примерки брюк и обуви нужны ноги в полный рост.",
    ),
    model: t(
      "AI modeli ochilmadi. Internetni tekshiring yoki yangilangan brauzerda sinang.",
      "Модель ИИ не загрузилась. Проверьте сеть или обновите браузер.",
    ),
    reference: t(
      "Kiyim surati ochilmadi. Boshqa mahsulot tanlang.",
      "Фото товара не загрузилось. Выберите другую вещь.",
    ),
    safety: t(
      "AI xizmati ushbu suratni qabul qilmadi.",
      "Сервис ИИ отклонил это фото.",
    ),
    loading: t(
      "Kiyim yuklanmoqda. Biroz kuting.",
      "Одежда загружается. Подождите немного.",
    ),
  };
  return (
    messages[reason] ||
    t(
      "Natija olinmadi. Boshqa surat bilan sinab ko‘ring.",
      "Не удалось получить результат. Попробуйте другое фото.",
    )
  );
}
