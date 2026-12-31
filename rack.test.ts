import { referenceGroups, validReferences, slots } from "./src/fitSlots.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PRODUCTS } from "./src/data/catalog.js";
import { fittingSlot } from "./src/departments.js";
import { advance, suspension, focusScale } from "./src/rackMotion.js";
import { mannequinProfile } from "./src/mannequinPreview.js";
import { proportions, validProportions } from "./src/Proportions.js";
import { description, fitOutfit, type Outfit } from "./src/fitProviders.js";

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
test("Rack emphasis follows the viewport independently of selection", () => {
  const center = focusScale(0, 130, 0),
    side = focusScale(130, 130, 1);
  assert.ok(center > 1.35 * side);
  assert.equal(focusScale(-65, 130, 0), focusScale(65, 130, 0));
  assert.ok(focusScale(65, 130, 0) > side && focusScale(65, 130, 0) < center);
});

const catalog = slots.map((_, slot) => ({
  photo: "image-" + slot,
  slot,
  color: "#342115",
}));
test("Every non-empty outfit keeps each selected product in its own image", () => {
  for (let mask = 1; mask < 2 ** catalog.length; mask++) {
    const items = catalog.filter((_, i) => mask & (1 << i));
    assert.equal(validReferences(items), true);
    const groups = referenceGroups(items);
    assert.deepEqual(
      groups.flat().sort((a, b) => a.slot - b.slot),
      items,
    );
    assert.ok(groups.every((group) => group.length > 0 && group.length <= 3));
    if (items.length <= 3) assert.equal(groups.length, 1);
    if (mask < 64 && items.length > 3) assert.equal(groups.length, 2);
  }
});
test("Reject invalid, empty or duplicate product data", () => {
  assert.equal(validReferences([]), false);
  for (const row of [
    { ...catalog[0], slot: -1 },
    { ...catalog[0], slot: slots.length },
    { ...catalog[2], color: "not a color" },
    catalog[1],
  ]) {
    assert.equal(validReferences([catalog[1], row]), false);
  }
});
for (const source of ["mannequin", "photo"] as const) {
  test(
    source +
      " uses the dressed portrait for all accessories and returns the final image",
    async () => {
      const steps: Outfit[] = [];
      const result = await fitOutfit(
        {
          person: "original",
          source,
          items: catalog.slice(0, 6),
          shape:
            source === "mannequin" ? { stature: 112, breadth: 118 } : undefined,
        },
        (step) => {
          steps.push(step);
          return [
            async () => ({
              state: "done",
              output: {
                mediaType: "image/png",
                uint8Array: Buffer.from(
                  steps.length === 1 ? "dressed" : "finished",
                ),
              },
            }),
          ];
        },
        new AbortController().signal,
      );
      assert.equal(steps.length, 2);
      assert.deepEqual(
        steps[0].items.map((i) => i.slot),
        [0, 1, 4],
      );
      assert.deepEqual(
        steps[1].items.map((i) => i.slot),
        [2, 3, 5],
      );
      assert.equal(
        steps[1].person,
        "data:image/png;base64," + Buffer.from("dressed").toString("base64"),
      );
      assert.equal(steps[1].shape, undefined);
      for (const step of steps) {
        const prompt = description(step, 0);
        step.items.forEach(({ slot }, i) =>
          assert.ok(
            prompt.includes("Image " + (i + 1) + ": " + slots[slot].prompt),
          ),
        );
      }
      assert.match(description(steps[0]), /full waistband/);
      assert.match(description(steps[1]), /ONE bag only/);
      assert.match(description(steps[1]), /visible buckle unchanged/);
      assert.equal(
        Buffer.from(result.output!.uint8Array).toString(),
        "finished",
      );
    },
  );
}
test("An incomplete outfit is never returned as a successful try-on", async () => {
  for (const failAt of [1, 2]) {
    let calls = 0;
    const result = await fitOutfit(
      { person: "original", source: "photo", items: catalog.slice(0, 4) },
      () => [
        async () =>
          ++calls === failAt
            ? { state: "safety" }
            : {
                state: "done",
                output: {
                  mediaType: "image/jpeg",
                  uint8Array: Buffer.from("partial"),
                },
              },
      ],
      new AbortController().signal,
    );
    assert.deepEqual(result, { state: "safety" });
    assert.equal(calls, failAt);
  }
});

test("Increasing height raises the crown with both feet still in frame", () => {
  let previous = 1200;
  for (let cm = 80; cm <= 250; cm++) {
    const p = mannequinProfile(cm, 72);
    assert.ok(p.headY < previous && p.headY > 25);
    assert.ok(p.headY < p.chinY && p.chinY < p.ankleY && p.ankleY < 1154);
    previous = p.headY;
  }
});
test("Weight changes body width while retaining height and keeping the head proportionate", () => {
  for (const cm of [80, 159, 177, 195, 250]) {
    const slim = mannequinProfile(cm, 55);
    const broad = mannequinProfile(cm, 110);
    assert.equal(slim.headY, broad.headY);
    assert.equal(slim.ankleY, broad.ankleY);
    assert.ok(
      broad.waist > slim.waist &&
        broad.thigh > slim.thigh &&
        broad.shoulders > slim.shoulders,
    );
    assert.ok(broad.waist / slim.waist > broad.head / slim.head);
    for (const kg of [15, 350, undefined]) {
      const p = mannequinProfile(cm, kg);
      assert.ok(Object.values(p).every(Number.isFinite));
      assert.ok(p.waist > 0 && p.waist < 2);
    }
  }
  assert.deepEqual(mannequinProfile(177), mannequinProfile(177, 72));
});
