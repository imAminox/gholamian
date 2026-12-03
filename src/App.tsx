import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { AccountPage } from './components/AccountPage';
import { AdminDashboard } from './components/AdminDashboard';
import { CartDrawer } from './components/CartDrawer';
import { CatalogSection } from './components/CatalogSection';
import { CheckoutModal } from './components/CheckoutModal';
import { ContactPage } from './components/ContactPage';
import { CraftsmanshipSection } from './components/CraftsmanshipSection';
import { HeroSection } from './components/HeroSection';
import { LUXURY_EASE } from './components/MotionPrimitives';
import { Navbar } from './components/Navbar';
import { PaymentCallbackPage } from './components/PaymentCallbackPage';
import { ProductDetailPage } from './components/ProductDetailPage';
import { ProductModal } from './components/ProductModal';
import { SeoHead } from './components/SeoHead';
import { ShopPage } from './components/ShopPage';
import { Showcase3D } from './components/Showcase3D';
import { StoreProvider, useStore } from './context/StoreContext';

function ToastNotification() {
  const { toastMessageFa } = useStore();

  return (
    <AnimatePresence>
      {toastMessageFa && (
        <motion.div
          key={toastMessageFa}
          dir="rtl"
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, y: 14, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 10, scale: 0.97 }}
          transition={{ duration: 0.26, ease: LUXURY_EASE }}
          className="font-persian fixed bottom-6 left-6 z-50 bg-[#171614] text-[#F4F0E8] px-5 py-3 text-xs font-semibold shadow-xl border border-[#F4F0E8]/15"
        >
          {toastMessageFa}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function AppRouter() {
  const { currentPath } = useStore();

  const routeKey = currentPath.startsWith('/admin')
    ? 'admin'
    : currentPath.startsWith('/account')
      ? 'account'
      : currentPath.startsWith('/shop')
        ? 'shop'
        : currentPath.startsWith('/product/')
          ? 'product'
          : currentPath.startsWith('/contact')
            ? 'contact'
            : currentPath.startsWith('/payment/callback')
              ? 'callback'
              : 'store';

  if (routeKey === 'admin') {
    return (
      <div className="min-h-screen bg-[#EAE5DC] text-[#171614]">
        <motion.div
          key="route-admin"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: LUXURY_EASE }}
        >
          <AdminDashboard />
        </motion.div>
        <ToastNotification />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#EAE5DC] text-[#171614]">
      <Navbar />
      <AnimatePresence mode="wait" initial={false}>
        {routeKey === 'account' ? (
          <motion.div
            key="route-account"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.24, ease: LUXURY_EASE }}
          >
            <AccountPage />
          </motion.div>
        ) : routeKey === 'shop' ? (
          <motion.div
            key="route-shop"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.24, ease: LUXURY_EASE }}
          >
            <ShopPage />
          </motion.div>
        ) : routeKey === 'product' ? (
          <motion.div
            key={`route-product-${currentPath}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.24, ease: LUXURY_EASE }}
          >
            <ProductDetailPage />
          </motion.div>
        ) : routeKey === 'contact' ? (
          <motion.div
            key="route-contact"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.24, ease: LUXURY_EASE }}
          >
            <ContactPage />
          </motion.div>
        ) : routeKey === 'callback' ? (
          <motion.div
            key="route-callback"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.24, ease: LUXURY_EASE }}
          >
            <PaymentCallbackPage />
          </motion.div>
        ) : (
          <motion.main
            key="route-store"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.24, ease: LUXURY_EASE }}
          >
            <HeroSection />
            <Showcase3D />
            <CatalogSection />
            <CraftsmanshipSection />
          </motion.main>
        )}
      </AnimatePresence>
      <ProductModal />
      <CartDrawer />
      <CheckoutModal />
      <ToastNotification />
    </div>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <StoreProvider>
        <SeoHead />
        <AppRouter />
      </StoreProvider>
    </MotionConfig>
  );
}
