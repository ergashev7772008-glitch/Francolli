import {ReceiptPanel, infoPulLink, requestPayment, restoreTicket, storageKey, type Ticket} from './ReceiptPanel';
import { useCallback, useEffect, useState } from 'react';
import { collection, doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import {
  CheckCircle2,
  CreditCard,
  MapPin,
  Minus,
  Phone,
  Plus,
  ShoppingBag,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { db } from '../firebase';
import { TRANSLATIONS, type Lang } from '../i18n/translations';
import type { CartItem, PaymentMethod } from '../types';
import { formatUZS } from '../utils/format';
import { AtelierGarmentGraphic } from './AtelierGarmentGraphic';
import { DeliveryMapPicker } from './DeliveryMapPicker';

interface CartCheckoutDrawerProps {
  isOpen: boolean;
  lang: Lang;
  phone: string;
  onPaid: (items: Ticket['items']) => void;
  storeLat: number;
  storeLon: number;
  freeDeliveryThreshold: number;
  standardDeliveryFee: number;
  onClose: () => void;
  items: CartItem[];
  onUpdateQty: (key: string, delta: number) => void;
  onRemoveItem: (key: string) => void;
  onClearCart: () => void;
}

const CITIES = {
  uz: [
    'Toshkent sh., Olmazor',
    'Toshkent sh., Shayxontohur',
    'Toshkent sh., Yunusobod',
    'Toshkent sh., Chilonzor',
    'Toshkent sh., Mirzo Ulug‘bek',
    'Samarqand viloyati',
    'Buxoro viloyati',
    'Farg‘ona / Andijon / Namangan',
    'Boshqa viloyatlar',
  ],
  ru: [
    'г. Ташкент, Алмазарский р-н',
    'г. Ташкент, Шайхантахурский р-н',
    'г. Ташкент, Юнусабадский р-н',
    'г. Ташкент, Чиланзарский р-н',
    'г. Ташкент, Мирзо-Улугбекский р-н',
    'Самаркандская область',
    'Бухарская область',
    'Фергана / Андижан / Наманган',
    'Другие регионы',
  ],
} as const;

export function CartCheckoutDrawer({
  isOpen,
  lang,
  storeLat, phone, onPaid,
  storeLon,
  freeDeliveryThreshold,
  standardDeliveryFee,
  onClose,
  items,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
}: CartCheckoutDrawerProps) {
  const t = TRANSLATIONS[lang];
  const cityList = CITIES[lang];

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('+998 ');
  const [city, setCity] = useState<string>(cityList[0]);
  const [address, setAddress] = useState('');
  const [deliveryLat, setDeliveryLat] = useState<number | undefined>(undefined);
  const [deliveryLng, setDeliveryLng] = useState<number | undefined>(undefined);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [ticket, setTicket] = useState(restoreTicket);
  const [showTicket, setShowTicket] = useState(true);
  const [receiptAvailable, setReceiptAvailable] = useState<boolean | null>(null);
  const [paymentCheck, setPaymentCheck] = useState(0);
  const cardDisabled = !ticket && !receiptAvailable;
  const [settledTicket, setSettledTicket] = useState('');
  const finish = useCallback(() => {
    if (!ticket || settledTicket === ticket.orderNumber) return;
    setSettledTicket(ticket.orderNumber);
    try {sessionStorage.removeItem(storageKey);} catch { /* private mode */ }
    onPaid(ticket.items);
  }, [ticket, onPaid, settledTicket]);
  useEffect(() => {
    if (!isOpen || ticket) return;
    let active = true;
    setReceiptAvailable(null);
    requestPayment({action:'available'}).then(data => {
      if (active) setReceiptAvailable(data.available === true);
    }).catch(() => { if (active) setReceiptAvailable(false); });
    return () => {active = false;};
  }, [isOpen, ticket, paymentCheck]);
  const [note, setNote] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<{
    orderNumber: string;
    totalAmount: number;
    itemCount: number;
  } | null>(null);

  useEffect(() => {
    setCity((prev) => (cityList.includes(prev as never) ? prev : cityList[0]));
  }, [lang, cityList]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const subtotal = items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
  const itemCount = items.reduce((sum, i) => sum + i.quantity, 0);
  const deliveryFee =
    subtotal === 0 || subtotal >= freeDeliveryThreshold
      ? 0
      : standardDeliveryFee;
  const totalAmount = subtotal + deliveryFee;
  const remainingForFree = Math.max(0, freeDeliveryThreshold - subtotal);

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (submitting) return;
    if (paymentMethod === 'card' && ticket) {
      setShowTicket(true);
      return;
    }

    if (items.length === 0) {
      setFormError(t.cart.errors.empty);
      return;
    }

    const cleanName = customerName.trim().slice(0, 80);
    const cleanPhone = customerPhone.trim().slice(0, 24);
    const cleanCity = city.trim().slice(0, 60);
    const cleanAddress = address.trim().slice(0, 180);
    const cleanNote = note.trim().slice(0, 240);

    if (cleanName.length < 2) {
      setFormError(t.cart.errors.name);
      return;
    }
    if (cleanPhone.replace(/\D/g, '').length < 9) {
      setFormError(t.cart.errors.phone);
      return;
    }
    if (cleanAddress.length < 4) {
      setFormError(t.cart.errors.address);
      return;
    }

    setSubmitting(true);

    try {
      if (paymentMethod === 'card') {
        if (cardDisabled) return;
        const data = await requestPayment({
          action:'create', customerName: cleanName, customerPhone: cleanPhone, city: cleanCity,
          address: cleanAddress, note: cleanNote, deliveryLat, deliveryLng, totalAmount,
          items: items.map(({productId, size, colorName, quantity}) => ({productId, size, colorName, quantity})),
        });
        const url = infoPulLink(data);
        const next: Ticket = {orderNumber:data.orderNumber, key:data.key, last4:data.last4, totalAmount:data.totalAmount, items: items.map(({key,quantity}) => ({key,quantity}))};
        try { sessionStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* private mode */ }
        setShowTicket(true);
        setTicket(next);
        // Same-tab navigation survives popup blockers. The saved ticket and
        // manual link keep checkout resumable after returning from Telegram.
        try { window.location.assign(url); } catch { /* the manual link is visible */ }
        return;
      }
      const orderNumber = `FRC-${Date.now().toString().slice(-6)}`;
      const orderRef = doc(collection(db, 'orders'));
      const batch = writeBatch(db);
      const orderPayload: Record<string, unknown> = {
        orderNumber,
        customerName: cleanName,
        customerPhone: cleanPhone,
        city: cleanCity,
        address: cleanAddress,
        paymentMethod,
        subtotal,
        deliveryFee,
        totalAmount,
        itemCount,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (deliveryLat !== undefined && deliveryLng !== undefined) {
        orderPayload.deliveryLat = Number(deliveryLat.toFixed(6));
        orderPayload.deliveryLng = Number(deliveryLng.toFixed(6));
      }
      if (cleanNote.length > 0) {
        orderPayload.note = cleanNote;
      }

      batch.set(orderRef, orderPayload);

      items.forEach((item, index) => {
        const itemRef = doc(
          db,
          'orders',
          orderRef.id,
          'items',
          `item_${index + 1}`
        );
        batch.set(itemRef, {
          orderId: orderRef.id,
          productId: item.productId,
          productName: item.productName.slice(0, 100),
          size: item.size.slice(0, 12),
          colorName: item.colorName.slice(0, 40),
          unitPrice: item.unitPrice,
          quantity: item.quantity,
        });
      });

      const server = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderNumber,
          totalAmount,
          customerName: cleanName,
          customerPhone: cleanPhone,
          city: cleanCity,
          address: cleanAddress,
          deliveryLat,
          deliveryLng,
          paymentMethod,
          note: cleanNote,
          items: items.map((item) => ({
            productId: item.productId,
            productName: item.productName,
            size: item.size,
            colorName: item.colorName,
            colorHex: item.colorHex,
            unitPrice: item.unitPrice,
            quantity: item.quantity,
          })),
        }),
      });
      if (!server.ok || (await server.json()).ok !== true) {
        setFormError(lang === 'ru'
          ? 'Заказ не принят. Проверьте данные, цены и наличие товаров.'
          : 'Buyurtma qabul qilinmadi. Ma’lumotlar, narxlar va mahsulot mavjudligini tekshiring.');
        return;
      }
      // The server has already accepted the order. A failed backup must not cause a second order.
      void batch.commit().catch(() => console.warn('Order backup unavailable'));
      setConfirmedOrder({ orderNumber, totalAmount, itemCount });
      setNote('');
      setDeliveryLat(undefined);
      setDeliveryLng(undefined);
      onClearCart();
    } catch (error) {
      if (paymentMethod === 'card' && error instanceof Error && ['infopul_offline','setup'].includes(error.message)) {
        setReceiptAvailable(false);
        setFormError(lang === 'ru'
          ? 'Проверка оплаты недоступна. Не переводите деньги. Нажмите «Проверить ещё раз».'
          : 'To‘lovni tekshirish imkoni yo‘q. Pul o‘tkazmang. «Qayta tekshirish»ni bosing.');
        return;
      }
      setFormError(lang === 'ru'
        ? 'Нет ответа от магазина. Уточните статус заказа у оператора.'
        : 'Do‘kondan javob kelmadi. Buyurtma holatini operator bilan tekshiring.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-title"
    >
      <div
        className="flex h-full w-full max-w-lg flex-col bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-stone-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="h-5 w-5 text-stone-900" />
            <h2
              id="drawer-title"
              className="font-display text-lg font-semibold text-stone-950"
            >
              {t.cart.title}
            </h2>
            {itemCount > 0 && (
              <span className="font-mono text-xs text-stone-500 tabular-nums">
                ({itemCount} {t.cart.piece})
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.cart.close}
            className="flex h-10 w-10 items-center justify-center text-stone-600 transition-colors hover:bg-stone-100 hover:text-stone-950"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {ticket && !showTicket && <button type="button" className="mb-4 w-full border border-orange-700 p-3 text-sm text-orange-900" onClick={() => setShowTicket(true)}>
            {lang === 'ru' ? 'Проверить оплату' : 'To‘lovni tekshirish'} · {ticket.orderNumber}
          </button>}
          {ticket && showTicket ? <ReceiptPanel ticket={ticket} lang={lang} phone={phone} paid={finish} close={(completed) => {
            if (!completed) {setShowTicket(false); setPaymentMethod('card'); return;}
            try { sessionStorage.removeItem(storageKey); } catch { /* private mode */ }
            setTicket(null);
            setPaymentMethod('cash');
          }} /> : confirmedOrder ? (
            <div className="border border-emerald-200 bg-emerald-50/60 p-6">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-700" />
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-emerald-800">
                    {t.cart.confirmedBadge}
                  </p>
                  <h3 className="mt-1 font-display text-2xl font-semibold text-stone-950">
                    #{confirmedOrder.orderNumber}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-stone-700">
                    {t.cart.confirmedText}
                  </p>
                </div>
              </div>

              <div className="mt-5 space-y-2 border-t border-emerald-200 pt-4 text-sm">
                <div className="flex justify-between">
                  <span className="text-stone-600">{t.cart.itemsCountLabel}</span>
                  <span className="font-mono font-medium tabular-nums">
                    {confirmedOrder.itemCount} {t.cart.piece}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-600">{t.cart.totalLabel}</span>
                  <span className="font-mono font-semibold tabular-nums text-stone-950">
                    {formatUZS(confirmedOrder.totalAmount, lang)}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setConfirmedOrder(null);
                  onClose();
                }}
                className="mt-6 w-full bg-stone-950 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#D9480F]"
              >
                {t.cart.continueShopping}
              </button>
            </div>
          ) : items.length === 0 ? (
            <div className="flex h-64 flex-col items-center justify-center border border-dashed border-stone-200 px-6 text-center">
              <ShoppingBag className="h-9 w-9 text-stone-300" />
              <p className="mt-3 font-display text-base font-medium text-stone-900">
                {t.cart.emptyTitle}
              </p>
              <p className="mt-1 text-sm text-stone-500">{t.cart.emptySub}</p>
              <button
                type="button"
                onClick={onClose}
                className="mt-5 bg-stone-950 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#D9480F]"
              >
                {t.cart.backToCatalog}
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="border border-stone-200 bg-[#FAF9F7] px-4 py-3 text-xs text-stone-700">
                <div className="flex items-center gap-2">
                  <Truck className="h-4 w-4 shrink-0 text-[#D9480F]" />
                  {remainingForFree === 0 ? (
                    <span className="font-medium text-emerald-800">
                      {t.cart.freeShippingDone}
                    </span>
                  ) : (
                    <span>
                      {t.cart.freeShippingPrefix}{' '}
                      <strong className="font-mono tabular-nums text-stone-950">
                        {formatUZS(remainingForFree, lang)}
                      </strong>{' '}
                      {t.cart.freeShippingSuffix}
                    </span>
                  )}
                </div>
              </div>

              <div className="divide-y divide-stone-200 border-y border-stone-200">
                {items.map((item) => {
                  const showPhoto = Boolean(
                    item.image && item.isPrimaryPhotoColor !== false
                  );
                  return (
                    <div key={item.key} className="flex gap-4 py-4">
                      <div className="h-20 w-24 shrink-0 overflow-hidden bg-[#F3F1ED]">
                        {showPhoto && item.image ? (
                          <img
                            src={item.image}
                            alt={item.productName}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <AtelierGarmentGraphic
                            type={item.illustrationType || 'shirt'}
                            colorHex={item.colorHex}
                            label={item.productName}
                          />
                        )}
                      </div>

                      <div className="flex flex-1 flex-col justify-between">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="text-sm font-semibold text-stone-950">
                              {item.productName}
                            </h3>
                            <p className="mt-0.5 text-xs text-stone-500">
                              {t.cart.sizeLabel}{' '}
                              <span className="font-mono text-stone-800">
                                {item.size}
                              </span>{' '}
                              · {item.colorName}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => onRemoveItem(item.key)}
                            aria-label={item.productName}
                            className="p-1 text-stone-400 transition-colors hover:text-[#D9480F]"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>

                        <div className="mt-3 flex items-center justify-between">
                          <div className="flex items-center border border-stone-200">
                            <button
                              type="button"
                              onClick={() => onUpdateQty(item.key, -1)}
                              className="flex h-7 w-7 items-center justify-center text-stone-700 hover:bg-stone-100"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="w-7 text-center font-mono text-xs font-medium tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => onUpdateQty(item.key, 1)}
                              className="flex h-7 w-7 items-center justify-center text-stone-700 hover:bg-stone-100"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <span className="font-mono text-sm font-semibold tabular-nums text-stone-950">
                            {formatUZS(item.unitPrice * item.quantity, lang)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <form
                id="francolli-checkout-form"
                onSubmit={handleSubmitOrder}
                className="space-y-4"
              >
                <h3 className="font-display text-base font-semibold text-stone-950">
                  {t.cart.deliveryHeading}
                </h3>

                <div>
                  <label className="block text-xs font-medium text-stone-700">
                    {t.cart.fullName}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder={t.cart.fullNamePh}
                    className="mt-1.5 h-10 w-full border border-stone-300 px-3 text-sm text-stone-950 outline-none transition-colors focus:border-stone-950"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="flex items-center gap-1.5 text-xs font-medium text-stone-700">
                      <Phone className="h-3.5 w-3.5" />
                      <span>{t.cart.phone}</span>
                    </label>
                    <input
                      type="tel"
                      required
                      maxLength={24}
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="+998 90 123 45 67"
                      className="mt-1.5 h-10 w-full border border-stone-300 px-3 font-mono text-sm text-stone-950 outline-none transition-colors focus:border-stone-950"
                    />
                  </div>
                  <div>
                    <label className="flex items-center gap-1.5 text-xs font-medium text-stone-700">
                      <MapPin className="h-3.5 w-3.5" />
                      <span>{t.cart.city}</span>
                    </label>
                    <select
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="mt-1.5 h-10 w-full border border-stone-300 bg-white px-3 text-sm text-stone-950 outline-none transition-colors focus:border-stone-950"
                    >
                      {cityList.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <DeliveryMapPicker
                  lang={lang}
                  storeLat={storeLat}
                  storeLon={storeLon}
                  selectedLat={deliveryLat}
                  selectedLng={deliveryLng}
                  onSelectLocation={({ lat, lng, resolvedAddress }) => {
                    setDeliveryLat(lat);
                    setDeliveryLng(lng);
                    if (resolvedAddress && resolvedAddress.trim().length > 0) {
                      setAddress(resolvedAddress.slice(0, 180));
                    } else if (address.trim().length === 0) {
                      setAddress(`${lat.toFixed(5)}, ${lng.toFixed(5)}`);
                    }
                  }}
                  onClearLocation={() => {
                    setDeliveryLat(undefined);
                    setDeliveryLng(undefined);
                  }}
                />

                <div>
                  <label className="block text-xs font-medium text-stone-700">
                    {t.cart.address}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={180}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder={
                      lang === 'ru'
                        ? 'ул. Нурафшон, дом 12, кв. 4'
                        : 'Nurafshon ko‘chasi, 12-uy, 4-xonadon'
                    }
                    className="mt-1.5 h-10 w-full border border-stone-300 px-3 text-sm text-stone-950 outline-none transition-colors focus:border-stone-950"
                  />
                </div>

                <div>
                  <label className="flex items-center gap-1.5 text-xs font-medium text-stone-700">
                    <CreditCard className="h-3.5 w-3.5" />
                    <span>{t.cart.paymentMethod}</span>
                  </label>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {(['cash', 'card'] as const).map((method) => (
                      <button
                        key={method}
                        type="button"
                        aria-pressed={paymentMethod === method}
                        disabled={submitting || (method === 'card' && cardDisabled)}
                        onClick={() => {
                          setFormError(null);
                          setPaymentMethod(method);
                          if (method === 'card' && ticket) setShowTicket(true);
                        }}
                        className={`border px-3 py-2 text-left text-xs font-medium transition-colors disabled:opacity-60 ${
                          paymentMethod === method
                            ? 'border-stone-950 bg-stone-950 text-white'
                            : 'border-stone-200 bg-white text-stone-700 hover:border-stone-400'
                        }`}
                      >
                        {t.cart.paymentLabels[method]}
                      </button>
                    ))}
                  </div>
                  <p role="status" className="mt-2 text-xs leading-5 text-stone-600">
                    {ticket
                      ? (lang === 'ru' ? 'Откройте текущий платёж вверху корзины.' : 'Joriy karta to‘lovini savat tepasidan tekshiring.')
                      : paymentMethod === 'cash' && receiptAvailable
                        ? (lang === 'ru' ? 'Оплатите заказ курьеру при получении.' : 'Buyurtmani olganda kuryerga naqd pul bering.')
                      : receiptAvailable === null
                        ? (lang === 'ru' ? 'Проверяем доступность оплаты картой…' : 'Karta orqali to‘lov imkoniyati tekshirilmoqda…')
                        : !receiptAvailable
                          ? (lang === 'ru' ? 'Оплата картой временно недоступна.' : 'Karta orqali to‘lov vaqtincha ishlamayapti.')
                          : (lang === 'ru'
                            ? 'Кнопка «Оплатить» откроет @infopul_bot. Заказ примем после проверки чека и зачисления HUMO.'
                            : '«To‘lov qilish» tugmasi @infopul_bot ni ochadi. Chek va HUMO kirimi mos kelsa, buyurtma qabul qilinadi.')}
                  </p>
                  {!ticket && receiptAvailable === false && (
                    <button type="button" className="min-h-10 text-sm underline"
                      onClick={() => {setFormError(null); setPaymentCheck(n => n + 1);}}>
                      {lang === 'ru' ? 'Проверить ещё раз' : 'Qayta tekshirish'}
                    </button>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-700">
                    {t.cart.note}
                  </label>
                  <input
                    type="text"
                    maxLength={240}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder={t.cart.notePh}
                    className="mt-1.5 h-10 w-full border border-stone-300 px-3 text-sm text-stone-950 outline-none transition-colors focus:border-stone-950"
                  />
                </div>

                {formError && (
                  <div
                    role="alert"
                    className="border border-orange-300 bg-orange-50 px-3.5 py-2.5 text-xs font-medium text-orange-950"
                  >
                    {formError}
                  </div>
                )}
              </form>
            </div>
          )}
        </div>

        {(!ticket || !showTicket) && !confirmedOrder && items.length > 0 && (
          <div className="border-t border-stone-200 bg-[#FAF9F7] px-6 py-4">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-stone-600">
                <span>
                  {t.cart.itemsCountLabel} ({itemCount} {t.cart.piece})
                </span>
                <span className="font-mono tabular-nums">
                  {formatUZS(subtotal, lang)}
                </span>
              </div>
              <div className="flex justify-between text-stone-600">
                <span>{t.cart.deliveryLabel}</span>
                <span className="font-mono tabular-nums">
                  {deliveryFee === 0
                    ? t.cart.freeLabel
                    : formatUZS(deliveryFee, lang)}
                </span>
              </div>
              <div className="flex justify-between border-t border-stone-200 pt-2 text-base font-semibold text-stone-950">
                <span>{t.cart.totalLabel}</span>
                <span className="font-mono tabular-nums">
                  {formatUZS(totalAmount, lang)}
                </span>
              </div>
            </div>

            <button
              type="submit"
              form="francolli-checkout-form"
              formNoValidate={paymentMethod === 'card' && !!ticket}
              disabled={submitting || (paymentMethod === 'card' && cardDisabled)}
              className="mt-4 flex h-12 w-full items-center justify-center bg-[#D9480F] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#B83B0A] disabled:opacity-60"
            >
              {submitting ? t.cart.submitSending
                : paymentMethod === 'cash' ? t.cart.submitConfirm
                : ticket ? (lang === 'ru' ? 'Проверить оплату' : 'To‘lovni tekshirish')
                : (lang === 'ru' ? 'Оплатить' : 'To‘lov qilish')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
