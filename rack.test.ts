import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PRODUCTS } from "./src/data/catalog.js";
import { fittingSlot } from "./src/departments.js";
import { advance, suspension } from "./src/rackMotion.js";
import { proportions, validProportions } from "./src/Proportions.js";
import { description } from "./src/fitProviders.js";

test("A stationary hanger sleeps, a moving hook leads its hem", () => {
  const slow = suspension(false);
  const fast = suspension(false);
  assert.equal(advance(slow, 1 / 60, 0, 11, false), false);
  assert.equal(advance(slow, 1 / 60, 2, 11, false), true);
  advance(fast, 1 / 60, 7, 11, false);
  assert.ok(fast.angle > slow.angle && slow.angle > 0);
  assert.ok(fast.hem > 0 && fast.hem < fast.angle);
  const reverse = suspension(false);
  advance(reverse, 1 / 60, -7, 11, false);
  assert.equal(reverse.angle, -fast.angle);
});

test("Momentum and cloth settle consistently at 30, 60 and 120 Hz", () => {
  const atOneSecond = [30, 60, 120].map((hz) => {
    const part = suspension(false);
    for (let frame = 0; frame < hz; frame++) {
      const impulse = frame === 0 ? 8 : frame === hz / 2 ? -8 : 0;
      advance(part, 1 / hz, impulse, 11.5, true);
    }
    const angle = part.angle;
    for (let frame = 0; frame < hz * 3; frame++) {
      if (!advance(part, 1 / hz, 0, 11.5, true)) break;
    }
    assert.deepEqual(part, suspension(true));
    return angle;
  });
  assert.ok(Math.max(...atOneSecond) - Math.min(...atOneSecond) < 0.00001);
});

test("Each catalog photo on the rail has an offline-prepared WebP texture", () => {
  const files = JSON.parse(
    readFileSync("src/rackTextures.json", "utf8"),
  ) as string[];
  const products = PRODUCTS.filter((p) => fittingSlot(p) >= 0);
  const urls = new Set(
    products.flatMap((p) => [p.image, ...p.colors.map((c) => c.image)]),
  );
  for (const url of urls) {
    if (!url) continue;
    const name = url.match(/^\/assets\/studio\/prod_(\w+)\.jpg$/)?.[1];
    assert.ok(name && files.includes(name), url);
    const texture = readFileSync("public/assets/rack/" + name + ".webp");
    assert.equal(texture.toString("ascii", 8, 12), "WEBP");
    assert.ok(texture.length < 135000, name);
  }
});
test("Sizing hints cover the full measurement range and reject malformed input", () => {
  assert.deepEqual(proportions(177, 72), { stature: 100, breadth: 100 });
  for (const height of [80, 177, 250]) {
    for (const weight of [undefined, 15, 72, 350]) {
      assert.ok(validProportions(proportions(height, weight)));
    }
  }
  assert.ok(proportions(177, 93).breadth > proportions(177, 65).breadth);
  assert.ok(proportions(189).stature > proportions(165).stature);
  for (const invalid of [NaN, Infinity, 1, 242, 100.5]) {
    assert.equal(validProportions({ stature: invalid, breadth: 100 }), false);
    assert.equal(validProportions({ stature: 100, breadth: invalid }), false);
  }
});
test("Only the front-facing mannequin prompt uses the body shape hint", () => {
  const outfit = {
    person: "base",
    angle: 0,
    shape: proportions(193, 74),
    items: [
      { slot: 0, photo: "jacket", color: "#202123" },
      { slot: 1, photo: "pants", color: "#59493E" },
    ],
  };
  const prompt = description({ ...outfit, source: "mannequin" });
  assert.match(prompt, /Front view/);
  assert.match(prompt, /taller proportions/);
  assert.match(prompt, /109% stature/);
  assert.match(prompt, /trousers/);
  assert.doesNotMatch(prompt, /193 cm|74 kg/);
  const photo = description({ ...outfit, source: "photo" });
  assert.doesNotMatch(photo, /taller proportions|stature/);
  assert.match(photo, /Preserve the face/);
});
