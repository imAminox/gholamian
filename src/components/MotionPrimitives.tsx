import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';

export const LUXURY_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];
export const SOFT_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function AnimatedCounter({
  value,
  formatter,
  durationMs = 650,
}: {
  value: number;
  formatter?: (val: number) => string;
  durationMs?: number;
}) {
  const prefersReduced = useReducedMotion();
  const [displayValue, setDisplayValue] = useState(value);

  useEffect(() => {
    if (prefersReduced) {
      setDisplayValue(value);
      return;
    }

    let rafId = 0;
    const startVal = displayValue;
    const delta = value - startVal;
    if (delta === 0) return;

    const startTime = performance.now();
    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      // Cubic ease-out
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayValue(Math.round(startVal + delta * eased));
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, prefersReduced, durationMs]);

  return <>{formatter ? formatter(displayValue) : displayValue}</>;
}

export function ModalShell({
  isOpen,
  onClose,
  ariaLabel,
  children,
  maxWidthClass = 'max-w-xl',
}: {
  isOpen: boolean;
  onClose: () => void;
  ariaLabel: string;
  children: React.ReactNode;
  maxWidthClass?: string;
}) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={ariaLabel}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22, ease: SOFT_EASE }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 md:p-6 bg-[#171614]/55 backdrop-blur-xs"
        >
          <motion.div
            key="modal-panel"
            initial={{ opacity: 0, y: 14, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.985 }}
            transition={{ duration: 0.28, ease: LUXURY_EASE }}
            onClick={(e) => e.stopPropagation()}
            className={`w-full ${maxWidthClass}`}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function ValidationShakeBanner({
  message,
  tone = 'error',
}: {
  message: string;
  tone?: 'error' | 'success';
}) {
  return (
    <AnimatePresence mode="wait">
      {message && (
        <motion.div
          key={message}
          initial={
            tone === 'error'
              ? { opacity: 0, x: -6 }
              : { opacity: 0, y: 4 }
          }
          animate={
            tone === 'error'
              ? { opacity: 1, x: [0, 5, -4, 3, 0] }
              : { opacity: 1, y: 0 }
          }
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: tone === 'error' ? 0.34 : 0.22, ease: LUXURY_EASE }}
          className={
            tone === 'error'
              ? 'p-3 bg-[#9B2C2C]/10 border border-[#9B2C2C]/30 text-[#9B2C2C] text-xs font-medium'
              : 'p-3 bg-[#2C5E3B]/10 border border-[#2C5E3B]/30 text-[#2C5E3B] text-xs font-medium'
          }
        >
          {message}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
