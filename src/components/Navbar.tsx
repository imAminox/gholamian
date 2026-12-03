import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  ChevronDown,
  LayoutGrid,
  Menu,
  ShoppingBag,
  User,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { toPersianDigits } from '../utils/persian';
import { LUXURY_EASE, SOFT_EASE } from './MotionPrimitives';
import { StudioImage } from './StudioImage';

export function Navbar() {
  const {
    cartCount,
    openCart,
    currentPath,
    navigate,
    user,
    categories,
    products,
    activeCategory,
    setActiveCategory,
  } = useStore();

  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [categoriesOpen, setCategoriesOpen] = useState(false);

  const headerRef = useRef<HTMLElement | null>(null);
  const categoriesBtnRef = useRef<HTMLButtonElement | null>(null);

  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const product of products) {
      map.set(product.categoryId, (map.get(product.categoryId) ?? 0) + 1);
    }
    return map;
  }, [products]);

  useEffect(() => {
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        setScrolled(window.scrollY > 24);
        ticking = false;
      });
    };

    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
    setCategoriesOpen(false);
  }, [currentPath]);

  useEffect(() => {
    if (!categoriesOpen && !mobileMenuOpen) return;

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (headerRef.current && target && !headerRef.current.contains(target)) {
        setCategoriesOpen(false);
        setMobileMenuOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const wasCatOpen = categoriesOpen;
        setCategoriesOpen(false);
        setMobileMenuOpen(false);
        if (wasCatOpen) {
          categoriesBtnRef.current?.focus();
        }
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown, { passive: true });
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [categoriesOpen, mobileMenuOpen]);

  const scrollToSection = (sectionId: string) => {
    if (currentPath !== '/') {
      navigate('/');
      window.setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
      }, 280);
    } else {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleSelectCategory = (categoryId: string) => {
    setActiveCategory(categoryId);
    setCategoriesOpen(false);
    setMobileMenuOpen(false);
    if (currentPath.startsWith('/shop')) {
      navigate(categoryId === 'all' ? '/shop' : `/shop?category=${encodeURIComponent(categoryId)}`);
      return;
    }
    if (currentPath !== '/') {
      navigate(categoryId === 'all' ? '/shop' : `/shop?category=${encodeURIComponent(categoryId)}`);
      return;
    }
    scrollToSection('catalog');
  };

  const activeCategoryObj = categories.find((c) => c.id === activeCategory);

  return (
    <motion.header
      ref={headerRef}
      initial={{ opacity: 0, y: -12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: LUXURY_EASE }}
      className={`fixed top-0 inset-x-0 z-40 h-16 border-b transition-[background-color,border-color,box-shadow] duration-300 ${
        scrolled || categoriesOpen
          ? 'bg-[#EAE5DC]/98 backdrop-blur-lg border-[#171614]/15 shadow-[0_10px_28px_-18px_rgba(23,22,20,0.22)]'
          : 'bg-[#EAE5DC]/88 backdrop-blur-md border-[#171614]/10'
      }`}
    >
      <div className="max-w-[1320px] mx-auto h-full px-2.5 sm:px-5 md:px-6 lg:px-10 flex items-center justify-between gap-1.5 sm:gap-3 lg:gap-6">
        {/* Zone 1: Mobile nav toggle + Brand wordmark */}
        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={() => {
              setCategoriesOpen(false);
              setMobileMenuOpen((prev) => !prev);
            }}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            className="md:hidden inline-flex items-center justify-center w-7 h-7 sm:w-8 sm:h-8 border border-[#171614]/20 text-[#171614] hover:border-[#171614] transition-colors cursor-pointer shrink-0"
          >
            <AnimatePresence mode="wait" initial={false}>
              {mobileMenuOpen ? (
                <motion.span
                  key="close"
                  initial={{ opacity: 0, rotate: -45 }}
                  animate={{ opacity: 1, rotate: 0 }}
                  exit={{ opacity: 0, rotate: 45 }}
                  transition={{ duration: 0.16, ease: SOFT_EASE }}
                  className="inline-flex"
                >
                  <X className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </motion.span>
              ) : (
                <motion.span
                  key="open"
                  initial={{ opacity: 0, rotate: 45 }}
                  animate={{ opacity: 1, rotate: 0 }}
                  exit={{ opacity: 0, rotate: -45 }}
                  transition={{ duration: 0.16, ease: SOFT_EASE }}
                  className="inline-flex"
                >
                  <Menu className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </motion.span>
              )}
            </AnimatePresence>
          </button>

          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              setMobileMenuOpen(false);
              setCategoriesOpen(false);
              navigate('/');
            }}
            className="font-display text-xs min-[360px]:text-[13px] min-[390px]:text-sm sm:text-lg lg:text-xl font-bold tracking-[0.06em] min-[360px]:tracking-[0.08em] sm:tracking-[0.14em] lg:tracking-[0.2em] text-[#171614] whitespace-nowrap shrink-0 transition-opacity duration-200 hover:opacity-80"
          >
            GHOLAMIAN
          </a>
        </div>

        {/* Zone 2: Desktop editorial navigation links */}
        <nav
          aria-label="Primary"
          className="hidden md:flex items-center md:gap-3.5 lg:gap-7 text-xs lg:text-sm font-medium text-[#5C574F]"
        >
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              setMobileMenuOpen(false);
              setCategoriesOpen(false);
              navigate('/');
            }}
            className={`relative py-1 whitespace-nowrap shrink-0 transition-[color,transform] duration-200 hover:text-[#171614] hover:-translate-y-[1px] after:content-[''] after:absolute after:inset-x-0 after:bottom-0 after:h-[1px] after:bg-[#171614] after:origin-left after:transition-transform after:duration-250 ${
              currentPath === '/'
                ? 'text-[#171614] font-semibold after:scale-x-100'
                : 'after:scale-x-0 hover:after:scale-x-100'
            }`}
          >
            Home
          </a>

          <a
            href="/shop"
            onClick={(e) => {
              e.preventDefault();
              setMobileMenuOpen(false);
              setCategoriesOpen(false);
              navigate('/shop');
            }}
            className={`relative py-1 whitespace-nowrap shrink-0 transition-[color,transform] duration-200 hover:text-[#171614] hover:-translate-y-[1px] after:content-[''] after:absolute after:inset-x-0 after:bottom-0 after:h-[1px] after:bg-[#171614] after:origin-left after:transition-transform after:duration-250 ${
              currentPath.startsWith('/shop')
                ? 'text-[#171614] font-semibold after:scale-x-100'
                : 'after:scale-x-0 hover:after:scale-x-100'
            }`}
          >
            Shop
          </a>

          <a
            href="/contact"
            onClick={(e) => {
              e.preventDefault();
              setMobileMenuOpen(false);
              setCategoriesOpen(false);
              navigate('/contact');
            }}
            className={`relative py-1 whitespace-nowrap shrink-0 transition-[color,transform] duration-200 hover:text-[#171614] hover:-translate-y-[1px] after:content-[''] after:absolute after:inset-x-0 after:bottom-0 after:h-[1px] after:bg-[#171614] after:origin-left after:transition-transform after:duration-250 ${
              currentPath.startsWith('/contact')
                ? 'text-[#171614] font-semibold after:scale-x-100'
                : 'after:scale-x-0 hover:after:scale-x-100'
            }`}
          >
            Contact
          </a>
        </nav>

        {/* Zone 3: Distinctive Categories Button + Profile + RTL Persian Cart */}
        <div className="flex items-center gap-1 sm:gap-2 lg:gap-2.5 shrink-0">
          <motion.button
            ref={categoriesBtnRef}
            type="button"
            aria-expanded={categoriesOpen}
            aria-controls="header-categories-panel"
            whileHover={{ scale: 1.015 }}
            whileTap={{ scale: 0.97 }}
            transition={{ duration: 0.16, ease: SOFT_EASE }}
            onClick={() => {
              setMobileMenuOpen(false);
              setCategoriesOpen((prev) => !prev);
            }}
            className={`inline-flex items-center gap-1 sm:gap-1.5 lg:gap-2 border px-1.5 min-[360px]:px-2 md:px-2.5 lg:px-3.5 py-1.5 sm:py-2 text-[10px] min-[360px]:text-[11px] sm:text-xs font-semibold uppercase tracking-[0.04em] sm:tracking-[0.1em] lg:tracking-[0.14em] transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#171614] ${
              categoriesOpen
                ? 'bg-[#171614] text-[#F4F0E8] border-[#171614] shadow-sm'
                : 'bg-[#DFD8CC] text-[#171614] border-[#171614]/35 hover:border-[#171614] hover:bg-[#171614]/8'
            }`}
          >
            <LayoutGrid className="hidden lg:inline w-3.5 h-3.5 stroke-[1.75] shrink-0 text-[#8B7152]" />
            <span>Categories</span>
            {activeCategoryObj && !categoriesOpen && (
              <span
                aria-hidden="true"
                className="hidden lg:inline-block w-1.5 h-1.5 rounded-full bg-[#8B7152] shrink-0"
              />
            )}
            <ChevronDown
              className={`w-3 h-3 sm:w-3.5 sm:h-3.5 stroke-[1.85] shrink-0 transition-transform duration-200 ${
                categoriesOpen ? 'rotate-180' : 'rotate-0'
              }`}
            />
          </motion.button>

          <motion.a
            href="/account"
            onClick={(e) => {
              e.preventDefault();
              setMobileMenuOpen(false);
              setCategoriesOpen(false);
              navigate('/account');
            }}
            whileHover={{ scale: 1.015 }}
            whileTap={{ scale: 0.97 }}
            transition={{ duration: 0.16, ease: SOFT_EASE }}
            aria-label={user ? `Profile: ${user.fullName}` : 'Profile'}
            className={`inline-flex items-center gap-1 sm:gap-1.5 border px-2 md:px-2.5 lg:px-3 py-1.5 sm:py-2 text-[10px] min-[360px]:text-[11px] sm:text-xs md:text-sm font-medium transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#171614] ${
              currentPath.startsWith('/account')
                ? 'bg-[#171614] text-[#F4F0E8] border-[#171614]'
                : 'bg-[#F4F0E8]/80 text-[#171614] border-[#171614]/25 hover:border-[#171614] hover:bg-[#171614] hover:text-[#F4F0E8]'
            }`}
          >
            <User className="w-3.5 h-3.5 md:w-4 md:h-4 stroke-[1.75] shrink-0" />
            <span className="hidden min-[360px]:inline">Profile</span>
            {user && (
              <span
                aria-hidden="true"
                className="w-1.5 h-1.5 rounded-full bg-[#8B7152] shrink-0"
              />
            )}
          </motion.a>

          <motion.button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              setCategoriesOpen(false);
              openCart();
            }}
            dir="rtl"
            aria-label={`سبد خرید (${toPersianDigits(cartCount)})`}
            whileHover={{ scale: 1.015 }}
            whileTap={{ scale: 0.97 }}
            transition={{ duration: 0.16, ease: SOFT_EASE }}
            className="font-persian inline-flex items-center gap-1 sm:gap-1.5 lg:gap-2 bg-[#171614] text-[#F4F0E8] hover:bg-[#2E2B27] transition-colors duration-200 px-2 sm:px-2.5 lg:px-3.5 py-1.5 sm:py-2 text-[10px] min-[360px]:text-[11px] sm:text-xs md:text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#171614]"
          >
            <motion.span
              key={`bag-${cartCount}`}
              initial={{ scale: 1.18, rotate: -8 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ duration: 0.25, ease: LUXURY_EASE }}
              className="inline-flex shrink-0"
            >
              <ShoppingBag className="w-3.5 h-3.5 md:w-4 md:h-4 stroke-[1.75]" />
            </motion.span>
            <span className="hidden sm:inline">سبد خرید</span>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={cartCount}
                initial={{ opacity: 0, y: -5, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 5, scale: 0.9 }}
                transition={{ duration: 0.18, ease: SOFT_EASE }}
                className="tabular-nums text-[#EAE5DC]/90 inline-block"
              >
                ({toPersianDigits(cartCount)})
              </motion.span>
            </AnimatePresence>
          </motion.button>
        </div>
      </div>

      {/* Dynamic Categories Dropdown / Editorial Mega-Menu */}
      <AnimatePresence>
        {categoriesOpen && (
          <motion.div
            id="header-categories-panel"
            role="region"
            aria-label="Product Categories"
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.24, ease: LUXURY_EASE }}
            onClick={(e) => e.stopPropagation()}
            className="absolute top-full inset-x-0 bg-[#F4F0E8] border-b border-[#171614]/15 shadow-[0_26px_55px_-20px_rgba(23,22,20,0.28)] max-h-[calc(100vh-4.5rem)] overflow-y-auto"
          >
            <div className="max-w-[1320px] mx-auto px-4 sm:px-6 md:px-10 py-5 md:py-7">
              {/* Top Panel Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#171614]/12">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#8B7152]">
                    Gholamian Wardrobe Index
                  </p>
                  <p className="text-xs sm:text-sm text-[#5C574F] mt-0.5">
                    Select a collection to filter the catalog immediately
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setCategoriesOpen(false);
                      navigate('/shop');
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold uppercase tracking-[0.12em] bg-[#171614] text-[#F4F0E8] hover:bg-[#2E2B27] transition-colors cursor-pointer"
                  >
                    <span>Open Full Shop</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSelectCategory('all')}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold border transition-colors cursor-pointer ${
                      activeCategory === 'all'
                        ? 'bg-[#171614] text-[#F4F0E8] border-[#171614]'
                        : 'bg-[#EAE5DC]/70 text-[#171614] border-[#171614]/20 hover:border-[#171614]'
                    }`}
                  >
                    <span>All Pieces</span>
                    <span className="opacity-40">·</span>
                    <span dir="rtl" className="font-persian">
                      همه محصولات ({toPersianDigits(products.length)})
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCategoriesOpen(false)}
                    aria-label="Close categories panel"
                    className="w-8 h-8 flex items-center justify-center border border-[#171614]/20 text-[#171614] hover:bg-[#171614] hover:text-[#F4F0E8] transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Dynamic Categories Grid (Desktop/Tablet Mega-Menu + Responsive Mobile Cards) */}
              {categories.length === 0 ? (
                <p className="py-8 text-center text-xs uppercase tracking-[0.18em] text-[#5C574F]">
                  Loading categories...
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-4">
                  {categories.map((cat, idx) => {
                    const isActive = activeCategory === cat.id;
                    const count = categoryCounts.get(cat.id) ?? 0;

                    return (
                      <motion.button
                        key={cat.id}
                        type="button"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                          duration: 0.2,
                          delay: Math.min(idx * 0.03, 0.18),
                          ease: SOFT_EASE,
                        }}
                        onClick={() => handleSelectCategory(cat.id)}
                        className={`group text-left p-3 sm:p-3.5 border flex items-center gap-3.5 transition-all duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#171614] ${
                          isActive
                            ? 'bg-[#171614] text-[#F4F0E8] border-[#171614]'
                            : 'bg-[#EAE5DC]/65 text-[#171614] border-[#171614]/12 hover:bg-[#EAE5DC] hover:border-[#171614]/45'
                        }`}
                      >
                        <div className="w-14 h-14 sm:w-16 sm:h-16 shrink-0 overflow-hidden bg-[#DFD8CC] border border-[#171614]/12">
                          <StudioImage
                            src={cat.showcaseImage}
                            alt={cat.labelEn}
                            className="transition-transform duration-500 group-hover:scale-105"
                            fallbackTitle={cat.labelEn}
                          />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span
                              className={`tracking-[0.16em] uppercase font-semibold ${
                                isActive ? 'text-[#EAE5DC]/75' : 'text-[#8B7152]'
                              }`}
                            >
                              Ch. {cat.chapterNumber}
                            </span>
                            <span
                              dir="rtl"
                              className={`font-persian tabular-nums ${
                                isActive ? 'text-[#EAE5DC]/85' : 'text-[#5C574F]'
                              }`}
                            >
                              {toPersianDigits(count)} مدل
                            </span>
                          </div>

                          <p className="font-display text-sm font-bold truncate mt-0.5">
                            {cat.labelEn}
                          </p>

                          <div className="flex items-center justify-between gap-2 mt-1">
                            <p
                              dir="rtl"
                              className={`font-persian text-xs font-medium truncate ${
                                isActive ? 'text-[#F4F0E8]/90' : 'text-[#5C574F]'
                              }`}
                            >
                              {cat.labelFa}
                            </p>
                            <ArrowRight
                              className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 ${
                                isActive ? 'text-[#F4F0E8]' : 'text-[#171614]/60'
                              }`}
                            />
                          </div>
                        </div>
                      </motion.button>
                    );
                  })}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Animated Mobile Navigation Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            key="mobile-nav-drawer"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: LUXURY_EASE }}
            onClick={(e) => e.stopPropagation()}
            className="md:hidden absolute top-full inset-x-0 bg-[#F4F0E8] border-b border-[#171614]/15 shadow-lg px-4 py-4 max-h-[calc(100vh-4.5rem)] overflow-y-auto"
          >
            <nav aria-label="Mobile" className="flex flex-col gap-1">
              {[
                { label: 'Home / Collection', path: '/', delay: 0.02 },
                { label: 'Shop — The Collection', path: '/shop', delay: 0.04 },
                { label: 'Contact Us', path: '/contact', delay: 0.06 },
              ].map((routeItem) => {
                const isActive =
                  routeItem.path === '/'
                    ? currentPath === '/'
                    : currentPath.startsWith(routeItem.path);
                return (
                  <motion.a
                    key={routeItem.path}
                    href={routeItem.path}
                    onClick={(e) => {
                      e.preventDefault();
                      setMobileMenuOpen(false);
                      navigate(routeItem.path);
                    }}
                    initial={{ opacity: 0, x: -6 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.2, delay: routeItem.delay, ease: LUXURY_EASE }}
                    className={`px-3 py-2.5 text-sm transition-colors border-b border-[#171614]/8 flex items-center justify-between ${
                      isActive
                        ? 'font-bold text-[#171614] bg-[#EAE5DC]/80'
                        : 'font-medium text-[#171614] hover:bg-[#EAE5DC]'
                    }`}
                  >
                    <span>{routeItem.label}</span>
                    <ArrowRight className="w-3.5 h-3.5 opacity-60" />
                  </motion.a>
                );
              })}

              <motion.button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setCategoriesOpen(true);
                }}
                initial={{ opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.2, delay: 0.12, ease: LUXURY_EASE }}
                className="px-3 py-2.5 text-sm font-semibold text-[#171614] hover:bg-[#EAE5DC] transition-colors border-b border-[#171614]/8 flex items-center justify-between text-left cursor-pointer"
              >
                <span>Browse All Categories ({categories.length})</span>
                <LayoutGrid className="w-4 h-4 text-[#8B7152]" />
              </motion.button>
              <motion.a
                href="/account"
                onClick={(e) => {
                  e.preventDefault();
                  setMobileMenuOpen(false);
                  navigate('/account');
                }}
                initial={{ opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.2, delay: 0.14, ease: LUXURY_EASE }}
                className="px-3 py-2.5 text-sm font-medium text-[#8B7152] hover:bg-[#EAE5DC] transition-colors flex items-center justify-between"
              >
                <span>Customer Profile</span>
                <User className="w-4 h-4" />
              </motion.a>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.header>
  );
}
