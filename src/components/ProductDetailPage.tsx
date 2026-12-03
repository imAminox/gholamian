import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Loader2,
  Minus,
  Plus,
  ShoppingBag,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiFetch } from '../lib/api';
import type { ProductDto } from '../types/store';
import { formatToman, toPersianDigits } from '../utils/persian';
import { SiteFooter } from './CraftsmanshipSection';
import { LUXURY_EASE } from './MotionPrimitives';
import { StudioImage } from './StudioImage';

export function ProductDetailPage() {
  const {
    currentPath,
    navigate,
    products,
    categories,
    addToCart,
    cartItems,
    showToast,
  } = useStore();

  const productId = useMemo(() => {
    const raw = currentPath.replace(/^\/product\//, '').split('/')[0] || '';
    try {
      return decodeURIComponent(raw).trim();
    } catch {
      return raw.trim();
    }
  }, [currentPath]);

  const [product, setProduct] = useState<ProductDto | null>(() => {
    return products.find((p) => p.id === productId) || null;
  });
  const [loading, setLoading] = useState<boolean>(!product);
  const [notFound, setNotFound] = useState(false);

  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [selectedColor, setSelectedColor] = useState('');
  const [selectedVariantId, setSelectedVariantId] = useState<number>(0);
  const [quantity, setQuantity] = useState(1);
  const [addingState, setAddingState] = useState<'idle' | 'adding' | 'added'>('idle');
  const [copiedUrl, setCopiedUrl] = useState(false);

  useEffect(() => {
    if (!productId) {
      setNotFound(true);
      setLoading(false);
      return;
    }

    const cached = products.find((p) => p.id === productId) || null;
    if (cached) {
      setProduct(cached);
      setNotFound(false);
      setLoading(false);
    } else {
      setLoading(true);
      setNotFound(false);
    }

    let cancelled = false;
    apiFetch<{ product: ProductDto }>(`/api/products/${encodeURIComponent(productId)}`)
      .then((res) => {
        if (cancelled) return;
        setProduct(res.product);
        setNotFound(false);
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        if (!cached) {
          setProduct(null);
          setNotFound(true);
        }
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [productId, products]);

  const distinctColors = useMemo(() => {
    if (!product) return [];
    const map = new Map<string, string>();
    for (const v of product.variants) {
      if (!map.has(v.colorNameFa)) map.set(v.colorNameFa, v.colorHex);
    }
    return Array.from(map.entries()).map(([nameFa, hex]) => ({ nameFa, hex }));
  }, [product]);

  useEffect(() => {
    if (!product) return;
    setActiveImageIdx(0);
    setQuantity(1);
    setAddingState('idle');
    const firstInStock =
      product.variants.find((v) => v.stockQty > 0) || product.variants[0];
    setSelectedColor(firstInStock?.colorNameFa ?? '');
    setSelectedVariantId(firstInStock?.id ?? 0);
  }, [product?.id]);

  const sizesForColor = useMemo(() => {
    if (!product) return [];
    return product.variants.filter((v) =>
      selectedColor ? v.colorNameFa === selectedColor : true
    );
  }, [product, selectedColor]);

  useEffect(() => {
    if (sizesForColor.length === 0) return;
    const match = sizesForColor.find((v) => v.id === selectedVariantId);
    if (!match) {
      const firstAvail = sizesForColor.find((v) => v.stockQty > 0) || sizesForColor[0];
      setSelectedVariantId(firstAvail.id);
    }
  }, [sizesForColor, selectedVariantId]);

  const images = useMemo(() => {
    if (!product) return [];
    return product.images.length > 0
      ? product.images
      : [
          {
            id: 0,
            url: product.imageUrl,
            focusClass: product.imageFocusClass,
            isPrimary: true,
          },
        ];
  }, [product]);

  const activeImage = images[activeImageIdx] ?? images[0];
  const activeVariant = product
    ? product.variants.find((v) => v.id === selectedVariantId) ?? product.variants[0]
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

  const categoryObj = product
    ? categories.find((c) => c.id === product.categoryId) || null
    : null;

  const relatedProducts = useMemo(() => {
    if (!product) return [];
    return products
      .filter((p) => p.categoryId === product.categoryId && p.id !== product.id)
      .slice(0, 3);
  }, [products, product]);

  const hasDiscount = Boolean(
    product &&
      product.discountPriceToman &&
      product.discountPriceToman < product.priceToman
  );

  const discountPct =
    product && hasDiscount
      ? Math.round(
          ((product.priceToman - Number(product.discountPriceToman)) / product.priceToman) *
            100
        )
      : 0;

  const handleCopyShareUrl = async () => {
    try {
      await navigator.clipboard?.writeText(window.location.href);
      setCopiedUrl(true);
      showToast('لینک محصول کپی شد.');
      window.setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      showToast('امکان کپی خودکار وجود نداشت؛ آدرس صفحه را از مرورگر کپی کنید.');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen pt-24 pb-20 plaster-canvas">
        <div className="max-w-[1260px] mx-auto px-6 md:px-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
            <div className="lg:col-span-7 aspect-[4/3] bg-[#DFD8CC] animate-pulse" />
            <div className="lg:col-span-5 space-y-4">
              <div className="h-6 w-40 bg-[#DFD8CC] animate-pulse" />
              <div className="h-10 w-3/4 bg-[#DFD8CC] animate-pulse" />
              <div className="h-32 w-full bg-[#DFD8CC] animate-pulse" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (notFound || !product || !activeImage) {
    return (
      <div className="min-h-screen pt-28 pb-20 plaster-canvas flex flex-col justify-between">
        <div className="max-w-xl mx-auto px-6 py-16 text-center space-y-5">
          <p className="text-xs uppercase tracking-[0.22em] text-[#8B7152] font-semibold">
            404 · Archive Garment Not Found
          </p>
          <h1 className="font-display text-3xl md:text-4xl font-bold text-[#171614]">
            This piece is no longer in the active collection.
          </h1>
          <p dir="rtl" className="font-persian text-sm text-[#5C574F]">
            محصول مورد نظر یافت نشد یا ممکن است از لیست فروش فعلی خارج شده باشد.
          </p>
          <button
            type="button"
            onClick={() => navigate('/shop')}
            className="inline-flex items-center gap-2 px-6 py-3 bg-[#171614] text-[#F4F0E8] text-xs font-semibold uppercase tracking-[0.14em] cursor-pointer hover:bg-[#2E2B27] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Return to The Collection</span>
          </button>
        </div>
        <SiteFooter />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#EAE5DC] text-[#171614] pt-16">
      <section className="plaster-canvas border-b border-[#171614]/12 py-8 md:py-12">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 md:px-10">
          {/* Editorial Breadcrumb + Share Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4 pb-6 mb-8 border-b border-[#171614]/12">
            <nav
              aria-label="Breadcrumb"
              className="flex flex-wrap items-center gap-2 text-xs text-[#5C574F]"
            >
              <button
                type="button"
                onClick={() => navigate('/')}
                className="hover:text-[#171614] uppercase tracking-[0.14em] cursor-pointer"
              >
                Home
              </button>
              <span>/</span>
              <button
                type="button"
                onClick={() => navigate('/shop')}
                className="hover:text-[#171614] uppercase tracking-[0.14em] cursor-pointer"
              >
                The Collection
              </button>
              {categoryObj && (
                <>
                  <span>/</span>
                  <button
                    type="button"
                    onClick={() => navigate(`/shop?category=${categoryObj.id}`)}
                    className="hover:text-[#171614] uppercase tracking-[0.14em] cursor-pointer"
                  >
                    {categoryObj.labelEn}
                  </button>
                </>
              )}
              <span>/</span>
              <span className="text-[#171614] font-semibold uppercase tracking-[0.12em]">
                {product.nameEn}
              </span>
            </nav>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleCopyShareUrl}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#171614]/20 bg-[#F4F0E8] text-xs font-medium text-[#171614] hover:border-[#171614] transition-colors cursor-pointer"
              >
                {copiedUrl ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#2C5E3B]" />
                    <span dir="rtl" className="font-persian">
                      کپی شد
                    </span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span dir="rtl" className="font-persian">
                      اشتراک لینک
                    </span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => navigate('/shop')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#171614]/20 text-xs font-medium text-[#171614] hover:bg-[#171614] hover:text-[#F4F0E8] transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Collection</span>
              </button>
            </div>
          </div>

          {/* Main Product Split Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
            {/* Gallery Column */}
            <div className="lg:col-span-7 bg-[#F4F0E8] border border-[#171614]/15">
              <div className="relative aspect-[4/3] w-full bg-[#DFD8CC] overflow-hidden">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={activeImage.url}
                    initial={{ opacity: 0, scale: 1.02 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.99 }}
                    transition={{ duration: 0.25, ease: LUXURY_EASE }}
                    className="w-full h-full"
                  >
                    <StudioImage
                      src={activeImage.url}
                      alt={`${product.nameEn} — ${product.nameFa}`}
                      className={activeImage.focusClass}
                      fallbackTitle={product.nameEn}
                    />
                  </motion.div>
                </AnimatePresence>

                {hasDiscount && (
                  <span
                    dir="rtl"
                    className="font-persian absolute top-4 left-4 bg-[#171614] text-[#F4F0E8] px-3 py-1 text-xs font-semibold tabular-nums"
                  >
                    {toPersianDigits(discountPct)}٪ تخفیف ویژه
                  </span>
                )}

                {images.length > 1 && (
                  <>
                    <button
                      type="button"
                      aria-label="Previous image"
                      onClick={() =>
                        setActiveImageIdx((prev) => (prev - 1 + images.length) % images.length)
                      }
                      className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center bg-[#F4F0E8]/92 border border-[#171614]/20 text-[#171614] hover:bg-[#171614] hover:text-[#F4F0E8] transition-colors cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="Next image"
                      onClick={() =>
                        setActiveImageIdx((prev) => (prev + 1) % images.length)
                      }
                      className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center bg-[#F4F0E8]/92 border border-[#171614]/20 text-[#171614] hover:bg-[#171614] hover:text-[#F4F0E8] transition-colors cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>

              {images.length > 1 && (
                <div className="p-3 bg-[#EAE5DC] border-t border-[#171614]/12 flex flex-wrap gap-2.5">
                  {images.map((img, idx) => {
                    const isThumbActive = idx === activeImageIdx;
                    return (
                      <button
                        key={img.id || idx}
                        type="button"
                        onClick={() => setActiveImageIdx(idx)}
                        className={`relative w-20 h-14 overflow-hidden border transition-opacity cursor-pointer ${
                          isThumbActive
                            ? 'border-[#171614] opacity-100 ring-2 ring-inset ring-[#171614]'
                            : 'border-[#171614]/20 opacity-65 hover:opacity-100'
                        }`}
                      >
                        <StudioImage src={img.url} alt="" className={img.focusClass} />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Purchase Module Column */}
            <div className="lg:col-span-5 bg-[#F4F0E8] border border-[#171614]/15 p-6 md:p-8 space-y-6">
              <div>
                <p className="text-xs uppercase tracking-[0.18em] text-[#8B7152] font-semibold">
                  {product.subTypeEn}
                </p>
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#171614] mt-1.5">
                  {product.nameEn}
                </h1>
                <p className="text-sm text-[#5C574F] leading-relaxed mt-3">
                  {product.descriptionEn}
                </p>
              </div>

              {/* Persian RTL Specification & Price */}
              <div
                dir="rtl"
                className="font-persian pt-5 border-t border-[#171614]/12 space-y-3"
              >
                <div className="flex items-center justify-between gap-2 text-xs text-[#5C574F]">
                  <span>{product.subTypeFa}</span>
                  <span className="tabular-nums font-semibold text-[#171614]">
                    {activeVariant
                      ? activeVariant.stockQty > 0
                        ? `موجودی انبار: ${toPersianDigits(activeVariant.stockQty)} عدد`
                        : 'ناموجود در انبار'
                      : product.stockNoteFa}
                  </span>
                </div>

                <h2 className="text-xl font-bold text-[#171614]">{product.nameFa}</h2>

                <div className="text-xs text-[#5C574F] space-y-1.5 bg-[#EAE5DC]/60 border border-[#171614]/10 p-3.5">
                  <p>
                    جنس پارچه / متریال:{' '}
                    <strong className="text-[#171614]">{product.fabricFa}</strong>
                  </p>
                  <p>
                    تن‌خور و برش:{' '}
                    <strong className="text-[#171614]">{product.fitFa}</strong>
                  </p>
                  {product.stockNoteFa && (
                    <p>
                      وضعیت عرضه:{' '}
                      <strong className="text-[#171614]">{product.stockNoteFa}</strong>
                    </p>
                  )}
                </div>

                <div className="flex items-baseline gap-3 pt-2">
                  <p className="text-2xl font-bold text-[#171614] tabular-nums">
                    {formatToman(product.effectivePriceToman)}
                  </p>
                  {hasDiscount && (
                    <span className="text-sm line-through text-[#5C574F] tabular-nums">
                      {formatToman(product.priceToman)}
                    </span>
                  )}
                </div>
              </div>

              {/* Color, Size, Quantity & Add CTA */}
              <div dir="rtl" className="font-persian space-y-4 pt-2 border-t border-[#171614]/12">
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
                          className={`min-w-[48px] h-10 px-3 text-xs font-semibold tabular-nums border transition-colors cursor-pointer ${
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
                    const ok = await addToCart(product, activeVariant.id, true, quantity);
                    if (ok) {
                      setAddingState('added');
                      window.setTimeout(() => setAddingState('idle'), 1200);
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
                    <>
                      <ShoppingBag className="w-4 h-4" />
                      <span>افزودن به سبد خرید</span>
                    </>
                  )}
                </motion.button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Related Archive Pieces */}
      {relatedProducts.length > 0 && (
        <section className="py-12 md:py-16 border-b border-[#171614]/12 bg-[#EAE5DC]">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 md:px-10">
            <div className="flex items-end justify-between gap-4 pb-6 border-b border-[#171614]/12">
              <div>
                <p className="text-xs uppercase tracking-[0.2em] text-[#5C574F]">
                  Same Chapter
                </p>
                <h2 className="font-display text-2xl font-bold text-[#171614] mt-1">
                  Complementary Pieces
                </h2>
              </div>
              <button
                type="button"
                onClick={() => navigate(`/shop?category=${product.categoryId}`)}
                className="text-xs font-semibold uppercase tracking-[0.14em] underline text-[#171614] cursor-pointer"
              >
                View All in Category
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 mt-8">
              {relatedProducts.map((rel) => (
                <button
                  key={rel.id}
                  type="button"
                  onClick={() => navigate(`/product/${rel.id}`)}
                  className="group text-left bg-[#F4F0E8] border border-[#171614]/12 hover:border-[#171614]/35 transition-all cursor-pointer flex flex-col"
                >
                  <div className="aspect-[4/3] w-full overflow-hidden bg-[#DFD8CC]">
                    <div className="w-full h-full transition-transform duration-500 group-hover:scale-[1.04]">
                      <StudioImage
                        src={rel.imageUrl}
                        alt={rel.nameEn}
                        className={rel.imageFocusClass}
                      />
                    </div>
                  </div>
                  <div className="p-4 w-full space-y-1.5">
                    <p className="text-[11px] uppercase tracking-[0.12em] text-[#5C574F]">
                      {rel.subTypeEn}
                    </p>
                    <p dir="rtl" className="font-persian text-sm font-bold text-[#171614] text-right">
                      {rel.nameFa}
                    </p>
                    <p
                      dir="rtl"
                      className="font-persian text-xs font-semibold text-[#5C574F] text-right tabular-nums"
                    >
                      {formatToman(rel.effectivePriceToman)}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      <SiteFooter />
    </div>
  );
}
