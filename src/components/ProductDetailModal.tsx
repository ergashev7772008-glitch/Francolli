import { useEffect, useState } from 'react';
import { departmentLabel, fittingSlot } from '../departments';
import { Heart, Minus, Plus, ShieldCheck, Shirt, Truck, X } from 'lucide-react';
import { TRANSLATIONS, type Lang } from '../i18n/translations';
import type { Product, ProductColor } from '../types';
import { formatUZS } from '../utils/format';
import { AtelierGarmentGraphic } from './AtelierGarmentGraphic';

interface ProductDetailModalProps {
  product: Product | null;
  lang: Lang;
  initialColor?: ProductColor;
  isFavorite: boolean;
  onToggleFavorite: (productId: string) => void;
  onClose: () => void;
  onTry: (product: Product, color: ProductColor, size: string) => void;
  onAddToCart: (
    product: Product,
    size: string,
    color: ProductColor,
    quantity: number,
    openCheckoutDirectly?: boolean
  ) => void;
}

export function ProductDetailModal({
  product,
  lang,
  initialColor,
  isFavorite,
  onToggleFavorite,
  onClose,
  onAddToCart,
  onTry,
}: ProductDetailModalProps) {
  const [selectedSize, setSelectedSize] = useState<string>('');
  const [selectedColor, setSelectedColor] = useState<ProductColor | null>(null);
  const [quantity, setQuantity] = useState<number>(1);
  const [imageError, setImageError] = useState<boolean>(false);

  useEffect(() => {
    if (!product) return;
    setSelectedSize(
      product.sizes[Math.min(1, product.sizes.length - 1)] || product.sizes[0]
    );
    setSelectedColor(initialColor || product.colors[0]);
    setQuantity(1);
    setImageError(false);
  }, [product, initialColor]);

  useEffect(() => {
    if (!product) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [product, onClose]);

  if (!product) return null;

  const t = TRANSLATIONS[lang];
  const name = lang === 'ru' ? product.nameRu : product.nameUz;
  const categoryLabel = departmentLabel(product, lang);
  const tag = lang === 'ru' ? product.tagRu : product.tagUz;
  const fabric = lang === 'ru' ? product.fabricRu : product.fabricUz;
  const fit = lang === 'ru' ? product.fitRu : product.fitUz;
  const description =
    lang === 'ru' ? product.descriptionRu : product.descriptionUz;

  const activeColor = selectedColor || product.colors[0];
  const activeColorName =
    lang === 'ru' ? activeColor.nameRu : activeColor.nameUz;
  const isOutOfStock = product.inStock === false;

  const isPrimaryPhotoColor =
    Boolean(activeColor.image) ||
    activeColor.nameUz === product.colors[0]?.nameUz;
  const displayImage = activeColor.image || product.image;
  const showPhoto = Boolean(displayImage && !imageError && isPrimaryPhotoColor);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdp-title"
    >
      <div
        className="relative grid max-h-[92vh] w-full max-w-4xl grid-cols-1 overflow-y-auto bg-white shadow-2xl md:grid-cols-12"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label={t.pdp.close}
          className="absolute right-4 top-4 z-10 flex h-10 w-10 items-center justify-center border border-stone-200 bg-white/95 text-stone-700 transition-colors hover:bg-stone-100 hover:text-stone-950"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="border-b border-stone-100 bg-white md:col-span-6 md:border-b-0 md:border-r">
          <div className="relative aspect-[4/3] w-full overflow-hidden md:sticky md:top-0 md:aspect-auto md:h-full md:min-h-[460px]">
            {showPhoto && displayImage ? (
              <img
                src={displayImage}
                alt={`${name} — ${activeColorName}`}
                referrerPolicy="no-referrer"
                onError={() => setImageError(true)}
                className="h-full w-full object-contain p-4"
              />
            ) : (
              <AtelierGarmentGraphic
                type={product.illustrationType || 'shirt'}
                colorHex={activeColor.hex}
                label={`${name} — ${activeColorName}`}
              />
            )}

            {!showPhoto && product.image && (
              <span className="pointer-events-none absolute left-4 top-4 border border-stone-200 bg-white/95 px-2.5 py-1 text-xs font-medium text-stone-800">
                {t.catalog.colorPreviewNote}: {activeColorName}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-col justify-between p-6 sm:p-8 md:col-span-6">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-stone-500">
              <span>{t.brand}</span>
              <span aria-hidden="true">·</span>
              <span>{categoryLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{product.sku}</span>
            </div>

            <h2
              id="pdp-title"
              className="mt-2 font-display text-2xl font-semibold tracking-tight text-stone-950 sm:text-3xl"
            >
              {name}
            </h2>

            <div className="mt-3 flex items-baseline gap-3">
              <span className="font-mono text-xl font-semibold tabular-nums text-stone-950">
                {formatUZS(product.price, lang)}
              </span>
              {product.oldPrice && (
                <span className="font-mono text-sm tabular-nums text-stone-400 line-through">
                  {formatUZS(product.oldPrice, lang)}
                </span>
              )}
              {isOutOfStock ? (
                <span className="text-xs font-medium text-stone-500">
                  {t.catalog.outOfStock}
                </span>
              ) : (
                tag && (
                  <span className="text-xs font-medium text-[#D9480F]">
                    {tag}
                  </span>
                )
              )}
            </div>

            <p className="mt-4 text-sm leading-relaxed text-stone-600">
              {description}
            </p>

            <div className="mt-6">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-stone-800">{t.pdp.color}</span>
                <span className="text-stone-500">{activeColorName}</span>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-2.5">
                {product.colors.map((color) => {
                  const active = color.nameUz === activeColor.nameUz;
                  const cName = lang === 'ru' ? color.nameRu : color.nameUz;
                  return (
                    <button
                      key={color.nameUz}
                      type="button"
                      onClick={() => setSelectedColor(color)}
                      className={`flex h-9 items-center gap-2 border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'border-stone-950 bg-stone-950 text-white'
                          : 'border-stone-200 bg-white text-stone-700 hover:border-stone-400'
                      }`}
                    >
                      <span
                        className="h-3.5 w-3.5 rounded-full border border-black/20"
                        style={{ backgroundColor: color.hex }}
                      />
                      <span>{cName}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-6">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-stone-800">
                  {t.pdp.selectSize}
                </span>
                <span className="text-stone-500">{fit}</span>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {product.sizes.map((size) => {
                  const active = selectedSize === size;
                  return (
                    <button
                      key={size}
                      type="button"
                      onClick={() => setSelectedSize(size)}
                      className={`min-w-[46px] border px-3 py-2 font-mono text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'border-stone-950 bg-stone-950 text-white'
                          : 'border-stone-200 bg-white text-stone-800 hover:border-stone-400'
                      }`}
                    >
                      {size}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-6 flex items-center gap-4">
              <div className="flex items-center border border-stone-200">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="flex h-10 w-10 items-center justify-center text-stone-700 transition-colors hover:bg-stone-100"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="w-10 text-center font-mono text-sm font-medium tabular-nums">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                  className="flex h-10 w-10 items-center justify-center text-stone-700 transition-colors hover:bg-stone-100"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => onToggleFavorite(product.id)}
                className={`flex h-10 items-center gap-2 border px-4 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  isFavorite
                    ? 'border-[#D9480F] bg-orange-50 text-[#D9480F]'
                    : 'border-stone-200 bg-white text-stone-700 hover:border-stone-400'
                }`}
              >
                <Heart
                  className={`h-4 w-4 ${
                    isFavorite ? 'fill-[#D9480F] text-[#D9480F]' : ''
                  }`}
                />
                <span>{isFavorite ? t.pdp.saved : t.pdp.save}</span>
              </button>
            </div>

            {!isOutOfStock && fittingSlot(product) >= 0 && (
              <button type="button" className="tryProduct" onClick={() => {
                onClose();
                onTry(product, activeColor, selectedSize);
              }}>
                <Shirt size={16} />{lang === 'ru' ? 'Примерить' : 'Kiyib ko‘rish'}
              </button>
            )}
            <div className="mt-6 space-y-2 border-t border-stone-200 pt-4 text-xs text-stone-600">
              <p>
                <span className="font-medium text-stone-900">
                  {t.pdp.fabricLabel}{' '}
                </span>
                {fabric}
              </p>
              <div className="flex flex-wrap items-center gap-4 pt-1 text-stone-500">
                <span className="inline-flex items-center gap-1.5">
                  <Truck className="h-3.5 w-3.5 text-stone-800" />
                  {t.pdp.deliveryNote}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-stone-800" />
                  {t.pdp.exchangeNote}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-3 border-t border-stone-200 pt-5 sm:grid-cols-2">
            <button
              type="button"
              disabled={isOutOfStock}
              onClick={() => {
                onAddToCart(product, selectedSize, activeColor, quantity, false);
                onClose();
              }}
              className="flex h-11 items-center justify-center border border-stone-950 bg-white px-5 text-sm font-medium text-stone-950 transition-colors hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
            >
              {isOutOfStock ? t.catalog.outOfStock : t.pdp.addToBag}
            </button>
            <button
              type="button"
              disabled={isOutOfStock}
              onClick={() => {
                onAddToCart(product, selectedSize, activeColor, quantity, true);
                onClose();
              }}
              className="flex h-11 items-center justify-center bg-[#D9480F] px-5 text-sm font-medium text-white transition-colors hover:bg-[#B83B0A] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
            >
              {t.pdp.orderNow}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
