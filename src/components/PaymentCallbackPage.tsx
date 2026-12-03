import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle2, Loader2, XCircle } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiFetch } from '../lib/api';
import { formatToman } from '../utils/persian';
import { LUXURY_EASE, SOFT_EASE } from './MotionPrimitives';

interface VerifyResult {
  ok: boolean;
  alreadyVerified?: boolean;
  orderNumber?: string;
  refId?: string;
  amountToman?: number;
  error?: string;
}

export function PaymentCallbackPage() {
  const { navigate, refreshCart, refreshCatalog, user } = useStore();
  const [loading, setLoading] = useState(true);
  const [result, setResult] = useState<VerifyResult | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const authority = params.get('Authority') || '';
    const status = params.get('Status') || '';

    if (!authority) {
      setResult({
        ok: false,
        error: 'پارامترهای بازگشت از درگاه پرداخت یافت نشد.',
      });
      setLoading(false);
      return;
    }

    apiFetch<VerifyResult>('/api/payments/zarinpal/verify', {
      method: 'POST',
      body: JSON.stringify({ authority, status }),
    })
      .then(async (res) => {
        setResult(res);
        await Promise.all([refreshCart(), refreshCatalog()]);
      })
      .catch((err) => {
        setResult({
          ok: false,
          error: err instanceof Error ? err.message : 'تایید تراکنش ناموفق بود.',
        });
      })
      .finally(() => {
        setLoading(false);
      });
  }, [refreshCart, refreshCatalog]);

  return (
    <div dir="rtl" className="font-persian min-h-screen pt-28 pb-16 px-4 plaster-canvas">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: LUXURY_EASE }}
        className="max-w-lg mx-auto bg-[#F4F0E8] border border-[#171614]/15 p-8 shadow-xl text-center space-y-5"
      >
        <AnimatePresence mode="wait" initial={false}>
          {loading ? (
            <motion.div
              key="callback-loading"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="py-10 space-y-3"
            >
              <Loader2 className="w-10 h-10 animate-spin mx-auto text-[#171614]" />
              <p className="text-sm font-bold">در حال استعلام و تایید تراکنش از زرین‌پال...</p>
              <p className="text-xs text-[#5C574F]">لطفاً صفحه را نبندید.</p>
            </motion.div>
          ) : result?.ok ? (
            <motion.div
              key="callback-success"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, ease: LUXURY_EASE }}
              className="space-y-4"
            >
              <motion.div
                initial={{ scale: 0.78, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.34, ease: LUXURY_EASE }}
              >
                <CheckCircle2 className="w-12 h-12 text-[#2C5E3B] mx-auto stroke-[1.5]" />
              </motion.div>
              <h1 className="text-xl font-bold text-[#171614]">پرداخت با موفقیت تایید شد</h1>
              <p className="text-sm text-[#5C574F]">
                سفارش شما ثبت نهایی شد و موجودی انبار بروزرسانی گردید.
              </p>
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: 0.08, ease: SOFT_EASE }}
                className="bg-[#EAE5DC] border border-[#171614]/12 p-4 text-right space-y-2 text-xs"
              >
                <div className="flex justify-between">
                  <span className="text-[#5C574F]">شماره سفارش:</span>
                  <strong dir="ltr">#{result.orderNumber}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5C574F]">کد پیگیری تراکنش (RefID):</span>
                  <strong dir="ltr">{result.refId}</strong>
                </div>
                {result.amountToman !== undefined && (
                  <div className="flex justify-between">
                    <span className="text-[#5C574F]">مبلغ پرداخت‌شده:</span>
                    <strong className="tabular-nums">{formatToman(result.amountToman)}</strong>
                  </div>
                )}
              </motion.div>
            </motion.div>
          ) : (
            <motion.div
              key="callback-failed"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, ease: LUXURY_EASE }}
              className="space-y-4"
            >
              <motion.div
                initial={{ scale: 0.82, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.3, ease: LUXURY_EASE }}
              >
                <XCircle className="w-12 h-12 text-[#9B2C2C] mx-auto stroke-[1.5]" />
              </motion.div>
              <h1 className="text-xl font-bold text-[#171614]">پرداخت ناموفق یا لغو شد</h1>
              <p className="text-sm text-[#5C574F]">
                {result?.error || 'تراکنش توسط درگاه تایید نشد. هیچ مبلغی کسر نگردیده است.'}
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="flex items-center justify-center gap-3 pt-2">
          {user && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() => navigate('/account')}
              className="px-5 py-2.5 border border-[#171614] hover:bg-[#171614] hover:text-[#F4F0E8] transition-colors text-xs font-semibold cursor-pointer"
            >
              پیگیری سفارش در حساب کاربری
            </motion.button>
          )}
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={() => navigate('/')}
            className="px-6 py-2.5 bg-[#171614] text-[#F4F0E8] hover:bg-[#2E2B27] transition-colors text-xs font-semibold cursor-pointer"
          >
            بازگشت به فروشگاه
          </motion.button>
        </div>
      </motion.div>
    </div>
  );
}
