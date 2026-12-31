import type { CategoryKey, Product } from './types';

// The shop has three stored categories. Split them for browsing without
// changing the admin's inventory, existing category cards or order data.
export const departments = [
  {
    key: 'tops',
    uz: 'Ustki kiyimlar',
    ru: 'Верхняя одежда',
    photo: 'terracotta_puffer',
  },
  { key: 'trousers', uz: 'Shimlar', ru: 'Брюки', photo: 'indigo_jeans' },
  {
    key: 'headwear',
    uz: 'Bosh kiyimlar',
    ru: 'Головные уборы',
    photo: 'sand_cap',
  },
  {
    key: 'footwear',
    uz: 'Oyoq kiyimlar',
    ru: 'Обувь',
    photo: 'brown_suede_loafer',
  },
  {
    key: 'extras',
    uz: 'Aksessuarlar',
    ru: 'Аксессуары',
    photo: 'espresso_duffle_bag',
  },
] as const;

export type Department = (typeof departments)[number]['key'];
export type Filter = Department | CategoryKey;

export function department(p: Product): Department {
  const name = p.nameUz + ' ' + p.nameRu;
  if (p.category === 'footwear') return 'footwear';
  if (
    p.illustrationType === 'cap' ||
    /kepka|bosh kiyim|shapka|shlyapa|кепк|шапк|панам|бейсболк|шляп/i.test(name)
  )
    return 'headwear';
  if (p.category === 'accessories') return 'extras';
  if (
    p.illustrationType === 'jeans' ||
    p.illustrationType === 'jogger' ||
    (/shim|jinsi|брюк|джинс|джоггер/i.test(name) &&
      !/to.plam|комплект|набор/i.test(name))
  )
    return 'trousers';
  return 'tops';
}

export function matches(p: Product, filter: Filter) {
  if (filter === 'all') return true;
  if (filter === 'new') return p.isNewCollection;
  if (filter === 'clothing' || filter === 'accessories')
    return p.category === filter;
  return department(p) === filter;
}

export function departmentLabel(p: Product, lang: 'uz' | 'ru') {
  const key = department(p);
  return departments.find((d) => d.key === key)![lang];
}

export function fittingSlot(p: Product) {
  const kind = department(p);
  if (kind !== 'extras')
    return { tops: 0, trousers: 1, footwear: 2, headwear: 5 }[kind];
  const name = p.nameUz + ' ' + p.nameRu;
  if (p.illustrationType === 'bag' || /sumka|сумк|рюкзак/i.test(name)) return 3;
  if (p.illustrationType === 'belt' || /kamar|remen|рем(ень|ни)/i.test(name))
    return 4;
  return 6;
}

export function catalogFilter(hash: string): Filter {
  const name = hash.split('/')[1];
  if (name === 'new' || name === 'clothing' || name === 'accessories')
    return name;
  return departments.find((d) => d.key === name)?.key ?? 'all';
}
