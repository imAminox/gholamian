import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, CheckCircle2, Loader2, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiFetch } from '../lib/api';
import type { ShippingAddressDto } from '../types/store';
import { formatToman, toPersianDigits } from '../utils/persian';
import { LUXURY_EASE, ModalShell, SOFT_EASE, ValidationShakeBanner } from './MotionPrimitives';

export function CheckoutModal() {
  const {
    isCheckoutOpen,
    closeCheckout,
    finalTotalToman,
    cartCount,
    user,
    submitCheckout,
    lastReceipt,
    clearLastReceipt,
    zarinpalConfigured,
    zarinpalSandbox,
    navigate,
  } = useStore();

  const [savedAddresses, setSavedAddresses] = useState<ShippingAddressDto[]>([]);
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [province, setProvince] = useState('تهران');
  const [city, setCity] = useState('تهران');
  const [address, setAddress] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'zarinpal' | 'cod'>('zarinpal');
  const [submitting, setSubmitting] = useState(false);
  const [errorFa, setErrorFa] = useState('');

  useEffect(() => {
    if (!isCheckoutOpen) return;
    if (user) {
      setCustomerName((prev) => prev || user.fullName);
      setPhone((prev) => prev || user.phone);
      setEmail((prev) => prev || user.email);
      apiFetch<{ addresses: ShippingAddressDto[] }>('/api/auth/addresses')
        .then((res) => {
          setSavedAddresses(res.addresses);
          const def = res.addresses.find((a) => a.is_default === 1) || res.addresses[0];
          if (def) {
            setCustomerName(def.recipient_name);
            setPhone(def.phone);
            setProvince(def.province);
            setCity(def.city);
            setAddress(def.address_line);
            setPostalCode(def.postal_code);
          }
        })
        .catch(() => {});
    } else {
      setSavedAddresses([]);
    }
  }, [isCheckoutOpen, user]);

  useEffect(() => {
    if (!isCheckoutOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setErrorFa('');
        setPaymentMethod('zarinpal');
        clearLastReceipt();
        closeCheckout();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isCheckoutOpen, closeCheckout, clearLastReceipt]);

  const handleClose = () => {
    setErrorFa('');
    setPaymentMethod('zarinpal');
    clearLastReceipt();
    closeCheckout();
  };

  const applySavedAddress = (addr: ShippingAddressDto) => {
    setCustomerName(addr.recipient_name);
    setPhone(addr.phone);
    setProvince(addr.province);
    setCity(addr.city);
    setAddress(addr.address_line);
    setPostalCode(addr.postal_code);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !phone.trim() || !city.trim() || !address.trim()) {
      setErrorFa('لطفاً نام تحویل‌گیرنده، شماره تماس، شهر و نشانی پستی را کامل وارد نمایید.');
      return;
    }
    if (phone.replace(/\D/g, '').length < 10) {
      setErrorFa('شماره موبایل وارد شده معتبر نیست.');
      return;
    }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErrorFa('فرمت ایمیل وارد شده معتبر نیست.');
      return;
    }
    setErrorFa('');
    setSubmitting(true);
    try {
      await submitCheckout({
        customerName: customerName.trim(),
        phone: phone.trim(),
        email: email.trim(),
        province: province.trim() || 'تهران',
        city: city.trim(),
        address: address.trim(),
        postalCode: postalCode.trim(),
        paymentMethod,
      });
    } catch (err) {
      setErrorFa(err instanceof Error ? err.message : 'خطا در ثبت سفارش.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      isOpen={isCheckoutOpen}
      onClose={handleClose}
      ariaLabel="تکمیل سفارش"
      maxWidthClass="max-w-xl"
    >
      <div
        dir="rtl"
        className="font-persian relative w-full bg-[#F4F0E8] text-[#171614] border border-[#171614]/15 shadow-2xl p-6 md:p-8 max-h-[92vh] overflow-y-auto"
      >
        <motion.button
          type="button"
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.92 }}
          onClick={handleClose}
          aria-label="بستن صفحه تسویه حساب"
          className="absolute top-5 left-5 w-9 h-9 flex items-center justify-center border border-[#171614]/15 hover:bg-[#171614] hover:text-[#F4F0E8] transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </motion.button>

        <AnimatePresence mode="wait" initial={false}>
          {lastReceipt ? (
            <motion.div
              key="checkout-receipt"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.28, ease: LUXURY_EASE }}
              className="py-6 text-center space-y-4"
            >
              <motion.div
                initial={{ scale: 0.78, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.35, ease: LUXURY_EASE }}
              >
                {lastReceipt.mode === 'zarinpal_unconfigured' ? (
                  <AlertCircle className="w-12 h-12 text-[#8B7152] mx-auto stroke-[1.5]" />
                ) : (
                  <CheckCircle2 className="w-12 h-12 text-[#2C5E3B] mx-auto stroke-[1.5]" />
                )}
              </motion.div>

              <h2 className="text-xl font-bold text-[#171614]">
                {lastReceipt.mode === 'zarinpal_unconfigured'
                  ? 'سفارش ثبت شد (در انتظار پیکربندی درگاه زرین‌پال)'
                  : 'سفارش شما با موفقیت ثبت شد'}
              </h2>

              <p className="text-sm text-[#5C574F] leading-relaxed">
                {lastReceipt.messageFa ||
                  'از خرید شما از خانه پوشاک غلامیان سپاسگزاریم. وضعیت سفارش در حساب کاربری قابل پیگیری است.'}
              </p>

              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.26, delay: 0.08, ease: SOFT_EASE }}
                className="bg-[#EAE5DC] border border-[#171614]/12 p-5 text-right space-y-2.5 text-xs mt-4"
              >
                <div className="flex justify-between">
                  <span className="text-[#5C574F]">شماره پیگیری سفارش:</span>
                  <span className="font-bold tabular-nums" dir="ltr">
                    #{lastReceipt.orderNumber}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5C574F]">وضعیت پرداخت:</span>
                  <span className="font-semibold">
                    {lastReceipt.mode === 'zarinpal_unconfigured'
                      ? 'در انتظار پرداخت آنلاین'
                      : 'پرداخت در محل هنگام تحویل'}
                  </span>
                </div>
                <div className="flex justify-between pt-2 border-t border-[#171614]/12 text-sm font-bold">
                  <span>مبلغ کل سفارش:</span>
                  <span className="tabular-nums">{formatToman(lastReceipt.totalToman)}</span>
                </div>
              </motion.div>

              <div className="flex items-center justify-center gap-3 pt-2">
                {user && (
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    onClick={() => {
                      handleClose();
                      navigate('/account');
                    }}
                    className="px-5 py-3 border border-[#171614] text-xs font-semibold hover:bg-[#171614] hover:text-[#F4F0E8] transition-colors cursor-pointer"
                  >
                    مشاهده در تاریخچه سفارشات
                  </motion.button>
                )}
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={handleClose}
                  className="px-7 py-3 bg-[#171614] text-[#F4F0E8] hover:bg-[#2E2B27] transition-colors text-xs font-semibold cursor-pointer"
                >
                  بازگشت به فروشگاه
                </motion.button>
              </div>
            </motion.div>
          ) : (
            <motion.form
              key="checkout-form"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.24, ease: LUXURY_EASE }}
              onSubmit={handleSubmit}
              noValidate
              className="space-y-5"
            >
              <div className="border-b border-[#171614]/12 pb-4">
                <h2 className="text-xl font-bold text-[#171614]">
                  تکمیل اطلاعات ارسال و پرداخت
                </h2>
                <p className="text-xs text-[#5C574F] mt-1 tabular-nums">
                  مجموع {toPersianDigits(cartCount)} کالا · مبلغ قابل پرداخت:{' '}
                  <strong className="text-[#171614]">
                    {formatToman(finalTotalToman)}
                  </strong>
                </p>
                {!user && (
                  <p className="text-xs text-[#8B7152] mt-2">
                    برای ذخیره خودکار سفارش در سوابق حساب کاربری می‌توانید{' '}
                    <button
                      type="button"
                      onClick={() => {
                        closeCheckout();
                        navigate('/account');
                      }}
                      className="underline font-semibold cursor-pointer"
                    >
                      وارد حساب کاربری شوید
                    </button>
                    .
                  </p>
                )}
              </div>

              {savedAddresses.length > 0 && (
                <div>
                  <span className="block text-xs font-semibold mb-2">
                    انتخاب از آدرس‌های ذخیره شده:
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {savedAddresses.map((addr) => (
                      <motion.button
                        key={addr.id}
                        type="button"
                        whileTap={{ scale: 0.96 }}
                        onClick={() => applySavedAddress(addr)}
                        className="px-3 py-2 bg-[#EAE5DC] border border-[#171614]/20 hover:border-[#171614] text-right text-xs transition-colors cursor-pointer"
                      >
                        <span className="font-bold block">{addr.label}</span>
                        <span className="text-[#5C574F]">{addr.city}</span>
                      </motion.button>
                    ))}
                  </div>
                </div>
              )}

              <ValidationShakeBanner message={errorFa} tone="error" />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="checkout-name" className="block text-xs font-semibold mb-1.5">
                    نام و نام خانوادگی *
                  </label>
                  <input
                    id="checkout-name"
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="مثلاً: امیرحسین محمدی"
                    className="w-full bg-[#EAE5DC]/60 border border-[#171614]/20 px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="checkout-phone" className="block text-xs font-semibold mb-1.5">
                    شماره موبایل *
                  </label>
                  <input
                    id="checkout-phone"
                    type="tel"
                    dir="ltr"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="09123456789"
                    className="w-full bg-[#EAE5DC]/60 border border-[#171614]/20 px-3.5 py-2.5 text-sm text-left tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="checkout-email" className="block text-xs font-semibold mb-1.5">
                  ایمیل (اختیاری — جهت دریافت رسید سفارش)
                </label>
                <input
                  id="checkout-email"
                  type="email"
                  dir="ltr"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full bg-[#EAE5DC]/60 border border-[#171614]/20 px-3.5 py-2.5 text-sm text-left"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="checkout-province" className="block text-xs font-semibold mb-1.5">
                    استان
                  </label>
                  <input
                    id="checkout-province"
                    type="text"
                    value={province}
                    onChange={(e) => setProvince(e.target.value)}
                    className="w-full bg-[#EAE5DC]/60 border border-[#171614]/20 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="checkout-city" className="block text-xs font-semibold mb-1.5">
                    شهر *
                  </label>
                  <input
                    id="checkout-city"
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full bg-[#EAE5DC]/60 border border-[#171614]/20 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="checkout-postal" className="block text-xs font-semibold mb-1.5">
                    کد پستی
                  </label>
                  <input
                    id="checkout-postal"
                    type="text"
                    dir="ltr"
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    placeholder="14155-6311"
                    className="w-full bg-[#EAE5DC]/60 border border-[#171614]/20 px-3.5 py-2.5 text-sm text-left tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="checkout-address" className="block text-xs font-semibold mb-1.5">
                  نشانی دقیق پستی *
                </label>
                <textarea
                  id="checkout-address"
                  rows={2}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="خیابان، کوچه، پلاک، واحد"
                  className="w-full bg-[#EAE5DC]/60 border border-[#171614]/20 px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <span className="block text-xs font-semibold mb-2">روش پرداخت:</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.98 }}
                    onClick={() => setPaymentMethod('zarinpal')}
                    className={`p-3 border text-right text-xs transition-colors cursor-pointer ${
                      paymentMethod === 'zarinpal'
                        ? 'bg-[#171614] text-[#F4F0E8] border-[#171614]'
                        : 'bg-[#EAE5DC]/60 text-[#171614] border-[#171614]/20 hover:border-[#171614]/50'
                    }`}
                  >
                    <span className="font-bold block">
                      پرداخت آنلاین زرین‌پال{' '}
                      {zarinpalConfigured
                        ? zarinpalSandbox
                          ? '(سندباکس)'
                          : ''
                        : '(نیاز به تنظیم کلید)'}
                    </span>
                    <span className="opacity-75 mt-1 block">
                      {zarinpalConfigured
                        ? 'اتصال امن به درگاه بانکی شتاب'
                        : 'ثبت سفارش در انتظار تا تنظیم ZARINPAL_MERCHANT_ID'}
                    </span>
                  </motion.button>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.98 }}
                    onClick={() => setPaymentMethod('cod')}
                    className={`p-3 border text-right text-xs transition-colors cursor-pointer ${
                      paymentMethod === 'cod'
                        ? 'bg-[#171614] text-[#F4F0E8] border-[#171614]'
                        : 'bg-[#EAE5DC]/60 text-[#171614] border-[#171614]/20 hover:border-[#171614]/50'
                    }`}
                  >
                    <span className="font-bold block">پرداخت در محل (COD)</span>
                    <span className="opacity-75 mt-1 block">
                      رزرو فوری موجودی و تسویه هنگام تحویل
                    </span>
                  </motion.button>
                </div>
              </div>

              <motion.button
                type="submit"
                disabled={submitting}
                whileHover={submitting ? undefined : { scale: 1.008 }}
                whileTap={submitting ? undefined : { scale: 0.985 }}
                className="w-full py-3.5 bg-[#171614] text-[#F4F0E8] hover:bg-[#2E2B27] disabled:opacity-50 transition-colors text-sm font-bold cursor-pointer inline-flex items-center justify-center gap-2"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {submitting
                    ? 'در حال ثبت و اتصال به درگاه...'
                    : paymentMethod === 'zarinpal'
                    ? `پرداخت و ثبت سفارش (${formatToman(finalTotalToman)})`
                    : `ثبت نهایی سفارش (${formatToman(finalTotalToman)})`}
                </span>
              </motion.button>
            </motion.form>
          )}
        </AnimatePresence>
      </div>
    </ModalShell>
  );
}
