import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Loader2, Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { FREE_SHIPPING_THRESHOLD, useStore } from '../context/StoreContext';
import { formatToman, toPersianDigits } from '../utils/persian';
import { LUXURY_EASE, SOFT_EASE, ValidationShakeBanner } from './MotionPrimitives';
import { StudioImage } from './StudioImage';

export function CartDrawer() {
  const {
    cartItems,
    cartCount,
    subtotalToman,
    discountPercent,
    discountCode,
    discountToman,
    shippingToman,
    finalTotalToman,
    isCartOpen,
    closeCart,
    openCheckout,
    updateCartQuantity,
    removeFromCart,
    applyDiscountCode,
    clearDiscountCode,
  } = useStore();

  const [promoInput, setPromoInput] = useState('');
  const [applyingPromo, setApplyingPromo] = useState(false);
  const [promoFeedback, setPromoFeedback] = useState<{
    ok: boolean;
    messageFa: string;
  } | null>(null);

  useEffect(() => {
    if (!isCartOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeCart();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isCartOpen, closeCart]);

  const remainingForFreeShipping = Math.max(0, FREE_SHIPPING_THRESHOLD - subtotalToman);
  const progressRatio = Math.min(1, subtotalToman / FREE_SHIPPING_THRESHOLD);

  const handleApplyPromo = async (e: React.FormEvent) => {
    e.preventDefault();
    setApplyingPromo(true);
    try {
      const res = await applyDiscountCode(promoInput);
      setPromoFeedback(res);
    } finally {
      setApplyingPromo(false);
    }
  };

  return (
    <AnimatePresence>
      {isCartOpen && (
        <motion.div
          key="cart-drawer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="سبد خرید"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.24, ease: SOFT_EASE }}
          className="fixed inset-0 z-50 flex justify-end bg-[#171614]/50 backdrop-blur-xs"
          onClick={closeCart}
        >
          <motion.aside
            key="cart-drawer-panel"
            dir="rtl"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.34, ease: LUXURY_EASE }}
            onClick={(e) => e.stopPropagation()}
            className="font-persian w-full max-w-md h-full bg-[#F4F0E8] text-[#171614] border-r border-[#171614]/15 shadow-2xl flex flex-col"
          >
            <div className="px-6 py-5 border-b border-[#171614]/12 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ShoppingBag className="w-5 h-5 stroke-[1.6]" />
                <h2 className="text-lg font-bold">سبد خرید شما</h2>
                <span className="text-xs text-[#5C574F] tabular-nums">
                  ({toPersianDigits(cartCount)} کالا)
                </span>
              </div>
              <motion.button
                type="button"
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.92 }}
                onClick={closeCart}
                aria-label="بستن سبد خرید"
                className="w-9 h-9 flex items-center justify-center border border-[#171614]/15 hover:bg-[#171614] hover:text-[#F4F0E8] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </motion.button>
            </div>

            {cartItems.length > 0 && (
              <div className="px-6 py-3.5 bg-[#EAE5DC] border-b border-[#171614]/10">
                <p className="text-xs text-[#171614] font-medium">
                  {remainingForFreeShipping === 0
                    ? 'ارسال رایگان برای سفارش شما فعال شد.'
                    : `${formatToman(remainingForFreeShipping)} تا ارسال رایگان باقی مانده است`}
                </p>
                <div className="w-full h-1.5 bg-[#171614]/12 mt-2 overflow-hidden">
                  <motion.div
                    initial={false}
                    animate={{ scaleX: progressRatio }}
                    transition={{ duration: 0.45, ease: LUXURY_EASE }}
                    className="h-full w-full bg-[#171614] origin-right"
                  />
                </div>
              </div>
            )}

            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
              {cartItems.length === 0 ? (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.28, ease: LUXURY_EASE }}
                  className="h-full flex flex-col items-center justify-center text-center py-12"
                >
                  <ShoppingBag className="w-10 h-10 stroke-[1.2] text-[#5C574F] mb-3" />
                  <p className="text-base font-bold text-[#171614]">سبد خرید شما خالی است</p>
                  <p className="text-xs text-[#5C574F] mt-1.5 max-w-xs leading-relaxed">
                    از میان کت و شلوارها، پیراهن‌ها، شلوارها، پافرها و عطرهای غلامیان انتخاب کنید.
                  </p>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    onClick={closeCart}
                    className="mt-6 px-5 py-2.5 bg-[#171614] text-[#F4F0E8] text-xs font-semibold cursor-pointer hover:bg-[#2E2B27] transition-colors"
                  >
                    بازگشت به فروشگاه
                  </motion.button>
                </motion.div>
              ) : (
                <AnimatePresence initial={false}>
                  {cartItems.map((item) => (
                    <motion.div
                      key={item.cartItemId}
                      layout="position"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, x: 24, transition: { duration: 0.2 } }}
                      transition={{ duration: 0.24, ease: LUXURY_EASE }}
                      className="bg-[#EAE5DC]/70 border border-[#171614]/10 p-3.5 flex gap-3.5 hover:border-[#171614]/25 transition-colors"
                    >
                      <div className="w-20 h-20 shrink-0 overflow-hidden bg-[#DFD8CC]">
                        <StudioImage
                          src={item.imageUrl}
                          alt={item.nameFa}
                          className={item.imageFocusClass}
                        />
                      </div>

                      <div className="flex-1 min-w-0 flex flex-col justify-between">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="text-sm font-bold text-[#171614] truncate">
                              {item.nameFa}
                            </h3>
                            <p className="text-xs text-[#5C574F] mt-0.5 tabular-nums flex items-center gap-1.5">
                              <span>سایز: {item.size}</span>
                              <span>·</span>
                              <span
                                className="inline-block w-2.5 h-2.5 rounded-full border border-[#171614]/30"
                                style={{ backgroundColor: item.colorHex }}
                              />
                              <span>{item.colorNameFa}</span>
                            </p>
                            {!item.isAvailable && (
                              <p className="text-[11px] text-[#9B2C2C] mt-1 font-medium">
                                موجودی فعلی کافی نیست ({toPersianDigits(item.stockQty)} عدد)
                              </p>
                            )}
                          </div>
                          <motion.button
                            type="button"
                            aria-label="حذف کالا"
                            whileTap={{ scale: 0.88 }}
                            onClick={() => removeFromCart(item.cartItemId)}
                            className="text-[#5C574F] hover:text-[#9B2C2C] transition-colors p-1 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </motion.button>
                        </div>

                        <div className="flex items-center justify-between gap-2 mt-3">
                          <div className="inline-flex items-center border border-[#171614]/20 bg-[#F4F0E8]">
                            <motion.button
                              type="button"
                              aria-label="افزایش تعداد"
                              whileTap={{ scale: 0.9 }}
                              disabled={item.quantity >= item.stockQty}
                              onClick={() => updateCartQuantity(item.cartItemId, item.quantity + 1)}
                              className="w-7 h-7 flex items-center justify-center hover:bg-[#171614] hover:text-[#F4F0E8] disabled:opacity-35 transition-colors cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </motion.button>
                            <AnimatePresence mode="popLayout" initial={false}>
                              <motion.span
                                key={item.quantity}
                                initial={{ opacity: 0, y: -4 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: 4 }}
                                transition={{ duration: 0.14 }}
                                className="px-2.5 text-xs font-bold tabular-nums inline-block"
                              >
                                {toPersianDigits(item.quantity)}
                              </motion.span>
                            </AnimatePresence>
                            <motion.button
                              type="button"
                              aria-label="کاهش تعداد"
                              whileTap={{ scale: 0.9 }}
                              onClick={() => updateCartQuantity(item.cartItemId, item.quantity - 1)}
                              className="w-7 h-7 flex items-center justify-center hover:bg-[#171614] hover:text-[#F4F0E8] transition-colors cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </motion.button>
                          </div>

                          <p className="text-sm font-bold text-[#171614] tabular-nums">
                            {formatToman(item.lineTotalToman)}
                          </p>
                        </div>
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
              )}
            </div>

            {cartItems.length > 0 && (
              <div className="p-6 border-t border-[#171614]/15 bg-[#EAE5DC] space-y-4">
                <form onSubmit={handleApplyPromo} className="flex gap-2">
                  <input
                    type="text"
                    aria-label="کد تخفیف"
                    value={promoInput}
                    onChange={(e) => setPromoInput(e.target.value)}
                    placeholder="کد تخفیف (مثلا GHOLAMIAN10)"
                    className="flex-1 min-w-0 bg-[#F4F0E8] border border-[#171614]/20 px-3 py-2 text-xs text-[#171614] placeholder:text-[#5C574F]"
                  />
                  <motion.button
                    type="submit"
                    disabled={applyingPromo}
                    whileTap={{ scale: 0.96 }}
                    className="px-4 py-2 border border-[#171614] text-xs font-semibold hover:bg-[#171614] hover:text-[#F4F0E8] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5"
                  >
                    {applyingPromo && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>اعمال کد</span>
                  </motion.button>
                </form>

                {promoFeedback && (
                  <ValidationShakeBanner
                    message={promoFeedback.messageFa}
                    tone={promoFeedback.ok ? 'success' : 'error'}
                  />
                )}

                <div className="space-y-2 text-xs pt-2 border-t border-[#171614]/10">
                  <div className="flex items-center justify-between text-[#5C574F]">
                    <span>جمع کل کالاها</span>
                    <span className="tabular-nums font-medium text-[#171614]">
                      {formatToman(subtotalToman)}
                    </span>
                  </div>

                  {discountPercent > 0 && (
                    <motion.div
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="flex items-center justify-between text-[#2C5E3B]"
                    >
                      <div className="flex items-center gap-2">
                        <span>تخفیف ({discountCode})</span>
                        <button
                          type="button"
                          onClick={() => {
                            clearDiscountCode();
                            setPromoFeedback(null);
                            setPromoInput('');
                          }}
                          className="text-[11px] underline text-[#5C574F] hover:text-[#9B2C2C] cursor-pointer"
                        >
                          حذف کد
                        </button>
                      </div>
                      <span className="tabular-nums font-semibold">
                        − {formatToman(discountToman)}
                      </span>
                    </motion.div>
                  )}

                  <div className="flex items-center justify-between text-[#5C574F]">
                    <span>هزینه ارسال</span>
                    <span className="tabular-nums font-medium text-[#171614]">
                      {shippingToman === 0 ? 'رایگان' : formatToman(shippingToman)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-sm font-bold text-[#171614] pt-2 border-t border-[#171614]/12">
                    <span>مبلغ قابل پرداخت</span>
                    <span className="tabular-nums">{formatToman(finalTotalToman)}</span>
                  </div>
                </div>

                <motion.button
                  type="button"
                  whileHover={{ scale: 1.008 }}
                  whileTap={{ scale: 0.985 }}
                  onClick={openCheckout}
                  className="w-full py-3.5 bg-[#171614] text-[#F4F0E8] hover:bg-[#2E2B27] transition-colors text-sm font-bold cursor-pointer"
                >
                  ادامه فرآیند خرید و تسویه حساب
                </motion.button>
              </div>
            )}
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
