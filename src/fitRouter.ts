import { allowance } from "./fitModels.js";

type Credits = { balance: string; totalUsed: string };
export function availability(credits: Credits) {
  const balance = Number(credits.balance),
    used = Number(credits.totalUsed);
  if (
    !credits.balance?.trim() ||
    !credits.totalUsed?.trim() ||
    !Number.isFinite(balance) ||
    !Number.isFinite(used) ||
    used < 0 ||
    balance > 5.000001
  )
    return "unverified";
  if (balance === 0 && used === 0) return "first";
  return balance > 0 ? "ready" : "credits";
}
export function classify(err: any) {
  const code = Number(err?.statusCode ?? err?.cause?.statusCode);
  const detail = [
    err?.type,
    err?.message,
    err?.responseBody,
    err?.cause?.message,
    err?.cause?.responseBody,
  ]
    .join(" ")
    .toLowerCase();
  if (
    /safety|moderation|prohibited|content.?filter|policy|blocked|refusal|nsfw|sensitive content/.test(
      detail,
    )
  )
    return "safety";
  if (
    /fetch failed|econnreset|etimedout/.test(detail) ||
    [502, 504].includes(code) ||
    err?.name === "TimeoutError" ||
    err?.name === "AbortError"
  )
    return "service";
  if (
    /free (tier|credit)|free-tier|purchased credits|credits required/.test(
      detail,
    )
  )
    return "allowance";
  if (code === 404 && /model/.test(detail)) return "next";
  if (
    code === 402 ||
    /insufficient[_ ](funds|credits|balance)|credits? exhausted|billing|payment required|budget exceeded/.test(
      detail,
    )
  )
    return "credits";
  if (
    [401, 403].includes(code) ||
    /authentication|invalid api key|credential/.test(detail)
  )
    return "setup";

  if (
    /team.?wide|account.?wide|global.?limit|monthly quota|daily quota|quota.?exceeded|quota exhausted|neurons limit|exceeded.*(limit|quota)/.test(
      detail,
    )
  )
    return "busy";
  if ([429, 503].includes(code)) return "next";
  if (
    code === 400 &&
    /unsupported|not supported|does not support/.test(detail) &&
    /image|model|edit/.test(detail)
  )
    return "next";
  if (code === 400) return "format";
  if (code === 424) return "provider";
  if (code === 500) return "service";
  if (code === 413) return "size";
  if (/no image/.test(detail)) return "empty";
  return "failed";
}
// Cooldowns are per warm Vercel function. The gateway enforces the team quota.
export function createRouter() {
  const blocked = new Map<string, number>();
  return async function route<T>(
    balance: () => Promise<Credits>,
    send: (id: string) => Promise<T>,
    signal: AbortSignal,
  ) {
    for (const [id] of allowance) {
      if (signal.aborted) return { state: "failed" } as const;
      if ((blocked.get(id) ?? 0) > Date.now()) continue;
      let state;
      try {
        state = availability(await balance());
      } catch {
        return { state: "unverified" } as const;
      }
      if (state !== "first" && state !== "ready") return { state };
      if (signal.aborted) return { state: "failed" } as const;
      try {
        return { state: "done", output: await send(id) } as const;
      } catch (err: any) {
        const kind = classify(err);
        if (kind !== "next") return { state: kind };
        const wait =
          err?.responseHeaders?.["retry-after"] ??
          err?.cause?.responseHeaders?.["retry-after"];
        const duration =
          Number(wait) * 1000 || Date.parse(wait) - Date.now() || 60000;
        blocked.set(id, Date.now() + Math.max(1000, duration));
      }
    }
    return { state: "busy" } as const;
  };
}
