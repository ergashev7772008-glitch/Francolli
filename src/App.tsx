import {Studio,useFeed,Edition,track,Analytics} from './Atelier'
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  ExternalLink,
  Heart,
  MapPin,
  Minus,
  Phone,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import { AdminPanel, type LiveStorePayload } from './components/AdminPanel';
import { AtelierGarmentGraphic } from './components/AtelierGarmentGraphic';
import { CartCheckoutDrawer } from './components/CartCheckoutDrawer';
import { FavoritesDrawer } from './components/FavoritesDrawer';
import { LanguageToggle3D } from './components/LanguageToggle3D';
import { ProductCard } from './components/ProductCard';
import { ProductDetailModal } from './components/ProductDetailModal';
import {
  BRAND_LOGO_URL,
  DEFAULT_CATEGORY_CARDS,
  DEFAULT_STORE_SETTINGS,
  PRODUCTS,
} from './data/catalog';
import { TRANSLATIONS, type Lang } from './i18n/translations';
import type {
  CartItem,
  CategoryKey,
  Product,
  ProductColor,
} from './types';
import { formatUZS } from './utils/format';

const CART_STORAGE_KEY = 'francolli_cart_v1';
const FAVORITES_STORAGE_KEY = 'francolli_favorites_v1';
const LANG_STORAGE_KEY = 'francolli_lang_v1';

type PageView = 'home' | 'category' | 'favorites' | 'cart' | 'admin';

const Room = lazy(()=>import('./Room'))
export default function App() {
  const [room, setRoom] = useState(false)
  const [lang, setLang] = useState<Lang>(() => {
    try {
      const saved = localStorage.getItem(LANG_STORAGE_KEY);
      return saved === 'ru' ? 'ru' : 'uz';
    } catch {
      return 'uz';
    }
  });

  const [activeView, setActiveView] = useState<PageView>(() =>
    typeof window !== 'undefined' && window.location.hash === '#admin'
      ? 'admin'
      : 'home'
  );
  const [liveStore, setLiveStore] = useState<LiveStorePayload>({
    version: 0,
    products: PRODUCTS,
    categories: DEFAULT_CATEGORY_CARDS,
    settings: DEFAULT_STORE_SETTINGS,
  });
  const [categoryFilter, setCategoryFilter] = useState<CategoryKey>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'featured' | 'price-asc' | 'price-desc'>(
    'featured'
  );

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const raw = localStorage.getItem(CART_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as CartItem[]) : [];
    } catch {
      return [];
    }
  });

  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  const [selectedProduct, setSelectedProduct] = useState<{
    product: Product;
    color: ProductColor;
  } | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [favoritesOpen, setFavoritesOpen] = useState(false);
  const [toast, setToast] = useState<{
    message: string;
    actionType: 'cart' | 'favorites';
  } | null>(null);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  const t = TRANSLATIONS[lang];

  useEffect(() => {
    const handleQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () =>
      window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
  }, []);

  useEffect(() => {
    let active = true;

    const loadInitialStore = async () => {
      try {
        const res = await fetch('/api/store', { cache: 'no-store' });
        if (!res.ok) return;
        const data = (await res.json()) as LiveStorePayload;
        if (active && Array.isArray(data.products) && data.settings) {
          setLiveStore(data);
        }
      } catch {
        // Fallback to bundled defaults if server is restarting
      }
    };

    void loadInitialStore();

    const eventSource = new EventSource('/api/store/stream');
    const handleStoreUpdate = (event: MessageEvent<string>) => {
      try {
        const next = JSON.parse(event.data) as LiveStorePayload;
        if (active && Array.isArray(next.products) && next.settings) {
          setLiveStore(next);
        }
      } catch {
        // Ignore malformed SSE payload
      }
    };

    eventSource.addEventListener('store-update', handleStoreUpdate);

    return () => {
      active = false;
      eventSource.removeEventListener('store-update', handleStoreUpdate);
      eventSource.close();
    };
  }, []);

  useEffect(() => {
    const handleHashChange = () => {
      if (window.location.hash === '#admin') {
        setActiveView('admin');
      }
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // Ignore
    }
  }, [lang]);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore
    }
  }, [cart]);

  useEffect(() => {
    try {
      localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(favorites));
    } catch {
      // Ignore
    }
  }, [favorites]);

  const showToast = (message: string, actionType: 'cart' | 'favorites') => {
    setToast({ message, actionType });
    window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3200);
  };

  const handleAddToCart = (
    product: Product,
    size: string,
    color: ProductColor,
    quantity = 1,
    openCheckoutDirectly = false
  ) => {
    if (product.inStock===false||!product.sizes.includes(size)) return;
    track('add_to_cart',{currency:'UZS',value:product.price*quantity,items:[{item_id:product.id,quantity,price:product.price}]})

    const productName = lang === 'ru' ? product.nameRu : product.nameUz;
    const colorName = lang === 'ru' ? color.nameRu : color.nameUz;
    const key = `${product.id}__${size}__${color.nameUz}`;
    const isPrimaryPhotoColor =
      Boolean(color.image) || color.nameUz === product.colors[0]?.nameUz;
    const effectiveImage = color.image || product.image;

    setCart((prev) => {
      const existing = prev.find((item) => item.key === key);
      if (existing) {
        return prev.map((item) =>
          item.key === key
            ? { ...item, quantity: Math.min(20, item.quantity + quantity) }
            : item
        );
      }
      return [
        ...prev,
        {
          key,
          productId: product.id,
          productName,
          unitPrice: product.price,
          size,
          colorName,
          colorHex: color.hex,
          quantity,
          image: effectiveImage,
          illustrationType: product.illustrationType,
          isPrimaryPhotoColor,
        },
      ];
    });

    if (openCheckoutDirectly) {
      setCartOpen(true);
    } else {
      showToast(`${productName} (${size}) ${t.toastAdded}`, 'cart');
    }
  };

  const handleUpdateQty = (key: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.key === key ? { ...item, quantity: item.quantity + delta } : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const handleRemoveItem = (key: string) => {
    setCart((prev) => prev.filter((item) => item.key !== key));
  };

  const handleToggleFavorite = (productId: string) => {
    const isAlreadyFavorite = favorites.includes(productId);
    setFavorites((prev) =>
      isAlreadyFavorite
        ? prev.filter((id) => id !== productId)
        : [...prev, productId]
    );

    if (!isAlreadyFavorite) {
      const product = liveStore.products.find((p) => p.id === productId);
      if (product) {
        const productName = lang === 'ru' ? product.nameRu : product.nameUz;
        showToast(`${productName} ${t.toastFavoriteAdded}`, 'favorites');
      }
    }
  };

  const brandClickCountRef = useRef(0);
  const brandClickTimerRef = useRef<number | null>(null);

  const handleBrandSecretClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    brandClickCountRef.current += 1;
    if (brandClickTimerRef.current !== null) {
      window.clearTimeout(brandClickTimerRef.current);
    }
    if (brandClickCountRef.current >= 5) {
      brandClickCountRef.current = 0;
      brandClickTimerRef.current = null;
      navigateTo('admin');
      return;
    }
    brandClickTimerRef.current = window.setTimeout(() => {
      brandClickCountRef.current = 0;
      brandClickTimerRef.current = null;
    }, 2000);
  };

  const navigateTo = (view: PageView, category?: CategoryKey) => {
    if (category !== undefined) {
      setCategoryFilter(category);
      setSearchQuery('');
    }
    if (view !== 'admin' && window.location.hash === '#admin') {
      window.history.replaceState(
        null,
        '',
        window.location.pathname + window.location.search
      );
    }
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const visibleProducts = useMemo(
    () => liveStore.products.filter((p) => p.isVisible !== false),
    [liveStore.products]
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = visibleProducts.filter((p) => {
      if (categoryFilter === 'new') {
        if (!p.isNewCollection) return false;
      } else if (categoryFilter !== 'all' && p.category !== categoryFilter) {
        return false;
      }

      if (q) {
        const hay =
          `${p.nameUz} ${p.nameRu} ${p.categoryLabelUz} ${p.categoryLabelRu} ${p.sku} ${p.descriptionUz} ${p.descriptionRu}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });

    if (sortBy === 'price-asc') {
      return [...list].sort((a, b) => a.price - b.price);
    }
    if (sortBy === 'price-desc') {
      return [...list].sort((a, b) => b.price - a.price);
    }
    return list;
  }, [visibleProducts, categoryFilter, searchQuery, sortBy]);

  const favoriteProducts = useMemo(
    () => visibleProducts.filter((p) => favorites.includes(p.id)),
    [visibleProducts, favorites]
  );

  const storeSettings = liveStore.settings;
  const totalBagCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const feed=useFeed()
  const openPiece=(product:Product)=>{if(product.colors[0])setSelectedProduct({product,color:product.colors[0]})}
  const requested=useRef(new URLSearchParams(location.search).get('product'))
  useEffect(()=>{const p=visibleProducts.find(p=>p.id===requested.current);if(p&&activeView!=='admin'){requested.current=null;openPiece(p)}},[visibleProducts,activeView])
  useEffect(()=>{if(selectedProduct)track('view_item',{currency:'UZS',value:selectedProduct.product.price,items:[{item_id:selectedProduct.product.id}]})},[selectedProduct])
  useEffect(()=>{if(cartOpen)track('begin_checkout')},[cartOpen])
  useEffect(()=>{document.documentElement.lang=lang},[lang])
  const cartSubtotal = cart.reduce(
    (sum, item) => sum + item.unitPrice * item.quantity,
    0
  );
  const cartDelivery =
    cartSubtotal === 0 || cartSubtotal >= storeSettings.freeDeliveryThreshold
      ? 0
      : storeSettings.standardDeliveryFee;
  const cartTotal = cartSubtotal + cartDelivery;

  const entranceCategories = useMemo(
    () =>
      liveStore.categories
        .filter((cat) => cat.isVisible !== false)
        .map((cat) => ({
          key: cat.key,
          title: lang === 'ru' ? cat.titleRu : cat.titleUz,
          subtitle: lang === 'ru' ? cat.subtitleRu : cat.subtitleUz,
          image: cat.image,
          count:
            cat.key === 'new'
              ? visibleProducts.filter((p) => p.isNewCollection).length
              : visibleProducts.filter((p) => p.category === cat.key).length,
        })),
    [liveStore.categories, visibleProducts, lang]
  );

  const filterTabs: { key: CategoryKey; label: string }[] = [
    { key: 'all', label: t.catalog.tabs.all },
    { key: 'new', label: t.catalog.tabs.new },
    { key: 'clothing', label: t.catalog.tabs.clothing },
    { key: 'footwear', label: t.catalog.tabs.footwear },
    { key: 'accessories', label: t.catalog.tabs.accessories },
  ];

  const activeCategoryTitle =
    filterTabs.find((tab) => tab.key === categoryFilter)?.label ||
    t.catalog.title;

  return (
    <Studio.Provider value={feed}><div className="flex min-h-screen flex-col bg-white text-[#141413]">
      {gmpQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}
      {/* Top Bar Contract: Brand — Department Nav Links — 3D Language Toggle + Bag CTA */}
      <header className="sticky top-0 z-40 border-b border-stone-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-4 px-4 py-3 sm:gap-8 sm:px-8">
          <button
            type="button"
            onClick={() => navigateTo('home')}
            className="group flex items-center gap-2.5 text-left whitespace-nowrap shrink-0"
          >
            <span className="h-9 w-12 shrink-0 overflow-hidden border border-stone-200 bg-[#0D0D0D]">
              <img
                src={BRAND_LOGO_URL}
                alt="FRANCOLLI PREMIUM"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover object-[50%_55%]"
              />
            </span>
            <span
              onClick={handleBrandSecretClick}
              className="font-display text-lg font-bold tracking-tight text-stone-950 transition-colors group-hover:text-[#D9480F] sm:text-xl select-none"
            >
              {storeSettings.brand || t.brand}
            </span>
          </button>

          <nav className="hidden items-center gap-7 text-sm font-medium text-stone-600 md:flex">
            <button
              type="button"
              onClick={() => navigateTo('category', 'all')}
              className={`transition-colors whitespace-nowrap shrink-0 ${
                activeView === 'category'
                  ? 'font-semibold text-[#D9480F]'
                  : 'hover:text-[#D9480F]'
              }`}
            >
              {t.nav.products}
            </button>
            <button
              type="button"
              onClick={() => navigateTo('favorites')}
              className={`transition-colors whitespace-nowrap shrink-0 ${
                activeView === 'favorites'
                  ? 'font-semibold text-[#D9480F]'
                  : 'hover:text-[#D9480F]'
              }`}
            >
              {t.nav.favorites}
              {favorites.length > 0 && (
                <span className="ml-1 font-mono text-xs text-[#D9480F] tabular-nums">
                  ({favorites.length})
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => navigateTo('cart')}
              className={`transition-colors whitespace-nowrap shrink-0 ${
                activeView === 'cart'
                  ? 'font-semibold text-[#D9480F]'
                  : 'hover:text-[#D9480F]'
              }`}
            >
              {t.nav.cart}
              {totalBagCount > 0 && (
                <span className="ml-1 font-mono text-xs text-[#D9480F] tabular-nums">
                  ({totalBagCount})
                </span>
              )}
            </button>
          </nav>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <a
              href={storeSettings.telHref}
              aria-label={t.callLabel}
              className="inline-flex h-10 items-center gap-1.5 border border-stone-200 bg-white px-2.5 text-xs font-medium text-stone-900 transition-colors hover:border-[#D9480F] hover:text-[#D9480F] xl:px-3 whitespace-nowrap shrink-0"
            >
              <Phone className="h-3.5 w-3.5 text-[#D9480F]" />
              <span className="hidden font-mono tabular-nums xl:inline">
                {storeSettings.phone}
              </span>
            </a>

            <LanguageToggle3D lang={lang} onChange={setLang} />

            <button
              type="button"
              onClick={() => setFavoritesOpen(true)}
              aria-label={`${t.favoritesBtn} (${favorites.length})`}
              className="inline-flex h-10 items-center gap-1.5 border border-stone-200 bg-white px-2.5 text-xs font-medium text-stone-900 transition-colors hover:border-[#D9480F] hover:text-[#D9480F] sm:px-3.5 whitespace-nowrap shrink-0"
            >
              <Heart
                className={`h-4 w-4 ${
                  favorites.length > 0
                    ? 'fill-[#D9480F] text-[#D9480F]'
                    : 'text-stone-700'
                }`}
              />
              <span className="hidden sm:inline">{t.favoritesBtn}</span>
              <span className="font-mono tabular-nums">
                <span className="hidden sm:inline">· </span>
                {favorites.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setCartOpen(true)}
              aria-label={`${t.bag} (${totalBagCount})`}
              className="inline-flex h-10 items-center gap-1.5 bg-[#141413] px-3 text-xs font-medium text-white transition-colors hover:bg-[#D9480F] sm:px-4 whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="h-4 w-4" />
              <span className="hidden sm:inline">{t.bag}</span>
              <span className="font-mono tabular-nums">
                <span className="hidden sm:inline">· </span>
                {totalBagCount}
              </span>
            </button>
          </div>
        </div>

        {/* Mobile department links */}
        <nav className="flex items-center justify-around border-t border-stone-100 px-4 py-2 text-xs font-medium text-stone-600 md:hidden">
          <button
            type="button"
            onClick={() => navigateTo('category', 'all')}
            className={`transition-colors whitespace-nowrap ${
              activeView === 'category' ? 'font-semibold text-[#D9480F]' : ''
            }`}
          >
            {t.nav.products}
          </button>
          <button
            type="button"
            onClick={() => navigateTo('favorites')}
            className={`transition-colors whitespace-nowrap ${
              activeView === 'favorites' ? 'font-semibold text-[#D9480F]' : ''
            }`}
          >
            {t.nav.favorites}
            {favorites.length > 0 && (
              <span className="ml-1 font-mono text-[#D9480F] tabular-nums">
                ({favorites.length})
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => navigateTo('cart')}
            className={`transition-colors whitespace-nowrap ${
              activeView === 'cart' ? 'font-semibold text-[#D9480F]' : ''
            }`}
          >
            {t.nav.cart}
            {totalBagCount > 0 && (
              <span className="ml-1 font-mono text-[#D9480F] tabular-nums">
                ({totalBagCount})
              </span>
            )}
          </button>
        </nav>
      </header>
      {activeView !== 'admin' && <button className="block w-full bg-stone-900 py-3 text-sm text-white" onClick={()=>setRoom(true)}>
        {lang==='ru'?'Примерочная':'Kiyinish xonasi'} · 3D ↗
      </button>}
      {room && <Suspense fallback={<button className="fixed inset-0 z-50 bg-white" onClick={()=>setRoom(false)}>… ×</button>}>
        <Room lang={lang} products={visibleProducts} close={()=>setRoom(false)} add={handleAddToCart} cart={()=>setCartOpen(true)}/>
      </Suspense>}

      <main className="flex-1">{activeView!=="admin"&&<Analytics lang={lang}/>}
        {/* HOME VIEW: Large full-presence 4 category photos + single Tashkent branch */}
        {activeView === 'home' && (
          <>
            <Edition products={visibleProducts} lang={lang} settings={storeSettings} shop={()=>navigateTo('category','all')} open={openPiece} add={(p,s)=>handleAddToCart(p,s,p.colors[0],1,true)}/>
            <section className="bg-[#FAF9F7] py-4 sm:py-6">
              <div className="mx-auto max-w-[1440px] px-3 sm:px-6">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:gap-5">
                  {entranceCategories.map((cat) => (
                    <button
                      key={cat.key}
                      type="button"
                      onClick={() => navigateTo('category', cat.key)}
                      className="group relative min-h-[340px] w-full overflow-hidden bg-stone-900 text-left transition-all duration-300 hover:-translate-y-1 hover:shadow-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9480F] sm:min-h-[420px] lg:min-h-[500px] xl:min-h-[540px]"
                    >
                      <img
                        src={cat.image}
                        alt={cat.title}
                        referrerPolicy="no-referrer"
                        className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                      <div
                        className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent"
                        aria-hidden="true"
                      />
                      <div className="absolute inset-x-0 bottom-0 p-6 sm:p-9">
                        <div className="flex items-center justify-between gap-4">
                          <div>
                            <h2 className="font-display text-2xl font-semibold text-white sm:text-3xl lg:text-4xl">
                              {cat.title}
                            </h2>
                            <p className="mt-1.5 text-xs text-stone-200 sm:text-sm">
                              {cat.subtitle} · {cat.count}{' '}
                              {lang === 'ru' ? 'моделей' : 'ta'}
                            </p>
                          </div>
                          <span className="flex h-12 w-12 shrink-0 items-center justify-center bg-[#D9480F] text-white transition-transform duration-200 group-hover:translate-x-1">
                            <ArrowRight className="h-5 w-5" />
                          </span>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* Single Tashkent Branch + Interactive Yandex Map */}
            <section
              id="filiallar"
              className="border-t border-stone-200 bg-white py-12 sm:py-16"
            >
              <div className="mx-auto max-w-[1280px] px-4 sm:px-8">
                <div className="max-w-2xl">
                  <p className="text-xs font-medium uppercase tracking-widest text-stone-500">
                    {t.branches.kicker}
                  </p>
                  <h2 className="mt-2 font-display text-2xl font-semibold tracking-tight text-stone-950 sm:text-3xl">
                    {t.branches.title}
                  </h2>
                  <p className="mt-3 text-sm leading-relaxed text-stone-600">
                    {t.branches.subtitle}
                  </p>
                </div>

                <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
                  <div className="flex flex-col justify-between border border-stone-200 bg-[#FAF9F7] p-6 sm:p-8 lg:col-span-5">
                    <div>
                      <p className="text-xs font-medium text-[#D9480F]">
                        {t.branches.singleBadge} ·{' '}
                        {lang === 'ru'
                          ? storeSettings.districtRu
                          : storeSettings.districtUz}
                      </p>
                      <h3 className="mt-2 font-display text-xl font-semibold text-stone-950 sm:text-2xl">
                        {lang === 'ru'
                          ? storeSettings.branchNameRu
                          : storeSettings.branchNameUz}
                      </h3>
                      <div className="mt-5 space-y-3 text-sm text-stone-700">
                        <p className="flex items-start gap-2.5">
                          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#D9480F]" />
                          <span>
                            {lang === 'ru'
                              ? storeSettings.addressRu
                              : storeSettings.addressUz}
                          </span>
                        </p>
                        <p className="flex items-center gap-2.5">
                          <Clock className="h-4 w-4 shrink-0 text-stone-800" />
                          <span>
                            {lang === 'ru'
                              ? storeSettings.hoursRu
                              : storeSettings.hoursUz}
                          </span>
                        </p>
                        <p>
                          <a
                            href={storeSettings.telHref}
                            className="inline-flex items-center gap-2.5 font-mono text-sm font-semibold tabular-nums text-stone-900 transition-colors hover:text-[#D9480F]"
                          >
                            <Phone className="h-4 w-4 shrink-0 text-[#D9480F]" />
                            <span>{storeSettings.phone}</span>
                          </a>
                        </p>
                      </div>
                    </div>

                    <a
                      href={storeSettings.mapUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-6 inline-flex h-11 items-center justify-center gap-2 bg-[#D9480F] px-5 text-sm font-medium text-white transition-colors hover:bg-[#B83B0A]"
                    >
                      <MapPin className="h-4 w-4" />
                      <span>{t.branches.openMapBtn}</span>
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  </div>

                  <div className="min-h-[320px] overflow-hidden border border-stone-200 bg-[#F3F1ED] lg:col-span-7 lg:min-h-[380px]">
                    <iframe
                      src={`https://yandex.uz/map-widget/v1/?ll=${storeSettings.lon}%2C${storeSettings.lat}&pt=${storeSettings.lon}%2C${storeSettings.lat}%2Cpm2orgm&z=16`}
                      title={
                        lang === 'ru'
                          ? storeSettings.branchNameRu
                          : storeSettings.branchNameUz
                      }
                      className="h-full min-h-[320px] w-full border-0 lg:min-h-[380px]"
                      loading="lazy"
                      allowFullScreen
                    />
                  </div>
                </div>
              </div>
            </section>
          </>
        )}

        {/* CATEGORY / MAHSULOTLAR VIEW: Shows ONLY items of the clicked category */}
        {activeView === 'category' && (
          <section className="py-10 sm:py-14">
            <div className="mx-auto max-w-[1280px] px-4 sm:px-8">
              <button
                type="button"
                onClick={() => navigateTo('home')}
                className="inline-flex items-center gap-2 text-xs font-medium text-stone-600 transition-colors hover:text-[#D9480F]"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>{t.backToHome}</span>
              </button>

              <div className="mt-4 flex flex-col justify-between gap-6 border-b border-stone-200 pb-6 lg:flex-row lg:items-end">
                <div>
                  <p className="text-xs font-medium uppercase tracking-widest text-stone-500">
                    {t.catalog.kicker}
                  </p>
                  <h1 className="mt-1.5 font-display text-2xl font-semibold tracking-tight text-stone-950 sm:text-3xl">
                    {activeCategoryTitle}
                  </h1>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {filterTabs.map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setCategoryFilter(tab.key)}
                      className={`border px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        categoryFilter === tab.key
                          ? 'border-[#D9480F] bg-[#D9480F] text-white'
                          : 'border-stone-200 bg-white text-stone-700 hover:border-stone-400'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <p className="text-xs text-stone-500">
                  {t.catalog.showingPrefix}{' '}
                  <span className="font-mono font-medium tabular-nums text-stone-900">
                    {filteredProducts.length}
                  </span>{' '}
                  {t.catalog.showingSuffix}
                </p>

                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <div className="relative flex-1 sm:w-64">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={t.catalog.searchPlaceholder}
                      aria-label={t.catalog.searchAria}
                      className="h-10 w-full border border-stone-200 bg-white pl-9 pr-3 text-sm text-stone-900 outline-none transition-colors focus:border-stone-950"
                    />
                  </div>

                  <select
                    value={sortBy}
                    onChange={(e) =>
                      setSortBy(
                        e.target.value as 'featured' | 'price-asc' | 'price-desc'
                      )
                    }
                    aria-label="Sort"
                    className="h-10 border border-stone-200 bg-white px-3 text-xs font-medium text-stone-800 outline-none transition-colors focus:border-stone-950"
                  >
                    <option value="featured">{t.catalog.sortFeatured}</option>
                    <option value="price-asc">{t.catalog.sortAsc}</option>
                    <option value="price-desc">{t.catalog.sortDesc}</option>
                  </select>
                </div>
              </div>

              {filteredProducts.length === 0 ? (
                <div className="mt-8 flex flex-col items-center justify-center border border-dashed border-stone-200 bg-[#FAF9F7] px-6 py-16 text-center">
                  <p className="font-display text-lg font-medium text-stone-900">
                    {t.catalog.emptyTitle}
                  </p>
                  <p className="mt-1 text-sm text-stone-500">
                    {t.catalog.emptySub}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setCategoryFilter('all');
                      setSearchQuery('');
                    }}
                    className="mt-5 bg-stone-950 px-5 py-2.5 text-xs font-medium text-white transition-colors hover:bg-[#D9480F]"
                  >
                    {t.catalog.resetBtn}
                  </button>
                </div>
              ) : (
                <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 lg:gap-8">
                  {filteredProducts.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      lang={lang}
                      isFavorite={favorites.includes(product.id)}
                      onToggleFavorite={handleToggleFavorite}
                      onOpenDetail={(prod, activeColor) =>
                        setSelectedProduct({ product: prod, color: activeColor })
                      }
                      onQuickAdd={(prod, size, color) =>
                        handleAddToCart(prod, size, color, 1, false)
                      }
                    />
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {/* FAVORITES VIEW: Dedicated Sevimlilar Page */}
        {activeView === 'favorites' && (
          <section className="py-10 sm:py-14">
            <div className="mx-auto max-w-[1280px] px-4 sm:px-8">
              <button
                type="button"
                onClick={() => navigateTo('home')}
                className="inline-flex items-center gap-2 text-xs font-medium text-stone-600 transition-colors hover:text-[#D9480F]"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>{t.backToHome}</span>
              </button>

              <div className="mt-4 flex items-end justify-between gap-4 border-b border-stone-200 pb-5">
                <div>
                  <p className="text-xs font-medium uppercase tracking-widest text-stone-500">
                    {t.favoritesSection.kicker}
                  </p>
                  <h1 className="mt-1.5 font-display text-2xl font-semibold tracking-tight text-stone-950 sm:text-3xl">
                    {t.favoritesSection.title}{' '}
                    <span className="font-mono text-lg text-[#D9480F] tabular-nums">
                      ({favoriteProducts.length})
                    </span>
                  </h1>
                </div>
              </div>

              {favoriteProducts.length === 0 ? (
                <div className="mt-8 flex flex-col items-center justify-center border border-dashed border-stone-200 bg-[#FAF9F7] px-6 py-16 text-center">
                  <Heart className="h-9 w-9 text-stone-300" />
                  <p className="mt-3 font-display text-base font-medium text-stone-900">
                    {t.favoritesSection.emptyTitle}
                  </p>
                  <p className="mt-1 max-w-md text-sm text-stone-500">
                    {t.favoritesSection.emptySub}
                  </p>
                  <button
                    type="button"
                    onClick={() => navigateTo('category', 'all')}
                    className="mt-5 bg-[#D9480F] px-5 py-2.5 text-xs font-medium text-white transition-colors hover:bg-[#B83B0A]"
                  >
                    {t.nav.products}
                  </button>
                </div>
              ) : (
                <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 lg:gap-8">
                  {favoriteProducts.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      lang={lang}
                      isFavorite={true}
                      onToggleFavorite={handleToggleFavorite}
                      onOpenDetail={(prod, activeColor) =>
                        setSelectedProduct({ product: prod, color: activeColor })
                      }
                      onQuickAdd={(prod, size, color) =>
                        handleAddToCart(prod, size, color, 1, false)
                      }
                    />
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {/* CART VIEW: Dedicated Savat Page */}
        {activeView === 'cart' && (
          <section className="py-10 sm:py-14">
            <div className="mx-auto max-w-[1280px] px-4 sm:px-8">
              <button
                type="button"
                onClick={() => navigateTo('home')}
                className="inline-flex items-center gap-2 text-xs font-medium text-stone-600 transition-colors hover:text-[#D9480F]"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>{t.backToHome}</span>
              </button>

              <div className="mt-4 flex flex-col justify-between gap-4 border-b border-stone-200 pb-5 sm:flex-row sm:items-end">
                <div>
                  <p className="text-xs font-medium uppercase tracking-widest text-stone-500">
                    {t.cartSection.kicker}
                  </p>
                  <h1 className="mt-1.5 font-display text-2xl font-semibold tracking-tight text-stone-950 sm:text-3xl">
                    {t.cartSection.title}{' '}
                    <span className="font-mono text-lg text-[#D9480F] tabular-nums">
                      ({totalBagCount})
                    </span>
                  </h1>
                </div>

                {cart.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setCartOpen(true)}
                    className="inline-flex h-11 items-center gap-2 bg-[#D9480F] px-6 text-sm font-medium text-white transition-colors hover:bg-[#B83B0A] whitespace-nowrap shrink-0"
                  >
                    <span>{t.cartSection.checkoutBtn}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                )}
              </div>

              {cart.length === 0 ? (
                <div className="mt-8 flex flex-col items-center justify-center border border-dashed border-stone-200 bg-[#FAF9F7] px-6 py-16 text-center">
                  <ShoppingBag className="h-9 w-9 text-stone-300" />
                  <p className="mt-3 font-display text-base font-medium text-stone-900">
                    {t.cartSection.emptyTitle}
                  </p>
                  <p className="mt-1 max-w-md text-sm text-stone-500">
                    {t.cartSection.emptySub}
                  </p>
                  <button
                    type="button"
                    onClick={() => navigateTo('category', 'all')}
                    className="mt-5 bg-[#D9480F] px-5 py-2.5 text-xs font-medium text-white transition-colors hover:bg-[#B83B0A]"
                  >
                    {t.nav.products}
                  </button>
                </div>
              ) : (
                <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
                  <div className="divide-y divide-stone-200 border border-stone-200 lg:col-span-8">
                    {cart.map((item) => {
                      const showPhoto = Boolean(
                        item.image && item.isPrimaryPhotoColor !== false
                      );
                      return (
                        <div
                          key={item.key}
                          className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center"
                        >
                          <div className="flex items-center gap-4">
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
                          <div>
                            <h3 className="font-display text-base font-semibold text-stone-950">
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
                        </div>

                        <div className="flex items-center justify-between gap-4 sm:justify-end">
                          <div className="flex items-center border border-stone-200">
                            <button
                              type="button"
                              onClick={() => handleUpdateQty(item.key, -1)}
                              className="flex h-8 w-8 items-center justify-center text-stone-700 hover:bg-stone-100"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="w-8 text-center font-mono text-xs font-medium tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleUpdateQty(item.key, 1)}
                              className="flex h-8 w-8 items-center justify-center text-stone-700 hover:bg-stone-100"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          <span className="min-w-[110px] text-right font-mono text-sm font-semibold tabular-nums text-stone-950">
                            {formatUZS(item.unitPrice * item.quantity, lang)}
                          </span>

                          <button
                            type="button"
                            onClick={() => handleRemoveItem(item.key)}
                            aria-label={item.productName}
                            className="p-1.5 text-stone-400 transition-colors hover:text-[#D9480F]"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                      );
                    })}
                  </div>

                  <div className="flex flex-col justify-between border border-stone-200 bg-[#FAF9F7] p-6 lg:col-span-4">
                    <div className="space-y-2.5 text-sm">
                      <div className="flex justify-between text-stone-600">
                        <span>
                          {t.cart.itemsCountLabel} ({totalBagCount}{' '}
                          {t.cart.piece})
                        </span>
                        <span className="font-mono tabular-nums">
                          {formatUZS(cartSubtotal, lang)}
                        </span>
                      </div>
                      <div className="flex justify-between text-stone-600">
                        <span>{t.cart.deliveryLabel}</span>
                        <span className="font-mono tabular-nums">
                          {cartDelivery === 0
                            ? t.cart.freeLabel
                            : formatUZS(cartDelivery, lang)}
                        </span>
                      </div>
                      <div className="flex justify-between border-t border-stone-200 pt-3 text-base font-semibold text-stone-950">
                        <span>{t.cart.totalLabel}</span>
                        <span className="font-mono tabular-nums">
                          {formatUZS(cartTotal, lang)}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setCartOpen(true)}
                      className="mt-6 flex h-12 w-full items-center justify-center gap-2 bg-[#D9480F] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#B83B0A]"
                    >
                      <span>{t.cartSection.checkoutBtn}</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>
        )}
        {/* ADMIN PANEL VIEW */}
        {activeView === 'admin' && (
          <AdminPanel
            lang={lang}
            store={liveStore}
            onStoreUpdate={setLiveStore}
            onBackToStore={() => navigateTo('home')}
          />
        )}
      </main>

      {/* Editorial Footer */}
      <footer className="border-t border-stone-800 bg-[#141413] py-10 text-stone-300">
        <div className="mx-auto flex max-w-[1280px] flex-col justify-between gap-6 px-4 sm:flex-row sm:items-center sm:px-8">
          <div className="flex items-center gap-4">
            <div className="h-20 w-28 shrink-0 overflow-hidden border border-stone-800 bg-[#0D0D0D] sm:h-24 sm:w-36">
              <img
                src={BRAND_LOGO_URL}
                alt="FRANCOLLI PREMIUM"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover object-[50%_55%]"
              />
            </div>
            <div>
              <span
                onClick={handleBrandSecretClick}
                className="font-display text-lg font-bold tracking-tight text-white cursor-default select-none"
              >
                {storeSettings.brand || t.brand}
              </span>
              <p className="mt-1.5 text-xs text-stone-400">
                <a
                  href={storeSettings.mapUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="transition-colors hover:text-white"
                >
                  {lang === 'ru'
                    ? `${storeSettings.districtRu}, ${storeSettings.addressRu}`
                    : `${storeSettings.districtUz}, ${storeSettings.addressUz}`}
                </a>
              </p>
              <p className="mt-1">
                <a
                  href={storeSettings.telHref}
                  className="inline-flex items-center gap-1.5 font-mono text-xs font-medium tabular-nums text-stone-200 transition-colors hover:text-[#FF922B]"
                >
                  <Phone className="h-3.5 w-3.5 text-[#D9480F]" />
                  <span>{storeSettings.phone}</span>
                </a>
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs text-stone-400">
            <button
              type="button"
              onClick={() => navigateTo('category', 'all')}
              className="hover:text-white"
            >
              {t.nav.products}
            </button>
            <button
              type="button"
              onClick={() => navigateTo('favorites')}
              className="hover:text-white"
            >
              {t.nav.favorites}
            </button>
            <button
              type="button"
              onClick={() => navigateTo('cart')}
              className="hover:text-white"
            >
              {t.nav.cart}
            </button>
            <span>© 2026 {storeSettings.brand || t.brand}</span>
          </div>
        </div>
      </footer>

      <ProductDetailModal
        product={
          selectedProduct
            ? visibleProducts.find((p) => p.id === selectedProduct.product.id) ||
              selectedProduct.product
            : null
        }
        lang={lang}
        initialColor={selectedProduct?.color}
        isFavorite={
          selectedProduct ? favorites.includes(selectedProduct.product.id) : false
        }
        onToggleFavorite={handleToggleFavorite}
        onClose={()=>{setSelectedProduct(null);requested.current=null;const u=new URL(location.href);u.searchParams.delete('product');history.replaceState(null,'',u)}}
        onAddToCart={handleAddToCart}
      />

      <FavoritesDrawer
        isOpen={favoritesOpen}
        lang={lang}
        products={favoriteProducts}
        onClose={() => setFavoritesOpen(false)}
        onRemoveFavorite={handleToggleFavorite}
        onOpenDetail={(prod, activeColor) =>
          setSelectedProduct({ product: prod, color: activeColor })
        }
        onQuickAdd={(prod, size, color) =>
          handleAddToCart(prod, size, color, 1, false)
        }
        onOpenFullPage={() => navigateTo('favorites')}
      />

      <CartCheckoutDrawer products={visibleProducts} openPiece={openPiece} pickupAddress={lang==='ru'?storeSettings.addressRu:storeSettings.addressUz}
        isOpen={cartOpen}
        lang={lang}
        storeLat={storeSettings.lat}
        storeLon={storeSettings.lon}
        freeDeliveryThreshold={storeSettings.freeDeliveryThreshold}
        standardDeliveryFee={storeSettings.standardDeliveryFee}
        onClose={() => setCartOpen(false)}
        items={cart}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onClearCart={() => setCart([])}
      />

      {toast && (
        <div
          role="status"
          className="fixed bottom-20 right-4 left-4 z-50 flex items-center justify-between gap-4 border border-stone-800 bg-[#141413] px-4 py-3 text-xs text-white shadow-xl sm:left-auto sm:right-5 md:bottom-5"
        >
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={() => {
              const target = toast.actionType;
              setToast(null);
              if (target === 'favorites') {
                setFavoritesOpen(true);
              } else {
                setCartOpen(true);
              }
            }}
            className="font-semibold text-[#FF922B] underline-offset-4 hover:underline whitespace-nowrap shrink-0"
          >
            {toast.actionType === 'favorites'
              ? t.toastFavoriteAction
              : t.toastAction}
          </button>
        </div>
      )}
      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-40 grid grid-cols-4 border-t border-stone-200 bg-white/95 backdrop-blur-sm md:hidden"
      >
        <button
          type="button"
          onClick={() => navigateTo('home')}
          className={`flex flex-col items-center justify-center py-2.5 text-[11px] font-medium transition-colors ${
            activeView === 'home' ? 'text-[#D9480F]' : 'text-stone-600'
          }`}
        >
          <span className="truncate">{t.brand}</span>
        </button>
        <button
          type="button"
          onClick={() => navigateTo('category', 'all')}
          className={`flex flex-col items-center justify-center py-2.5 text-[11px] font-medium transition-colors ${
            activeView === 'category' ? 'text-[#D9480F]' : 'text-stone-600'
          }`}
        >
          <span className="truncate">{t.nav.products}</span>
        </button>
        <button
          type="button"
          onClick={() => navigateTo('favorites')}
          className={`flex flex-col items-center justify-center py-2.5 text-[11px] font-medium transition-colors ${
            activeView === 'favorites' ? 'text-[#D9480F]' : 'text-stone-600'
          }`}
        >
          <span className="truncate">
            {t.nav.favorites}
            {favorites.length > 0 ? ` (${favorites.length})` : ''}
          </span>
        </button>
        <button
          type="button"
          onClick={() => navigateTo('cart')}
          className={`flex flex-col items-center justify-center py-2.5 text-[11px] font-medium transition-colors ${
            activeView === 'cart' ? 'text-[#D9480F]' : 'text-stone-600'
          }`}
        >
          <span className="truncate">
            {t.nav.cart}
            {totalBagCount > 0 ? ` (${totalBagCount})` : ''}
          </span>
        </button>
      </nav>
    </div></Studio.Provider>
  );
}
