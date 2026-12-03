import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronLeft, ChevronRight, ExternalLink, Loader2, Minus, Plus, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatToman, toPersianDigits } from '../utils/persian';
import { LUXURY_EASE, SOFT_EASE } from './MotionPrimitives';
import { StudioImage } from './StudioImage';

export function ProductModal() {
  const { selectedProduct, closeProductModal, addToCart, cartItems, navigate } = useStore();
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [selectedColor, setSelectedColor] = useState('');
  const [selectedVariantId, setSelectedVariantId] = useState<number>(0);
  const [quantity, setQuantity] = useState<number>(1);
  const [addingState, setAddingState] = useState<'idle' | 'adding' | 'added'>('idle');

  const distinctColors = useMemo(() => {
    if (!selectedProduct) return [];
    const map = new Map<string, string>();
    for (const v of selectedProduct.variants) {
      if (!map.has(v.colorNameFa)) map.set(v.colorNameFa, v.colorHex);
    }
    return Array.from(map.entries()).map(([nameFa, hex]) => ({ nameFa, hex }));
  }, [selectedProduct]);

  useEffect(() => {
    if (!selectedProduct) return;
    setActiveImageIdx(0);
    setQuantity(1);
    setAddingState('idle');
    const firstInStock =
      selectedProduct.variants.find((v) => v.stockQty > 0) || selectedProduct.variants[0];
    setSelectedColor(firstInStock?.colorNameFa ?? '');
    setSelectedVariantId(firstInStock?.id ?? 0);
  }, [selectedProduct]);

  const sizesForColor = useMemo(() => {
    if (!selectedProduct) return [];
    return selectedProduct.variants.filter((v) =>
      selectedColor ? v.colorNameFa === selectedColor : true
    );
  }, [selectedProduct, selectedColor]);

  useEffect(() => {
    if (sizesForColor.length === 0) return;
    const match = sizesForColor.find((v) => v.id === selectedVariantId);
    if (!match) {
      const firstAvail = sizesForColor.find((v) => v.stockQty > 0) || sizesForColor[0];
      setSelectedVariantId(firstAvail.id);
    }
  }, [sizesForColor, selectedVariantId]);

  useEffect(() => {
    if (!selectedProduct) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeProductModal();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedProduct, closeProductModal]);

  const images = selectedProduct
    ? selectedProduct.images.length > 0
      ? selectedProduct.images
      : [
          {
            id: 0,
            url: selectedProduct.imageUrl,
            focusClass: selectedProduct.imageFocusClass,
            isPrimary: true,
          },
        ]
    : [];

  const activeImage = images[activeImageIdx] ?? images[0];
  const activeVariant = selectedProduct
    ? selectedProduct.variants.find((v) => v.id === selectedVariantId) ??
      selectedProduct.variants[0]
    : undefined;
  const inCartQty = activeVariant
    ? cartItems.find((ci) => ci.variantId === activeVariant.id)?.quantity ?? 0
    : 0;
  const maxAddableQty = activeVariant
    ? Math.max(0, Math.min(20, activeVariant.stockQty - inCartQty))
    : 0;
  const outOfStock = !activeVariant || activeVariant.stockQty <= 0;
  const maxReachedInCart = !outOfStock && maxAddableQty <= 0;

  useEffect(() => {
    setQuantity((prev) => {
      if (maxAddableQty <= 0) return 1;
      return Math.min(Math.max(1, prev), maxAddableQty);
    });
  }, [activeVariant?.id, maxAddableQty]);

  return (
    <AnimatePresence>
      {selectedProduct && activeImage && (
        <motion.div
          key="product-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={selectedProduct.nameEn}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22, ease: SOFT_EASE }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 md:p-6 bg-[#171614]/55 backdrop-blur-xs"
          onClick={closeProductModal}
        >
          <motion.div
            key={`product-modal-panel-${selectedProduct.id}`}
            initial={{ opacity: 0, y: 18, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.985 }}
            transition={{ duration: 0.3, ease: LUXURY_EASE }}
            className="relative w-full max-w-4xl bg-[#F4F0E8] border border-[#171614]/15 shadow-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12 max-h-[92vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <motion.button
              type="button"
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.92 }}
              onClick={closeProductModal}
              aria-label="Close product details"
              className="absolute top-4 right-4 z-10 w-9 h-9 flex items-center justify-center bg-[#F4F0E8]/90 border border-[#171614]/15 text-[#171614] hover:bg-[#171614] hover:text-[#F4F0E8] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </motion.button>

            {/* Left Image Gallery Column */}
            <div className="md:col-span-6 bg-[#DFD8CC] flex flex-col">
              <div className="aspect-[4/3] md:flex-1 md:min-h-[380px] overflow-hidden relative">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={activeImage.url}
                    initial={{ opacity: 0, scale: 1.02 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.99 }}
                    transition={{ duration: 0.24, ease: LUXURY_EASE }}
                    className="w-full h-full"
                  >
                    <StudioImage
                      src={activeImage.url}
                      alt={selectedProduct.nameEn}
                      className={activeImage.focusClass}
                      fallbackTitle={selectedProduct.nameEn}
                    />
                  </motion.div>
                </AnimatePresence>

                {images.length > 1 && (
                  <>
                    <button
                      type="button"
                      aria-label="Previous image"
                      onClick={() =>
                        setActiveImageIdx((prev) => (prev - 1 + images.length) % images.length)
                      }
                      className="absolute left-3 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center bg-[#F4F0E8]/90 border border-[#171614]/20 text-[#171614] hover:bg-[#171614] hover:text-[#F4F0E8] transition-colors cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="Next image"
                      onClick={() =>
                        setActiveImageIdx((prev) => (prev + 1) % images.length)
                      }
                      className="absolute right-3 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center bg-[#F4F0E8]/90 border border-[#171614]/20 text-[#171614] hover:bg-[#171614] hover:text-[#F4F0E8] transition-colors cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>
              {images.length > 1 && (
                <div className="p-3 bg-[#EAE5DC] border-t border-[#171614]/10 flex flex-wrap items-center gap-2">
                  {images.map((img, idx) => {
                    const isThumbActive = idx === activeImageIdx;
                    return (
                      <button
                        key={img.id || idx}
                        type="button"
                        onClick={() => setActiveImageIdx(idx)}
                        className={`relative w-16 h-12 shrink-0 overflow-hidden border transition-opacity cursor-pointer ${
                          isThumbActive
                            ? 'border-[#171614] opacity-100'
                            : 'border-[#171614]/20 opacity-65 hover:opacity-100'
                        }`}
                      >
                        <StudioImage src={img.url} alt="" className={img.focusClass} />
                        {isThumbActive && (
                          <motion.span
                            layoutId="modal-thumb-active"
                            transition={{ duration: 0.22, ease: LUXURY_EASE }}
                            className="pointer-events-none absolute inset-0 ring-2 ring-inset ring-[#171614]"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Right Contiguous Purchase Module */}
            <div className="md:col-span-6 p-6 md:p-8 flex flex-col justify-between gap-6">
              <div>
                <p className="text-xs uppercase tracking-[0.16em] text-[#8B7152] font-semibold">
                  {selectedProduct.subTypeEn}
                </p>
                <p className="text-sm text-[#5C574F] leading-relaxed mt-3">
                  {selectedProduct.descriptionEn}
                </p>

                <div
                  dir="rtl"
                  className="font-persian mt-6 pt-5 border-t border-[#171614]/12 text-right"
                >
                  <div className="flex items-center justify-between gap-3 text-xs text-[#5C574F]">
                    <span>{selectedProduct.subTypeFa}</span>
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.span
                        key={activeVariant ? `${activeVariant.id}-${activeVariant.stockQty}` : 'default'}
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.16 }}
                        className="tabular-nums"
                      >
                        {activeVariant
                          ? activeVariant.stockQty > 0
                            ? `موجودی انبار: ${toPersianDigits(activeVariant.stockQty)} عدد`
                            : 'ناموجود در انبار'
                          : selectedProduct.stockNoteFa}
                      </motion.span>
                    </AnimatePresence>
                  </div>
                  <h3 className="text-xl font-bold text-[#171614] mt-1.5">
                    {selectedProduct.nameFa}
                  </h3>
                  <p className="text-xs text-[#5C574F] mt-2">
                    جنس پارچه / متریال:{' '}
                    <strong className="text-[#171614]">{selectedProduct.fabricFa}</strong>
                  </p>
                  <p className="text-xs text-[#5C574F] mt-1">
                    تن‌خور و برش:{' '}
                    <strong className="text-[#171614]">{selectedProduct.fitFa}</strong>
                  </p>

                  <div className="flex items-baseline gap-3 mt-5">
                    <p className="text-2xl font-bold text-[#171614] tabular-nums">
                      {formatToman(selectedProduct.effectivePriceToman)}
                    </p>
                    {selectedProduct.discountPriceToman &&
                      selectedProduct.discountPriceToman < selectedProduct.priceToman && (
                        <span className="text-sm line-through text-[#5C574F] tabular-nums">
                          {formatToman(selectedProduct.priceToman)}
                        </span>
                      )}
                  </div>
                </div>
              </div>

              <div dir="rtl" className="font-persian flex flex-col gap-4">
                {distinctColors.length > 0 && (
                  <div>
                    <span className="block text-xs font-semibold text-[#171614] mb-2">
                      انتخاب رنگ: <span className="text-[#5C574F]">{selectedColor}</span>
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {distinctColors.map((col) => {
                        const isActive = col.nameFa === selectedColor;
                        return (
                          <motion.button
                            key={col.nameFa}
                            type="button"
                            whileTap={{ scale: 0.96 }}
                            onClick={() => setSelectedColor(col.nameFa)}
                            className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium border transition-colors cursor-pointer ${
                              isActive
                                ? 'bg-[#171614] text-[#F4F0E8] border-[#171614]'
                                : 'bg-transparent text-[#171614] border-[#171614]/25 hover:border-[#171614]'
                            }`}
                          >
                            <span
                              className="w-3.5 h-3.5 rounded-full border border-white/40"
                              style={{ backgroundColor: col.hex }}
                            />
                            <span>{col.nameFa}</span>
                          </motion.button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div>
                  <span className="block text-xs font-semibold text-[#171614] mb-2">
                    انتخاب سایز / حجم:
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {sizesForColor.map((variant) => {
                      const isActive = variant.id === activeVariant?.id;
                      const disabled = variant.stockQty <= 0;
                      return (
                        <motion.button
                          key={variant.id}
                          type="button"
                          whileTap={{ scale: 0.95 }}
                          onClick={() => setSelectedVariantId(variant.id)}
                          className={`min-w-[44px] h-10 px-3 text-xs font-semibold tabular-nums border transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-[#171614] text-[#F4F0E8] border-[#171614]'
                              : disabled
                              ? 'bg-transparent text-[#5C574F]/50 border-[#171614]/15 line-through'
                              : 'bg-transparent text-[#171614] border-[#171614]/25 hover:border-[#171614]'
                          }`}
                        >
                          {variant.size}
                        </motion.button>
                      );
                    })}
                  </div>
                </div>

                {/* Quantity selector capped by real stock */}
                {!outOfStock && (
                  <div className="flex items-center justify-between gap-3 pt-1">
                    <span className="text-xs font-semibold text-[#171614]">
                      تعداد:
                      {inCartQty > 0 && (
                        <span className="mr-1.5 text-[11px] font-normal text-[#5C574F]">
                          ({toPersianDigits(inCartQty)} عدد در سبد)
                        </span>
                      )}
                    </span>
                    <div className="inline-flex items-center border border-[#171614]/25 bg-white">
                      <button
                        type="button"
                        aria-label="کاهش تعداد"
                        disabled={quantity <= 1 || maxAddableQty <= 0}
                        onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                        className="w-9 h-9 flex items-center justify-center text-[#171614] hover:bg-[#EAE5DC] disabled:opacity-35 cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-10 text-center text-xs font-bold tabular-nums">
                        {toPersianDigits(maxReachedInCart ? 0 : quantity)}
                      </span>
                      <button
                        type="button"
                        aria-label="افزایش تعداد"
                        disabled={quantity >= maxAddableQty || maxAddableQty <= 0}
                        onClick={() =>
                          setQuantity((q) => Math.min(maxAddableQty, q + 1))
                        }
                        className="w-9 h-9 flex items-center justify-center text-[#171614] hover:bg-[#EAE5DC] disabled:opacity-35 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                <motion.button
                  type="button"
                  disabled={outOfStock || maxReachedInCart || addingState === 'adding'}
                  whileTap={outOfStock || maxReachedInCart ? undefined : { scale: 0.985 }}
                  onClick={async () => {
                    if (!activeVariant || outOfStock || maxReachedInCart) return;
                    setAddingState('adding');
                    const ok = await addToCart(selectedProduct, activeVariant.id, true, quantity);
                    if (ok) {
                      setAddingState('added');
                      window.setTimeout(() => {
                        closeProductModal();
                      }, 320);
                    } else {
                      setAddingState('idle');
                    }
                  }}
                  className={`w-full py-3.5 px-6 inline-flex items-center justify-center gap-2 text-[#F4F0E8] disabled:bg-[#5C574F]/40 disabled:cursor-not-allowed transition-colors text-sm font-semibold cursor-pointer ${
                    addingState === 'added'
                      ? 'bg-[#2C5E3B]'
                      : 'bg-[#171614] hover:bg-[#2E2B27]'
                  }`}
                >
                  {addingState === 'adding' ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>در حال افزودن به سبد...</span>
                    </>
                  ) : addingState === 'added' ? (
                    <>
                      <Check className="w-4 h-4" />
                      <span>به سبد خرید اضافه شد</span>
                    </>
                  ) : outOfStock ? (
                    'این سایز و رنگ ناموجود است'
                  ) : maxReachedInCart ? (
                    'حداکثر موجودی در سبد خرید شماست'
                  ) : (
                    'افزودن به سبد خرید'
                  )}
                </motion.button>

                <button
                  type="button"
                  onClick={() => {
                    const targetId = selectedProduct.id;
                    closeProductModal();
                    navigate(`/product/${targetId}`);
                  }}
                  className="w-full py-2.5 px-4 border border-[#171614]/25 text-[#171614] hover:border-[#171614] hover:bg-[#EAE5DC]/60 transition-colors text-xs font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>مشاهده صفحه کامل و اشتراک‌گذاری محصول</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
