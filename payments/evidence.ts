// Parse only explicit fields. Never treat a balance, a sender's card, a
// customer caption or the sign of an arbitrary number as an incoming payment.
export interface Evidence {
  amount: number;
  last4: string;
  rrn: string;
  reference?: string;
}

export function parseEvidence(text: string, source: 'credit' | 'receipt'): Evidence | null {
  const body = text.normalize('NFKC').toUpperCase().replace(/\r/g, '').replace(/[’‘`]/g, "'");
  if (!body || body.length > 5000 ||
      /OTP|PAROL|SMS KODI|ПАРОЛ|КОД ПОДТВЕРЖД|РАСХОД|СПИСАН|ОТМЕН|ВОЗВРАТ|ОТКЛОН|НЕ УСПЕШ|ЧИҚИМ|CHIQIM|BEKOR|QAYTAR|FAILED|DEBIT|REFUND|PENDING|REVERS|[-−]\s*\d[\d ,.]*\s*(UZS|СУМ|SO'M)/.test(body)) return null;
  const amounts: number[] = [], cards: string[] = [], rrns: string[] = [];
  const refs = body.match(/\bFRC-[A-F0-9]{12}\b/g) || [];
  for (const raw of body.trim().split('\n')) {
    const line = raw.trim().replace(/^[💳💰✅🟢📥📩➕\uFE0F\s]+/u,'');
    const credit = /^(?:KIRIM|TUSHUM|KARTA TO'LDIRILDI|ЗАЧИСЛЕНИЕ|ПОПОЛНЕНИЕ|ПОСТУПЛЕНИЕ|КИРИМ|CREDIT)\s*[:=]?\s*\+?\s*/;
    const amount = /^(?:SUMMA|MIQDOR|TO'LOV SUMMASI|SUMMASI|AMOUNT|СУММА(?: ПЕРЕВОДА)?|ИТОГО)\s*[:=]?\s*/;
    const label = source === 'credit' ? credit : amount;
    // Text in a transfer comment cannot introduce the credit amount.
    if (source === 'credit' && !amounts.length && !label.test(line)) return null;
    if (label.test(line)) {
      const value = /^(\d{1,3}(?: \d{3})+|\d{1,9})(?:[.,]00)?\s*(?:UZS|SO'?M|СУМ|СЎМ)\.?$/.exec(line.replace(label, ''));
      if (!value) return null;
      amounts.push(Number(value[1].replace(/ /g,'')));
    }
    const card = /^(?:KARTA|HUMO|КАРТА|КАРТА ПОЛУЧАТЕЛЯ|ПОЛУЧАТЕЛЬ|QABUL QILUVCHI|RECEIVER|RECIPIENT)\s*[:=]?\s*(?:HUMO\s*)?(?:\d{4}\s*)?[*X• ]{1,20}(\d{4})$/.exec(line);
    if (card) cards.push(card[1]);
    const rrn = /^RRN\s*[:#№=]?\s*(\d{12})$/.exec(line);
    if (rrn) rrns.push(rrn[1]);
  }
  if (amounts.length !== 1 || amounts[0] <= 0 || cards.length !== 1 || rrns.length !== 1 ||
      refs.length > 1 || (source === 'credit' && refs.length !== 1)) return null;
  return { amount: amounts[0], last4: cards[0], rrn: rrns[0], ...(refs.length ? {reference: refs[0]} : {}) };
}
