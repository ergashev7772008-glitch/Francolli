import { validProportions } from "../src/Proportions.js";
import { generateImage, gateway } from "ai";
import { cloudflareStatus, cloudflarePage } from "../src/cloudflareSetup.js";
import { availability, createRouter } from "../src/fitRouter.js";
import {
  cloudflare,
  openRouter,
  description,
  tryProviders,
  type Outfit,
  type Outcome,
} from "../src/fitProviders.js";
import type { IncomingMessage, ServerResponse } from "node:http";
const route = createRouter();
const recent = new Map<string, number[]>();
let active = 0;
export default async function handler(
  req: IncomingMessage & { body?: any },
  res: ServerResponse,
) {
  res.setHeader("Cache-Control", "private, no-store");

  const reply = (status: number, state: string) => {
    res.statusCode = status;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ state }));
  };
  if (!["production", "preview"].includes(process.env.VERCEL_ENV || ""))
    return reply(403, "setup");
  if (process.env.FRANCOLLI_AI_DISABLED === "1") return reply(503, "setup");
  const account = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const token = process.env.CLOUDFLARE_API_TOKEN?.trim();
  const key = process.env.OPENROUTER_API_KEY;
  const status = cloudflareStatus(account, token);
  if (req.method === "GET") {
    if (
      new URL(req.url ?? "/", "https://localhost").searchParams.get("check") ===
      "cloudflare"
    ) {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.setHeader("X-Robots-Tag", "noindex");
      res.setHeader(
        "Content-Security-Policy",
        "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
      );
      return res.end(cloudflarePage(status));
    }
    if (status.configured) return reply(200, "configured");
    if (account || token) return reply(200, "check-cloudflare");
    try {
      return reply(200, availability(await gateway.getCredits()));
    } catch {
      return reply(200, "unverified");
    }
  }
  if (
    req.headers.origin !== "https://" + req.headers.host ||
    req.headers["sec-fetch-site"] === "cross-site"
  )
    return reply(403, "origin");
  if (
    req.method !== "POST" ||
    !req.headers["content-type"]?.startsWith("application/json")
  )
    return reply(400, "input");

  if (!req.body || typeof req.body !== "object") return reply(400, "input");
  const {
    person,
    aspect,
    angle,
    shape,
    items,
    action,
    source = "photo",
  } = req.body as Outfit & { action: string };
  const jpeg = (s: unknown) =>
    typeof s === "string" &&
    s.startsWith("data:image/jpeg;base64,/9j/") &&
    s.length > 200 &&
    s.length < 1800000 &&
    /^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/.test(s);
  if (
    action !== "try-on" ||
    !["photo", "mannequin"].includes(source) ||
    "model" in req.body ||
    "paid" in req.body ||
    (angle !== undefined &&
      (!Number.isInteger(angle) || angle < 0 || angle >= 360)) ||
    (shape !== undefined &&
      (source !== "mannequin" || !validProportions(shape))) ||
    !jpeg(person) ||
    !Array.isArray(items) ||
    !items.length ||
    items.length > 3 ||
    new Set(items.map((i) => i?.slot)).size !== items.length ||
    !items.every(
      (i) =>
        i &&
        [0, 1, 2].includes(i.slot) &&
        jpeg(i.photo) &&
        i.photo.length < 730000 &&
        typeof i.color === "string" &&
        /^#[\da-f]{6}$/i.test(i.color),
    )
  )
    return reply(400, "input");
  const now = Date.now();
  const client = String(req.headers["x-real-ip"] || req.socket.remoteAddress);
  for (const [ip, times] of recent)
    if (times[times.length - 1] <= now - 60000) recent.delete(ip);
  const hits = (recent.get(client) || []).filter((t) => t > now - 60000);
  if (active >= 4 || hits.length >= 3) return reply(429, "busy");
  recent.set(client, [...hits, now]);
  active++;
  try {
    const outfit = { person, items, source, aspect, angle, shape };
    const providers = [];
    if (status.configured && account && token)
      providers.push(cloudflare(outfit, account, token));
    if (key) providers.push(openRouter(outfit, key));
    // Gateway models share one balance. A failed credit check must never allow
    // generation, even if there's still time left in this request.
    providers.push(async (signal: AbortSignal): Promise<Outcome> => {
      const result = await route(
        () => gateway.getCredits(),
        async (id) => {
          const { image } = await generateImage({
            model: gateway.image(id),
            prompt: {
              text: description(outfit),
              images: [person, ...items.map((i) => i.photo)],
            },
            n: 1,
            maxRetries: 0,
            abortSignal: signal,
          });
          return image;
        },
        signal,
      );
      return signal.aborted && result.state !== "safety"
        ? { state: "service" }
        : result;
    });
    const response = await tryProviders(providers, AbortSignal.timeout(105000));
    if (!response.output)
      return reply(
        response.state === "busy"
          ? 429
          : response.state === "safety"
            ? 422
            : 503,
        response.state,
      );
    const image = response.output;
    if (
      !image ||
      !["image/png", "image/jpeg", "image/webp"].includes(image.mediaType)
    )
      return reply(502, "empty");
    res.setHeader("X-Francolli-AI", response.provider ?? "Vercel");
    res.setHeader("Content-Type", image.mediaType);
    res.end(Buffer.from(image.uint8Array));
  } catch {
    return reply(502, "failed");
  } finally {
    active--;
  }
}
