// Amounts must be explicitly identified. A balance is never proof of income.
export interface Evidence {
  amount: number;
  last4: string;
  minute: number;
  rrn?: string;
  reference?: string;
}

// Both the local receipt and HUMO notification use Uzbekistan time (UTC+5).
function paymentMinute(body: string) {
  const normalized = body.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, '$3.$2.$1');
  const dates = [...normalized.matchAll(/\b(\d{1,2})[./-](\d{1,2})[./-](\d{4}|\d{2})\b/g)];
  const times = [...body.matchAll(/\b(\d{1,2}):(\d{2})(?::(\d{2}))?\b/g)];
  if (dates.length !== 1 || times.length !== 1) return;
  const [, day, month, year] = dates[0].map(Number);
  const [, hour, minute, seconds = 0] = times[0].map(Number);
  const local = new Date(Date.UTC(year < 100 ? 2000 + year : year, month - 1, day, hour, minute));
  if (local.getUTCDate() !== day || local.getUTCMonth() !== month - 1 ||
      hour > 23 || minute > 59 || seconds > 59) return;
  return local.getTime() / 60000 - 300;
}

export function parseEvidence(text: string, source: 'credit' | 'receipt'): Evidence | null {
  const body = text.normalize('NFKC').toUpperCase().replace(/\r/g, '').replace(/[’‘`ʻʼ]/g, "'");
  if (!body || body.length > 5000 ||
      /OTP|PAROL|SMS KODI|ПАРОЛ|КОД ПОДТВЕРЖД|РАСХОД|СПИСАН|ОТМЕН|ВОЗВРАТ|ОТКЛОН|НЕ УСПЕШ|ЧИҚИМ|CHIQIM|BEKOR|QAYTAR|FAILED|DEBIT|REFUND|PENDING|REVERS|[-−➖]\s*\d[\d ,.]*\s*(UZS|СУМ|SO'?M|СЎМ)/.test(body)) return null;
  // HUMOCARD top-ups have two monetary lines. Only the signed line after
  // the heading is the transfer; the wallet line is the remaining balance.
  const lines = body.trim().split('\n').map(line => line.trim()).filter(Boolean);
  const topUp = source === 'credit' && /^(?:🎉\uFE0F?\s*)?TO'LDIRISH$/u.test(lines[0]);
  const amounts: number[] = [], cards: string[] = [], rrns: string[] = [];
  const refs = body.match(/\bFRC-[A-F0-9]{12}\b/g) || [];
  const credit = /^(?:KIRIM|TUSHUM|KARTA TO'LDIRILDI|ЗАЧИСЛЕНИЕ|ПОПОЛНЕНИЕ|ПОСТУПЛЕНИЕ|КИРИМ|CREDIT)\s*[:=]?\s*/;
  const amount = /^(?:SUMMA|MIQDOR|TO'LOV SUMMASI|SUMMASI|AMOUNT|СУММА(?: ПЕРЕВОДА)?|ИТОГО)\s*[:=]?\s*/;
  let heading = false;
  if (topUp) {
    lines.shift();
    if (!/^(?:➕\uFE0F?|\+)\s*\d/u.test(lines[0] || '')) return null;
  }
  for (const raw of lines) {
    if (topUp && /^(?:💰|📍)/u.test(raw)) continue;
    let line = raw.replace(/^[💳💰✅🟢📥📩💵🗓📅🕐-🕧⏰🕰\uFE0F\s]+/u,'').replace(/^➕\uFE0F?\s*/u, '+');
    // Tesseract sometimes reads lowercase q as g. Only normalize the
    // recipient label. Never guess digits or alter a bank notification.
    if (source === 'receipt')
      line = line.replace(/^QABUL [QG]ILUVCHI(?: KARTASI)?(?=[:= \t]|$)/, 'QABUL QILUVCHI');
    if (!line) continue;
    const income = source === 'credit' && credit.test(line);
    if (income && !line.replace(credit, '')) {
      if (heading || amounts.length) return null;
      heading = true;
      continue;
    }
    const value = line.replace(income ? credit : amount, '');
    const signed = source === 'credit' && value.startsWith('+');
    if (income || signed || (heading && /^\d/.test(line) && !amounts.length && /(?:UZS|SO'?M|СУМ|СЎМ)\.?$/.test(line)) || (amount.test(line) && (heading || source === 'receipt'))) {
      // Convert 75.000,00 to 75000,00 without rounding fractional so‘m.
      const normalized = value.replace(/^(\+?\s*\d{1,3}(?:\.\d{3})+)(?=,00\s*(?:UZS|SO'?M|СУМ|СЎМ))/, n => n.replace(/\./g, ''));
      const match = /^\+?\s*(\d{1,3}(?:[ ,]\d{3})+|\d{1,9})(?:[.,]00)?\s*(?:UZS|SO'?M|СУМ|СЎМ)\.?$/.exec(normalized);
      if (!match) return null;
      amounts.push(Number(match[1].replace(/[ ,]/g,'')));
      continue;
    }
    const card = /^(?:KARTA|HUMO(?:CARD)?|КАРТА|КАРТА ПОЛУЧАТЕЛЯ|ПОЛУЧАТЕЛЬ|QABUL QILUVCHI|RECEIVER|RECIPIENT)\s*[:=]?\s*(?:HUMO\s*)?(?:\d{4}\s*[*X• ]{1,20}|[*X• ]{0,20})(\d{4})$/.exec(line)
      || /^[*X•]{1,12}\s*(\d{4})$/.exec(line)
      || /^💳\uFE0F?\s*(\d{4})$/u.exec(raw.trim());
    if (card) cards.push(card[1]);
    const rrn = /^RRN\s*[:#№=]?\s*(\d{12})$/.exec(line);
    if (rrn) rrns.push(rrn[1]);
    // Never interpret a signed number embedded in a comment as an incoming transfer.
    if (source === 'credit' && !amounts.length && !card &&
        !/^(?:(?:SANA|VAQT|ДАТА|ВРЕМЯ|DATE|TIME)\s*:?\s*)?[\d.:/ ,\-]+$/.test(line)) return null;
  }
  const minute = paymentMinute(body);
  if (amounts.length !== 1 || amounts[0] <= 0 || cards.length !== 1 || rrns.length > 1 ||
      refs.length > 1 || minute === undefined) return null;
  return {amount: amounts[0], last4: cards[0], minute,
    ...(rrns.length ? {rrn: rrns[0]} : {}), ...(refs.length ? {reference: refs[0]} : {})};
}
