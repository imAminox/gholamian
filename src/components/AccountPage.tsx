import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Edit3, Loader2, LogOut, MapPin, Package, Plus, Trash2, User } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiFetch } from '../lib/api';
import type { AuthUser, OrderSummaryDto, ShippingAddressDto } from '../types/store';
import { formatToman, toPersianDigits } from '../utils/persian';
import { LUXURY_EASE, SOFT_EASE, ValidationShakeBanner } from './MotionPrimitives';

interface OrderDetailResponse {
  order: OrderSummaryDto & { postal_code: string; shipping_province: string };
  items: Array<{
    id: number;
    product_name_fa: string;
    size: string;
    color_name_fa: string;
    unit_price_toman: number;
    quantity: number;
    line_total_toman: number;
  }>;
  payments: Array<{
    id: number;
    gateway: string;
    amount_toman: number;
    ref_id: string;
    status: string;
    created_at: string;
  }>;
  history: Array<{
    status: string;
    note_fa: string;
    created_at: string;
  }>;
}

const ORDER_STATUS_FA: Record<string, string> = {
  pending: 'در انتظار تایید / پرداخت',
  paid: 'پرداخت شده',
  processing: 'در حال آماده‌سازی',
  shipped: 'ارسال شده',
  delivered: 'تحویل داده شده',
  cancelled: 'لغو شده',
  refunded: 'مسترد شده',
};

const PAYMENT_STATUS_FA: Record<string, string> = {
  pending: 'در انتظار پرداخت',
  paid: 'پرداخت موفق',
  failed: 'ناموفق',
  refunded: 'بازگشت وجه',
};

export function AccountPage() {
  const { user, authLoading, setAuthUserSession, logout, navigate, showToast } =
    useStore();

  const [authMode, setAuthMode] = useState<'login' | 'register' | 'recover'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [recoverCode, setRecoverCode] = useState('');
  const [recoverNewPassword, setRecoverNewPassword] = useState('');
  const [recoverRequested, setRecoverRequested] = useState(false);
  const [authMessage, setAuthMessage] = useState('');
  const [authError, setAuthError] = useState('');
  const [submittingAuth, setSubmittingAuth] = useState(false);

  const [activeTab, setActiveTab] = useState<'orders' | 'addresses' | 'profile'>('orders');
  const [orders, setOrders] = useState<OrderSummaryDto[]>([]);
  const [selectedOrderDetail, setSelectedOrderDetail] =
    useState<OrderDetailResponse | null>(null);
  const [addresses, setAddresses] = useState<ShippingAddressDto[]>([]);
  const [savingProfile, setSavingProfile] = useState(false);
  const [updatingPassword, setUpdatingPassword] = useState(false);
  const [savingAddress, setSavingAddress] = useState(false);

  // Profile form
  const [profName, setProfName] = useState('');
  const [profPhone, setProfPhone] = useState('');
  const [profEmail, setProfEmail] = useState('');
  const [curPassword, setCurPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  // New Address form
  const [addrLabel, setAddrLabel] = useState('منزل');
  const [addrRecipient, setAddrRecipient] = useState('');
  const [addrPhone, setAddrPhone] = useState('');
  const [addrProvince, setAddrProvince] = useState('تهران');
  const [addrCity, setAddrCity] = useState('تهران');
  const [addrLine, setAddrLine] = useState('');
  const [addrPostal, setAddrPostal] = useState('');

  // Edit / Default Address state
  const [editingAddressId, setEditingAddressId] = useState<number | null>(null);
  const [editAddrLabel, setEditAddrLabel] = useState('');
  const [editAddrRecipient, setEditAddrRecipient] = useState('');
  const [editAddrPhone, setEditAddrPhone] = useState('');
  const [editAddrProvince, setEditAddrProvince] = useState('');
  const [editAddrCity, setEditAddrCity] = useState('');
  const [editAddrLine, setEditAddrLine] = useState('');
  const [editAddrPostal, setEditAddrPostal] = useState('');
  const [updatingAddress, setUpdatingAddress] = useState(false);
  const [settingDefaultId, setSettingDefaultId] = useState<number | null>(null);

  const loadAccountData = async () => {
    try {
      const [ordRes, addrRes] = await Promise.all([
        apiFetch<{ orders: OrderSummaryDto[] }>('/api/auth/orders'),
        apiFetch<{ addresses: ShippingAddressDto[] }>('/api/auth/addresses'),
      ]);
      setOrders(ordRes.orders);
      setAddresses(addrRes.addresses);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (user) {
      setProfName(user.fullName);
      setProfPhone(user.phone);
      setProfEmail(user.email);
      setAddrRecipient(user.fullName);
      setAddrPhone(user.phone);
      loadAccountData();
    } else {
      setAuthMode('login');
      setPassword('');
      setCurPassword('');
      setNewPassword('');
      setRecoverCode('');
      setRecoverNewPassword('');
      setRecoverRequested(false);
      setSelectedOrderDetail(null);
      setEditingAddressId(null);
      setOrders([]);
      setAddresses([]);
    }
  }, [user]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setSubmittingAuth(true);
    try {
      const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      await setAuthUserSession(res.user, res.token);
      showToast('خوش آمدید');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'خطا در ورود');
    } finally {
      setSubmittingAuth(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setSubmittingAuth(true);
    try {
      const res = await apiFetch<{ token: string; user: AuthUser }>(
        '/api/auth/register',
        {
          method: 'POST',
          body: JSON.stringify({ email, phone, fullName, password }),
        }
      );
      await setAuthUserSession(res.user, res.token);
      showToast('ثبت‌نام با موفقیت انجام شد');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'خطا در ثبت‌نام');
    } finally {
      setSubmittingAuth(false);
    }
  };

  const handleRecoverRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthMessage('');
    setSubmittingAuth(true);
    try {
      const res = await apiFetch<{ messageFa: string }>('/api/auth/recover-request', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setAuthMessage(res.messageFa);
      setRecoverRequested(true);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'خطا در درخواست بازیابی');
    } finally {
      setSubmittingAuth(false);
    }
  };

  const handleRecoverConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setSubmittingAuth(true);
    try {
      const res = await apiFetch<{ messageFa: string }>('/api/auth/recover-confirm', {
        method: 'POST',
        body: JSON.stringify({ email, code: recoverCode, newPassword: recoverNewPassword }),
      });
      setAuthMessage(res.messageFa);
      setAuthMode('login');
      setRecoverRequested(false);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'کد تایید معتبر نیست');
    } finally {
      setSubmittingAuth(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await apiFetch<{ user: AuthUser }>('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({ fullName: profName, phone: profPhone, email: profEmail }),
      });
      await setAuthUserSession(res.user);
      showToast('مشخصات کاربری بروزرسانی شد.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در ذخیره اطلاعات');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setUpdatingPassword(true);
    try {
      const res = await apiFetch<{ messageFa: string }>('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword: curPassword, newPassword }),
      });
      setCurPassword('');
      setNewPassword('');
      showToast(res.messageFa);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در تغییر رمز عبور');
    } finally {
      setUpdatingPassword(false);
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAddress(true);
    try {
      await apiFetch('/api/auth/addresses', {
        method: 'POST',
        body: JSON.stringify({
          label: addrLabel,
          recipientName: addrRecipient,
          phone: addrPhone,
          province: addrProvince,
          city: addrCity,
          addressLine: addrLine,
          postalCode: addrPostal,
          isDefault: addresses.length === 0,
        }),
      });
      setAddrLine('');
      setAddrPostal('');
      await loadAccountData();
      showToast('نشانی جدید ذخیره شد.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در افزودن آدرس');
    } finally {
      setSavingAddress(false);
    }
  };

  const handleDeleteAddress = async (id: number) => {
    try {
      await apiFetch(`/api/auth/addresses/${id}`, { method: 'DELETE' });
      if (editingAddressId === id) setEditingAddressId(null);
      await loadAccountData();
      showToast('نشانی حذف شد.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در حذف آدرس');
    }
  };

  const startEditAddress = (addr: ShippingAddressDto) => {
    setEditingAddressId(addr.id);
    setEditAddrLabel(addr.label);
    setEditAddrRecipient(addr.recipient_name);
    setEditAddrPhone(addr.phone);
    setEditAddrProvince(addr.province);
    setEditAddrCity(addr.city);
    setEditAddrLine(addr.address_line);
    setEditAddrPostal(addr.postal_code || '');
  };

  const handleUpdateAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAddressId) return;
    setUpdatingAddress(true);
    try {
      await apiFetch(`/api/auth/addresses/${editingAddressId}`, {
        method: 'PUT',
        body: JSON.stringify({
          label: editAddrLabel,
          recipientName: editAddrRecipient,
          phone: editAddrPhone,
          province: editAddrProvince,
          city: editAddrCity,
          addressLine: editAddrLine,
          postalCode: editAddrPostal,
        }),
      });
      setEditingAddressId(null);
      await loadAccountData();
      showToast('نشانی با موفقیت ویرایش شد.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در ویرایش نشانی');
    } finally {
      setUpdatingAddress(false);
    }
  };

  const handleSetDefaultAddress = async (id: number) => {
    setSettingDefaultId(id);
    try {
      await apiFetch(`/api/auth/addresses/${id}/default`, { method: 'PATCH' });
      await loadAccountData();
      showToast('نشانی پیش‌فرض بروزرسانی شد.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در تغییر نشانی پیش‌فرض');
    } finally {
      setSettingDefaultId(null);
    }
  };

  const handleOpenOrderDetail = async (orderNumber: string) => {
    try {
      const detail = await apiFetch<OrderDetailResponse>(
        `/api/auth/orders/${orderNumber}`
      );
      setSelectedOrderDetail(detail);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در بارگذاری جزئیات سفارش');
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen pt-28 pb-16 px-6 flex items-center justify-center">
        <p className="text-xs uppercase tracking-[0.2em] text-[#5C574F]">
          Loading Account...
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen pt-24 pb-20 plaster-canvas">
      <div className="max-w-[1160px] mx-auto px-6 md:px-10">
        {/* English Editorial Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#171614]/12">
          <div>
            <p className="text-xs tracking-[0.18em] uppercase text-[#5C574F]">
              Clientele Portal
            </p>
            <h1 className="font-display text-3xl md:text-4xl font-bold text-[#171614] mt-1">
              Customer Account
            </h1>
          </div>
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={() => navigate('/')}
            className="text-xs font-semibold uppercase tracking-[0.14em] text-[#171614] border border-[#171614]/25 px-4 py-2 hover:bg-[#171614] hover:text-[#F4F0E8] transition-colors cursor-pointer self-start"
          >
            Back to Storefront
          </motion.button>
        </div>

        {/* Guest Sign In / Registration / Recovery Card (Persian RTL) */}
        {!user ? (
          <motion.div
            dir="rtl"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: LUXURY_EASE }}
            className="font-persian max-w-md mx-auto mt-12 bg-[#F4F0E8] border border-[#171614]/15 p-6 md:p-8 shadow-lg"
          >
            <div className="flex border-b border-[#171614]/12 mb-6 relative">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setAuthError('');
                }}
                className={`relative flex-1 pb-3 text-sm font-bold cursor-pointer transition-colors ${
                  authMode === 'login' ? 'text-[#171614]' : 'text-[#5C574F]'
                }`}
              >
                ورود به حساب
                {authMode === 'login' && (
                  <motion.span
                    layoutId="auth-mode-underline"
                    transition={{ duration: 0.25, ease: LUXURY_EASE }}
                    className="absolute inset-x-0 bottom-0 h-0.5 bg-[#171614]"
                  />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('register');
                  setAuthError('');
                }}
                className={`relative flex-1 pb-3 text-sm font-bold cursor-pointer transition-colors ${
                  authMode === 'register' ? 'text-[#171614]' : 'text-[#5C574F]'
                }`}
              >
                ثبت‌نام مشتری
                {authMode === 'register' && (
                  <motion.span
                    layoutId="auth-mode-underline"
                    transition={{ duration: 0.25, ease: LUXURY_EASE }}
                    className="absolute inset-x-0 bottom-0 h-0.5 bg-[#171614]"
                  />
                )}
              </button>
            </div>

            <div className="space-y-3 mb-4">
              <ValidationShakeBanner message={authError} tone="error" />
              <ValidationShakeBanner message={authMessage} tone="success" />
            </div>

            <AnimatePresence mode="wait" initial={false}>
              {authMode === 'login' && (
                <motion.form
                  key="auth-login"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.22, ease: LUXURY_EASE }}
                  onSubmit={handleLogin}
                  className="space-y-4"
                >
                  <div>
                    <label htmlFor="account-login-email" className="block text-xs font-semibold mb-1.5">
                      ایمیل
                    </label>
                    <input
                      id="account-login-email"
                      type="email"
                      dir="ltr"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="w-full bg-[#EAE5DC]/60 border border-[#171614]/20 px-3.5 py-2.5 text-sm text-left"
                    />
                  </div>
                  <div>
                    <label htmlFor="account-login-password" className="block text-xs font-semibold mb-1.5">
                      رمز عبور
                    </label>
                    <input
                      id="account-login-password"
                      type="password"
                      dir="ltr"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full bg-[#EAE5DC]/60 border border-[#171614]/20 px-3.5 py-2.5 text-sm text-left"
                    />
                  </div>
                  <motion.button
                    type="submit"
                    disabled={submittingAuth}
                    whileTap={submittingAuth ? undefined : { scale: 0.985 }}
                    className="w-full py-3 bg-[#171614] text-[#F4F0E8] hover:bg-[#2E2B27] disabled:opacity-55 transition-colors text-sm font-bold cursor-pointer inline-flex items-center justify-center gap-2"
                  >
                    {submittingAuth && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>{submittingAuth ? 'در حال ورود...' : 'ورود به حساب کاربری'}</span>
                  </motion.button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('recover');
                      setAuthError('');
                      setAuthMessage('');
                    }}
                    className="w-full text-center text-xs text-[#5C574F] hover:text-[#171614] underline cursor-pointer pt-1"
                  >
                    رمز عبور خود را فراموش کرده‌اید؟
                  </button>
                </motion.form>
              )}

              {authMode === 'register' && (
                <motion.form
                  key="auth-register"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.22, ease: LUXURY_EASE }}
                  onSubmit={handleRegister}
                  className="space-y-4"
                >
                  <div>
                    <label htmlFor="account-reg-fullname" className="block text-xs font-semibold mb-1.5">
                      نام و نام خانوادگی *
                    </label>
                    <input
                      id="account-reg-fullname"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full bg-[#EAE5DC]/60 border border-[#171614]/20 px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="account-reg-phone" className="block text-xs font-semibold mb-1.5">
                      شماره موبایل
                    </label>
                    <input
                      id="account-reg-phone"
                      type="tel"
                      dir="ltr"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="09123456789"
                      className="w-full bg-[#EAE5DC]/60 border border-[#171614]/20 px-3.5 py-2.5 text-sm text-left tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="account-reg-email" className="block text-xs font-semibold mb-1.5">
                      ایمیل *
                    </label>
                    <input
                      id="account-reg-email"
                      type="email"
                      dir="ltr"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full bg-[#EAE5DC]/60 border border-[#171614]/20 px-3.5 py-2.5 text-sm text-left"
                    />
                  </div>
                  <div>
                    <label htmlFor="account-reg-password" className="block text-xs font-semibold mb-1.5">
                      رمز عبور (حداقل ۶ کاراکتر) *
                    </label>
                    <input
                      id="account-reg-password"
                      type="password"
                      dir="ltr"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full bg-[#EAE5DC]/60 border border-[#171614]/20 px-3.5 py-2.5 text-sm text-left"
                    />
                  </div>
                  <motion.button
                    type="submit"
                    disabled={submittingAuth}
                    whileTap={submittingAuth ? undefined : { scale: 0.985 }}
                    className="w-full py-3 bg-[#171614] text-[#F4F0E8] hover:bg-[#2E2B27] disabled:opacity-55 transition-colors text-sm font-bold cursor-pointer inline-flex items-center justify-center gap-2"
                  >
                    {submittingAuth && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>{submittingAuth ? 'در حال ایجاد حساب...' : 'ایجاد حساب کاربری'}</span>
                  </motion.button>
                </motion.form>
              )}

              {authMode === 'recover' && (
                <motion.div
                  key="auth-recover"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.22, ease: LUXURY_EASE }}
                  className="space-y-4"
                >
                  <form onSubmit={handleRecoverRequest} className="space-y-3">
                    <label htmlFor="account-recover-email" className="block text-xs font-semibold">
                      ایمیل حساب کاربری جهت بازیابی رمز عبور
                    </label>
                    <input
                      id="account-recover-email"
                      type="email"
                      dir="ltr"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full bg-[#EAE5DC]/60 border border-[#171614]/20 px-3.5 py-2.5 text-sm text-left"
                    />
                    <motion.button
                      type="submit"
                      disabled={submittingAuth}
                      whileTap={{ scale: 0.985 }}
                      className="w-full py-2.5 bg-[#171614] text-[#F4F0E8] hover:bg-[#2E2B27] transition-colors text-xs font-bold cursor-pointer inline-flex items-center justify-center gap-2"
                    >
                      {submittingAuth && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>ثبت درخواست بازیابی رمز</span>
                    </motion.button>
                  </form>

                  <AnimatePresence>
                    {recoverRequested && (
                      <motion.form
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        onSubmit={handleRecoverConfirm}
                        className="space-y-3 pt-3 border-t border-[#171614]/12"
                      >
                        <input
                          type="text"
                          dir="ltr"
                          required
                          aria-label="کد تایید ۶ رقمی"
                          placeholder="کد تایید ۶ رقمی"
                          value={recoverCode}
                          onChange={(e) => setRecoverCode(e.target.value)}
                          className="w-full bg-[#EAE5DC]/60 border border-[#171614]/20 px-3.5 py-2 text-sm text-left"
                        />
                        <input
                          type="password"
                          dir="ltr"
                          required
                          minLength={6}
                          aria-label="رمز عبور جدید"
                          placeholder="رمز عبور جدید"
                          value={recoverNewPassword}
                          onChange={(e) => setRecoverNewPassword(e.target.value)}
                          className="w-full bg-[#EAE5DC]/60 border border-[#171614]/20 px-3.5 py-2 text-sm text-left"
                        />
                        <motion.button
                          type="submit"
                          disabled={submittingAuth}
                          whileTap={{ scale: 0.985 }}
                          className="w-full py-2.5 border border-[#171614] hover:bg-[#171614] hover:text-[#F4F0E8] transition-colors text-xs font-bold cursor-pointer"
                        >
                          تایید و تغییر رمز عبور
                        </motion.button>
                      </motion.form>
                    )}
                  </AnimatePresence>

                  <button
                    type="button"
                    onClick={() => setAuthMode('login')}
                    className="w-full text-center text-xs text-[#5C574F] hover:text-[#171614] underline cursor-pointer"
                  >
                    بازگشت به ورود
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        ) : (
          /* Authenticated Persian RTL Customer Portal */
          <div dir="rtl" className="font-persian mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
            <aside className="lg:col-span-3 bg-[#F4F0E8] border border-[#171614]/12 p-5 h-fit space-y-2">
              <div className="pb-4 mb-3 border-b border-[#171614]/10">
                <p className="text-sm font-bold text-[#171614]">{user.fullName}</p>
                <p className="text-xs text-[#5C574F] mt-0.5 truncate" dir="ltr">
                  {user.email}
                </p>
              </div>

              {[
                {
                  id: 'orders' as const,
                  label: `تاریخچه سفارشات (${toPersianDigits(orders.length)})`,
                  Icon: Package,
                },
                {
                  id: 'addresses' as const,
                  label: `آدرس‌های ارسال (${toPersianDigits(addresses.length)})`,
                  Icon: MapPin,
                },
                {
                  id: 'profile' as const,
                  label: 'اطلاعات حساب و امنیت',
                  Icon: User,
                },
              ].map(({ id, label, Icon }) => {
                const isActive = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveTab(id)}
                    className={`relative w-full flex items-center gap-2.5 px-3 py-2.5 text-xs font-semibold cursor-pointer transition-colors ${
                      isActive ? 'text-[#F4F0E8]' : 'text-[#171614] hover:bg-[#EAE5DC]'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="account-tab-active"
                        transition={{ duration: 0.26, ease: LUXURY_EASE }}
                        className="absolute inset-0 bg-[#171614]"
                      />
                    )}
                    <Icon className="relative z-10 w-4 h-4 shrink-0" />
                    <span className="relative z-10">{label}</span>
                  </button>
                );
              })}

              {user.role === 'admin' && (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.98 }}
                  onClick={() => navigate('/admin')}
                  className="w-full text-right px-3 py-2.5 text-xs font-bold text-[#8B7152] border border-[#8B7152]/30 hover:bg-[#8B7152] hover:text-white transition-colors cursor-pointer"
                >
                  ورود به پنل مدیریت (/admin)
                </motion.button>
              )}

              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                onClick={logout}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 text-xs font-semibold text-[#9B2C2C] hover:bg-[#9B2C2C]/10 transition-colors cursor-pointer mt-2"
              >
                <LogOut className="w-4 h-4" />
                <span>خروج از حساب</span>
              </motion.button>
            </aside>

            <div className="lg:col-span-9 space-y-6">
              <AnimatePresence mode="wait" initial={false}>
                {activeTab === 'orders' && (
                  <motion.div
                    key="tab-orders"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.24, ease: LUXURY_EASE }}
                    className="bg-[#F4F0E8] border border-[#171614]/12 p-6"
                  >
                    <h2 className="text-lg font-bold mb-4">سفارشات من</h2>
                    {orders.length === 0 ? (
                      <p className="text-sm text-[#5C574F] py-8 text-center">
                        هنوز سفارشی ثبت نکرده‌اید.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {orders.map((ord, idx) => (
                          <motion.div
                            key={ord.id}
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.22, delay: idx * 0.03, ease: SOFT_EASE }}
                            className="border border-[#171614]/12 bg-[#EAE5DC]/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-[#171614]/30 transition-colors"
                          >
                            <div className="space-y-1 text-xs">
                              <div className="flex items-center gap-3">
                                <span className="font-bold text-sm tabular-nums" dir="ltr">
                                  #{ord.order_number}
                                </span>
                                <span className="text-[#5C574F]">
                                  {new Date(ord.created_at).toLocaleDateString('fa-IR')}
                                </span>
                              </div>
                              <p className="text-[#5C574F]">
                                وضعیت سفارش:{' '}
                                <strong className="text-[#171614]">
                                  {ORDER_STATUS_FA[ord.status] || ord.status}
                                </strong>
                                <span className="mx-2">·</span>
                                پرداخت:{' '}
                                <strong className="text-[#171614]">
                                  {PAYMENT_STATUS_FA[ord.payment_status] || ord.payment_status}
                                </strong>
                              </p>
                              {ord.tracking_code && (
                                <p className="text-[#2C5E3B] font-semibold">
                                  کد رهگیری پستی: <span dir="ltr">{ord.tracking_code}</span>
                                </p>
                              )}
                            </div>

                            <div className="flex items-center gap-4">
                              <span className="font-bold text-sm tabular-nums">
                                {formatToman(ord.total_toman)}
                              </span>
                              <motion.button
                                type="button"
                                whileTap={{ scale: 0.96 }}
                                onClick={() => handleOpenOrderDetail(ord.order_number)}
                                className="px-3.5 py-2 border border-[#171614] text-xs font-semibold hover:bg-[#171614] hover:text-[#F4F0E8] transition-colors cursor-pointer"
                              >
                                جزئیات و رهگیری
                              </motion.button>
                            </div>
                          </motion.div>
                        ))}
                      </div>
                    )}

                    <AnimatePresence>
                      {selectedOrderDetail && (
                        <motion.div
                          key={`order-detail-${selectedOrderDetail.order.order_number}`}
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -6 }}
                          transition={{ duration: 0.24, ease: LUXURY_EASE }}
                          className="mt-6 pt-6 border-t border-[#171614]/15 space-y-4"
                        >
                          <div className="flex items-center justify-between">
                            <h3 className="text-base font-bold">
                              جزئیات سفارش{' '}
                              <span dir="ltr">#{selectedOrderDetail.order.order_number}</span>
                            </h3>
                            <button
                              type="button"
                              onClick={() => setSelectedOrderDetail(null)}
                              className="text-xs underline cursor-pointer"
                            >
                              بستن
                            </button>
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs bg-[#EAE5DC]/60 p-4 border border-[#171614]/10">
                            <div>
                              <p>
                                تحویل‌گیرنده: <strong>{selectedOrderDetail.order.customer_name}</strong>
                              </p>
                              <p className="mt-1">
                                نشانی: {selectedOrderDetail.order.shipping_province}،{' '}
                                {selectedOrderDetail.order.shipping_city}،{' '}
                                {selectedOrderDetail.order.shipping_address}
                              </p>
                            </div>
                            <div>
                              <p>
                                وضعیت ارسال:{' '}
                                <strong>
                                  {ORDER_STATUS_FA[selectedOrderDetail.order.status] ||
                                    selectedOrderDetail.order.status}
                                </strong>
                              </p>
                              <p className="mt-1">
                                کد رهگیری مرسوله:{' '}
                                <strong dir="ltr">
                                  {selectedOrderDetail.order.tracking_code || 'هنوز ثبت نشده'}
                                </strong>
                              </p>
                            </div>
                          </div>

                          <div className="space-y-2">
                            {selectedOrderDetail.items.map((item) => (
                              <div
                                key={item.id}
                                className="flex items-center justify-between text-xs py-2 border-b border-[#171614]/10"
                              >
                                <span>
                                  {item.product_name_fa} ({item.size} · {item.color_name_fa}) ×{' '}
                                  {toPersianDigits(item.quantity)}
                                </span>
                                <span className="font-bold tabular-nums">
                                  {formatToman(item.line_total_toman)}
                                </span>
                              </div>
                            ))}
                          </div>

                          {selectedOrderDetail.history.length > 0 && (
                            <div className="space-y-1.5 pt-2">
                              <p className="text-xs font-bold">تاریخچه پردازش سفارش:</p>
                              {selectedOrderDetail.history.map((h, i) => (
                                <p key={i} className="text-xs text-[#5C574F]">
                                  {new Date(h.created_at).toLocaleDateString('fa-IR')} — {h.note_fa}
                                </p>
                              ))}
                            </div>
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.div>
                )}

                {activeTab === 'addresses' && (
                  <motion.div
                    key="tab-addresses"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.24, ease: LUXURY_EASE }}
                    className="bg-[#F4F0E8] border border-[#171614]/12 p-6 space-y-6"
                  >
                    <h2 className="text-lg font-bold">دفترچه آدرس‌ها</h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <AnimatePresence initial={false}>
                        {addresses.map((addr) => {
                          const isEditing = editingAddressId === addr.id;
                          return (
                            <motion.div
                              key={addr.id}
                              layout="position"
                              initial={{ opacity: 0, y: 8 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, scale: 0.96 }}
                              transition={{ duration: 0.22, ease: LUXURY_EASE }}
                              className="border border-[#171614]/15 p-4 bg-[#EAE5DC]/50 space-y-3 hover:border-[#171614]/35 transition-colors"
                            >
                              {isEditing ? (
                                <form onSubmit={handleUpdateAddress} className="space-y-2.5 text-xs">
                                  <div className="flex items-center justify-between">
                                    <span className="font-bold">ویرایش نشانی</span>
                                    <button
                                      type="button"
                                      onClick={() => setEditingAddressId(null)}
                                      className="underline text-[#5C574F] cursor-pointer"
                                    >
                                      انصراف
                                    </button>
                                  </div>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    <input
                                      type="text"
                                      required
                                      aria-label="عنوان آدرس"
                                      placeholder="عنوان"
                                      value={editAddrLabel}
                                      onChange={(e) => setEditAddrLabel(e.target.value)}
                                      className="bg-[#F4F0E8] border border-[#171614]/20 px-2.5 py-1.5"
                                    />
                                    <input
                                      type="text"
                                      required
                                      aria-label="نام تحویل‌گیرنده"
                                      placeholder="تحویل‌گیرنده"
                                      value={editAddrRecipient}
                                      onChange={(e) => setEditAddrRecipient(e.target.value)}
                                      className="bg-[#F4F0E8] border border-[#171614]/20 px-2.5 py-1.5"
                                    />
                                  </div>
                                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                    <input
                                      type="tel"
                                      dir="ltr"
                                      required
                                      aria-label="شماره تلفن"
                                      placeholder="تلفن"
                                      value={editAddrPhone}
                                      onChange={(e) => setEditAddrPhone(e.target.value)}
                                      className="bg-[#F4F0E8] border border-[#171614]/20 px-2.5 py-1.5 text-left"
                                    />
                                    <input
                                      type="text"
                                      aria-label="استان"
                                      placeholder="استان"
                                      value={editAddrProvince}
                                      onChange={(e) => setEditAddrProvince(e.target.value)}
                                      className="bg-[#F4F0E8] border border-[#171614]/20 px-2.5 py-1.5"
                                    />
                                    <input
                                      type="text"
                                      required
                                      aria-label="شهر"
                                      placeholder="شهر"
                                      value={editAddrCity}
                                      onChange={(e) => setEditAddrCity(e.target.value)}
                                      className="bg-[#F4F0E8] border border-[#171614]/20 px-2.5 py-1.5"
                                    />
                                  </div>
                                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                    <input
                                      type="text"
                                      required
                                      aria-label="نشانی کامل"
                                      placeholder="نشانی کامل"
                                      value={editAddrLine}
                                      onChange={(e) => setEditAddrLine(e.target.value)}
                                      className="sm:col-span-2 bg-[#F4F0E8] border border-[#171614]/20 px-2.5 py-1.5"
                                    />
                                    <input
                                      type="text"
                                      dir="ltr"
                                      aria-label="کد پستی"
                                      placeholder="کد پستی"
                                      value={editAddrPostal}
                                      onChange={(e) => setEditAddrPostal(e.target.value)}
                                      className="bg-[#F4F0E8] border border-[#171614]/20 px-2.5 py-1.5 text-left"
                                    />
                                  </div>
                                  <button
                                    type="submit"
                                    disabled={updatingAddress}
                                    className="px-4 py-1.5 bg-[#171614] text-[#F4F0E8] font-semibold cursor-pointer disabled:opacity-55 inline-flex items-center gap-1.5"
                                  >
                                    {updatingAddress && <Loader2 className="w-3 h-3 animate-spin" />}
                                    <span>ذخیره ویرایش</span>
                                  </button>
                                </form>
                              ) : (
                                <>
                                  <div className="flex justify-between gap-3">
                                    <div className="text-xs space-y-1 min-w-0">
                                      <div className="flex items-center flex-wrap gap-2">
                                        <p className="font-bold text-sm">
                                          {addr.label} — {addr.recipient_name}
                                        </p>
                                        {addr.is_default === 1 && (
                                          <span className="inline-flex items-center gap-1 bg-[#171614] text-[#F4F0E8] px-2 py-0.5 text-[10px] font-semibold">
                                            <Check className="w-2.5 h-2.5" />
                                            پیش‌فرض
                                          </span>
                                        )}
                                      </div>
                                      <p className="text-[#5C574F]">
                                        {addr.province}، {addr.city}، {addr.address_line}
                                      </p>
                                      <p className="tabular-nums text-[#5C574F]">
                                        تلفن: {addr.phone}{' '}
                                        {addr.postal_code ? `· کد پستی: ${addr.postal_code}` : ''}
                                      </p>
                                    </div>
                                    <div className="flex items-start gap-1.5 shrink-0">
                                      <motion.button
                                        type="button"
                                        whileTap={{ scale: 0.9 }}
                                        onClick={() => startEditAddress(addr)}
                                        aria-label="ویرایش آدرس"
                                        title="ویرایش آدرس"
                                        className="p-1.5 text-[#5C574F] hover:text-[#171614] border border-transparent hover:border-[#171614]/20 transition-colors cursor-pointer"
                                      >
                                        <Edit3 className="w-3.5 h-3.5" />
                                      </motion.button>
                                      <motion.button
                                        type="button"
                                        whileTap={{ scale: 0.88 }}
                                        onClick={() => handleDeleteAddress(addr.id)}
                                        aria-label="حذف آدرس"
                                        title="حذف آدرس"
                                        className="p-1.5 text-[#5C574F] hover:text-[#9B2C2C] transition-colors cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </motion.button>
                                    </div>
                                  </div>

                                  {addr.is_default !== 1 && (
                                    <div className="pt-2 border-t border-[#171614]/10">
                                      <button
                                        type="button"
                                        disabled={settingDefaultId === addr.id}
                                        onClick={() => handleSetDefaultAddress(addr.id)}
                                        className="text-[11px] font-semibold text-[#5C574F] hover:text-[#171614] underline cursor-pointer disabled:opacity-50"
                                      >
                                        {settingDefaultId === addr.id
                                          ? 'در حال بروزرسانی...'
                                          : 'تنظیم به عنوان آدرس پیش‌فرض'}
                                      </button>
                                    </div>
                                  )}
                                </>
                              )}
                            </motion.div>
                          );
                        })}
                      </AnimatePresence>
                    </div>

                    <form
                      onSubmit={handleAddAddress}
                      className="pt-5 border-t border-[#171614]/12 space-y-4"
                    >
                      <h3 className="text-sm font-bold flex items-center gap-2">
                        <Plus className="w-4 h-4" />
                        افزودن آدرس جدید
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <input
                          type="text"
                          aria-label="عنوان آدرس جدید"
                          placeholder="عنوان (مثلاً منزل / محل کار)"
                          value={addrLabel}
                          onChange={(e) => setAddrLabel(e.target.value)}
                          className="bg-[#EAE5DC]/60 border border-[#171614]/20 px-3 py-2 text-xs"
                        />
                        <input
                          type="text"
                          required
                          aria-label="نام تحویل‌گیرنده"
                          placeholder="نام تحویل‌گیرنده"
                          value={addrRecipient}
                          onChange={(e) => setAddrRecipient(e.target.value)}
                          className="bg-[#EAE5DC]/60 border border-[#171614]/20 px-3 py-2 text-xs"
                        />
                        <input
                          type="tel"
                          dir="ltr"
                          required
                          aria-label="شماره تماس تحویل‌گیرنده"
                          placeholder="0912..."
                          value={addrPhone}
                          onChange={(e) => setAddrPhone(e.target.value)}
                          className="bg-[#EAE5DC]/60 border border-[#171614]/20 px-3 py-2 text-xs text-left"
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <input
                          type="text"
                          aria-label="استان"
                          placeholder="استان"
                          value={addrProvince}
                          onChange={(e) => setAddrProvince(e.target.value)}
                          className="bg-[#EAE5DC]/60 border border-[#171614]/20 px-3 py-2 text-xs"
                        />
                        <input
                          type="text"
                          required
                          aria-label="شهر"
                          placeholder="شهر"
                          value={addrCity}
                          onChange={(e) => setAddrCity(e.target.value)}
                          className="bg-[#EAE5DC]/60 border border-[#171614]/20 px-3 py-2 text-xs"
                        />
                        <input
                          type="text"
                          dir="ltr"
                          aria-label="کد پستی"
                          placeholder="کد پستی"
                          value={addrPostal}
                          onChange={(e) => setAddrPostal(e.target.value)}
                          className="bg-[#EAE5DC]/60 border border-[#171614]/20 px-3 py-2 text-xs text-left"
                        />
                      </div>
                      <input
                        type="text"
                        required
                        aria-label="نشانی کامل پستی"
                        placeholder="نشانی کامل پستی"
                        value={addrLine}
                        onChange={(e) => setAddrLine(e.target.value)}
                        className="w-full bg-[#EAE5DC]/60 border border-[#171614]/20 px-3 py-2 text-xs"
                      />
                      <motion.button
                        type="submit"
                        disabled={savingAddress}
                        whileTap={{ scale: 0.97 }}
                        className="px-6 py-2.5 bg-[#171614] text-[#F4F0E8] hover:bg-[#2E2B27] disabled:opacity-55 transition-colors text-xs font-semibold cursor-pointer inline-flex items-center gap-2"
                      >
                        {savingAddress && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>ذخیره آدرس</span>
                      </motion.button>
                    </form>
                  </motion.div>
                )}

                {activeTab === 'profile' && (
                  <motion.div
                    key="tab-profile"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.24, ease: LUXURY_EASE }}
                    className="bg-[#F4F0E8] border border-[#171614]/12 p-6 space-y-8"
                  >
                    <form onSubmit={handleSaveProfile} className="space-y-4">
                      <h2 className="text-lg font-bold">ویرایش اطلاعات کاربری</h2>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div>
                          <label htmlFor="account-prof-name" className="block text-xs font-semibold mb-1">
                            نام و نام خانوادگی
                          </label>
                          <input
                            id="account-prof-name"
                            type="text"
                            required
                            value={profName}
                            onChange={(e) => setProfName(e.target.value)}
                            className="w-full bg-[#EAE5DC]/60 border border-[#171614]/20 px-3 py-2 text-sm"
                          />
                        </div>
                        <div>
                          <label htmlFor="account-prof-phone" className="block text-xs font-semibold mb-1">
                            شماره تماس
                          </label>
                          <input
                            id="account-prof-phone"
                            type="tel"
                            dir="ltr"
                            value={profPhone}
                            onChange={(e) => setProfPhone(e.target.value)}
                            className="w-full bg-[#EAE5DC]/60 border border-[#171614]/20 px-3 py-2 text-sm text-left"
                          />
                        </div>
                        <div>
                          <label htmlFor="account-prof-email" className="block text-xs font-semibold mb-1">
                            ایمیل
                          </label>
                          <input
                            id="account-prof-email"
                            type="email"
                            dir="ltr"
                            required
                            value={profEmail}
                            onChange={(e) => setProfEmail(e.target.value)}
                            className="w-full bg-[#EAE5DC]/60 border border-[#171614]/20 px-3 py-2 text-sm text-left"
                          />
                        </div>
                      </div>
                      <motion.button
                        type="submit"
                        disabled={savingProfile}
                        whileTap={{ scale: 0.97 }}
                        className="px-6 py-2.5 bg-[#171614] text-[#F4F0E8] hover:bg-[#2E2B27] disabled:opacity-55 transition-colors text-xs font-semibold cursor-pointer inline-flex items-center gap-2"
                      >
                        {savingProfile && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>ذخیره تغییرات پروفایل</span>
                      </motion.button>
                    </form>

                    <form
                      onSubmit={handleChangePassword}
                      className="space-y-4 pt-6 border-t border-[#171614]/12"
                    >
                      <h3 className="text-base font-bold">تغییر رمز عبور</h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-lg">
                        <input
                          type="password"
                          dir="ltr"
                          required
                          aria-label="رمز عبور فعلی"
                          placeholder="رمز عبور فعلی"
                          value={curPassword}
                          onChange={(e) => setCurPassword(e.target.value)}
                          className="bg-[#EAE5DC]/60 border border-[#171614]/20 px-3 py-2 text-sm text-left"
                        />
                        <input
                          type="password"
                          dir="ltr"
                          required
                          minLength={6}
                          aria-label="رمز عبور جدید"
                          placeholder="رمز عبور جدید"
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          className="bg-[#EAE5DC]/60 border border-[#171614]/20 px-3 py-2 text-sm text-left"
                        />
                      </div>
                      <motion.button
                        type="submit"
                        disabled={updatingPassword}
                        whileTap={{ scale: 0.97 }}
                        className="px-6 py-2.5 border border-[#171614] hover:bg-[#171614] hover:text-[#F4F0E8] disabled:opacity-55 transition-colors text-xs font-semibold cursor-pointer inline-flex items-center gap-2"
                      >
                        {updatingPassword && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>بروزرسانی رمز عبور</span>
                      </motion.button>
                    </form>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
