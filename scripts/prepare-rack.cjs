// Optional offline asset preparation. Run with Node and sharp installed.
// Only the small, transparent display textures ship to the rail. AI and
// product details always receive the unmodified original catalog photos.
const fs = require("node:fs");
const path = require("node:path");
const sharp = require("sharp");
const assets = path.join(__dirname, "..", "public", "assets");
const dest = path.join(assets, "rack");

async function prepare(name) {
  const {
    data: rgba,
    info: { width: w, height: h },
  } = await sharp(path.join(assets, "studio", name))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  let left = w,
    right = 0,
    top = h,
    bottom = 0;
  const white = (i) => Math.min(rgba[4 * i], rgba[4 * i + 1], rgba[4 * i + 2]);
  for (let i = 0; i < w * h; i++) {
    if (white(i) > 205) continue;
    left = Math.min(left, i % w);
    right = Math.max(right, i % w);
    top = Math.min(top, Math.floor(i / w));
    bottom = Math.max(bottom, Math.floor(i / w));
  }
  if (name.includes("cream_vest_set"))
    bottom = top + Math.floor(0.71 * (bottom - top));
  // Flood only from the outside. Keep shirts, light collars and white soles.
  const seen = new Uint8Array(w * h);
  const queue = new Uint32Array(w * h);
  let start = 0,
    end = 0;
  function visit(i) {
    if (i < 0 || i >= w * h || seen[i]) return;
    seen[i] = 1;
    const brightness = white(i);
    if (brightness < 209) return;
    rgba[i * 4 + 3] = Math.max(0, Math.min(255, (246 - brightness) * 7));
    if (brightness >= 225) queue[end++] = i;
  }
  visit(0);
  while (start < end) {
    const i = queue[start++];
    visit(i - 1);
    visit(i + 1);
    visit(i - w);
    visit(i + w);
  }
  // The gaps between sleeves and body may be disconnected from the edges.
  for (let y = top; y <= bottom; y++) {
    for (let x = left; x <= right; x++) {
      const i = x + w * y;
      if (white(i) >= 254 && Math.abs((x - left) / (right - left) - 0.5) > 0.21)
        rgba[i * 4 + 3] = 0;
    }
  }
  await sharp(rgba, { raw: { width: w, height: h, channels: 4 } })
    .extract({ left, top, width: right - left + 1, height: bottom - top + 1 })
    .resize({
      width: 448,
      height: 512,
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({ quality: 89, alphaQuality: 95, effort: 5 })
    .toFile(path.join(dest, name.slice(5, -4) + ".webp"));
}
(async () => {
  fs.mkdirSync(dest, { recursive: true });
  for (const name of fs.readdirSync(path.join(assets, "studio"))) {
    if (!name.startsWith("prod_") || /belt|duffle|cap|sling|giftbox/.test(name))
      continue;
    await prepare(name);
  }
  const files = fs
    .readdirSync(dest)
    .filter((name) => name.endsWith(".webp"))
    .sort();
  fs.writeFileSync(
    path.join(__dirname, "..", "src", "rackTextures.json"),
    JSON.stringify(
      files.map((n) => n.slice(0, -5)),
      null,
      2,
    ) + "\n",
  );
})();
