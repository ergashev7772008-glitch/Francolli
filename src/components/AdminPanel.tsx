import { adminRequest } from '../adminRequest';
import { GoogleButton, GoogleSettings, googleConfig } from './GoogleAdmin';
import { offerSafari } from '../adminBrowser';
import { AdminSafari } from './AdminSafari';
import { AdminRecovery } from './AdminRecovery';
import { PaymentSetup } from './PaymentSetup';
import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  MapPin,
  Package,
  Plus,
  RefreshCw,
  Settings,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import type { Lang } from '../i18n/translations';
import type {
  CategoryCardConfig,
  GarmentIllustrationType,
  OrderRecord,
  OrderStatus,
  Product,
  ProductColor,
  StoreSettings,
} from '../types';
import { formatUZS, ORDER_STATUS_BADGES } from '../utils/format';
import { AtelierGarmentGraphic } from './AtelierGarmentGraphic';

export interface LiveStorePayload {
  version: number;
  products: Product[];
  categories: CategoryCardConfig[];
  settings: StoreSettings;
}

interface AdminPanelProps {
  lang: Lang;
  store: LiveStorePayload;
  onStoreUpdate: (next: LiveStorePayload) => void;
  onBackToStore: () => void;
}

type AdminTab = 'orders' | 'products' | 'categories' | 'settings';

const PRESET_IMAGES = [
  { label: 'Junli Bomber (Taupe)', url: '/assets/studio/prod_brown_knit_bomber.jpg' },
  { label: 'Junli Bomber (Ko‘k)', url: '/assets/studio/prod_navy_knit_bomber.jpg' },
  { label: 'Trikotaj Kardigan (Kulrang)', url: '/assets/studio/prod_grey_knit_cardigan.jpg' },
  { label: 'Trikotaj Kardigan (Antrasit)', url: '/assets/studio/prod_charcoal_knit_cardigan.jpg' },
  { label: 'Terrakota Puffer', url: '/assets/studio/prod_terracotta_puffer.jpg' },
  { label: 'To‘rt Cho‘ntakli Kurtka', url: '/assets/studio/prod_taupe_field_jacket.jpg' },
  { label: 'Ko‘k Zamsh Bomber', url: '/assets/studio/prod_navy_suede_bomber.jpg' },
  { label: 'Bordo Zamsh Kurtka', url: '/assets/studio/prod_burgundy_suede_jacket.jpg' },
  { label: 'Qora Charm Bomber', url: '/assets/studio/prod_charcoal_leather_bomber.jpg' },
  { label: 'Och Kulrang Kurtka', url: '/assets/studio/prod_light_grey_zip_jacket.jpg' },
  { label: 'Espresso Zamsh Kurtka', url: '/assets/studio/prod_espresso_zip_jacket.jpg' },
  { label: 'Trikotaj Pidjak', url: '/assets/studio/prod_taupe_knit_blazer.jpg' },
  { label: 'Qishki Jilet', url: '/assets/studio/prod_quilted_vest.jpg' },
  { label: 'Krem Sviter va Jilet To‘plam', url: '/assets/studio/prod_cream_vest_set.jpg' },
  { label: 'Klassik Palto', url: '/assets/studio/prod_navy_car_coat.jpg' },
  { label: 'Indigo Jinsi', url: '/assets/studio/prod_indigo_jeans.jpg' },
  { label: 'Jigarrang Junli Shim', url: '/assets/studio/prod_brown_wool_trousers.jpg' },
  { label: 'Zaytun Krossovka', url: '/assets/studio/prod_olive_sneakers.jpg' },
  { label: 'Espresso Zamsh Krossovka', url: '/assets/studio/prod_espresso_suede_sneaker.jpg' },
  { label: 'Kulrang Ranner Krossovka', url: '/assets/studio/prod_grey_suede_runner.jpg' },
  { label: 'Ko‘k Baldinini Krossovka', url: '/assets/studio/prod_navy_baldinini_sneaker.jpg' },
  { label: 'Oq Taglik Krossovka', url: '/assets/studio/prod_black_white_sneaker.jpg' },
  { label: 'Qora va Qizil Krossovka', url: '/assets/studio/prod_black_red_sneaker.jpg' },
  { label: 'Jigarrang Zamsh Lofer', url: '/assets/studio/prod_brown_suede_loafer.jpg' },
  { label: 'Qora Zamsh Lofer', url: '/assets/studio/prod_black_suede_loafer.jpg' },
  { label: 'Qora Donador Lofer', url: '/assets/studio/prod_black_pebbled_loafer.jpg' },
  { label: 'Qora Oksford Tufli', url: '/assets/studio/prod_black_oxford_shoe.jpg' },
  { label: 'Qora Derbi Tufli', url: '/assets/studio/prod_black_derby_shoe.jpg' },
  { label: 'Ko‘k Sumka va Kamar', url: '/assets/studio/prod_navy_sling_set.jpg' },
  { label: 'Konyak Kamar (Qutida)', url: '/assets/studio/prod_giftbox_belt.jpg' },
  { label: 'Qora Kamar (Qora to‘qa)', url: '/assets/studio/prod_belt_black_plaque.jpg' },
  { label: 'Qora Kamar (Oltin to‘qa)', url: '/assets/studio/prod_belt_black_gold.jpg' },
  { label: 'Qora Kamar (Kumush to‘qa)', url: '/assets/studio/prod_belt_black_silver_ring.jpg' },
  { label: 'Jigarrang Alligator Kamar', url: '/assets/studio/prod_belt_brown_croc.jpg' },
  { label: 'Kulrang Kaşemir Kepka', url: '/assets/studio/prod_charcoal_cap.jpg' },
  { label: 'Qumrang Zamsh Kepka', url: '/assets/studio/prod_sand_cap.jpg' },
  { label: 'Charm Sayohat Sumka', url: '/assets/studio/prod_espresso_duffle_bag.jpg' },
];

const ILLUSTRATION_OPTIONS: { value: GarmentIllustrationType; label: string }[] = [
  { value: 'overcoat', label: 'Palto / Kurtka (Outerwear)' },
  { value: 'blazer', label: 'Pidjak (Blazer)' },
  { value: 'hoodie', label: 'Hudi (Hoodie)' },
  { value: 'shirt', label: 'Ko‘ylak (Shirt)' },
  { value: 'jeans', label: 'Jinsi (Jeans)' },
  { value: 'sneakers', label: 'Krossovka (Sneakers)' },
  { value: 'boots', label: 'Botinka (Boots)' },
  { value: 'loafers', label: 'Lofer (Loafers)' },
  { value: 'cap', label: 'Kepka (Cap)' },
  { value: 'bag', label: 'Sumka (Bag)' },
  { value: 'belt', label: 'Kamar (Belt)' },
  { value: 'watch', label: 'Soat (Watch)' },
  { value: 'scarf', label: 'Sharf (Scarf)' },
];

const EMPTY_PRODUCT: Product = {
  id: '',
  sku: '',
  nameUz: '',
  nameRu: '',
  category: 'clothing',
  categoryLabelUz: 'Kiyimlar',
  categoryLabelRu: 'Одежда',
  isNewCollection: true,
  price: 350000,
  tagUz: 'Yangi kolleksiya',
  tagRu: 'Новая коллекция',
  illustrationType: 'shirt',
  sizes: ['S', 'M', 'L', 'XL'],
  colors: [{ nameUz: 'Qora', nameRu: 'Чёрный', hex: '#171717' }],
  fabricUz: '100% paxta',
  fabricRu: '100% хлопок',
  fitUz: 'Regular Fit',
  fitRu: 'Regular Fit',
  descriptionUz: '',
  descriptionRu: '',
  isVisible: true,
  inStock: true,
};

export function AdminPanel({
  lang,
  store,
  onStoreUpdate,
  onBackToStore,
}: AdminPanelProps) {
  // Keep admin token strictly in React memory (never localStorage)
  const [token, setToken] = useState<string | null>(null);
  const [authMode, setAuthMode] = useState<'loading' | 'claim' | 'login'>(
    'loading'
  );
  const [expiresInMs, setExpiresInMs] = useState(0);
  const [remember, setRemember] = useState(false);
  const [envLogin, setEnvLogin] = useState(false);
  const [returnFailed, setReturnFailed] = useState(false);
  const [googleId, setGoogleId] = useState<string | null>(location.hostname === 'francolli.vercel.app' ? null : '');
  const [codeLogin, setCodeLogin] = useState(() => new URLSearchParams(location.search).get('login') === 'code');
  const [browserHelp, setBrowserHelp] = useState(() =>
    offerSafari(navigator.userAgent, navigator.maxTouchPoints, location.search));
  const [freshCode, setFreshCode] = useState(false);
  const showGoogle = envLogin && !!googleId && !codeLogin;
  useEffect(() => {
    if (location.hostname !== 'francolli.vercel.app') return;
    const ctrl = new AbortController();
    googleConfig(ctrl.signal)
      .then(id => {if (!ctrl.signal.aborted) setGoogleId(id);})
      .catch(() => {if (!ctrl.signal.aborted) setGoogleId('');});
    return () => ctrl.abort();
  }, []);
  const [signingOut, setSigningOut] = useState(false);
  const [instance, setInstance] = useState('');
  const [suggestion, setSuggestion] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('orders');
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [orderStatusFilter, setOrderStatusFilter] = useState<'all' | OrderStatus>(
    'all'
  );
  const [productSearch, setProductSearch] = useState('');
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isNewProduct, setIsNewProduct] = useState(false);
  const [sizesInput, setSizesInput] = useState('');
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState('');
  const [productError, setProductError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  useEffect(() => {
    if (!photo) { setPhotoPreview(''); return; }
    const url = URL.createObjectURL(photo);
    setPhotoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);
  const [savingProduct, setSavingProduct] = useState(false);

  const [categoryDrafts, setCategoryDrafts] = useState<CategoryCardConfig[]>(
    store.categories
  );
  const [settingsDraft, setSettingsDraft] = useState<StoreSettings>(
    store.settings
  );

  useEffect(() => {
    setCategoryDrafts(store.categories);
    setSettingsDraft(store.settings);
  }, [store]);

  const notify = useCallback((msg: string) => {
    setStatusBanner(msg);
    window.setTimeout(() => {
      setStatusBanner((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const clearPanel = useCallback(() => {
    setToken(null);
    setExpiresInMs(0);
    setOrders([]);
    setActiveTab('orders');
    setStatusBanner(null);
    setRemember(false);
    setFreshCode(false);
    setCodeLogin(false);
    setAuthError(null);
    setAuthMode('login');
    setEditingProduct(null);
    setPhoto(null);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('francolli-admin') : null;
    if (channel) channel.onmessage = event => {
      if (event.data === 'logout') {
        controller.abort();
        clearPanel();
      }
    };
    async function restore() {
      const returning = new URLSearchParams(location.search).get('admin-return') === '1';
      if (returning) history.replaceState(null, '', '/#admin');
      try {
        const response = await adminRequest('/api/admin/session', {
          method: 'POST', headers: {'X-Francolli-Session': '1'},
          signal: controller.signal,
        });
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (controller.signal.aborted) return;
        setInstance(data.instance || '');
        setEnvLogin(data.mode === 'env');
        setAuthMode(data.mode === 'claim' ? 'claim' : 'login');
        if (data.token) {
          setExpiresInMs(data.expiresInMs);
          setToken(data.token);
          setReturnFailed(false);
        } else if (returning) setReturnFailed(true);
      } catch {
        if (!controller.signal.aborted) {
          setReturnFailed(returning);
          setAuthMode('login');
        }
      }
    }
    if (authMode === 'loading') void restore();
    return () => { controller.abort(); channel?.close(); };
  }, [clearPanel, authMode]);

  const restoreSettings = useCallback(() => {
    clearPanel();
    setActiveTab('settings');
    setAuthMode('loading');
  }, [clearPanel]);

  // A tab left open overnight should also use the remembered device.
  useEffect(() => {
    if (!token || !expiresInMs) return;
    const timeout = window.setTimeout(() => {
      clearPanel();
      setAuthMode('loading');
    }, Math.min(12 * 60 * 60 * 1000, Math.max(1000, expiresInMs)));
    return () => window.clearTimeout(timeout);
  }, [clearPanel, token, expiresInMs]);

  async function signOut() {
    setSigningOut(true);
    try {
      const response = await adminRequest('/api/admin/session', {
        method: 'DELETE', headers: {'X-Francolli-Session': '1'},
      }, 20000);
      if (!response.ok) throw new Error();
      clearPanel();
      if (typeof BroadcastChannel !== 'undefined') {
        const channel = new BroadcastChannel('francolli-admin');
        channel.postMessage('logout');
        channel.close();
      }
    } catch {
      notify(lang === 'ru' ? 'Не удалось выйти. Проверьте соединение и повторите.'
        : 'Chiqib bo‘lmadi. Internetni tekshiring va qayta urinib ko‘ring.');
    } finally {
      setSigningOut(false);
    }
  }

  const loadDashboard = useCallback(
    async (activeToken: string, manual = false) => {
      setRefreshing(true);
      try {
        const res = await adminRequest('/api/admin/dashboard', {
          headers: { Authorization: `Bearer ${activeToken}` },
        });
        if (res.status === 401) {
          clearPanel();
          if (manual) setAuthMode('loading');
          return;
        }
        if (!res.ok) throw new Error();
        const data = (await res.json()) as {
          store: LiveStorePayload;
          orders: OrderRecord[];
        };
        if (!Array.isArray(data.store?.products) || !Array.isArray(data.store.categories) ||
            !data.store.settings || !Array.isArray(data.orders)) throw new Error();
        onStoreUpdate(data.store);
        const online = await adminRequest('/api/payments', {
          method: 'POST', headers: {Authorization: 'Bearer ' + activeToken, 'Content-Type': 'application/json'},
          body: JSON.stringify({action: 'orders'}),
        }, 15000).then(async r => r.ok ? (await r.json()).orders : null).catch(() => null);
        const all = [...(Array.isArray(online) ? online : []), ...data.orders];
        const valid = all.filter(order => typeof order?.id === 'string' && order.id &&
          Number.isFinite(order.totalAmount) &&
          (order.items == null || (Array.isArray(order.items) && order.items.every(Boolean))));
        setOrders(valid);
        if (!Array.isArray(online) || valid.length !== all.length) {
          notify(lang === 'ru' ? 'Не все заказы загружены. Обновите список.'
            : 'Ayrim buyurtmalar yuklanmadi. Ro‘yxatni yangilang.');
        } else if (manual) notify(lang === 'ru' ? 'Данные обновлены.' : 'Ma’lumotlar yangilandi.');
      } catch {
        notify(lang === 'ru' ? 'Не удалось обновить данные. Попробуйте ещё раз.' : 'Yangilab bo‘lmadi. Qayta urinib ko‘ring.');
      } finally {
        setRefreshing(false);
      }
    },
    [onStoreUpdate, lang, notify, clearPanel]
  );

  useEffect(() => {
    if (token) {
      window.scrollTo(0, 0);
      void loadDashboard(token);
    }
  }, [token, loadDashboard]);

  const handleAuthSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setAuthError(null);
    // Read the visible field at submit time, including password-manager autofill.
    const passcode = new FormData(e.currentTarget).get('passcode');
    setAuthSubmitting(true);
    try {
      const endpoint =
        authMode === 'claim' ? '/api/admin/claim' : '/api/admin/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode, remember: envLogin && remember }),
      });
      const data = (await res.json()) as {
        token?: string;
        expiresInMs?: number;
        error?: string;
        retryAfter?: number;
        mode?: string;
        instance?: string;
      };
      if (res.status === 429) {
        const minutes = Math.ceil((data.retryAfter || 600) / 60);
        setAuthError(lang === 'ru' ? `Слишком много попыток. Повторите через ${minutes} мин.`
          : `Urinishlar ko‘payib ketdi. ${minutes} daqiqadan keyin qayta urinib ko‘ring.`);
        return;
      }
      if (res.status === 401 && (envLogin || data.mode === 'env')) {
        setEnvLogin(true);
        if (!instance && data.instance) setInstance(data.instance);
        setAuthError(lang === 'ru'
          ? 'Пароль не совпал. Скопируйте значение ADMIN_PASSCODE из Render. Проверьте, не подставил ли браузер прежний пароль.'
          : 'Parol mos kelmadi. Render’dagi ADMIN_PASSCODE qiymatini kiriting. Brauzer eski parolni avtomatik qo‘ymaganini tekshiring.');
        return;
      }
      if (!res.ok || !data.token) {
        setAuthError(
          data.error ||
            (lang === 'ru' ? 'Неверный код доступа.' : 'Kod noto‘g‘ri.')
        );
        return;
      }
      setSuggestion('');
      setFreshCode(envLogin);
      setExpiresInMs(data.expiresInMs || 0);
      setToken(data.token);
      setShowPasscode(false);
    } catch {
      setAuthError(
        lang === 'ru'
          ? 'Ошибка соединения с сервером.'
          : 'Server bilan bog‘lanishda xatolik.'
      );
    } finally {
      setAuthSubmitting(false);
    }
  };

  const openProductEditor = (product?: Product) => {
    setPhoto(null);
    setProductError('');
    if (product) {
      setIsNewProduct(false);
      setEditingProduct({
        ...product,
        colors: product.colors.map((c) => ({ ...c })),
        sizes: [...product.sizes],
      });
      setSizesInput(product.sizes.join(', '));
    } else {
      setIsNewProduct(true);
      setEditingProduct({
        ...EMPTY_PRODUCT,
        sku: `FRC-${Math.floor(2620 + Math.random() * 350)}`,
        colors: [{ nameUz: 'Qora', nameRu: 'Чёрный', hex: '#171717' }],
      });
      setSizesInput('S, M, L, XL');
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct || !token) return;
    setSavingProduct(true);
    setProductError('');
    try {
      const parsedSizes = sizesInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      let image = editingProduct.image;
      if (photo) {
        const upload = await fetch('/api/admin/product-images', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': photo.type },
          body: photo,
        });
        if (!upload.ok) {
          setProductError(lang === 'ru' ? 'Не удалось загрузить фото. Выберите JPG, PNG или WebP до 4 МБ.' : 'Rasm yuklanmadi. 4 MB gacha JPG, PNG yoki WebP tanlang.');
          return;
        }
        const result = await upload.json();
        if (typeof result.image !== 'string') throw new Error();
        image = result.image;
      }
      const payload = {
        ...editingProduct,
        image,
        sizes: parsedSizes.length > 0 ? parsedSizes : ['M'],
      };
      const url = isNewProduct
        ? '/api/admin/products'
        : `/api/admin/products/${editingProduct.id}`;
      const method = isNewProduct ? 'POST' : 'PUT';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        store?: LiveStorePayload;
        error?: string;
      };
      if (!res.ok) {
        setProductError(data.error || 'Saqlashda xatolik');
        return;
      }
      if (data.store) onStoreUpdate(data.store);
      setEditingProduct(null);
      notify(
        lang === 'ru'
          ? 'Изменения подтверждены и сразу появились в магазине.'
          : 'Tasdiqlandi va do‘konda darhol yangilandi.'
      );
    } catch {
      setProductError(lang === 'ru' ? 'Не удалось сохранить товар. Попробуйте ещё раз.' : 'Mahsulot saqlanmadi. Qayta urinib ko‘ring.');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleQuickUpdateProduct = async (
    product: Product,
    patch: Partial<Product>
  ) => {
    if (!token) return;
    const res = await fetch(`/api/admin/products/${product.id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ ...product, ...patch }),
    });
    const data = (await res.json()) as { store?: LiveStorePayload };
    if (res.ok && data.store) {
      onStoreUpdate(data.store);
      notify(
        lang === 'ru'
          ? 'Статус товара обновлён в магазине.'
          : 'Mahsulot holati do‘konda darhol yangilandi.'
      );
    }
  };

  const handleDeleteProduct = async (id: string) => {
    if (!token) return;
    const res = await fetch(`/api/admin/products/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = (await res.json()) as { store?: LiveStorePayload };
    if (res.ok && data.store) {
      onStoreUpdate(data.store);
      notify(
        lang === 'ru' ? 'Товар удалён из магазина.' : 'Mahsulot do‘kondan o‘chirildi.'
      );
    }
  };

  const handleSaveCategory = async (cat: CategoryCardConfig) => {
    if (!token) return;
    const res = await fetch(`/api/admin/categories/${cat.key}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(cat),
    });
    const data = (await res.json()) as { store?: LiveStorePayload };
    if (res.ok && data.store) {
      onStoreUpdate(data.store);
      notify(
        lang === 'ru'
          ? 'Раздел обновлён на главной странице.'
          : 'Bo‘lim bosh sahifada darhol yangilandi.'
      );
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    const res = await fetch('/api/admin/settings', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(settingsDraft),
    });
    const data = (await res.json()) as { store?: LiveStorePayload };
    if (res.ok && data.store) {
      onStoreUpdate(data.store);
      notify(
        lang === 'ru'
          ? 'Настройки магазина подтверждены и применены.'
          : 'Do‘kon sozlamalari tasdiqlandi va darhol qo‘llandi.'
      );
    }
  };

  const handleUpdateOrderStatus = async (
    orderId: string,
    status: OrderStatus
  ) => {
    if (!token) return;
    const humo = orderId.startsWith('humo_');
    const res = await fetch(humo ? '/api/payments' : `/api/admin/orders/${orderId}`, {
      method: humo ? 'POST' : 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(humo ? {action: 'ship', orderNumber: orderId.slice(5), status} : { status }),
    });
    const data = (await res.json()) as { order?: OrderRecord };
    if (res.ok && data.order) {
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? data.order! : o))
      );
      notify(
        lang === 'ru'
          ? `Заказ #${data.order.orderNumber} обновлён.`
          : `#${data.order.orderNumber} buyurtma holati tasdiqlandi.`
      );
    }
  };

  const orderStatusLabels: Record<OrderStatus, string> =
    lang === 'ru'
      ? {
          pending: 'Ожидает',
          confirmed: 'Подтверждён',
          shipping: 'В доставке',
          delivered: 'Доставлен',
          cancelled: 'Отменён',
        }
      : {
          pending: 'Kutilmoqda',
          confirmed: 'Tasdiqlangan',
          shipping: 'Yetkazilmoqda',
          delivered: 'Topshirildi',
          cancelled: 'Bekor qilindi',
        };

  if (!token && (authMode === 'loading' || (envLogin && !codeLogin && googleId === null))) {
    return <p role="status" className="mx-auto max-w-md px-4 py-16 text-center text-sm text-stone-600">
      {lang === 'ru' ? 'Проверяем вход…' : 'Kirish tekshirilmoqda…'}
    </p>;
  }

  if (!token) {
    const rememberOption = envLogin && (
      <label className="flex min-h-11 cursor-pointer items-start gap-3">
        <input type="checkbox" name="remember" checked={remember} disabled={authSubmitting}
          onChange={e => setRemember(e.target.checked)}
          className="mt-0.5 size-5 shrink-0 accent-[#D9480F]" />
        <span className="text-sm font-medium leading-6 text-stone-900">
          {lang === 'ru' ? 'Запомнить меня на 30 дней' : 'Bu qurilmada 30 kun eslab qolish'}
          <span className="mt-0.5 block text-xs font-normal leading-5 text-stone-600">
            {lang === 'ru' ? 'Только на личном устройстве. «Выйти» отменит быстрый вход.'
              : 'Faqat shaxsiy qurilmangizda yoqing. «Chiqish» tezkor kirishni o‘chiradi.'}
          </span>
        </span>
      </label>
    );
    return (
      <section translate="no" className="mx-auto max-w-md px-4 py-16">
        <button
          type="button"
          onClick={onBackToStore}
          className="inline-flex items-center gap-2 text-xs font-medium text-stone-600 hover:text-[#D9480F]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{lang === 'ru' ? 'Вернуться в магазин' : 'Do‘konga qaytish'}</span>
        </button>

        <div className="mt-6 border border-stone-200 bg-white p-7 shadow-sm">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center bg-[#141413] text-white">
              <Lock className="h-4 w-4" />
            </span>
            <div>
              <h1 className="font-display text-xl font-semibold text-stone-950">
                {authMode === 'claim'
                  ? lang === 'ru'
                    ? 'Установка кода админ-панели'
                    : 'Admin kodini faollashtirish'
                  : lang === 'ru'
                    ? 'Вход в админ-панель'
                    : 'Admin panelga kirish'}
              </h1>
              <p className="text-xs break-words text-stone-500">
                {authMode === 'claim'
                  ? (lang === 'ru' ? 'Задайте свой код доступа.' : 'Boshqaruv kodini yarating.')
                  : showGoogle && browserHelp
                    ? (lang === 'ru' ? 'Для входа через Google откройте эту страницу в Safari.'
                      : 'Google orqali kirish uchun bu sahifani Safari’da oching.')
                  : showGoogle
                    ? (lang === 'ru' ? 'Выберите привязанный аккаунт Google.' : 'Ulangan Google hisobingizni tanlang.')
                  : envLogin
                    ? (lang === 'ru' ? 'Используйте пароль ADMIN_PASSCODE из Render.' : 'Render’dagi ADMIN_PASSCODE parolini kiriting.')
                    : (lang === 'ru' ? 'Введите код для управления магазином.' : 'Do‘konni boshqarish uchun admin kodini kiriting.')}
              </p>
            </div>
          </div>

          {returnFailed && <p role="alert" className="mt-4 text-sm text-orange-900">
            {lang === 'ru' ? 'Сессия не восстановилась. Откройте сайт в Safari или Chrome и повторите вход.'
              : 'Kirishni tiklab bo‘lmadi. Saytni Safari yoki Chrome’da ochib, qayta kiring.'}
          </p>}
          {showGoogle ? <div className="mt-6 space-y-4">
            {browserHelp ? (
              <AdminSafari lang={lang} onContinue={() => setBrowserHelp(false)} />
            ) : (
              <>
                <GoogleButton clientId={googleId} lang={lang} remember={remember}
                  onSuccess={session=>{setExpiresInMs(session.expiresInMs);setToken(session.token);}} />
                {rememberOption}
              </>
            )}
            <button type="button" onClick={()=>setCodeLogin(true)} className="min-h-11 w-full text-sm underline">
              {lang === 'ru' ? 'Войти по коду' : 'Admin kodi bilan kirish'}
            </button>
          </div> : <form onSubmit={handleAuthSubmit} className="mt-6 space-y-4">
            <input type="text" autoComplete="username" name="username" value="admin" readOnly
              aria-hidden="true" tabIndex={-1} className="sr-only" />
            <div>
              <label htmlFor="admin-passcode" className="block text-xs font-medium text-stone-700">
                {lang === 'ru' ? 'Код доступа' : 'Admin kodi'}
              </label>
              <div className="relative mt-1.5">
                <input
                  type={showPasscode ? 'text' : 'password'}
                  required
                  id="admin-passcode"
                  name="passcode"
                  minLength={authMode === 'claim' ? 4 : undefined}
                  autoComplete={authMode === 'claim' || suggestion ? 'new-password' : 'current-password'}
                  key={suggestion ? 'generated' : 'manual'}
                  readOnly={!!suggestion}
                  {...(suggestion ? {value: suggestion} : {})}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  onInput={() => setCodeLogin(true)}
                  autoFocus={codeLogin && !suggestion}
                  placeholder="••••••••"
                  className="h-11 w-full border border-stone-300 px-3 pr-11 font-mono text-base text-stone-950 outline-none focus:border-stone-950"
                />
                <button
                  type="button"
                  onClick={() => setShowPasscode((prev) => !prev)}
                  aria-label={
                    showPasscode
                      ? lang === 'ru'
                        ? 'Скрыть код'
                        : 'Kodni yashirish'
                      : lang === 'ru'
                        ? 'Показать код'
                        : 'Kodni ko‘rish'
                  }
                  className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-stone-500 transition-colors hover:text-stone-950"
                >
                  {showPasscode ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {rememberOption}
            {suggestion && <AdminRecovery lang={lang} instance={instance} password={suggestion}
              onCancel={() => {setShowPasscode(false); setAuthError(null); setSuggestion('');}} />}
            {authError && (
              <div
                role="alert"
                className="border border-orange-300 bg-orange-50 px-3 py-2 text-xs font-medium text-orange-950"
              >
                {authError}
              </div>
            )}

            <button
              type="submit"
              disabled={authSubmitting}
              className="flex h-11 w-full items-center justify-center bg-[#D9480F] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#B83B0A] disabled:opacity-60"
            >
              {authMode === 'claim'
                ? lang === 'ru'
                  ? 'Сохранить код и войти'
                  : 'Kodni saqlash va kirish'
                : lang === 'ru'
                  ? 'Войти'
                  : 'Kirish'}
            </button>
            {envLogin && !suggestion && (
              <button type="button" disabled={authSubmitting} className="min-h-11 w-full border border-stone-300 text-sm text-stone-800"
                onClick={() => {
                  setShowPasscode(false);
                  setAuthError(null);
                  const bytes = crypto.getRandomValues(new Uint8Array(16));
                  setSuggestion(Array.from(bytes, b => b.toString(16).padStart(2, '0')).join(''));
                }}>
                {lang === 'ru' ? 'Создать новый пароль для Render' : 'Render uchun yangi parol yaratish'}
              </button>
            )}
            {googleId && envLogin && !suggestion && <button type="button"
              onClick={()=>{setAuthError(null); setCodeLogin(false);}} className="min-h-11 w-full text-sm underline">
              {lang === 'ru' ? 'Войти через Google' : 'Google orqali kirish'}
            </button>}
          </form>}
        </div>
      </section>
    );
  }

  const filteredOrders = orders.filter((o) =>
    orderStatusFilter === 'all' ? true : o.status === orderStatusFilter
  );

  const filteredAdminProducts = store.products.filter((p) => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return true;
    return `${p.nameUz} ${p.nameRu} ${p.sku}`.toLowerCase().includes(q);
  });

  const totalRevenue = orders
    .filter((o) => !o.receiptState && o.status !== 'cancelled')
    .reduce((sum, o) => sum + o.totalAmount, 0);
  const orderCount = orders.filter(o => !o.receiptState).length;
  const pendingCount = orders.filter((o) => !o.receiptState && o.status === 'pending').length;

  return (
    <section className="bg-[#FAF9F7] py-8 sm:py-10">
      <div className="mx-auto max-w-[1360px] px-4 sm:px-8">
        {/* Top bar */}
        <div className="flex flex-col justify-between gap-4 border-b border-stone-200 pb-5 sm:flex-row sm:items-center">
          <div>
            <button
              type="button"
              onClick={onBackToStore}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-600 hover:text-[#D9480F]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>
                {lang === 'ru' ? 'Вернуться на витрину' : 'Do‘kon oynasiga qaytish'}
              </span>
            </button>
            <h1 className="mt-1.5 font-display text-2xl font-semibold text-stone-950">
              {store.settings.brand} ·{' '}
              {lang === 'ru' ? 'Панель управления' : 'Boshqaruv paneli'}
            </h1>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={refreshing}
              onClick={() => void loadDashboard(token, true)}
              className="inline-flex h-10 items-center gap-1.5 border border-stone-200 bg-white px-3.5 text-xs font-medium text-stone-800 hover:border-stone-400"
            >
              <RefreshCw className={refreshing ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"} />
              <span>{lang === 'ru' ? 'Обновить' : 'Yangilash'}</span>
            </button>
            <button
              type="button"
              disabled={signingOut}
              onClick={() => void signOut()}
              className="inline-flex h-10 items-center gap-1.5 border border-stone-200 bg-white px-3.5 text-xs font-medium text-stone-700 hover:border-[#D9480F] hover:text-[#D9480F]"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>{signingOut ? (lang === 'ru' ? 'Выходим…' : 'Chiqilmoqda…') : (lang === 'ru' ? 'Выйти' : 'Chiqish')}</span>
            </button>
          </div>
        </div>

        {statusBanner && (
          <div
            role="status"
            className="mt-4 flex items-center justify-between border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-950"
          >
            <span className="flex items-center gap-2">
              <Check className="h-4 w-4 text-emerald-700" />
              {statusBanner}
            </span>
          </div>
        )}

        {/* KPI strip */}
        <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="border border-stone-200 bg-white p-4">
            <p className="text-xs text-stone-500">
              {lang === 'ru' ? 'Всего заказов' : 'Jami buyurtmalar'}
            </p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-stone-950">
              {orderCount}
            </p>
          </div>
          <div className="border border-stone-200 bg-white p-4">
            <p className="text-xs text-stone-500">
              {lang === 'ru' ? 'Ожидают подтверждения' : 'Tasdiq kutmoqda'}
            </p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#D9480F]">
              {pendingCount}
            </p>
          </div>
          <div className="border border-stone-200 bg-white p-4">
            <p className="text-xs text-stone-500">
              {lang === 'ru' ? 'Сумма заказов' : 'Buyurtmalar tushumi'}
            </p>
            <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-stone-950">
              {formatUZS(totalRevenue, lang)}
            </p>
          </div>
          <div className="border border-stone-200 bg-white p-4">
            <p className="text-xs text-stone-500">
              {lang === 'ru' ? 'Активных моделей' : 'Do‘kondagi mahsulotlar'}
            </p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-stone-950">
              {store.products.filter((p) => p.isVisible !== false).length}/
              {store.products.length}
            </p>
          </div>
        </div>

        {/* Navigation tabs */}
        <div className="mt-6 flex flex-wrap gap-2 border-b border-stone-200 pb-4">
          <button
            type="button"
            onClick={() => setActiveTab('orders')}
            className={`inline-flex h-10 items-center gap-2 border px-4 text-xs font-medium whitespace-nowrap ${
              activeTab === 'orders'
                ? 'border-[#D9480F] bg-[#D9480F] text-white'
                : 'border-stone-200 bg-white text-stone-700 hover:border-stone-400'
            }`}
          >
            <ShoppingBag className="h-4 w-4" />
            <span>
              {lang === 'ru' ? 'Заказы' : 'Buyurtmalar'} ({orders.length})
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('products')}
            className={`inline-flex h-10 items-center gap-2 border px-4 text-xs font-medium whitespace-nowrap ${
              activeTab === 'products'
                ? 'border-[#D9480F] bg-[#D9480F] text-white'
                : 'border-stone-200 bg-white text-stone-700 hover:border-stone-400'
            }`}
          >
            <Package className="h-4 w-4" />
            <span>
              {lang === 'ru' ? 'Товары' : 'Mahsulotlar'} ({store.products.length})
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('categories')}
            className={`inline-flex h-10 items-center gap-2 border px-4 text-xs font-medium whitespace-nowrap ${
              activeTab === 'categories'
                ? 'border-[#D9480F] bg-[#D9480F] text-white'
                : 'border-stone-200 bg-white text-stone-700 hover:border-stone-400'
            }`}
          >
            <Eye className="h-4 w-4" />
            <span>{lang === 'ru' ? 'Разделы витрины' : 'Bo‘limlar'}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className={`inline-flex h-10 items-center gap-2 border px-4 text-xs font-medium whitespace-nowrap ${
              activeTab === 'settings'
                ? 'border-[#D9480F] bg-[#D9480F] text-white'
                : 'border-stone-200 bg-white text-stone-700 hover:border-stone-400'
            }`}
          >
            <Settings className="h-4 w-4" />
            <span>{lang === 'ru' ? 'Настройки магазина' : 'Do‘kon sozlamalari'}</span>
          </button>
        </div>

        {/* TAB 1: ORDERS */}
        {activeTab === 'orders' && (
          <div className="mt-6 space-y-4">
            <div className="flex flex-wrap gap-2">
              {(['all', 'pending', 'confirmed', 'shipping', 'delivered', 'cancelled'] as const).map(
                (st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setOrderStatusFilter(st)}
                    className={`border px-3 py-1.5 text-xs font-medium ${
                      orderStatusFilter === st
                        ? 'border-stone-950 bg-stone-950 text-white'
                        : 'border-stone-200 bg-white text-stone-700'
                    }`}
                  >
                    {st === 'all'
                      ? lang === 'ru'
                        ? 'Все'
                        : 'Hammasi'
                      : orderStatusLabels[st]}
                  </button>
                )
              )}
            </div>

            {filteredOrders.length === 0 ? (
              <div className="border border-dashed border-stone-200 bg-white p-12 text-center text-sm text-stone-500">
                {lang === 'ru'
                  ? 'Пока нет заказов в этой категории.'
                  : 'Ushbu holatda hozircha buyurtmalar yo‘q.'}
              </div>
            ) : (
              <div className="space-y-4">
                {filteredOrders.map((order) => (
                  <div
                    key={order.id}
                    className="border border-stone-200 bg-white p-5"
                  >
                    <div className="flex flex-col justify-between gap-4 border-b border-stone-100 pb-4 sm:flex-row sm:items-center">
                      <div>
                        <div className="flex flex-wrap items-center gap-3">
                          <span className="font-mono text-base font-semibold text-stone-950">
                            #{order.orderNumber}
                          </span>
                          <span
                            className={`border px-2 py-0.5 text-xs font-medium ${
                              ORDER_STATUS_BADGES[order.status]
                            }`}
                          >
                            {orderStatusLabels[order.status]}
                          </span>
                        </div>
                        <p className="mt-1 text-sm font-medium text-stone-900">
                          {order.customerName} ·{' '}
                          {typeof order.customerPhone === 'string' && order.customerPhone ? <a
                            href={`tel:${order.customerPhone.replace(/\s+/g, '')}`}
                            className="font-mono text-[#D9480F] hover:underline"
                          >
                            {order.customerPhone}
                          </a> : (lang === 'ru' ? 'Нет телефона' : 'Telefon ko‘rsatilmagan')}
                        </p>
                        <p className="mt-0.5 text-xs text-stone-500">
                          {order.city}, {order.address} ·{' '}
                          <span className="uppercase">{order.receiptState ? (lang === 'ru' ? 'HUMO · Не подтверждено' : 'HUMO · Tasdiqlanmagan') :
                            order.id.startsWith('humo_') ? (lang === 'ru' ? 'HUMO · Оплачено' : 'HUMO · To‘langan') : order.paymentMethod}</span>
                        </p>
                        {typeof order.deliveryLat === 'number' && typeof order.deliveryLng === 'number' && (
                          <p className="mt-1">
                            <a
                              href={`https://www.google.com/maps/search/?api=1&query=${order.deliveryLat},${order.deliveryLng}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium text-[#D9480F] hover:underline"
                            >
                              <MapPin className="h-3 w-3" />
                              <span>
                                {order.deliveryLat.toFixed(5)},{' '}
                                {order.deliveryLng.toFixed(5)}
                              </span>
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          </p>
                        )}
                        {order.note && (
                          <p className="mt-1 text-xs text-stone-600">
                            {lang === 'ru' ? 'Комментарий:' : 'Izoh:'} {order.note}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {order.receiptState ? <span className="text-sm text-amber-900">
                          {order.receiptState === 'review' ? (lang === 'ru' ? 'Требуется проверка' : 'Tekshirish kerak')
                            : order.receiptState === 'checking' ? (lang === 'ru' ? 'Ожидается HUMO' : 'HUMO kirimi kutilmoqda')
                            : (lang === 'ru' ? 'Ожидается чек' : 'Chek kutilmoqda')}
                        </span> : <select
                          value={order.status}
                          onChange={(e) =>
                            void handleUpdateOrderStatus(
                              order.id,
                              e.target.value as OrderStatus
                            )
                          }
                          aria-label="Order status"
                          className="h-9 border border-stone-300 bg-white px-2.5 text-xs font-medium text-stone-900"
                        >
                          {(Object.keys(orderStatusLabels) as OrderStatus[]).filter(st =>
                            !order.id.startsWith('humo_') || st === order.status ||
                            (order.status === 'confirmed' && st === 'shipping') ||
                            (order.status === 'shipping' && st === 'delivered')
                          ).map(
                            (st) => (
                              <option key={st} value={st}>
                                {orderStatusLabels[st]}
                              </option>
                            )
                          )}
                        </select>}

                        {!order.receiptState && order.status === 'pending' && (
                          <button
                            type="button"
                            onClick={() =>
                              void handleUpdateOrderStatus(order.id, 'confirmed')
                            }
                            className="h-9 bg-[#D9480F] px-3 text-xs font-medium text-white hover:bg-[#B83B0A]"
                          >
                            {lang === 'ru' ? 'Подтвердить' : 'Tasdiqlash'}
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="mt-3 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
                      <div className="space-y-1 text-xs text-stone-700">
                        {(order.items || []).map((item, idx) => (
                          <div key={`${order.id}-${idx}`} className="flex items-center gap-2">
                            <span
                              className="inline-block h-2.5 w-2.5 rounded-full border border-black/20"
                              style={{ backgroundColor: item.colorHex || '#141413' }}
                            />
                            <span className="font-medium text-stone-900">
                              {item.productName}
                            </span>
                            <span className="font-mono text-stone-500">
                              [{item.size} · {item.colorName}] × {item.quantity}
                            </span>
                          </div>
                        ))}
                      </div>
                      <p className="font-mono text-base font-semibold tabular-nums text-stone-950">
                        {formatUZS(order.totalAmount, lang)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: PRODUCTS */}
        {activeTab === 'products' && (
          <div className="mt-6 space-y-4">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <input
                type="search"
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder={
                  lang === 'ru'
                    ? 'Поиск по названию или артикулу...'
                    : 'Nomi yoki artikul bo‘yicha qidirish...'
                }
                className="h-10 w-full border border-stone-300 bg-white px-3 text-sm sm:w-72"
              />
              <button
                type="button"
                onClick={() => openProductEditor()}
                className="inline-flex h-10 items-center justify-center gap-2 bg-[#D9480F] px-4 text-xs font-semibold text-white hover:bg-[#B83B0A] whitespace-nowrap shrink-0"
              >
                <Plus className="h-4 w-4" />
                <span>
                  {lang === 'ru' ? 'Добавить товар' : 'Yangi mahsulot qo‘shish'}
                </span>
              </button>
            </div>

            <div className="overflow-x-auto border border-stone-200 bg-white">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-stone-200 bg-[#FAF9F7] text-stone-600">
                  <tr>
                    <th className="px-4 py-3 font-medium">
                      {lang === 'ru' ? 'Товар' : 'Mahsulot'}
                    </th>
                    <th className="px-4 py-3 font-medium">
                      {lang === 'ru' ? 'Раздел' : 'Bo‘lim'}
                    </th>
                    <th className="px-4 py-3 font-medium">
                      {lang === 'ru' ? 'Цена' : 'Narxi'}
                    </th>
                    <th className="px-4 py-3 font-medium">
                      {lang === 'ru' ? 'Размеры / Цвета' : 'O‘lcham / Rang'}
                    </th>
                    <th className="px-4 py-3 font-medium">
                      {lang === 'ru' ? 'Статус в магазине' : 'Do‘kon holati'}
                    </th>
                    <th className="px-4 py-3 text-right font-medium">
                      {lang === 'ru' ? 'Действия' : 'Amallar'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {filteredAdminProducts.map((product) => {
                    const isVisible = product.isVisible !== false;
                    const inStock = product.inStock !== false;
                    return (
                      <tr key={product.id} className="hover:bg-stone-50/70">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <div className="h-12 w-14 shrink-0 overflow-hidden bg-[#F3F1ED]">
                              {product.image ? (
                                <img
                                  src={product.image}
                                  alt={product.nameUz}
                                  referrerPolicy="no-referrer"
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <AtelierGarmentGraphic
                                  type={product.illustrationType || 'shirt'}
                                  colorHex={product.colors[0]?.hex || '#141413'}
                                  label={product.nameUz}
                                />
                              )}
                            </div>
                            <div>
                              <p className="font-semibold text-stone-950">
                                {lang === 'ru' ? product.nameRu : product.nameUz}
                              </p>
                              <p className="font-mono text-[11px] text-stone-500">
                                {product.sku}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-stone-700">
                          {lang === 'ru'
                            ? product.categoryLabelRu
                            : product.categoryLabelUz}
                          {product.isNewCollection && (
                            <span className="ml-1.5 text-[#D9480F]">
                              · {lang === 'ru' ? 'Новая' : 'Yangi'}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono font-semibold tabular-nums text-stone-950">
                          {formatUZS(product.price, lang)}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-mono text-[11px] text-stone-700">
                            {product.sizes.join(', ')}
                          </p>
                          <div className="mt-1 flex items-center gap-1">
                            {product.colors.map((c) => (
                              <span
                                key={c.nameUz}
                                title={c.nameUz}
                                className="inline-block h-3 w-3 rounded-full border border-black/20"
                                style={{ backgroundColor: c.hex }}
                              />
                            ))}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                void handleQuickUpdateProduct(product, {
                                  isVisible: !isVisible,
                                })
                              }
                              className={`inline-flex items-center gap-1 border px-2 py-1 text-[11px] font-medium ${
                                isVisible
                                  ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                                  : 'border-stone-200 bg-stone-100 text-stone-500'
                              }`}
                            >
                              {isVisible ? (
                                <Eye className="h-3 w-3" />
                              ) : (
                                <EyeOff className="h-3 w-3" />
                              )}
                              <span>
                                {isVisible
                                  ? lang === 'ru'
                                    ? 'Виден'
                                    : 'Faol'
                                  : lang === 'ru'
                                    ? 'Скрыт'
                                    : 'Yashirin'}
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                void handleQuickUpdateProduct(product, {
                                  inStock: !inStock,
                                })
                              }
                              className={`border px-2 py-1 text-[11px] font-medium ${
                                inStock
                                  ? 'border-stone-200 bg-white text-stone-800'
                                  : 'border-orange-300 bg-orange-50 text-orange-900'
                              }`}
                            >
                              {inStock
                                ? lang === 'ru'
                                  ? 'В наличии'
                                  : 'Sotuvda'
                                : lang === 'ru'
                                  ? 'Нет'
                                  : 'Tugagan'}
                            </button>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openProductEditor(product)}
                              aria-label="Edit"
                              className="border border-stone-200 p-1.5 text-stone-700 hover:border-stone-950"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteProduct(product.id)}
                              aria-label="Delete"
                              className="border border-stone-200 p-1.5 text-stone-500 hover:border-[#D9480F] hover:text-[#D9480F]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: CATEGORIES */}
        {activeTab === 'categories' && (
          <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2">
            {categoryDrafts.map((cat) => (
              <div
                key={cat.key}
                className="border border-stone-200 bg-white p-5 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs uppercase text-stone-500">
                    {cat.key}
                  </span>
                  <label className="flex items-center gap-2 text-xs font-medium text-stone-800">
                    <input
                      type="checkbox"
                      checked={cat.isVisible}
                      onChange={(e) =>
                        setCategoryDrafts((prev) =>
                          prev.map((c) =>
                            c.key === cat.key
                              ? { ...c, isVisible: e.target.checked }
                              : c
                          )
                        )
                      }
                    />
                    <span>{lang === 'ru' ? 'Показывать' : 'Ko‘rsatish'}</span>
                  </label>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-[11px] font-medium text-stone-600">
                      Sarlavha (UZ)
                    </label>
                    <input
                      type="text"
                      value={cat.titleUz}
                      onChange={(e) =>
                        setCategoryDrafts((prev) =>
                          prev.map((c) =>
                            c.key === cat.key
                              ? { ...c, titleUz: e.target.value }
                              : c
                          )
                        )
                      }
                      className="mt-1 h-9 w-full border border-stone-300 px-2.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-stone-600">
                      Заголовок (RU)
                    </label>
                    <input
                      type="text"
                      value={cat.titleRu}
                      onChange={(e) =>
                        setCategoryDrafts((prev) =>
                          prev.map((c) =>
                            c.key === cat.key
                              ? { ...c, titleRu: e.target.value }
                              : c
                          )
                        )
                      }
                      className="mt-1 h-9 w-full border border-stone-300 px-2.5 text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-[11px] font-medium text-stone-600">
                      Tavsif (UZ)
                    </label>
                    <input
                      type="text"
                      value={cat.subtitleUz}
                      onChange={(e) =>
                        setCategoryDrafts((prev) =>
                          prev.map((c) =>
                            c.key === cat.key
                              ? { ...c, subtitleUz: e.target.value }
                              : c
                          )
                        )
                      }
                      className="mt-1 h-9 w-full border border-stone-300 px-2.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-stone-600">
                      Описание (RU)
                    </label>
                    <input
                      type="text"
                      value={cat.subtitleRu}
                      onChange={(e) =>
                        setCategoryDrafts((prev) =>
                          prev.map((c) =>
                            c.key === cat.key
                              ? { ...c, subtitleRu: e.target.value }
                              : c
                          )
                        )
                      }
                      className="mt-1 h-9 w-full border border-stone-300 px-2.5 text-xs"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void handleSaveCategory(cat)}
                  className="h-9 bg-[#D9480F] px-4 text-xs font-semibold text-white hover:bg-[#B83B0A]"
                >
                  {lang === 'ru'
                    ? 'Подтвердить и обновить'
                    : 'Tasdiqlash va yangilash'}
                </button>
              </div>
            ))}
          </div>
        )}

        {/* TAB 4: STORE SETTINGS */}
        {activeTab === 'settings' && envLogin && location.hostname === 'francolli.vercel.app' &&
          <GoogleSettings token={token} lang={lang} linked={!!googleId} onLinked={setGoogleId} fresh={freshCode} />}
        {activeTab === 'settings' && <PaymentSetup token={token} lang={lang} onSessionExpired={restoreSettings} />}
        {activeTab === 'settings' && (
          <form
            onSubmit={handleSaveSettings}
            className="mt-6 max-w-3xl space-y-4 border border-stone-200 bg-white p-6"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-stone-700">
                  Brend nomi
                </label>
                <input
                  type="text"
                  value={settingsDraft.brand}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({ ...s, brand: e.target.value }))
                  }
                  className="mt-1 h-10 w-full border border-stone-300 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700">
                  Murojaat telefoni
                </label>
                <input
                  type="text"
                  value={settingsDraft.phone}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({ ...s, phone: e.target.value }))
                  }
                  className="mt-1 h-10 w-full border border-stone-300 px-3 font-mono text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-stone-700">
                  Manzil (UZ)
                </label>
                <input
                  type="text"
                  value={settingsDraft.addressUz}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({
                      ...s,
                      addressUz: e.target.value,
                    }))
                  }
                  className="mt-1 h-10 w-full border border-stone-300 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700">
                  Адрес (RU)
                </label>
                <input
                  type="text"
                  value={settingsDraft.addressRu}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({
                      ...s,
                      addressRu: e.target.value,
                    }))
                  }
                  className="mt-1 h-10 w-full border border-stone-300 px-3 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-stone-700">
                  Ish vaqti (UZ)
                </label>
                <input
                  type="text"
                  value={settingsDraft.hoursUz}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({ ...s, hoursUz: e.target.value }))
                  }
                  className="mt-1 h-10 w-full border border-stone-300 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700">
                  Часы работы (RU)
                </label>
                <input
                  type="text"
                  value={settingsDraft.hoursRu}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({ ...s, hoursRu: e.target.value }))
                  }
                  className="mt-1 h-10 w-full border border-stone-300 px-3 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-medium text-stone-700">
                  Yandex Maps havola
                </label>
                <input
                  type="url"
                  value={settingsDraft.mapUrl}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({ ...s, mapUrl: e.target.value }))
                  }
                  className="mt-1 h-10 w-full border border-stone-300 px-3 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700">
                  Bepul yetkazish chegarasi (so‘m)
                </label>
                <input
                  type="number"
                  min={0}
                  value={settingsDraft.freeDeliveryThreshold}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({
                      ...s,
                      freeDeliveryThreshold: Number(e.target.value) || 0,
                    }))
                  }
                  className="mt-1 h-10 w-full border border-stone-300 px-3 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700">
                  Yetkazish narxi (so‘m)
                </label>
                <input
                  type="number"
                  min={0}
                  value={settingsDraft.standardDeliveryFee}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({
                      ...s,
                      standardDeliveryFee: Number(e.target.value) || 0,
                    }))
                  }
                  className="mt-1 h-10 w-full border border-stone-300 px-3 font-mono text-sm"
                />
              </div>
            </div>

            <button
              type="submit"
              className="h-11 bg-[#D9480F] px-6 text-sm font-semibold text-white hover:bg-[#B83B0A]"
            >
              {lang === 'ru'
                ? 'Подтвердить и применить в магазине'
                : 'Tasdiqlash va do‘konda qo‘llash'}
            </button>
          </form>
        )}
      </div>

      {/* PRODUCT EDITOR MODAL */}
      {editingProduct && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          onClick={() => { if (!savingProduct) setEditingProduct(null); }}
        >
          <div
            className="max-h-[92vh] w-full max-w-2xl overflow-y-auto bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-stone-200 pb-4">
              <h2 className="font-display text-lg font-semibold text-stone-950">
                {isNewProduct
                  ? lang === 'ru'
                    ? 'Новый товар'
                    : 'Yangi mahsulot'
                  : lang === 'ru'
                    ? 'Редактирование товара'
                    : 'Mahsulotni tahrirlash'}
              </h2>
              <button
                type="button"
                onClick={() => { if (!savingProduct) setEditingProduct(null); }}
                className="p-1.5 text-stone-500 hover:text-stone-950"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-stone-700">
                    Nomi (UZ) *
                  </label>
                  <input
                    type="text"
                    required
                    value={editingProduct.nameUz}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        nameUz: e.target.value,
                      })
                    }
                    className="mt-1 h-10 w-full border border-stone-300 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700">
                    Название (RU)
                  </label>
                  <input
                    type="text"
                    value={editingProduct.nameRu}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        nameRu: e.target.value,
                      })
                    }
                    className="mt-1 h-10 w-full border border-stone-300 px-3 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-stone-700">
                    Artikul (SKU)
                  </label>
                  <input
                    type="text"
                    value={editingProduct.sku}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        sku: e.target.value,
                      })
                    }
                    className="mt-1 h-10 w-full border border-stone-300 px-3 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700">
                    Bo‘lim
                  </label>
                  <select
                    value={editingProduct.category}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        category: e.target.value as Product['category'],
                      })
                    }
                    className="mt-1 h-10 w-full border border-stone-300 bg-white px-3 text-sm"
                  >
                    <option value="clothing">Kiyimlar / Одежда</option>
                    <option value="footwear">Oyoq kiyimlar / Обувь</option>
                    <option value="accessories">Aksessuarlar / Аксессуары</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700">
                    Illyustratsiya shakli
                  </label>
                  <select
                    value={editingProduct.illustrationType || 'shirt'}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        illustrationType: e.target.value as GarmentIllustrationType,
                      })
                    }
                    className="mt-1 h-10 w-full border border-stone-300 bg-white px-3 text-sm"
                  >
                    {ILLUSTRATION_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-stone-700">
                    Narxi (so‘m) *
                  </label>
                  <input
                    type="number"
                    required
                    min={1000}
                    value={editingProduct.price}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        price: Number(e.target.value) || 0,
                      })
                    }
                    className="mt-1 h-10 w-full border border-stone-300 px-3 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700">
                    Eski narxi (ixtiyoriy)
                  </label>
                  <input
                    type="number"
                    value={editingProduct.oldPrice || ''}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        oldPrice: e.target.value
                          ? Number(e.target.value)
                          : undefined,
                      })
                    }
                    className="mt-1 h-10 w-full border border-stone-300 px-3 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700">
                    O‘lchamlar (vergul bilan)
                  </label>
                  <input
                    type="text"
                    value={sizesInput}
                    onChange={(e) => setSizesInput(e.target.value)}
                    placeholder="S, M, L, XL"
                    className="mt-1 h-10 w-full border border-stone-300 px-3 font-mono text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-700">
                  Rasm (bo‘sh qoldirilsa tanlangan rang bo‘yicha chizilgan model chiqadi)
                </label>
                <div className="mt-1 flex gap-2">
                  <select
                    value={photo ? 'upload' : editingProduct.image || ''}
                    onChange={(e) => {
                      setPhoto(null);
                      setProductError('');
                      setEditingProduct({ ...editingProduct, image: e.target.value || undefined });
                    }}
                    className="h-10 flex-1 border border-stone-300 bg-white px-3 text-xs"
                  >
                    <option value="">
                      Rangsiz SVG (har bir rangga moslashuvchi)
                    </option>
                    {(photo || (editingProduct.image && !PRESET_IMAGES.some(img => img.url === editingProduct.image))) && (
                      <option value={photo ? 'upload' : editingProduct.image}>{lang === 'ru' ? 'Фото товара' : 'Mahsulot rasmi'}</option>
                    )}
                    {PRESET_IMAGES.map((img) => (
                      <option key={img.url} value={img.url}>
                        {img.label}
                      </option>
                    ))}
                  </select>
                </div>
                <label className="mt-3 block text-sm">
                  {lang === 'ru' ? 'Загрузить фото (JPG, PNG, WebP до 4 МБ)' : 'Rasm yuklash (JPG, PNG, WebP, 4 MB gacha)'}
                  <input type="file" accept="image/jpeg,image/png,image/webp" disabled={savingProduct}
                    className="mt-1 block w-full" onChange={(event) => {
                      const file = event.currentTarget.files?.[0];
                      event.currentTarget.value = '';
                      if (!file) return;
                      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 4 * 1024 * 1024) {
                        setProductError(lang === 'ru' ? 'Выберите JPG, PNG или WebP до 4 МБ.' : '4 MB gacha JPG, PNG yoki WebP tanlang.');
                        return;
                      }
                      setProductError('');
                      setPhoto(file);
                    }} />
                </label>
                {(photoPreview || editingProduct.image) && <img src={photoPreview || editingProduct.image} alt={lang === 'ru' ? 'Фото товара' : 'Mahsulot rasmi'} className="mt-2 h-24 w-24 object-contain" />}
              </div>

              {/* Color variants editor */}
              <div className="border border-stone-200 p-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-stone-800">
                    Ranglar (birinchi rang asosiy rasmga mos bo‘lishi kerak)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setEditingProduct({
                        ...editingProduct,
                        colors: [
                          ...editingProduct.colors,
                          { nameUz: 'Yangi rang', nameRu: 'Новый цвет', hex: '#D9480F' },
                        ],
                      })
                    }
                    className="text-xs font-medium text-[#D9480F] hover:underline"
                  >
                    + Rang qo‘shish
                  </button>
                </div>
                <div className="mt-2.5 space-y-2">
                  {editingProduct.colors.map((color: ProductColor, idx: number) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="color"
                        value={color.hex}
                        onChange={(e) => {
                          const next = [...editingProduct.colors];
                          next[idx] = { ...color, hex: e.target.value };
                          setEditingProduct({ ...editingProduct, colors: next });
                        }}
                        className="h-8 w-9 cursor-pointer border border-stone-300"
                      />
                      <input
                        type="text"
                        value={color.nameUz}
                        placeholder="Rang (UZ)"
                        onChange={(e) => {
                          const next = [...editingProduct.colors];
                          next[idx] = { ...color, nameUz: e.target.value };
                          setEditingProduct({ ...editingProduct, colors: next });
                        }}
                        className="h-8 flex-1 border border-stone-300 px-2 text-xs"
                      />
                      <input
                        type="text"
                        value={color.nameRu}
                        placeholder="Цвет (RU)"
                        onChange={(e) => {
                          const next = [...editingProduct.colors];
                          next[idx] = { ...color, nameRu: e.target.value };
                          setEditingProduct({ ...editingProduct, colors: next });
                        }}
                        className="h-8 flex-1 border border-stone-300 px-2 text-xs"
                      />
                      {editingProduct.colors.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingProduct({
                              ...editingProduct,
                              colors: editingProduct.colors.filter(
                                (_, i) => i !== idx
                              ),
                            });
                          }}
                          className="p-1 text-stone-400 hover:text-[#D9480F]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-5 pt-1 text-xs font-medium text-stone-800">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={editingProduct.isNewCollection}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        isNewCollection: e.target.checked,
                      })
                    }
                  />
                  <span>Yangi kolleksiya</span>
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={editingProduct.isVisible !== false}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        isVisible: e.target.checked,
                      })
                    }
                  />
                  <span>Do‘konda ko‘rsatish</span>
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={editingProduct.inStock !== false}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        inStock: e.target.checked,
                      })
                    }
                  />
                  <span>Sotuvda mavjud</span>
                </label>
              </div>

              {productError && <p role="alert" className="text-sm text-red-700">{productError}</p>}
              <div className="flex justify-end gap-3 border-t border-stone-200 pt-4">
                <button
                  type="button"
                  onClick={() => { if (!savingProduct) setEditingProduct(null); }}
                  className="h-10 border border-stone-200 px-4 text-xs font-medium text-stone-700"
                >
                  {lang === 'ru' ? 'Отмена' : 'Bekor qilish'}
                </button>
                <button
                  type="submit"
                  disabled={savingProduct}
                  className="h-10 bg-[#D9480F] px-5 text-xs font-semibold text-white hover:bg-[#B83B0A] disabled:opacity-60"
                >
                  {lang === 'ru'
                    ? 'Подтвердить и обновить'
                    : 'Tasdiqlash va do‘konda chiqarish'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
