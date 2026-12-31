// Positions double as stable IDs in the try-on API. Append new slots at the end.
export const slots = [
  { uz: "Ustki kiyim", ru: "Верх", prompt: "upper garment" },
  { uz: "Shimlar", ru: "Брюки", prompt: "trousers" },
  { uz: "Poyabzal", ru: "Обувь", prompt: "footwear" },
  {
    uz: "Sumkalar",
    ru: "Сумки",
    prompt:
      "bag, carry by the handle in one hand or wear the strap across the shoulder",
  },
  {
    uz: "Kamarlar",
    ru: "Ремни",
    prompt:
      "belt worn through trouser loops with the buckle centered, omit the gift box",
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
// Keep clothing together, then add the accessories to the dressed portrait.
export function referenceGroups(items: ReferenceImage[]) {
  if (items.length <= 3) return [items];
  const clothing = items.filter((item) => item.slot < 3);
  const accessories = items.filter((item) => item.slot >= 3);
  const groups = clothing.length ? [clothing] : [];
  for (let i = 0; i < accessories.length; i += 3)
    groups.push(accessories.slice(i, i + 3));
  return groups;
}
