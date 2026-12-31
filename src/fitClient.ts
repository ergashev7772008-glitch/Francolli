import {
  referenceGroups,
  type Reference,
  type ReferenceImage,
} from "./fitSlots";
import type { Proportions } from "./Proportions";
export const fittingMessage = (ru: boolean) =>
  ru ? "Подбираем одежду по фигуре…" : "Kiyimingiz moslanayapti…";

export type Method = "Cloudflare" | "OpenRouter" | "Vercel" | "cloud";

export async function jpeg(url: string, side: number, limit: number) {
  const image = new Image();
  image.crossOrigin = "anonymous";
  image.src = url;
  await image.decode();
  return compress(image, side, limit);
}

export function compress(
  image: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement,
  side = 1536,
  limit = 1800000,
) {
  const w =
    "videoWidth" in image
      ? image.videoWidth
      : "naturalWidth" in image
        ? image.naturalWidth
        : image.width;
  const h =
    "videoHeight" in image
      ? image.videoHeight
      : "naturalHeight" in image
        ? image.naturalHeight
        : image.height;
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

// Leave the customer and each standalone garment untouched. For large
// outfits, combine only catalog references, preserving their panel order.
async function makeReference(
  group: (Reference & { url: string })[],
): Promise<ReferenceImage> {
  const [{ slot, color, url }, ...others] = group;
  if (!others.length)
    return { slot, color, photo: await jpeg(url, 880, 730000) };
  const images = await Promise.all(
    group.map(async (ref) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.src = ref.url;
      await img.decode();
      return img;
    }),
  );
  const canvas = document.createElement("canvas");
  const cell = images.length === 2 ? 576 : 416;
  canvas.width = cell * images.length;
  canvas.height = 800;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  images.forEach((img, index) => {
    const scale = Math.min(
      (cell - 16) / img.naturalWidth,
      784 / img.naturalHeight,
    );
    const width = scale * img.naturalWidth,
      height = scale * img.naturalHeight;
    ctx.drawImage(
      img,
      index * cell + (cell - width) / 2,
      (800 - height) / 2,
      width,
      height,
    );
  });
  return {
    slot,
    color,
    extra: others.map(({ slot, color }) => ({ slot, color })),
    photo: compress(canvas, 1280, 730000),
  };
}

export async function requestFit(
  person: string,
  urls: (string | undefined)[],
  colors: string[],
  source: "photo" | "mannequin",
  signal: AbortSignal,
  shape?: Proportions,
) {
  signal.throwIfAborted();
  if (!navigator.onLine) throw Error("offline");
  const base = new Image();
  base.src = person;
  await base.decode();
  const aspect = base.naturalWidth / base.naturalHeight;
  const refs = urls.flatMap((url, slot) =>
    url ? [{ url, slot, color: colors[slot] }] : [],
  );
  const items = await Promise.all(
    referenceGroups(refs).map(makeReference),
  ).catch(() => {
    throw Error("reference");
  });
  signal.throwIfAborted();
  const r = await fetch("/api/try-on", {
    method: "POST",
    headers: { "content-type": "application/json" },
    signal:
      typeof AbortSignal.any === "function" &&
      typeof AbortSignal.timeout === "function"
        ? AbortSignal.any([signal, AbortSignal.timeout(110000)])
        : signal,
    body: JSON.stringify({
      action: "try-on",
      source,
      person,
      items,
      aspect,
      angle: source === "mannequin" ? 0 : undefined,
      shape,
    }),
  });
  if (!r.ok || !r.headers.get("content-type")?.startsWith("image/")) {
    const problem = await r.json().catch(() => ({}));
    throw Error(problem.state || (r.status === 429 ? "busy" : "service"));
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

export function methodLabel(method: Method, ru: boolean) {
  const provider = method === "cloud" ? "" : " · " + method;
  return (
    (ru ? "Облачный ИИ" : "Bulutli AI") +
    provider +
    (ru ? " · Посадка примерная" : " · Kiyimning turishi taxminiy")
  );
}

export function fitProblem(reason: string, ru: boolean) {
  const t = (uz: string, rs: string) => (ru ? rs : uz);
  const messages: Record<string, string> = {
    file: t(
      "JPG, PNG yoki WebP surat tanlang. Hajmi 20 MB gacha.",
      "Выберите фото JPG, PNG или WebP до 20 МБ.",
    ),
    busy: t(
      "Hozir so‘rovlar ko‘p. Bir daqiqadan keyin qayta urinib ko‘ring.",
      "Слишком много запросов. Повторите через минуту.",
    ),
    credits: t(
      "Limit tugadi. Keyinroq qayta urinib ko‘ring.",
      "Лимит исчерпан. Попробуйте позже.",
    ),
    input: t(
      "Suratni o‘qib bo‘lmadi. Boshqa surat tanlang.",
      "Не удалось прочитать фото. Выберите другое.",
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
  if (
    reason === "TypeError" ||
    reason === "Failed to fetch" ||
    reason === "offline"
  )
    return t(
      "Internet aloqasini tekshirib, qayta urinib ko‘ring.",
      "Проверьте интернет и повторите попытку.",
    );
  return (
    messages[reason] ||
    t(
      "Kiyib ko‘rish xizmati vaqtincha ishlamayapti. Birozdan so‘ng qayta urinib ko‘ring.",
      "Примерка временно недоступна. Попробуйте позже.",
    )
  );
}
