import { useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { motion } from 'motion/react';
import { Check, Loader2 } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { ProductDto } from '../types/store';
import { formatToman, toPersianDigits } from '../utils/persian';
import { LUXURY_EASE, SOFT_EASE } from './MotionPrimitives';
import { StudioImage } from './StudioImage';

gsap.registerPlugin(ScrollTrigger);

type SortOrder = 'featured' | 'price-asc' | 'price-desc';

function ProductCard({ product }: { product: ProductDto }) {
  const { addToCart, openProductModal, navigate } = useStore();
  const [addingState, setAddingState] = useState<'idle' | 'adding' | 'added'>('idle');

  const distinctColors = useMemo(() => {
    const map = new Map<string, string>();
    for (const v of product.variants) {
      if (!map.has(v.colorNameFa)) map.set(v.colorNameFa, v.colorHex);
    }
    return Array.from(map.entries()).map(([nameFa, hex]) => ({ nameFa, hex }));
  }, [product.variants]);

  const [selectedColor, setSelectedColor] = useState(
    distinctColors[0]?.nameFa ?? ''
  );

  const sizesForColor = useMemo(
    () =>
      product.variants.filter((v) =>
        selectedColor ? v.colorNameFa === selectedColor : true
      ),
    [product.variants, selectedColor]
  );

  const [selectedVariantId, setSelectedVariantId] = useState<number>(() => {
    const firstInStock = product.variants.find((v) => v.stockQty > 0);
    return firstInStock?.id ?? product.variants[0]?.id ?? 0;
  });

  useEffect(() => {
    const matching = sizesForColor.find((v) => v.id === selectedVariantId);
    if (!matching && sizesForColor.length > 0) {
      const firstAvail = sizesForColor.find((v) => v.stockQty > 0) || sizesForColor[0];
      setSelectedVariantId(firstAvail.id);
    }
  }, [sizesForColor, selectedVariantId]);

  const activeVariant =
    product.variants.find((v) => v.id === selectedVariantId) ?? product.variants[0];
  const outOfStock = !activeVariant || activeVariant.stockQty <= 0;

  const hasDiscount =
    Boolean(product.discountPriceToman) &&
    Number(product.discountPriceToman) < product.priceToman;

  const discountPercent = hasDiscount
    ? Math.round(
        ((product.priceToman - Number(product.discountPriceToman)) / product.priceToman) * 100
      )
    : 0;

  const handleAdd = async () => {
    if (outOfStock || addingState === 'adding') return;
    setAddingState('adding');
    await addToCart(product, activeVariant?.id, true);
    setAddingState('added');
    window.setTimeout(() => setAddingState('idle'), 1100);
  };

  return (
    <motion.article
      layout="position"
      transition={{ duration: 0.34, ease: LUXURY_EASE }}
      className="catalog-card group bg-[#F4F0E8] border border-[#171614]/10 flex flex-col transition-[transform,box-shadow,border-color] duration-250 hover:-translate-y-1 hover:border-[#171614]/25 hover:shadow-[0_22px_45px_-20px_rgba(23,22,20,0.22)]"
    >
      <button
        type="button"
        onClick={() => openProductModal(product)}
        aria-label={`View quick details for ${product.nameEn}`}
        className="relative aspect-[4/3] w-full overflow-hidden bg-[#DFD8CC] text-left cursor-pointer"
      >
        <div className="w-full h-full transition-transform duration-500 ease-out group-hover:scale-[1.045]">
          <StudioImage
            src={product.imageUrl}
            alt={`${product.nameEn} — ${product.nameFa}`}
            className={product.imageFocusClass}
            fallbackTitle={product.nameEn}
          />
        </div>
        {hasDiscount && (
          <span
            dir="rtl"
            className="font-persian absolute top-3 left-3 bg-[#171614] text-[#F4F0E8] px-2.5 py-1 text-[11px] font-semibold tabular-nums transition-transform duration-300 group-hover:translate-y-0.5"
          >
            {toPersianDigits(discountPercent)}٪ تخفیف
          </span>
        )}
      </button>

      <div className="p-5 md:p-6 flex flex-col flex-1 justify-between gap-4">
        <div>
          <div className="flex items-center justify-between gap-2 text-xs text-[#5C574F]">
            <span className="uppercase tracking-[0.12em] font-medium truncate">
              {product.subTypeEn}
            </span>
            <span dir="rtl" className="font-persian shrink-0">
              {product.totalStock > 0 ? `${product.stockNoteFa}` : 'ناموجود'}
            </span>
          </div>

          <div dir="rtl" className="font-persian mt-3 text-right">
            <h3 className="text-base font-bold text-[#171614] leading-snug">
              <button
                type="button"
                onClick={() => navigate(`/product/${product.id}`)}
                className="text-right hover:underline cursor-pointer"
              >
                {product.nameFa}
              </button>
            </h3>
            <p className="text-xs text-[#5C574F] mt-1 line-clamp-1">
              {product.fabricFa} · {product.fitFa}
            </p>
            <div className="flex items-baseline gap-2.5 mt-3">
              <p className="text-base font-bold text-[#171614] tabular-nums transition-colors duration-200 group-hover:text-[#8B7152]">
                {formatToman(product.effectivePriceToman)}
              </p>
              {hasDiscount && (
                <span className="text-xs line-through text-[#5C574F] tabular-nums">
                  {formatToman(product.priceToman)}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* RTL Color & Size Variant Selectors + Buy Buttons */}
        <div
          dir="rtl"
          className="font-persian pt-4 border-t border-[#171614]/10 flex flex-col gap-3"
        >
          {distinctColors.length > 0 && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-[#5C574F] shrink-0">
                رنگ ({selectedColor}):
              </span>
              <div className="flex items-center gap-1.5">
                {distinctColors.map((col) => {
                  const isActive = col.nameFa === selectedColor;
                  return (
                    <motion.button
                      key={col.nameFa}
                      type="button"
                      title={col.nameFa}
                      aria-label={`انتخاب رنگ ${col.nameFa}`}
                      whileTap={{ scale: 0.9 }}
                      transition={{ duration: 0.14 }}
                      onClick={() => setSelectedColor(col.nameFa)}
                      className={`w-5 h-5 rounded-full border transition-all duration-200 cursor-pointer ${
                        isActive
                          ? 'ring-2 ring-offset-2 ring-[#171614] border-[#171614] scale-110'
                          : 'border-[#171614]/30 hover:scale-105'
                      }`}
                      style={{ backgroundColor: col.hex }}
                    />
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-[#5C574F] shrink-0">سایز:</span>
            <div className="flex items-center gap-1.5 flex-wrap justify-end">
              {sizesForColor.map((variant) => {
                const isSelected = variant.id === activeVariant?.id;
                const disabled = variant.stockQty <= 0;
                return (
                  <motion.button
                    key={variant.id}
                    type="button"
                    whileTap={{ scale: 0.94 }}
                    transition={{ duration: 0.12 }}
                    onClick={() => setSelectedVariantId(variant.id)}
                    className={`px-2.5 py-1 text-xs font-medium tabular-nums border transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                      isSelected
                        ? 'bg-[#171614] text-[#F4F0E8] border-[#171614]'
                        : disabled
                        ? 'bg-transparent text-[#5C574F]/50 border-[#171614]/10 line-through'
                        : 'bg-transparent text-[#171614] border-[#171614]/20 hover:border-[#171614]/60'
                    }`}
                  >
                    {variant.size}
                  </motion.button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 min-[360px]:grid-cols-5 gap-2">
            <motion.button
              type="button"
              disabled={outOfStock || addingState === 'adding'}
              whileHover={outOfStock ? undefined : { scale: 1.01 }}
              whileTap={outOfStock ? undefined : { scale: 0.97 }}
              transition={{ duration: 0.14 }}
              onClick={handleAdd}
              className={`min-[360px]:col-span-3 inline-flex items-center justify-center gap-1.5 text-[#F4F0E8] disabled:bg-[#5C574F]/35 disabled:text-[#F4F0E8] disabled:cursor-not-allowed transition-colors py-2.5 px-3 text-xs font-semibold cursor-pointer ${
                addingState === 'added'
                  ? 'bg-[#2C5E3B]'
                  : 'bg-[#171614] hover:bg-[#2E2B27]'
              }`}
            >
              {addingState === 'adding' ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>در حال افزودن...</span>
                </>
              ) : addingState === 'added' ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>اضافه شد</span>
                </>
              ) : outOfStock ? (
                'ناموجود'
              ) : (
                'افزودن به سبد خرید'
              )}
            </motion.button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              transition={{ duration: 0.14 }}
              onClick={() => openProductModal(product)}
              className="min-[360px]:col-span-2 border border-[#171614]/25 text-[#171614] hover:border-[#171614] hover:bg-[#171614]/5 transition-colors py-2.5 px-3 text-xs font-medium cursor-pointer"
            >
              خرید سریع
            </motion.button>
          </div>
        </div>
      </div>
    </motion.article>
  );
}

export function CatalogSection() {
  const { categories, products, catalogLoading, activeCategory, setActiveCategory } =
    useStore();
  const [sortOrder, setSortOrder] = useState<SortOrder>('featured');
  const gridRef = useRef<HTMLDivElement | null>(null);

  const filteredProducts = useMemo(() => {
    const base =
      activeCategory === 'all'
        ? products
        : products.filter((p) => p.categoryId === activeCategory);

    const copy = [...base];
    if (sortOrder === 'price-asc') {
      copy.sort((a, b) => a.effectivePriceToman - b.effectivePriceToman);
    } else if (sortOrder === 'price-desc') {
      copy.sort((a, b) => b.effectivePriceToman - a.effectivePriceToman);
    } else {
      copy.sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured));
    }
    return copy;
  }, [products, activeCategory, sortOrder]);

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || !gridRef.current || filteredProducts.length === 0) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        '.catalog-card',
        { y: 20, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.5,
          stagger: 0.055,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: gridRef.current,
            start: 'top 85%',
            once: true,
          },
        }
      );
    }, gridRef);

    return () => ctx.revert();
  }, [activeCategory, sortOrder, filteredProducts.length]);

  return (
    <section
      id="catalog"
      className="py-20 md:py-24 bg-[#EAE5DC] border-b border-[#171614]/10"
    >
      <div className="max-w-[1320px] mx-auto px-6 md:px-10">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-[#171614]/12">
          <div>
            <p className="text-xs font-medium tracking-[0.2em] uppercase text-[#5C574F]">
              Curated Menswear Archive
            </p>
            <h2 className="font-display text-3xl md:text-4xl font-bold tracking-tight text-[#171614] mt-1">
              The Complete Collection
            </h2>
          </div>

          <div className="flex items-center gap-4">
            <span dir="rtl" className="font-persian text-xs text-[#5C574F]">
              نمایش {toPersianDigits(filteredProducts.length)} مدل
            </span>
            <label className="sr-only" htmlFor="catalog-sort">
              Sort products
            </label>
            <select
              id="catalog-sort"
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value as SortOrder)}
              className="bg-[#F4F0E8] border border-[#171614]/20 px-3.5 py-2 text-xs font-medium text-[#171614] focus:outline-none focus:border-[#171614] cursor-pointer"
            >
              <option value="featured">Sort: Featured</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
            </select>
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Filter collection by category"
          className="flex flex-wrap items-center gap-2 py-6"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeCategory === 'all'}
            onClick={() => setActiveCategory('all')}
            className={`relative px-3.5 sm:px-4 py-2 text-xs font-medium border transition-colors duration-200 cursor-pointer ${
              activeCategory === 'all'
                ? 'text-[#F4F0E8] border-[#171614]'
                : 'bg-[#F4F0E8] text-[#171614] border-[#171614]/15 hover:border-[#171614]'
            }`}
          >
            {activeCategory === 'all' && (
              <motion.span
                layoutId="catalog-filter-pill"
                transition={{ duration: 0.28, ease: SOFT_EASE }}
                className="absolute inset-0 bg-[#171614]"
              />
            )}
            <span className="relative z-10">All Pieces</span>
            <span className="relative z-10 mx-1.5 opacity-40">·</span>
            <span className="relative z-10 font-persian">همه محصولات</span>
          </button>

          {categories.map((cat) => {
            const isSelected = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setActiveCategory(cat.id)}
                className={`relative px-3.5 sm:px-4 py-2 text-xs font-medium border transition-colors duration-200 cursor-pointer text-left ${
                  isSelected
                    ? 'text-[#F4F0E8] border-[#171614]'
                    : 'bg-[#F4F0E8] text-[#171614] border-[#171614]/15 hover:border-[#171614]'
                }`}
              >
                {isSelected && (
                  <motion.span
                    layoutId="catalog-filter-pill"
                    transition={{ duration: 0.28, ease: SOFT_EASE }}
                    className="absolute inset-0 bg-[#171614]"
                  />
                )}
                <span className="relative z-10">{cat.labelEn}</span>
                <span className="relative z-10 mx-1.5 opacity-40">·</span>
                <span className="relative z-10 font-persian">{cat.labelFa}</span>
              </button>
            );
          })}
        </div>

        {catalogLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 md:gap-8">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-[440px] bg-[#F4F0E8]/70 border border-[#171614]/10 animate-pulse"
              />
            ))}
          </div>
        ) : (
          <div
            ref={gridRef}
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 md:gap-8"
          >
            {filteredProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
