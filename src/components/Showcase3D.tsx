import { useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowDownRight, Check, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatToman, toPersianDigits } from '../utils/persian';
import { LUXURY_EASE, SOFT_EASE } from './MotionPrimitives';
import { StudioImage } from './StudioImage';

gsap.registerPlugin(ScrollTrigger);

export function Showcase3D() {
  const { categories, products, addToCart, openProductModal, setActiveCategory } = useStore();
  const wrapperRef = useRef<HTMLElement | null>(null);
  const pinRef = useRef<HTMLDivElement | null>(null);
  const triggerInstanceRef = useRef<ScrollTrigger | null>(null);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [isDesktopPin, setIsDesktopPin] = useState(true);
  const [addingProductId, setAddingProductId] = useState<string | null>(null);
  const [addedProductId, setAddedProductId] = useState<string | null>(null);
  const touchStartXRef = useRef<number | null>(null);

  const totalCategories = categories.length;

  useEffect(() => {
    if (totalCategories < 2) return;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isLargeScreen = window.innerWidth >= 1024;
    setIsDesktopPin(!prefersReduced && isLargeScreen);

    if (prefersReduced || !isLargeScreen || !wrapperRef.current || !pinRef.current) {
      return;
    }

    const ctx = gsap.context(() => {
      const st = ScrollTrigger.create({
        trigger: pinRef.current,
        start: 'top top',
        end: () => `+=${(totalCategories - 1) * 520}`,
        pin: true,
        scrub: 0.75,
        anticipatePin: 1,
        onUpdate: (self) => {
          setScrollProgress(self.progress * (totalCategories - 1));
        },
      });
      triggerInstanceRef.current = st;
    }, wrapperRef);

    return () => {
      triggerInstanceRef.current = null;
      ctx.revert();
    };
  }, [totalCategories]);

  const activeIndex =
    totalCategories === 0
      ? 0
      : Math.min(totalCategories - 1, Math.max(0, Math.round(scrollProgress)));
  const activeCategoryObj = categories[activeIndex];

  const categoryProducts = useMemo(() => {
    if (!activeCategoryObj) return [];
    return products.filter((p) => p.categoryId === activeCategoryObj.id);
  }, [products, activeCategoryObj]);

  if (!activeCategoryObj) {
    return (
      <section
        id="showcase-3d"
        className="min-h-screen w-full bg-[#DFD8CC] border-b border-[#171614]/12 flex items-center justify-center"
      >
        <p className="text-xs uppercase tracking-[0.2em] text-[#5C574F]">
          Loading 3D Wardrobe Showcase...
        </p>
      </section>
    );
  }

  const jumpToCategoryIndex = (index: number) => {
    const clamped = Math.max(0, Math.min(totalCategories - 1, index));
    if (isDesktopPin && triggerInstanceRef.current && totalCategories > 1) {
      const st = triggerInstanceRef.current;
      const targetScroll =
        st.start + (clamped / (totalCategories - 1)) * (st.end - st.start);
      window.scrollTo({ top: targetScroll, behavior: 'smooth' });
    } else {
      setScrollProgress(clamped);
    }
  };

  const handleExploreInCatalog = (catId: string) => {
    setActiveCategory(catId);
    const catalogEl = document.getElementById('catalog');
    if (catalogEl) {
      catalogEl.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleQuickBuy = async (productId: string, variantId?: number) => {
    const product = categoryProducts.find((p) => p.id === productId);
    if (!product) return;
    setAddingProductId(productId);
    await addToCart(product, variantId, true);
    setAddingProductId(null);
    setAddedProductId(productId);
    window.setTimeout(() => {
      setAddedProductId((prev) => (prev === productId ? null : prev));
    }, 1100);
  };

  return (
    <section
      id="showcase-3d"
      ref={wrapperRef}
      className="relative w-full bg-[#DFD8CC] border-b border-[#171614]/12 overflow-hidden"
    >
      <div
        ref={pinRef}
        className="relative min-h-screen w-full flex flex-col justify-center pt-20 pb-10"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_68%_45%,rgba(255,252,245,0.55),transparent_58%)]"
        />

        <div className="relative z-10 max-w-[1320px] w-full mx-auto px-6 md:px-10">
          {/* Top Row: Section heading + bilingual category jump tabs */}
          <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-6 pb-6 border-b border-[#171614]/12">
            <div>
              <p className="text-xs font-medium tracking-[0.2em] uppercase text-[#5C574F]">
                Scroll-Driven 3D Wardrobe
              </p>
              <h2 className="font-display text-2xl md:text-4xl font-bold tracking-tight text-[#171614] mt-1">
                Category Showcase
              </h2>
            </div>

            <div
              role="tablist"
              aria-label="Category 3D Showcase Chapters"
              className="grid grid-cols-1 min-[420px]:grid-cols-2 md:grid-cols-3 gap-2 w-full xl:w-auto xl:min-w-[660px]"
            >
              {categories.map((cat, idx) => {
                const isActive = idx === activeIndex;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => jumpToCategoryIndex(idx)}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowRight') {
                        e.preventDefault();
                        jumpToCategoryIndex(idx + 1);
                      } else if (e.key === 'ArrowLeft') {
                        e.preventDefault();
                        jumpToCategoryIndex(idx - 1);
                      }
                    }}
                    className={`relative px-3 py-2 text-xs font-medium transition-colors duration-200 cursor-pointer border flex items-center justify-between gap-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#171614] ${
                      isActive
                        ? 'text-[#F4F0E8] border-[#171614]'
                        : 'bg-[#F4F0E8]/75 text-[#171614]/80 border-[#171614]/12 hover:border-[#171614]/45 hover:text-[#171614]'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="showcase-tab-indicator"
                        transition={{ duration: 0.28, ease: LUXURY_EASE }}
                        className="absolute inset-0 bg-[#171614]"
                      />
                    )}
                    <span className="relative z-10 truncate">{cat.labelEn}</span>
                    <span
                      dir="rtl"
                      className="relative z-10 font-persian text-[11px] opacity-85 shrink-0"
                    >
                      {cat.labelFa}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Main Split: Left 3D Rotating Category Stage + Right Editorial & Persian Quick-Buy Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center pt-8">
            <div className="lg:col-span-7">
              <div
                onTouchStart={(e) => {
                  touchStartXRef.current = e.touches[0]?.clientX ?? null;
                }}
                onTouchEnd={(e) => {
                  if (touchStartXRef.current === null) return;
                  const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
                  const diff = touchStartXRef.current - endX;
                  touchStartXRef.current = null;
                  if (Math.abs(diff) > 36) {
                    jumpToCategoryIndex(diff > 0 ? activeIndex + 1 : activeIndex - 1);
                  }
                }}
                className="perspective-stage relative h-[340px] sm:h-[430px] md:h-[470px] w-full flex items-center justify-center touch-pan-y"
              >
                {categories.map((cat, idx) => {
                  const offset = idx - scrollProgress;
                  const absOffset = Math.abs(offset);
                  if (absOffset > 2.4) return null;

                  const translateX = offset * 58;
                  const translateZ = -absOffset * 185;
                  const rotateY = Math.max(-44, Math.min(44, offset * -28));
                  const scale = Math.max(0.68, 1 - absOffset * 0.16);
                  const opacity = Math.max(0.18, 1 - absOffset * 0.42);
                  const zIndex = Math.round(50 - absOffset * 10);

                  return (
                    <div
                      key={cat.id}
                      onClick={() => jumpToCategoryIndex(idx)}
                      style={{
                        transform: `translate3d(${translateX}%, 0, ${translateZ}px) rotateY(${rotateY}deg) scale(${scale})`,
                        opacity,
                        zIndex,
                      }}
                      className="group preserve-3d backface-hidden absolute w-[76%] sm:w-[70%] max-w-[520px] aspect-[4/3] cursor-pointer transition-shadow duration-300 shadow-[0_30px_65px_-22px_rgba(23,22,20,0.38)] hover:shadow-[0_38px_72px_-20px_rgba(23,22,20,0.46)] border border-[#171614]/15 bg-[#EAE5DC] overflow-hidden"
                    >
                      <StudioImage
                        src={cat.showcaseImage}
                        alt={`${cat.labelEn} — ${cat.labelFa}`}
                        className="transition-transform duration-700 ease-out group-hover:scale-[1.03]"
                        fallbackTitle={cat.labelEn}
                      />
                      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#171614]/80 via-[#171614]/15 to-transparent" />
                      <div className="absolute inset-x-0 bottom-0 p-5 md:p-6 flex items-end justify-between gap-4 text-[#F4F0E8]">
                        <div>
                          <p className="text-[11px] tracking-[0.22em] uppercase text-[#EAE5DC]/75">
                            Chapter {cat.chapterNumber}
                          </p>
                          <h3 className="font-display text-xl md:text-2xl font-semibold mt-0.5">
                            {cat.labelEn}
                          </h3>
                        </div>
                        <p dir="rtl" className="font-persian text-base md:text-lg font-semibold">
                          {cat.labelFa}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-4 flex items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <motion.button
                    type="button"
                    aria-label="Previous category"
                    whileTap={{ scale: 0.94 }}
                    transition={{ duration: 0.14 }}
                    onClick={() => jumpToCategoryIndex(activeIndex - 1)}
                    disabled={activeIndex === 0}
                    className="group w-10 h-10 flex items-center justify-center border border-[#171614]/25 text-[#171614] hover:bg-[#171614] hover:text-[#F4F0E8] disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4 transition-transform duration-200 group-hover:-translate-x-0.5" />
                  </motion.button>
                  <motion.button
                    type="button"
                    aria-label="Next category"
                    whileTap={{ scale: 0.94 }}
                    transition={{ duration: 0.14 }}
                    onClick={() => jumpToCategoryIndex(activeIndex + 1)}
                    disabled={activeIndex === totalCategories - 1}
                    className="group w-10 h-10 flex items-center justify-center border border-[#171614]/25 text-[#171614] hover:bg-[#171614] hover:text-[#F4F0E8] disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                  </motion.button>
                </div>

                <div className="flex-1 max-w-xs h-1 bg-[#171614]/12 overflow-hidden">
                  <div
                    className="h-full bg-[#171614] transition-transform duration-150 origin-left"
                    style={{
                      transform: `scaleX(${(scrollProgress + 0.25) / totalCategories})`,
                    }}
                  />
                </div>

                <span className="text-xs font-medium tabular-nums text-[#5C574F]">
                  {activeCategoryObj.chapterNumber} / 0{totalCategories}
                </span>
              </div>
            </div>

            <div className="lg:col-span-5 flex flex-col gap-5">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={activeCategoryObj.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.26, ease: LUXURY_EASE }}
                  className="flex flex-col gap-5"
                >
                  <div className="border-b border-[#171614]/12 pb-5">
                    <div className="flex items-baseline justify-between gap-4">
                      <span className="text-xs tracking-[0.18em] uppercase text-[#8B7152] font-semibold">
                        {activeCategoryObj.taglineEn}
                      </span>
                      <span dir="rtl" className="font-persian text-xs text-[#5C574F]">
                        {toPersianDigits(categoryProducts.length)} محصول برگزیده
                      </span>
                    </div>
                    <h3 className="font-editorial italic text-3xl md:text-4xl font-medium text-[#171614] mt-2">
                      {activeCategoryObj.labelEn}
                    </h3>
                    <p className="text-sm text-[#5C574F] leading-relaxed mt-2">
                      {activeCategoryObj.descriptionEn}
                    </p>
                    <p className="text-xs text-[#171614]/75 mt-3 font-medium">
                      {activeCategoryObj.materialNote}
                    </p>
                  </div>

                  <div className="flex flex-col gap-3">
                    {categoryProducts.slice(0, 3).map((product, pIdx) => {
                      const firstAvailableVariant =
                        product.variants.find((v) => v.stockQty > 0) || product.variants[0];
                      const isOutOfStock = product.totalStock <= 0;
                      const isAdding = addingProductId === product.id;
                      const isAdded = addedProductId === product.id;

                      return (
                        <motion.div
                          key={product.id}
                          dir="rtl"
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{
                            duration: 0.24,
                            delay: pIdx * 0.05,
                            ease: SOFT_EASE,
                          }}
                          className="font-persian bg-[#F4F0E8] border border-[#171614]/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 hover:border-[#171614]/35 hover:-translate-y-0.5 hover:shadow-[0_12px_26px_-18px_rgba(23,22,20,0.22)] transition-[transform,border-color,box-shadow] duration-200"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 text-[11px] text-[#5C574F]">
                              <span>{product.subTypeFa}</span>
                              <span aria-hidden="true">·</span>
                              <span>{product.stockNoteFa}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => openProductModal(product)}
                              className="text-right font-semibold text-sm text-[#171614] hover:underline mt-0.5 block truncate w-full cursor-pointer"
                            >
                              {product.nameFa}
                            </button>
                            <div className="flex items-center gap-2 mt-1">
                              <p className="text-sm font-bold text-[#171614] tabular-nums">
                                {formatToman(product.effectivePriceToman)}
                              </p>
                              {product.discountPriceToman &&
                                product.discountPriceToman < product.priceToman && (
                                  <span className="text-xs line-through text-[#5C574F] tabular-nums">
                                    {formatToman(product.priceToman)}
                                  </span>
                                )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <motion.button
                              type="button"
                              whileTap={{ scale: 0.96 }}
                              onClick={() => openProductModal(product)}
                              className="px-3 py-2 text-xs font-medium border border-[#171614]/25 text-[#171614] hover:border-[#171614] transition-colors whitespace-nowrap cursor-pointer"
                            >
                              سایز و جزئیات
                            </motion.button>
                            <motion.button
                              type="button"
                              disabled={isOutOfStock || isAdding}
                              whileTap={{ scale: 0.95 }}
                              onClick={() =>
                                handleQuickBuy(product.id, firstAvailableVariant?.id)
                              }
                              className={`min-w-[66px] inline-flex items-center justify-center gap-1 px-3.5 py-2 text-xs font-semibold text-[#F4F0E8] disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap cursor-pointer ${
                                isAdded
                                  ? 'bg-[#2C5E3B]'
                                  : 'bg-[#171614] hover:bg-[#2E2B27]'
                              }`}
                            >
                              {isAdding ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : isAdded ? (
                                <>
                                  <Check className="w-3.5 h-3.5" />
                                  <span>اضافه شد</span>
                                </>
                              ) : isOutOfStock ? (
                                'ناموجود'
                              ) : (
                                'خرید'
                              )}
                            </motion.button>
                          </div>
                        </motion.div>
                      );
                    })}
                  </div>
                </motion.div>
              </AnimatePresence>

              <motion.button
                type="button"
                whileHover={{ scale: 1.008 }}
                whileTap={{ scale: 0.985 }}
                onClick={() => handleExploreInCatalog(activeCategoryObj.id)}
                className="group inline-flex items-center justify-between px-5 py-3 bg-[#171614] text-[#F4F0E8] hover:bg-[#2E2B27] transition-colors text-xs font-semibold tracking-[0.16em] uppercase cursor-pointer"
              >
                <span>Filter {activeCategoryObj.labelEn} in Catalog</span>
                <ArrowDownRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:translate-y-0.5" />
              </motion.button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
