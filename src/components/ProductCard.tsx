import { useEffect, useState } from 'react';
import { Heart, Plus } from 'lucide-react';
import { TRANSLATIONS, type Lang } from '../i18n/translations';
import type { Product, ProductColor } from '../types';
import { formatUZS } from '../utils/format';
import { AtelierGarmentGraphic } from './AtelierGarmentGraphic';

interface ProductCardProps {
  product: Product;
  lang: Lang;
  isFavorite: boolean;
  onToggleFavorite: (productId: string) => void;
  onOpenDetail: (product: Product, activeColor: ProductColor) => void;
  onQuickAdd: (product: Product, size: string, color: ProductColor) => void;
}

export function ProductCard({
  product,
  lang,
  isFavorite,
  onToggleFavorite,
  onOpenDetail,
  onQuickAdd,
}: ProductCardProps) {
  const [selectedColor, setSelectedColor] = useState<ProductColor>(
    product.colors[0]
  );
  const [selectedSize, setSelectedSize] = useState<string>(
    product.sizes[Math.min(1, product.sizes.length - 1)] || product.sizes[0]
  );
  const [imageError, setImageError] = useState(false);

  useEffect(() => {
    setSelectedColor((prev) => {
      const stillExists = product.colors.find((c) => c.nameUz === prev.nameUz);
      return stillExists || product.colors[0];
    });
    setSelectedSize((prev) => {
      if (product.sizes.includes(prev)) return prev;
      return (
        product.sizes[Math.min(1, product.sizes.length - 1)] || product.sizes[0]
      );
    });
    setImageError(false);
  }, [product]);

  const t = TRANSLATIONS[lang];
  const name = lang === 'ru' ? product.nameRu : product.nameUz;
  const categoryLabel =
    lang === 'ru' ? product.categoryLabelRu : product.categoryLabelUz;
  const tag = lang === 'ru' ? product.tagRu : product.tagUz;
  const colorName =
    lang === 'ru' ? selectedColor.nameRu : selectedColor.nameUz;

  const isOutOfStock = product.inStock === false;
  const isPrimaryPhotoColor =
    Boolean(selectedColor.image) ||
    selectedColor.nameUz === product.colors[0]?.nameUz;
  const displayImage = selectedColor.image || product.image;
  const showPhoto = Boolean(displayImage && !imageError && isPrimaryPhotoColor);

  return (
    <article className="group flex flex-col justify-between border border-stone-200/90 bg-white transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_28px_rgba(20,20,19,0.06)]">
      <div>
        <div className="relative aspect-[4/3] w-full overflow-hidden border-b border-stone-100 bg-white">
          <button
            type="button"
            onClick={() => onOpenDetail(product, selectedColor)}
            aria-label={name}
            className="block h-full w-full text-left"
          >
            {showPhoto && displayImage ? (
              <img
                src={displayImage}
                alt={`${name} — ${colorName}`}
                referrerPolicy="no-referrer"
                onError={() => setImageError(true)}
                className="h-full w-full object-contain p-2 transition-transform duration-300 group-hover:scale-[1.03]"
              />
            ) : (
              <AtelierGarmentGraphic
                type={product.illustrationType || 'shirt'}
                colorHex={selectedColor.hex}
                label={`${name} — ${colorName}`}
              />
            )}
          </button>

          {!showPhoto && product.image && (
            <span className="pointer-events-none absolute left-3 top-3 border border-stone-200/90 bg-white/90 px-2 py-0.5 text-[11px] font-medium text-stone-700">
              {colorName}
            </span>
          )}

          <button
            type="button"
            onClick={() => onToggleFavorite(product.id)}
            aria-label={isFavorite ? t.pdp.saved : t.pdp.save}
            className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center bg-white/90 text-stone-700 transition-colors hover:bg-white hover:text-[#D9480F]"
          >
            <Heart
              className={`h-4 w-4 ${
                isFavorite ? 'fill-[#D9480F] text-[#D9480F]' : ''
              }`}
            />
          </button>
        </div>

        <div className="p-5 pb-3">
          <div className="flex items-center justify-between gap-2 text-xs text-stone-500">
            <span className="truncate">
              {categoryLabel} · {product.sku}
            </span>
            {isOutOfStock ? (
              <span className="shrink-0 font-medium text-stone-500">
                {t.catalog.outOfStock}
              </span>
            ) : (
              tag && (
                <span className="shrink-0 font-medium text-[#D9480F]">
                  {tag}
                </span>
              )
            )}
          </div>

          <h3 className="mt-1.5 font-display text-base font-semibold leading-snug text-stone-950">
            <button
              type="button"
              onClick={() => onOpenDetail(product, selectedColor)}
              className="text-left transition-colors hover:text-[#D9480F]"
            >
              {name}
            </button>
          </h3>

          {/* Color indicator dots synced directly with garment visual */}
          <div className="mt-3 flex items-center gap-2">
            {product.colors.map((color) => {
              const active = color.nameUz === selectedColor.nameUz;
              const cLabel = lang === 'ru' ? color.nameRu : color.nameUz;
              return (
                <button
                  key={color.nameUz}
                  type="button"
                  title={cLabel}
                  aria-label={cLabel}
                  aria-pressed={active}
                  onClick={() => setSelectedColor(color)}
                  className={`h-4 w-4 rounded-full border transition-transform ${
                    active
                      ? 'scale-110 border-stone-950 ring-1 ring-stone-950 ring-offset-2'
                      : 'border-black/25 hover:scale-105'
                  }`}
                  style={{ backgroundColor: color.hex }}
                />
              );
            })}
            <span className="ml-1 truncate text-xs text-stone-600">
              {colorName}
            </span>
          </div>

          {/* Direct size selector on product card */}
          <div className="mt-3.5">
            <p className="text-[11px] font-medium text-stone-500">
              {t.catalog.sizeLabel}
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {product.sizes.map((size) => {
                const active = selectedSize === size;
                return (
                  <button
                    key={size}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedSize(size)}
                    className={`min-w-[34px] border px-2 py-1 font-mono text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'border-stone-950 bg-stone-950 text-white'
                        : 'border-stone-200 bg-white text-stone-700 hover:border-stone-400'
                    }`}
                  >
                    {size}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-stone-100 px-5 py-4">
        <div className="min-w-0">
          <p className="font-mono text-[15px] font-semibold tabular-nums text-stone-950">
            {formatUZS(product.price, lang)}
          </p>
          {product.oldPrice && (
            <p className="font-mono text-xs tabular-nums text-stone-400 line-through">
              {formatUZS(product.oldPrice, lang)}
            </p>
          )}
        </div>

        <button
          type="button"
          disabled={isOutOfStock}
          onClick={() => onQuickAdd(product, selectedSize, selectedColor)}
          className="inline-flex h-10 items-center gap-1.5 bg-stone-950 px-3.5 text-xs font-medium text-white transition-colors hover:bg-[#D9480F] disabled:cursor-not-allowed disabled:bg-stone-300 disabled:text-stone-600 whitespace-nowrap shrink-0"
        >
          {!isOutOfStock && <Plus className="h-3.5 w-3.5" />}
          <span>
            {isOutOfStock
              ? t.catalog.outOfStock
              : `${t.catalog.addToBagShort} (${selectedSize})`}
          </span>
        </button>
      </div>
    </article>
  );
}
