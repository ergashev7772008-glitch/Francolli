import { useEffect, useState } from 'react';
import { Heart, ShoppingBag, Trash2, X } from 'lucide-react';
import { TRANSLATIONS, type Lang } from '../i18n/translations';
import type { Product, ProductColor } from '../types';
import { formatUZS } from '../utils/format';
import { AtelierGarmentGraphic } from './AtelierGarmentGraphic';

interface FavoritesDrawerProps {
  isOpen: boolean;
  lang: Lang;
  products: Product[];
  onClose: () => void;
  onRemoveFavorite: (productId: string) => void;
  onOpenDetail: (product: Product, color: ProductColor) => void;
  onQuickAdd: (product: Product, size: string, color: ProductColor) => void;
  onOpenFullPage: () => void;
}

export function FavoritesDrawer({
  isOpen,
  lang,
  products,
  onClose,
  onRemoveFavorite,
  onOpenDetail,
  onQuickAdd,
  onOpenFullPage,
}: FavoritesDrawerProps) {
  const t = TRANSLATIONS[lang];
  const [selectedSizes, setSelectedSizes] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="favorites-drawer-title"
    >
      <div
        className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-stone-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Heart className="h-5 w-5 fill-[#D9480F] text-[#D9480F]" />
            <h2
              id="favorites-drawer-title"
              className="font-display text-lg font-semibold text-stone-950"
            >
              {t.favoritesSection.title}
            </h2>
            {products.length > 0 && (
              <span className="font-mono text-xs text-stone-500 tabular-nums">
                ({products.length})
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.pdp.close}
            className="flex h-10 w-10 items-center justify-center text-stone-600 transition-colors hover:bg-stone-100 hover:text-stone-950"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {products.length === 0 ? (
            <div className="flex h-64 flex-col items-center justify-center border border-dashed border-stone-200 px-6 text-center">
              <Heart className="h-9 w-9 text-stone-300" />
              <p className="mt-3 font-display text-base font-medium text-stone-900">
                {t.favoritesSection.emptyTitle}
              </p>
              <p className="mt-1 text-sm text-stone-500">
                {t.favoritesSection.emptySub}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-stone-200 border-y border-stone-200">
              {products.map((product) => {
                const name = lang === 'ru' ? product.nameRu : product.nameUz;
                const categoryLabel =
                  lang === 'ru'
                    ? product.categoryLabelRu
                    : product.categoryLabelUz;
                const defaultColor = product.colors[0];
                const defaultSize =
                  selectedSizes[product.id] ||
                  product.sizes[Math.min(1, product.sizes.length - 1)] ||
                  product.sizes[0];
                const isOutOfStock = product.inStock === false;

                return (
                  <div key={product.id} className="flex gap-4 py-4">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenDetail(product, defaultColor);
                      }}
                      className="h-24 w-24 shrink-0 overflow-hidden bg-[#F3F1ED]"
                    >
                      {product.image ? (
                        <img
                          src={product.image}
                          alt={name}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <AtelierGarmentGraphic
                          type={product.illustrationType || 'shirt'}
                          colorHex={defaultColor.hex}
                          label={name}
                        />
                      )}
                    </button>

                    <div className="flex flex-1 flex-col justify-between">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-[11px] font-medium text-stone-500">
                            {categoryLabel}
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenDetail(product, defaultColor);
                            }}
                            className="mt-0.5 text-left text-sm font-semibold text-stone-950 hover:text-[#D9480F]"
                          >
                            {name}
                          </button>
                          <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-stone-950">
                            {formatUZS(product.price, lang)}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => onRemoveFavorite(product.id)}
                          aria-label={name}
                          className="p-1 text-stone-400 transition-colors hover:text-[#D9480F]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="mt-2.5 flex flex-wrap gap-1">
                        {product.sizes.map((size) => {
                          const active = defaultSize === size;
                          return (
                            <button
                              key={size}
                              type="button"
                              onClick={() =>
                                setSelectedSizes((prev) => ({
                                  ...prev,
                                  [product.id]: size,
                                }))
                              }
                              className={`border px-2 py-0.5 font-mono text-[11px] font-medium transition-colors ${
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

                      <div className="mt-3 flex items-center gap-2">
                        <button
                          type="button"
                          disabled={isOutOfStock}
                          onClick={() =>
                            onQuickAdd(product, defaultSize, defaultColor)
                          }
                          className="inline-flex h-8 items-center gap-1.5 bg-[#141413] px-3 text-xs font-medium text-white transition-colors hover:bg-[#D9480F] disabled:opacity-50"
                        >
                          <ShoppingBag className="h-3.5 w-3.5" />
                          <span>
                            {isOutOfStock
                              ? t.catalog.outOfStock
                              : `${t.catalog.addToBagShort} (${defaultSize})`}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {products.length > 0 && (
          <div className="border-t border-stone-200 bg-[#FAF9F7] px-6 py-4">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenFullPage();
              }}
              className="flex h-11 w-full items-center justify-center bg-[#D9480F] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#B83B0A]"
            >
              {t.favoritesSection.openPageBtn}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
