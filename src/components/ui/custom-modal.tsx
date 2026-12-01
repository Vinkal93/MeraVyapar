"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import { CustomButton } from "./primitives";

interface CustomModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  variant?: "center" | "drawer";
  maxWidthClass?: string;
}

export function CustomModal({
  open,
  onClose,
  title,
  subtitle,
  children,
  variant = "center",
  maxWidthClass = "max-w-lg",
}: CustomModalProps) {
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className={`fixed inset-0 z-50 flex ${
            variant === "drawer"
              ? "justify-end"
              : "items-end sm:items-center justify-center sm:p-4"
          }`}
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#172033]/35 backdrop-blur-[2px]"
          />

          <motion.div
            initial={
              prefersReducedMotion
                ? { opacity: 1 }
                : variant === "drawer"
                  ? { x: "100%" }
                  : { opacity: 0, y: 16, scale: 0.98 }
            }
            animate={
              variant === "drawer"
                ? { x: 0 }
                : { opacity: 1, y: 0, scale: 1 }
            }
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : variant === "drawer"
                  ? { x: "100%" }
                  : { opacity: 0, y: 12, scale: 0.98 }
            }
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className={`relative z-10 flex flex-col bg-white shadow-[0_24px_60px_rgba(23,32,51,0.18)] ${
              variant === "drawer"
                ? "h-full w-full max-w-md border-l border-[#EAECF0]"
                : `w-full ${maxWidthClass} max-h-[90vh] rounded-t-2xl sm:rounded-2xl border border-[#EAECF0]`
            }`}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#EAECF0] px-5 py-4">
              <div>
                <h2 className="text-[16px] font-bold text-[#172033]">{title}</h2>
                {subtitle && (
                  <p className="mt-0.5 text-[12px] text-[#667085]">{subtitle}</p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close modal"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#667085] hover:bg-[#F7F8FA] hover:text-[#172033] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = "Confirm",
  loading = false,
  danger = false,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmLabel?: string;
  loading?: boolean;
  danger?: boolean;
}) {
  return (
    <CustomModal open={open} onClose={onClose} title={title} maxWidthClass="max-w-sm">
      <p className="text-[13px] leading-relaxed text-[#667085]">{message}</p>
      <div className="mt-5 flex items-center justify-end gap-2.5">
        <CustomButton variant="secondary" onClick={onClose} disabled={loading}>
          Cancel
        </CustomButton>
        <CustomButton
          variant={danger ? "danger" : "primary"}
          onClick={onConfirm}
          disabled={loading}
        >
          {loading ? "Processing..." : confirmLabel}
        </CustomButton>
      </div>
    </CustomModal>
  );
}

type ToastType = "success" | "error" | "info";

interface ToastItem {
  id: string;
  type: ToastType;
  message: string;
}

const ToastContext = createContext<{
  showToast: (message: string, type?: ToastType) => void;
}>({
  showToast: () => {},
});

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const showToast = useCallback((message: string, type: ToastType = "info") => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed bottom-4 right-4 z-[70] flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0"
      >
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: 12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              className="pointer-events-auto flex items-center gap-2.5 rounded-xl border border-[#EAECF0] bg-white px-4 py-3 text-[13px] font-medium text-[#172033] shadow-[0_12px_32px_rgba(23,32,51,0.14)]"
            >
              {t.type === "success" && (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#10B981]" aria-hidden="true" />
              )}
              {t.type === "error" && (
                <AlertTriangle className="h-4 w-4 shrink-0 text-[#EF4444]" aria-hidden="true" />
              )}
              {t.type === "info" && (
                <Info className="h-4 w-4 shrink-0 text-[#3478F6]" aria-hidden="true" />
              )}
              <span className="flex-1">{t.message}</span>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() =>
                  setToasts((prev) => prev.filter((item) => item.id !== t.id))
                }
                className="text-[#98A2B3] hover:text-[#172033] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}
