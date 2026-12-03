import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  Loader2,
  RotateCcw,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiFetch } from '../lib/api';
import type { CategoryDto, ProductDto, ShopProductsResponse } from '../types/store';
import { formatToman, toPersianDigits } from '../utils/persian';
import { SiteFooter } from './CraftsmanshipSection';
import { LUXURY_EASE, SOFT_EASE } from './MotionPrimitives';
import { StudioImage } from './StudioImage';

type ShopSort = 'featured' | 'newest' | 'price-asc' | 'price-desc';

interface ShopFiltersState {
  q: string;
  category: string;
  minPrice: string;
  maxPrice: string;
  inStock: boolean;
  featured: boolean;
  sort: ShopSort;
  page: number;
}

const ITEMS_PER_PAGE = 9;

function parseFiltersFromSearch(search: string): ShopFiltersState {
  const params = new URLSearchParams(search);
  const rawSort = params.get('sort') || 'featured';
  const sort: ShopSort =
    rawSort === 'newest' || rawSort === 'price-asc' || rawSort === 'price-desc'
      ? rawSort
      : 'featured';
  const rawPage = Number(params.get('page') || '1');
  return {
    q: params.get('q') || '',
    category: params.get('category') || 'all',
    minPrice: params.get('minPrice') || '',
    maxPrice: params.get('maxPrice') || '',
    inStock: params.get('inStock') === 'true' || params.get('inStock') === '1',
    featured: params.get('featured') === 'true' || params.get('featured') === '1',
    sort,
    page: Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1,
  };
}

function buildSearchFromFilters(f: ShopFiltersState): string {
  const params = new URLSearchParams();
  if (f.q.trim()) params.set('q', f.q.trim());
  if (f.category && f.category !== 'all') params.set('category', f.category);
  if (f.minPrice.trim()) params.set('minPrice', f.minPrice.trim());
  if (f.maxPrice.trim()) params.set('maxPrice', f.maxPrice.trim());
  if (f.inStock) params.set('inStock', 'true');
  if (f.featured) params.set('featured', 'true');
  if (f.sort !== 'featured') params.set('sort', f.sort);
  if (f.page > 1) params.set('page', String(f.page));
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

function ShopProductCard({ product }: { product: ProductDto }) {
  const { addToCart, openProductModal, navigate } = useStore();
  const [addingState, setAddingState] = useState<'idle' | 'adding' | 'added'>('idle');

  const firstAvailVariant =
    product.variants.find((v) => v.stockQty > 0) || product.variants[0];
  const outOfStock = !firstAvailVariant || product.totalStock <= 0;

  const primaryImage = product.images[0]?.url || product.imageUrl;
  const primaryFocus = product.images[0]?.focusClass || product.imageFocusClass;
  const secondaryImage = product.images.length > 1 ? product.images[1] : null;

  const uniqueSizes = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ size: string; inStock: boolean }> = [];
    for (const v of product.variants) {
      if (!seen.has(v.size)) {
        seen.add(v.size);
        const anyStock = product.variants.some(
          (item) => item.size === v.size && item.stockQty > 0
        );
        list.push({ size: v.size, inStock: anyStock });
      }
    }
    return list;
  }, [product.variants]);

  const hasDiscount =
    Boolean(product.discountPriceToman) &&
    Number(product.discountPriceToman) < product.priceToman;

  const discountPct = hasDiscount
    ? Math.round(
        ((product.priceToman - Number(product.discountPriceToman)) / product.priceToman) * 100
      )
    : 0;

  const handleQuickAdd = async () => {
    if (outOfStock || !firstAvailVariant || addingState === 'adding') return;
    setAddingState('adding');
    const ok = await addToCart(product, firstAvailVariant.id, true, 1);
    if (ok) {
      setAddingState('added');
      window.setTimeout(() => setAddingState('idle'), 1100);
    } else {
      setAddingState('idle');
    }
  };

  return (
    <motion.article
      layout="position"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.34, ease: LUXURY_EASE }}
      className="group bg-[#F4F0E8] border border-[#171614]/12 flex flex-col transition-[transform,box-shadow,border-color] duration-250 hover:-translate-y-1 hover:border-[#171614]/30 hover:shadow-[0_24px_48px_-22px_rgba(23,22,20,0.22)]"
    >
      {/* Image Frame with Optional Secondary Hover Crossfade */}
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#DFD8CC]">
        <button
          type="button"
          onClick={() => openProductModal(product)}
          aria-label={`View details for ${product.nameEn}`}
          className="block w-full h-full text-left cursor-pointer"
        >
          <div className="w-full h-full transition-transform duration-600 ease-out group-hover:scale-[1.04]">
            <StudioImage
              src={primaryImage}
              alt={`${product.nameEn} — ${product.nameFa}`}
              className={primaryFocus}
              fallbackTitle={product.nameEn}
            />
          </div>

          {secondaryImage && (
            <div className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500 ease-out group-hover:opacity-100">
              <StudioImage
                src={secondaryImage.url}
                alt=""
                className={secondaryImage.focusClass}
              />
            </div>
          )}
        </button>

        {/* Badges */}
        <div className="pointer-events-none absolute top-3 inset-x-3 flex items-start justify-between gap-2">
          {hasDiscount ? (
            <span
              dir="rtl"
              className="font-persian bg-[#171614] text-[#F4F0E8] px-2.5 py-1 text-[11px] font-semibold tabular-nums"
            >
              {toPersianDigits(discountPct)}٪ تخفیف
            </span>
          ) : (
            <span />
          )}

          {outOfStock ? (
            <span
              dir="rtl"
              className="font-persian bg-[#9B2C2C] text-[#F4F0E8] px-2.5 py-1 text-[11px] font-semibold"
            >
              ناموجود
            </span>
          ) : product.isFeatured ? (
            <span className="bg-[#F4F0E8]/92 text-[#171614] border border-[#171614]/15 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em]">
              Featured
            </span>
          ) : null}
        </div>

        {/* Hover Quick View Strip */}
        <button
          type="button"
          onClick={() => openProductModal(product)}
          className="hidden sm:inline-flex items-center gap-1.5 absolute bottom-3 right-3 bg-[#F4F0E8]/94 text-[#171614] border border-[#171614]/20 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] opacity-0 translate-y-1.5 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-250 hover:bg-[#171614] hover:text-[#F4F0E8] cursor-pointer"
        >
          <Eye className="w-3.5 h-3.5" />
          <span>Quick View</span>
        </button>
      </div>

      {/* Product Body */}
      <div className="p-5 flex flex-col flex-1 justify-between gap-4">
        <div>
          <div className="flex items-center justify-between gap-2 text-[11px] text-[#5C574F]">
            <span className="uppercase tracking-[0.14em] font-medium truncate">
              {product.subTypeEn}
            </span>
            <span dir="rtl" className="font-persian shrink-0">
              {outOfStock ? 'ناموجود' : product.stockNoteFa}
            </span>
          </div>

          <div dir="rtl" className="font-persian mt-2.5 text-right">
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

            {/* Available Sizes Preview */}
            {uniqueSizes.length > 0 && (
              <div className="flex flex-wrap items-center gap-1 mt-3">
                {uniqueSizes.slice(0, 6).map((sz) => (
                  <span
                    key={sz.size}
                    className={`px-2 py-0.5 text-[11px] border tabular-nums ${
                      sz.inStock
                        ? 'border-[#171614]/20 text-[#171614] bg-[#EAE5DC]/45'
                        : 'border-[#171614]/10 text-[#5C574F]/50 line-through'
                    }`}
                  >
                    {sz.size}
                  </span>
                ))}
              </div>
            )}

            <div className="flex items-baseline gap-2.5 mt-3.5">
              <p className="text-base font-bold text-[#171614] tabular-nums">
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

        {/* Actions */}
        <div
          dir="rtl"
          className="font-persian pt-3.5 border-t border-[#171614]/10 grid grid-cols-1 min-[360px]:grid-cols-5 gap-2"
        >
          <motion.button
            type="button"
            disabled={outOfStock || addingState === 'adding'}
            whileTap={outOfStock ? undefined : { scale: 0.97 }}
            onClick={handleQuickAdd}
            className={`min-[360px]:col-span-3 inline-flex items-center justify-center gap-1.5 text-[#F4F0E8] disabled:bg-[#5C574F]/35 disabled:cursor-not-allowed transition-colors py-2.5 px-3 text-xs font-semibold cursor-pointer ${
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
              <>
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>افزودن به سبد</span>
              </>
            )}
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={() => openProductModal(product)}
            className="min-[360px]:col-span-2 border border-[#171614]/25 text-[#171614] hover:border-[#171614] hover:bg-[#171614]/5 transition-colors py-2.5 px-3 text-xs font-medium cursor-pointer"
          >
            مشاهده سریع
          </motion.button>
        </div>
      </div>
    </motion.article>
  );
}

export function ShopPage() {
  const { currentSearch, categories: storeCategories } = useStore();
  const [filters, setFilters] = useState<ShopFiltersState>(() =>
    parseFiltersFromSearch(window.location.search)
  );
  const [searchDraft, setSearchDraft] = useState(filters.q);

  const [apiCategories, setApiCategories] = useState<CategoryDto[]>(storeCategories);
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [priceBounds, setPriceBounds] = useState<{ minToman: number; maxToman: number }>({
    minToman: 0,
    maxToman: 0,
  });

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const heroRef = useRef<HTMLElement | null>(null);
  const catalogTopRef = useRef<HTMLDivElement | null>(null);

  // Hydrate when URL changes externally (e.g., Categories mega-menu or browser back/forward)
  useEffect(() => {
    const parsed = parseFiltersFromSearch(currentSearch);
    setFilters(parsed);
    setSearchDraft(parsed.q);
  }, [currentSearch]);

  // Subtle hero entrance animation
  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || !heroRef.current) return;

    const ctx = gsap.context(() => {
      gsap.from('.shop-hero-reveal', {
        y: 22,
        opacity: 0,
        duration: 0.75,
        stagger: 0.09,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });
    }, heroRef);
    return () => ctx.revert();
  }, []);

  // Debounce keyword search draft -> filters
  useEffect(() => {
    if (searchDraft === filters.q) return;
    const t = window.setTimeout(() => {
      setFilters((prev) => ({ ...prev, q: searchDraft, page: 1 }));
    }, 260);
    return () => window.clearTimeout(t);
  }, [searchDraft, filters.q]);

  // Keep URL synchronized cleanly with active filters
  useEffect(() => {
    const nextSearch = buildSearchFromFilters(filters);
    const targetUrl = `/shop${nextSearch}`;
    if (targetUrl !== window.location.pathname + window.location.search) {
      window.history.replaceState({}, '', targetUrl);
    }
  }, [filters]);

  const fetchShopProducts = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const qs = new URLSearchParams();
      if (filters.q.trim()) qs.set('q', filters.q.trim());
      if (filters.category && filters.category !== 'all') qs.set('category', filters.category);
      if (filters.minPrice.trim()) qs.set('minPrice', filters.minPrice.trim());
      if (filters.maxPrice.trim()) qs.set('maxPrice', filters.maxPrice.trim());
      if (filters.inStock) qs.set('inStock', 'true');
      if (filters.featured) qs.set('featured', 'true');
      qs.set('sort', filters.sort);
      qs.set('page', String(filters.page));
      qs.set('limit', String(ITEMS_PER_PAGE));

      const res = await apiFetch<ShopProductsResponse>(`/api/shop/products?${qs.toString()}`);
      setApiCategories(res.categories);
      setProducts(res.products);
      setTotalCount(res.totalCount);
      setTotalPages(res.totalPages);
      setPriceBounds(res.priceBounds);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to load collection from the server.'
      );
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    fetchShopProducts();
  }, [fetchShopProducts]);

  const categoriesList = apiCategories.length > 0 ? apiCategories : storeCategories;
  const activeCatObj = categoriesList.find((c) => c.id === filters.category);

  const hasActiveFilters = Boolean(
    filters.q.trim() ||
      (filters.category && filters.category !== 'all') ||
      filters.minPrice.trim() ||
      filters.maxPrice.trim() ||
      filters.inStock ||
      filters.featured
  );

  const resetAllFilters = () => {
    setSearchDraft('');
    setFilters({
      q: '',
      category: 'all',
      minPrice: '',
      maxPrice: '',
      inStock: false,
      featured: false,
      sort: 'featured',
      page: 1,
    });
  };

  const changePage = (nextPage: number) => {
    const bounded = Math.max(1, Math.min(totalPages, nextPage));
    setFilters((prev) => ({ ...prev, page: bounded }));
    catalogTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const heroImage =
    activeCatObj?.showcaseImage || '/src/assets/images/gholamian_hero_rack_1796145652338.jpg';

  const filterSidebarContent = (
    <div className="space-y-6">
      {/* Search */}
      <div>
        <label
          htmlFor="shop-search-input"
          className="block text-[11px] font-semibold uppercase tracking-[0.18em] text-[#5C574F] mb-2"
        >
          Search Archive
        </label>
        <div className="relative">
          <Search className="w-4 h-4 text-[#5C574F] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            id="shop-search-input"
            type="text"
            dir="auto"
            value={searchDraft}
            onChange={(e) => setSearchDraft(e.target.value)}
            placeholder="Suits, wool, پیراهن, تیشرت..."
            className="w-full bg-white border border-[#171614]/20 pl-9 pr-8 py-2.5 text-xs text-[#171614] placeholder:text-[#5C574F]/60"
          />
          {searchDraft && (
            <button
              type="button"
              onClick={() => {
                setSearchDraft('');
                setFilters((prev) => ({ ...prev, q: '', page: 1 }));
              }}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#5C574F] hover:text-[#171614] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Price Range */}
      <div className="pt-5 border-t border-[#171614]/12">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#5C574F] mb-2">
          Price Range (Toman)
        </p>
        {priceBounds.maxToman > 0 && (
          <p dir="rtl" className="font-persian text-[11px] text-[#5C574F] mb-2.5 tabular-nums">
            بازه مجموعه: {formatToman(priceBounds.minToman)} تا{' '}
            {formatToman(priceBounds.maxToman)}
          </p>
        )}
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label htmlFor="shop-min-price" className="sr-only">
              Minimum price
            </label>
            <input
              id="shop-min-price"
              type="number"
              min={0}
              step={100000}
              dir="ltr"
              placeholder="Min"
              value={filters.minPrice}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, minPrice: e.target.value, page: 1 }))
              }
              className="w-full bg-white border border-[#171614]/20 px-2.5 py-2 text-xs text-[#171614] tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="shop-max-price" className="sr-only">
              Maximum price
            </label>
            <input
              id="shop-max-price"
              type="number"
              min={0}
              step={100000}
              dir="ltr"
              placeholder="Max"
              value={filters.maxPrice}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, maxPrice: e.target.value, page: 1 }))
              }
              className="w-full bg-white border border-[#171614]/20 px-2.5 py-2 text-xs text-[#171614] tabular-nums"
            />
          </div>
        </div>
      </div>

      {/* Availability & Featured */}
      <div className="pt-5 border-t border-[#171614]/12 space-y-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#5C574F]">
          Availability & Edit
        </p>

        <label className="flex items-center justify-between gap-3 cursor-pointer select-none py-1">
          <span className="text-xs text-[#171614]">In-stock pieces only</span>
          <input
            type="checkbox"
            checked={filters.inStock}
            onChange={(e) =>
              setFilters((prev) => ({ ...prev, inStock: e.target.checked, page: 1 }))
            }
            className="w-4 h-4 accent-[#171614] cursor-pointer"
          />
        </label>

        <label className="flex items-center justify-between gap-3 cursor-pointer select-none py-1">
          <span className="text-xs text-[#171614]">Featured Selection</span>
          <input
            type="checkbox"
            checked={filters.featured}
            onChange={(e) =>
              setFilters((prev) => ({ ...prev, featured: e.target.checked, page: 1 }))
            }
            className="w-4 h-4 accent-[#171614] cursor-pointer"
          />
        </label>
      </div>

      {hasActiveFilters && (
        <div className="pt-4 border-t border-[#171614]/12">
          <button
            type="button"
            onClick={resetAllFilters}
            className="w-full py-2.5 px-4 border border-[#171614] text-[#171614] hover:bg-[#171614] hover:text-[#F4F0E8] transition-colors text-xs font-semibold uppercase tracking-[0.14em] inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Clear All Filters</span>
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-[#EAE5DC] text-[#171614] pt-16">
      {/* A. EDITORIAL SHOP HERO */}
      <section
        ref={heroRef}
        className="plaster-canvas border-b border-[#171614]/12 py-12 md:py-16"
      >
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 md:px-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            <div className="lg:col-span-7 space-y-4">
              <p className="shop-hero-reveal text-xs font-semibold uppercase tracking-[0.22em] text-[#8B7152]">
                {activeCatObj
                  ? `Chapter ${activeCatObj.chapterNumber} · ${activeCatObj.labelEn}`
                  : 'Gholamian Ready-to-Wear'}
              </p>
              <h1 className="shop-hero-reveal font-display text-4xl sm:text-5xl md:text-6xl font-bold tracking-[-0.02em] uppercase leading-[0.96] text-[#171614]">
                THE COLLECTION
              </h1>
              <p className="shop-hero-reveal text-sm md:text-base text-[#5C574F] max-w-xl leading-relaxed">
                {activeCatObj
                  ? activeCatObj.descriptionEn
                  : 'Men’s formal and casual clothing from Turkish and American brands crafted in wool blends, cotton poplin, denim twill, and genuine leather.'}
              </p>
              <div className="shop-hero-reveal flex flex-wrap items-center gap-4 pt-2 text-xs text-[#5C574F]">
                <span className="uppercase tracking-[0.16em]">
                  {activeCatObj ? activeCatObj.materialNote : 'Autumn / Winter Archive'}
                </span>
                {activeCatObj && (
                  <>
                    <span className="text-[#171614]/30">◆</span>
                    <span dir="rtl" className="font-persian font-semibold text-[#171614]">
                      {activeCatObj.labelFa}
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="lg:col-span-5 shop-hero-reveal">
              <div className="aspect-[16/10] w-full overflow-hidden bg-[#DFD8CC] border border-[#171614]/15 shadow-[0_24px_50px_-24px_rgba(23,22,20,0.3)]">
                <StudioImage
                  src={heroImage}
                  alt={activeCatObj ? activeCatObj.labelEn : 'Gholamian Collection Studio'}
                  className="object-center transition-transform duration-700 hover:scale-[1.03]"
                  fallbackTitle="THE COLLECTION"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* B. DYNAMIC DATABASE CATEGORY NAVIGATION */}
      <section
        ref={catalogTopRef}
        aria-label="Category Navigation"
        className="bg-[#F4F0E8] border-b border-[#171614]/12 py-5"
      >
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 md:px-10">
          <div
            role="tablist"
            aria-label="Shop categories"
            className="flex flex-wrap items-center gap-2"
          >
            <button
              type="button"
              role="tab"
              aria-selected={filters.category === 'all'}
              onClick={() => setFilters((prev) => ({ ...prev, category: 'all', page: 1 }))}
              className={`relative px-3.5 py-2 text-xs font-medium border transition-colors cursor-pointer ${
                filters.category === 'all'
                  ? 'text-[#F4F0E8] border-[#171614]'
                  : 'bg-[#EAE5DC]/60 text-[#171614] border-[#171614]/15 hover:border-[#171614]'
              }`}
            >
              {filters.category === 'all' && (
                <motion.span
                  layoutId="shop-cat-active"
                  transition={{ duration: 0.25, ease: SOFT_EASE }}
                  className="absolute inset-0 bg-[#171614]"
                />
              )}
              <span className="relative z-10">All Pieces</span>
              <span className="relative z-10 mx-1.5 opacity-40">·</span>
              <span dir="rtl" className="relative z-10 font-persian">
                همه دسته‌ها
              </span>
            </button>

            {categoriesList.map((cat) => {
              const selected = filters.category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() =>
                    setFilters((prev) => ({ ...prev, category: cat.id, page: 1 }))
                  }
                  className={`relative px-3.5 py-2 text-xs font-medium border transition-colors cursor-pointer text-left ${
                    selected
                      ? 'text-[#F4F0E8] border-[#171614]'
                      : 'bg-[#EAE5DC]/60 text-[#171614] border-[#171614]/15 hover:border-[#171614]'
                  }`}
                >
                  {selected && (
                    <motion.span
                      layoutId="shop-cat-active"
                      transition={{ duration: 0.25, ease: SOFT_EASE }}
                      className="absolute inset-0 bg-[#171614]"
                    />
                  )}
                  <span className="relative z-10">{cat.labelEn}</span>
                  <span className="relative z-10 mx-1.5 opacity-40">·</span>
                  <span dir="rtl" className="relative z-10 font-persian">
                    {cat.labelFa}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* C. FILTERS + SORT TOOLBAR + PRODUCT GRID */}
      <section className="py-10 md:py-14">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 md:px-10">
          {/* Top Utility Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-[#171614]/12">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(true)}
                className="lg:hidden inline-flex items-center gap-2 border border-[#171614]/25 bg-[#F4F0E8] px-3.5 py-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#171614] hover:border-[#171614] cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Filters</span>
                {hasActiveFilters && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#8B7152]" />
                )}
              </button>

              <p className="text-xs sm:text-sm text-[#5C574F]">
                Showing{' '}
                <strong className="text-[#171614] tabular-nums">{products.length}</strong> of{' '}
                <strong className="text-[#171614] tabular-nums">{totalCount}</strong> pieces
              </p>
              <span dir="rtl" className="font-persian text-xs text-[#5C574F] hidden sm:inline">
                ({toPersianDigits(totalCount)} مدل موجود در آرشیو)
              </span>
            </div>

            <div className="flex items-center gap-3">
              <label
                htmlFor="shop-sort-select"
                className="text-xs text-[#5C574F] uppercase tracking-[0.12em] hidden sm:inline"
              >
                Sort
              </label>
              <select
                id="shop-sort-select"
                value={filters.sort}
                onChange={(e) =>
                  setFilters((prev) => ({
                    ...prev,
                    sort: e.target.value as ShopSort,
                    page: 1,
                  }))
                }
                className="bg-[#F4F0E8] border border-[#171614]/20 px-3.5 py-2 text-xs font-medium text-[#171614] cursor-pointer"
              >
                <option value="featured">Featured Edit</option>
                <option value="newest">Newest Arrivals</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
              </select>
            </div>
          </div>

          {/* Active Filter Indicators */}
          {hasActiveFilters && (
            <div className="flex flex-wrap items-center gap-2 pt-4">
              {filters.category !== 'all' && activeCatObj && (
                <button
                  type="button"
                  onClick={() =>
                    setFilters((prev) => ({ ...prev, category: 'all', page: 1 }))
                  }
                  className="inline-flex items-center gap-1.5 bg-[#171614] text-[#F4F0E8] px-3 py-1 text-xs cursor-pointer"
                >
                  <span>Category: {activeCatObj.labelEn}</span>
                  <X className="w-3 h-3" />
                </button>
              )}
              {filters.q.trim() && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchDraft('');
                    setFilters((prev) => ({ ...prev, q: '', page: 1 }));
                  }}
                  className="inline-flex items-center gap-1.5 bg-[#171614] text-[#F4F0E8] px-3 py-1 text-xs cursor-pointer"
                >
                  <span>Search: “{filters.q.trim()}”</span>
                  <X className="w-3 h-3" />
                </button>
              )}
              {filters.minPrice.trim() && (
                <button
                  type="button"
                  onClick={() =>
                    setFilters((prev) => ({ ...prev, minPrice: '', page: 1 }))
                  }
                  className="inline-flex items-center gap-1.5 bg-[#171614] text-[#F4F0E8] px-3 py-1 text-xs tabular-nums cursor-pointer"
                >
                  <span>Min: {Number(filters.minPrice).toLocaleString('en-US')} T</span>
                  <X className="w-3 h-3" />
                </button>
              )}
              {filters.maxPrice.trim() && (
                <button
                  type="button"
                  onClick={() =>
                    setFilters((prev) => ({ ...prev, maxPrice: '', page: 1 }))
                  }
                  className="inline-flex items-center gap-1.5 bg-[#171614] text-[#F4F0E8] px-3 py-1 text-xs tabular-nums cursor-pointer"
                >
                  <span>Max: {Number(filters.maxPrice).toLocaleString('en-US')} T</span>
                  <X className="w-3 h-3" />
                </button>
              )}
              {filters.inStock && (
                <button
                  type="button"
                  onClick={() =>
                    setFilters((prev) => ({ ...prev, inStock: false, page: 1 }))
                  }
                  className="inline-flex items-center gap-1.5 bg-[#171614] text-[#F4F0E8] px-3 py-1 text-xs cursor-pointer"
                >
                  <span>In Stock Only</span>
                  <X className="w-3 h-3" />
                </button>
              )}
              {filters.featured && (
                <button
                  type="button"
                  onClick={() =>
                    setFilters((prev) => ({ ...prev, featured: false, page: 1 }))
                  }
                  className="inline-flex items-center gap-1.5 bg-[#171614] text-[#F4F0E8] px-3 py-1 text-xs cursor-pointer"
                >
                  <span>Featured Only</span>
                  <X className="w-3 h-3" />
                </button>
              )}
              <button
                type="button"
                onClick={resetAllFilters}
                className="text-xs underline text-[#5C574F] hover:text-[#171614] px-2 py-1 cursor-pointer"
              >
                Clear All
              </button>
            </div>
          )}

          {/* Main Grid + Desktop Sidebar */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 mt-8 items-start">
            {/* Desktop Sidebar */}
            <aside className="hidden lg:block lg:col-span-3 bg-[#F4F0E8] border border-[#171614]/12 p-6 sticky top-24">
              {filterSidebarContent}
            </aside>

            {/* Product Results Column */}
            <div className="lg:col-span-9">
              {loading ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <div
                      key={n}
                      className="h-[430px] bg-[#F4F0E8]/75 border border-[#171614]/10 animate-pulse"
                    />
                  ))}
                </div>
              ) : errorMsg ? (
                <div className="bg-[#F4F0E8] border border-[#9B2C2C]/25 p-10 text-center space-y-4">
                  <AlertCircle className="w-7 h-7 text-[#9B2C2C] mx-auto" />
                  <p className="text-sm font-semibold text-[#171614]">{errorMsg}</p>
                  <button
                    type="button"
                    onClick={fetchShopProducts}
                    className="px-5 py-2.5 bg-[#171614] text-[#F4F0E8] text-xs font-semibold uppercase tracking-[0.14em] cursor-pointer"
                  >
                    Retry Loading
                  </button>
                </div>
              ) : products.length === 0 ? (
                <div className="bg-[#F4F0E8] border border-[#171614]/12 p-12 text-center space-y-4">
                  <p className="font-display text-xl font-bold text-[#171614]">
                    No Matching Garments Found
                  </p>
                  <p className="text-xs sm:text-sm text-[#5C574F] max-w-md mx-auto">
                    Try adjusting your search keywords, price ceiling, or category filter to explore more pieces from the Gholamian archive.
                  </p>
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#171614] text-[#F4F0E8] text-xs font-semibold uppercase tracking-[0.14em] cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset All Filters</span>
                  </button>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
                    {products.map((product) => (
                      <ShopProductCard key={product.id} product={product} />
                    ))}
                  </div>

                  {/* Pagination Controls */}
                  {totalPages > 1 && (
                    <nav
                      aria-label="Shop pagination"
                      className="mt-10 pt-6 border-t border-[#171614]/12 flex flex-wrap items-center justify-between gap-4"
                    >
                      <p className="text-xs text-[#5C574F] tabular-nums">
                        Page <strong className="text-[#171614]">{filters.page}</strong> of{' '}
                        <strong className="text-[#171614]">{totalPages}</strong>
                      </p>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={filters.page <= 1}
                          onClick={() => changePage(filters.page - 1)}
                          className="inline-flex items-center gap-1 px-3 py-2 border border-[#171614]/20 bg-[#F4F0E8] text-xs font-medium text-[#171614] hover:border-[#171614] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                          <span>Prev</span>
                        </button>

                        {Array.from({ length: totalPages }, (_, idx) => idx + 1).map(
                          (pageNum) => {
                            const active = pageNum === filters.page;
                            return (
                              <button
                                key={pageNum}
                                type="button"
                                onClick={() => changePage(pageNum)}
                                className={`min-w-[36px] h-9 px-2.5 text-xs font-semibold tabular-nums border transition-colors cursor-pointer ${
                                  active
                                    ? 'bg-[#171614] text-[#F4F0E8] border-[#171614]'
                                    : 'bg-[#F4F0E8] text-[#171614] border-[#171614]/20 hover:border-[#171614]'
                                }`}
                              >
                                {pageNum}
                              </button>
                            );
                          }
                        )}

                        <button
                          type="button"
                          disabled={filters.page >= totalPages}
                          onClick={() => changePage(filters.page + 1)}
                          className="inline-flex items-center gap-1 px-3 py-2 border border-[#171614]/20 bg-[#F4F0E8] text-xs font-medium text-[#171614] hover:border-[#171614] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                        >
                          <span>Next</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </nav>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Mobile / Tablet Filter Drawer */}
      <AnimatePresence>
        {mobileFiltersOpen && (
          <motion.div
            key="shop-mobile-filters-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="Shop Filters"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22, ease: SOFT_EASE }}
            onClick={() => setMobileFiltersOpen(false)}
            className="fixed inset-0 z-50 bg-[#171614]/55 backdrop-blur-xs flex justify-start"
          >
            <motion.div
              key="shop-mobile-filters-panel"
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.3, ease: LUXURY_EASE }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-xs h-full bg-[#F4F0E8] border-r border-[#171614]/15 shadow-2xl flex flex-col justify-between overflow-y-auto p-6"
            >
              <div>
                <div className="flex items-center justify-between pb-4 mb-5 border-b border-[#171614]/12">
                  <p className="text-xs font-bold uppercase tracking-[0.18em]">
                    Filter Collection
                  </p>
                  <button
                    type="button"
                    onClick={() => setMobileFiltersOpen(false)}
                    aria-label="Close filters"
                    className="w-8 h-8 flex items-center justify-center border border-[#171614]/20 hover:bg-[#171614] hover:text-[#F4F0E8] transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                {filterSidebarContent}
              </div>

              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="mt-6 w-full py-3 bg-[#171614] text-[#F4F0E8] text-xs font-semibold uppercase tracking-[0.14em] cursor-pointer"
              >
                Show {totalCount} Pieces
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <SiteFooter />
    </div>
  );
}
