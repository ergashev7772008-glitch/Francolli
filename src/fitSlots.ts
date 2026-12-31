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
export type ReferenceImage = Reference & { photo: string; extra?: Reference[] };

export function validReferences(items: ReferenceImage[]) {
  if (!Array.isArray(items) || !items.length || items.length > 3) return false;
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
  return items.every(
    (item) =>
      check(item) &&
      (item.extra === undefined ||
        (Array.isArray(item.extra) &&
          item.extra.length <= 2 &&
          item.extra.every(check))),
  );
}

// Leave standalone shots intact while the provider's three reference inputs suffice.
export function referenceGroups(refs: (Reference & { url: string })[]) {
  const groups: (typeof refs)[] = [];
  for (const ref of refs) {
    if (groups.length < 3) groups.push([ref]);
    else {
      const smallest = groups.reduceRight((a, b) =>
        b.length < a.length ? b : a,
      );
      smallest.push(ref);
    }
  }
  return groups;
}
