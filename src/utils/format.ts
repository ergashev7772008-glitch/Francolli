import type { Lang } from '../i18n/translations';

export const FREE_DELIVERY_THRESHOLD = 500000;
export const STANDARD_DELIVERY_FEE = 25000;

export function formatUZS(amount: number, lang: Lang = 'uz'): string {
  const suffix = lang === 'ru' ? 'сум' : 'so‘m';
  return `${Math.round(amount)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} ${suffix}`;
}

export function formatOrderDate(
  value?: { toDate?: () => Date } | null,
  lang: Lang = 'uz'
): string {
  if (!value || typeof value.toDate !== 'function') {
    return lang === 'ru' ? 'Только что' : 'Hozirgina';
  }
  const date = value.toDate();
  return new Intl.DateTimeFormat(lang === 'ru' ? 'ru-RU' : 'uz-UZ', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export const ORDER_STATUS_BADGES = {
  pending: 'text-amber-900 bg-amber-50 border-amber-200',
  confirmed: 'text-sky-900 bg-sky-50 border-sky-200',
  shipping: 'text-orange-900 bg-orange-50 border-orange-200',
  delivered: 'text-emerald-900 bg-emerald-50 border-emerald-200',
  cancelled: 'text-stone-600 bg-stone-100 border-stone-200',
} as const;
