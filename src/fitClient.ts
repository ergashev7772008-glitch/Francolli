export async function jpeg(url: string, side: number, limit: number) {
  const image = new Image();
  image.crossOrigin = "anonymous";
  image.src = url;
  await image.decode();
  const canvas = document.createElement("canvas"),
    ratio = Math.min(1, side / Math.max(image.width, image.height));
  canvas.width = Math.round(image.width * ratio);
  canvas.height = Math.round(image.height * ratio);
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

export async function requestFit(
  person: string,
  urls: (string | undefined)[],
  colors: string[],
  source: "photo" | "mannequin",
  signal: AbortSignal,
) {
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
    signal,
    body: JSON.stringify({ action: "try-on", source, person, items }),
  });
  if (!r.ok || !r.headers.get("content-type")?.startsWith("image/")) {
    const problem = await r.json().catch(() => ({}));
    throw Error(
      (problem.state || "http-" + r.status) +
        (problem.diagnostic ? "/" + problem.diagnostic : ""),
    );
  }
  return r.blob();
}
