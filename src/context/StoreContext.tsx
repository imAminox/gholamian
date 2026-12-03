import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch, setMemoryAuthToken } from '../lib/api';
import type {
  AuthUser,
  CartItemDto,
  CategoryDto,
  ProductDto,
} from '../types/store';

export const FREE_SHIPPING_THRESHOLD = 10_000_000;
export const STANDARD_SHIPPING_COST = 250_000;

export interface CheckoutReceipt {
  mode: 'cod' | 'zarinpal_unconfigured' | 'zarinpal_redirect';
  orderNumber: string;
  totalToman: number;
  itemCount?: number;
  paymentGatewayConfigured: boolean;
  messageFa?: string;
  redirectUrl?: string;
}

interface StoreContextValue {
  currentPath: string;
  currentSearch: string;
  navigate: (to: string) => void;
  user: AuthUser | null;
  authLoading: boolean;
  categories: CategoryDto[];
  products: ProductDto[];
  catalogLoading: boolean;
  cartItems: CartItemDto[];
  cartCount: number;
  subtotalToman: number;
  discountPercent: number;
  discountCode: string;
  discountToman: number;
  shippingToman: number;
  finalTotalToman: number;
  isCartOpen: boolean;
  isCheckoutOpen: boolean;
  selectedProduct: ProductDto | null;
  activeCategory: string;
  lastReceipt: CheckoutReceipt | null;
  toastMessageFa: string | null;
  zarinpalConfigured: boolean;
  zarinpalSandbox: boolean;
  setActiveCategory: (category: string) => void;
  openCart: () => void;
  closeCart: () => void;
  openCheckout: () => void;
  closeCheckout: () => void;
  openProductModal: (product: ProductDto) => void;
  closeProductModal: () => void;
  refreshCatalog: () => Promise<void>;
  refreshCart: () => Promise<void>;
  refreshSession: () => Promise<void>;
  addToCart: (
    product: ProductDto,
    variantId?: number,
    openDrawer?: boolean,
    quantity?: number
  ) => Promise<boolean>;
  updateCartQuantity: (cartItemId: number, nextQty: number) => Promise<void>;
  removeFromCart: (cartItemId: number) => Promise<void>;
  applyDiscountCode: (code: string) => Promise<{ ok: boolean; messageFa: string }>;
  clearDiscountCode: () => void;
  submitCheckout: (payload: {
    customerName: string;
    phone: string;
    email?: string;
    province: string;
    city: string;
    address: string;
    postalCode: string;
    paymentMethod: 'zarinpal' | 'cod';
  }) => Promise<CheckoutReceipt>;
  clearLastReceipt: () => void;
  setAuthUserSession: (user: AuthUser | null, token?: string | null) => Promise<void>;
  logout: () => Promise<void>;
  showToast: (msg: string) => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [currentPath, setCurrentPath] = useState<string>(() => window.location.pathname || '/');
  const [currentSearch, setCurrentSearch] = useState<string>(() => window.location.search || '');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);

  const [cartItems, setCartItems] = useState<CartItemDto[]>([]);
  const [subtotalToman, setSubtotalToman] = useState(0);
  const [cartCount, setCartCount] = useState(0);

  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<ProductDto | null>(null);
  const [activeCategory, setActiveCategory] = useState<string>('all');

  const [discountCode, setDiscountCode] = useState('');
  const [discountPercent, setDiscountPercent] = useState(0);
  const [lastReceipt, setLastReceipt] = useState<CheckoutReceipt | null>(null);
  const [toastMessageFa, setToastMessageFa] = useState<string | null>(null);
  const [zarinpalConfigured, setZarinpalConfigured] = useState(false);
  const [zarinpalSandbox, setZarinpalSandbox] = useState(true);

  useEffect(() => {
    const onPopState = () => {
      setCurrentPath(window.location.pathname || '/');
      setCurrentSearch(window.location.search || '');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((to: string) => {
    const [nextPath, rawQuery] = to.split('?');
    const normalizedPath = nextPath || '/';
    const normalizedSearch = rawQuery ? `?${rawQuery}` : '';
    if (to === window.location.pathname + window.location.search) return;
    window.history.pushState({}, '', to);
    setCurrentPath(normalizedPath);
    setCurrentSearch(normalizedSearch);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMessageFa(msg);
  }, []);

  useEffect(() => {
    if (!toastMessageFa) return;
    const t = window.setTimeout(() => setToastMessageFa(null), 3000);
    return () => window.clearTimeout(t);
  }, [toastMessageFa]);

  const refreshCatalog = useCallback(async () => {
    try {
      const res = await apiFetch<{ categories: CategoryDto[]; products: ProductDto[] }>(
        '/api/catalog'
      );
      setCategories(res.categories);
      setProducts(res.products);
    } catch (err) {
      console.error('Failed to load catalog:', err);
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  const refreshCart = useCallback(async () => {
    try {
      const res = await apiFetch<{
        items: CartItemDto[];
        subtotalToman: number;
        itemCount: number;
      }>('/api/cart');
      setCartItems(res.items);
      setSubtotalToman(res.subtotalToman);
      setCartCount(res.itemCount);
    } catch (err) {
      console.error('Failed to load cart:', err);
    }
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const res = await apiFetch<{ user: AuthUser | null }>('/api/auth/me');
      setUser(res.user);
    } catch {
      setUser(null);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshCatalog();
    refreshSession().then(() => refreshCart());
    apiFetch<{ configured: boolean; sandbox: boolean }>('/api/payments/zarinpal/status')
      .then((s) => {
        setZarinpalConfigured(s.configured);
        setZarinpalSandbox(s.sandbox);
      })
      .catch(() => {});
  }, [refreshCatalog, refreshSession, refreshCart]);

  const discountToman = Math.round((subtotalToman * discountPercent) / 100);
  const afterDiscount = Math.max(0, subtotalToman - discountToman);
  const shippingToman =
    afterDiscount === 0 || afterDiscount >= FREE_SHIPPING_THRESHOLD
      ? 0
      : STANDARD_SHIPPING_COST;
  const finalTotalToman = afterDiscount + shippingToman;

  const addToCart = async (
    product: ProductDto,
    variantId?: number,
    openDrawer = true,
    quantity = 1
  ): Promise<boolean> => {
    const targetVariant =
      product.variants.find((v) => v.id === variantId) ||
      product.variants.find((v) => v.stockQty > 0) ||
      product.variants[0];

    if (!targetVariant) {
      showToast('هیچ تنوع فعالی برای این محصول ثبت نشده است.');
      return false;
    }
    if (targetVariant.stockQty <= 0) {
      showToast('این سایز و رنگ در حال حاضر ناموجود است.');
      return false;
    }

    const safeQty = Math.max(1, Math.min(20, Math.floor(quantity) || 1));
    const alreadyInCart =
      cartItems.find((ci) => ci.variantId === targetVariant.id)?.quantity ?? 0;

    if (alreadyInCart + safeQty > targetVariant.stockQty) {
      const remaining = Math.max(0, targetVariant.stockQty - alreadyInCart);
      showToast(
        remaining > 0
          ? `حداکثر ${remaining} عدد دیگر از این سایز و رنگ در انبار موجود است.`
          : 'حداکثر موجودی این سایز و رنگ در سبد خرید شما قرار دارد.'
      );
      return false;
    }

    try {
      const res = await apiFetch<{
        items: CartItemDto[];
        subtotalToman: number;
        itemCount: number;
      }>('/api/cart/items', {
        method: 'POST',
        body: JSON.stringify({ variantId: targetVariant.id, quantity: safeQty }),
      });
      setCartItems(res.items);
      setSubtotalToman(res.subtotalToman);
      setCartCount(res.itemCount);
      showToast(`${product.nameFa} به سبد خرید اضافه شد`);
      if (openDrawer) setIsCartOpen(true);
      return true;
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در افزودن به سبد خرید');
      return false;
    }
  };

  const updateCartQuantity = async (cartItemId: number, nextQty: number) => {
    try {
      const res = await apiFetch<{
        items: CartItemDto[];
        subtotalToman: number;
        itemCount: number;
      }>(`/api/cart/items/${cartItemId}`, {
        method: 'PATCH',
        body: JSON.stringify({ quantity: nextQty }),
      });
      setCartItems(res.items);
      setSubtotalToman(res.subtotalToman);
      setCartCount(res.itemCount);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در بروزرسانی تعداد');
    }
  };

  const removeFromCart = async (cartItemId: number) => {
    try {
      const res = await apiFetch<{
        items: CartItemDto[];
        subtotalToman: number;
        itemCount: number;
      }>(`/api/cart/items/${cartItemId}`, {
        method: 'DELETE',
      });
      setCartItems(res.items);
      setSubtotalToman(res.subtotalToman);
      setCartCount(res.itemCount);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در حذف کالا');
    }
  };

  const applyDiscountCode = async (code: string) => {
    try {
      const res = await apiFetch<{
        valid: boolean;
        code?: string;
        percentOff: number;
        messageFa: string;
      }>('/api/discounts/validate', {
        method: 'POST',
        body: JSON.stringify({ code }),
      });
      if (res.valid && res.code) {
        setDiscountCode(res.code);
        setDiscountPercent(res.percentOff);
        return { ok: true, messageFa: res.messageFa };
      }
      setDiscountCode('');
      setDiscountPercent(0);
      return { ok: false, messageFa: res.messageFa };
    } catch (err) {
      return {
        ok: false,
        messageFa: err instanceof Error ? err.message : 'خطا در بررسی کد تخفیف',
      };
    }
  };

  const clearDiscountCode = useCallback(() => {
    setDiscountCode('');
    setDiscountPercent(0);
  }, []);

  const submitCheckout = async (payload: {
    customerName: string;
    phone: string;
    email?: string;
    province: string;
    city: string;
    address: string;
    postalCode: string;
    paymentMethod: 'zarinpal' | 'cod';
  }): Promise<CheckoutReceipt> => {
    const res = await apiFetch<CheckoutReceipt>('/api/checkout', {
      method: 'POST',
      body: JSON.stringify({
        ...payload,
        discountCode,
      }),
    });

    if (res.mode === 'zarinpal_redirect' && res.redirectUrl) {
      window.location.href = res.redirectUrl;
      return res;
    }

    setLastReceipt(res);
    setDiscountCode('');
    setDiscountPercent(0);
    await Promise.all([refreshCart(), refreshCatalog()]);
    return res;
  };

  const setAuthUserSession = async (nextUser: AuthUser | null, token?: string | null) => {
    if (token !== undefined) {
      setMemoryAuthToken(token);
    }
    setUser(nextUser);
    await refreshCart();
  };

  const logout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setMemoryAuthToken(null);
    setUser(null);
    await refreshCart();
    showToast('با موفقیت از حساب کاربری خارج شدید.');
  };

  return (
    <StoreContext.Provider
      value={{
        currentPath,
        currentSearch,
        navigate,
        user,
        authLoading,
        categories,
        products,
        catalogLoading,
        cartItems,
        cartCount,
        subtotalToman,
        discountPercent,
        discountCode,
        discountToman,
        shippingToman,
        finalTotalToman,
        isCartOpen,
        isCheckoutOpen,
        selectedProduct,
        activeCategory,
        lastReceipt,
        toastMessageFa,
        zarinpalConfigured,
        zarinpalSandbox,
        setActiveCategory,
        openCart: () => setIsCartOpen(true),
        closeCart: () => setIsCartOpen(false),
        openCheckout: () => {
          setIsCartOpen(false);
          setIsCheckoutOpen(true);
        },
        closeCheckout: () => setIsCheckoutOpen(false),
        openProductModal: (product) => setSelectedProduct(product),
        closeProductModal: () => setSelectedProduct(null),
        refreshCatalog,
        refreshCart,
        refreshSession,
        addToCart,
        updateCartQuantity,
        removeFromCart,
        applyDiscountCode,
        clearDiscountCode,
        submitCheckout,
        clearLastReceipt: () => setLastReceipt(null),
        setAuthUserSession,
        logout,
        showToast,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
