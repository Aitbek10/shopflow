import { createContext, useContext } from 'react';

export type ToastTone = 'success' | 'error' | 'info' | 'warning';

export interface ToastOptions {
  message: string;
  title?: string;
  tone?: ToastTone;
  /** ms before auto-dismiss; 0 = sticky. Default 5000 (errors 7000). */
  duration?: number;
  /** Optional action button (e.g. "Перейти в корзину"). */
  action?: { label: string; onClick: () => void };
}

export interface ToastItem extends Required<Pick<ToastOptions, 'message' | 'tone' | 'duration'>> {
  id: number;
  title?: string;
  action?: ToastOptions['action'];
}

export interface ToastApi {
  show: (options: ToastOptions) => number;
  success: (message: string, title?: string) => number;
  error: (message: string, title?: string) => number;
  info: (message: string, title?: string) => number;
  warning: (message: string, title?: string) => number;
  dismiss: (id: number) => void;
  clear: () => void;
}

export const ToastContext = createContext<ToastApi | null>(null);

/** Access toasts. Must be used inside <ToastProvider>. */
export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>');
  return ctx;
}
