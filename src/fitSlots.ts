// Positions double as stable IDs in the try-on API. Append new slots at the end.
export const slots = [
  { uz: "Ustki kiyim", ru: "Верх", prompt: "upper garment" },
  { uz: "Shimlar", ru: "Брюки", prompt: "trousers" },
  { uz: "Poyabzal", ru: "Обувь", prompt: "footwear" },
  {
    uz: "Sumkalar",
    ru: "Сумки",
    prompt:
      "ONE bag only on the subject's right side (viewer left). Hold both handles together in the right hand, or wear a sling bag across the shoulder. The other hand is empty",
  },
  {
    uz: "Kamarlar",
    ru: "Ремни",
    prompt:
      "leather belt fastened around the waistband of the trousers, its buckle centered and clearly visible",
  },
  {
    uz: "Bosh kiyim",
    ru: "Головные уборы",
    prompt: "headwear fitted to the head",
  },
  {
    uz: "Aksessuarlar",
    ru: "Аксессуары",
    prompt: "accessory worn in its natural position",
  },
];

export type Reference = { slot: number; color: string };
export type ReferenceImage = Reference & { photo: string };

export function validReferences(items: ReferenceImage[]) {
  if (!Array.isArray(items) || !items.length || items.length > slots.length)
    return false;
  const seen = new Set<number>();
  function check(v: Reference) {
    if (
      !v ||
      !Number.isInteger(v.slot) ||
      !slots[v.slot] ||
      seen.has(v.slot) ||
      typeof v.color !== "string" ||
      !/^#[\da-f]{6}$/i.test(v.color)
    )
      return false;
    seen.add(v.slot);
    return true;
  }
  return items.every((item) => check(item) && !("extra" in item));
}

// The provider allows a portrait plus at most three product images per edit.
// Put the belt and trousers in the same pass so an outer layer can be
// worn open. Shoes can be edited later without covering the waistband.
export function referenceGroups(items: ReferenceImage[]) {
  if (items.length <= 3) return [items];
  const firstSlots = items.some((item) => item.slot === 4)
    ? [0, 1, 4]
    : [0, 1, 2];
  const first = items.filter((item) => firstSlots.includes(item.slot));
  const rest = items.filter((item) => !firstSlots.includes(item.slot));
  const groups = first.length ? [first] : [];
  for (let i = 0; i < rest.length; i += 3) groups.push(rest.slice(i, i + 3));
  return groups;
}
