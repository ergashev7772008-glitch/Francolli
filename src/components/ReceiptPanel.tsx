import {adminRequest} from '../adminRequest';
import {useEffect, useState} from 'react';
import type { Lang } from '../i18n/translations';
import {formatUZS} from '../utils/format';

export const storageKey = 'francolli-transfer';
export interface Ticket {
  orderNumber: string;
  key: string;
  last4: string;
  totalAmount: number;
  items: {key: string; quantity: number}[];
}

export function restoreTicket(): Ticket | null {
  try {
    const data = JSON.parse(sessionStorage.getItem(storageKey) || 'null');
    if (/^FRC-[A-F0-9]{12}$/.test(data?.orderNumber) && /^[a-f0-9]{40}$/.test(data?.key) &&
        Array.isArray(data.items)) return data;
  } catch { /* Private mode can disable storage. */ }
  return null;
}

export async function requestPayment(body: object) {
  const res = await adminRequest('/api/payments', {
    method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(body),
  }, 35000);
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(['infopul_offline', 'setup'].includes(data?.error) ? data.error : 'payment');
  }
  return res.json();
}
const states: Record<string, [string, string]> = {
  awaiting: ['Chek kutilmoqda', 'Ожидаем чек'],
  checking: ['InfoPul chekni oldi. HUMO kirimi kutilmoqda.', 'InfoPul получил чек. Ожидаем зачисление HUMO.'],
  review: ['Chek tasdiqlanmadi. Operator bilan bog‘laning.', 'Чек не подтверждён. Свяжитесь с оператором.'],
  paid: ['To‘lov tasdiqlandi. Buyurtma yetkazish navbatida.', 'Оплата подтверждена. Заказ в очереди на доставку.'],
  expired: ['Havola eskirdi. Operator bilan bog‘laning.', 'Ссылка истекла. Свяжитесь с оператором.'],
  offline: ['Holatni tekshirib bo‘lmadi. Yana urinamiz.', 'Не удалось проверить статус. Повторяем попытку.'],
};

export function ReceiptPanel({ticket, lang, phone, paid, close}: {
  ticket: Ticket; lang: Lang; phone: string; paid: () => void; close: (completed: boolean) => void;
}) {
  const [state, setState] = useState('awaiting');
  const ru = lang === 'ru';
  useEffect(() => {
    let stopped = false, busy = false, timer = 0;
    const refresh = async () => {
      if (stopped || busy || document.hidden) return;
      busy = true;
      clearTimeout(timer);
      try {
        const {state} = await requestPayment({action: 'track', orderNumber: ticket.orderNumber, key: ticket.key});
        if (stopped) return;
        setState(state);
        if (state === 'paid') {
          stopped = true;
          paid();
        } else if (state === 'expired') stopped = true;
      } catch { if (!stopped) setState('offline'); }
      finally {
        busy = false;
        if (!stopped) timer = window.setTimeout(refresh, 9000);
      }
    };
    void refresh();
    document.addEventListener('visibilitychange', refresh);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [ticket, paid]);
  return <section className="space-y-5">
    <p className="text-sm text-stone-600">HUMO · {ticket.orderNumber}</p>
    <h3 className="font-display text-3xl">{formatUZS(ticket.totalAmount, lang)}</h3>
    <p role="status" className={state === 'paid' ? 'font-semibold text-emerald-800' : 'font-medium text-orange-900'}>
      {states[state]?.[ru ? 1 : 0]}
    </p>
    {state !== 'paid' && <>
      {state === 'awaiting' && <p className="text-sm leading-6">
        {ru ? 'Уточните реквизиты у оператора. Последние цифры карты' : 'Karta ma’lumotlarini operatordan oling. Karta oxiri'} <b>•••• {ticket.last4}</b>.
        {ru ? ' Отправьте @infopul_bot фото чека с датой, временем, суммой и последними 4 цифрами карты получателя. Код заказа не нужен.'
          : ' @infopul_bot ga sana, vaqt, summa va qabul qiluvchi kartaning oxirgi 4 raqami ko‘rinadigan chek rasmini yuboring. Buyurtma kodi kerak emas.'}
      </p>}
      <p className="text-sm leading-6">{ru ? 'Если вы уже перевели деньги, не платите повторно.' : 'Pul o‘tkazgan bo‘lsangiz, qayta to‘lamang.'}</p>
      {state !== 'expired' && <a target="_blank" rel="noreferrer"
        href={'https://t.me/infopul_bot?start=' + ticket.orderNumber + '_' + ticket.key}
        className="block bg-stone-950 px-4 py-4 text-center text-sm font-semibold text-white">
        {state === 'checking' ? (ru ? 'Открыть Telegram' : 'Telegramga qaytish') :
          (ru ? 'Отправить чек в InfoPul' : 'Chekni InfoPul’ga yuborish')}
      </a>}
      <a className="block text-center text-sm underline" href={'tel:'+phone.replace(/[^+0-9]/g,'')}>{ru ? 'Оператор' : 'Operator'} · {phone}</a>
    </>}
    <button type="button" onClick={() => close(state === 'paid' || state === 'expired')} className="w-full border border-stone-300 px-4 py-3 text-sm">
      {state === 'paid' ? (ru ? 'Готово' : 'Tayyor') : (ru ? 'Вернуться к корзине' : 'Savatga qaytish')}
    </button>
  </section>;
}
