import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Monitor, Moon, Sun, CheckCircle2, AlertCircle } from 'lucide-react';

type ThemeChoice = 'light dark' | 'light' | 'dark';

export const ThemeToggle: React.FC = () => {
  const [choice, setChoice] = useState<ThemeChoice>(() => {
    try {
      const saved = localStorage.getItem('color-scheme');
      return saved === 'light' || saved === 'dark' ? saved : 'light dark';
    } catch {
      return 'light dark';
    }
  });

  useEffect(() => {
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) meta.setAttribute('content', choice);
    try {
      if (choice === 'light dark') localStorage.removeItem('color-scheme');
      else localStorage.setItem('color-scheme', choice);
    } catch {
      // ignore
    }
  }, [choice]);

  const options: Array<{ value: ThemeChoice; label: string; icon: React.ReactNode }> = [
    { value: 'light dark', label: 'System', icon: <Monitor className="size-3.5" aria-hidden="true" /> },
    { value: 'light', label: 'Light', icon: <Sun className="size-3.5" aria-hidden="true" /> },
    { value: 'dark', label: 'Dark', icon: <Moon className="size-3.5" aria-hidden="true" /> },
  ];

  return (
    <div className="inline-flex items-center p-1 rounded-xl bg-[var(--zr-surface-muted)] border border-[var(--zr-border)]" role="group" aria-label="Color theme">
      {options.map((opt) => {
        const active = choice === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => setChoice(opt.value)}
            aria-pressed={active}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              active ? 'bg-[var(--zr-surface)] text-[var(--zr-text)] shadow-xs' : 'text-[var(--zr-text-muted)] hover:text-[var(--zr-text)]'
            }`}
          >
            {opt.icon}
            <span className="hidden sm:inline">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
};

interface ToastItem {
  id: string;
  message: string;
  tone: 'success' | 'error';
}

const ToastContext = createContext<{ pushToast: (message: string, tone?: 'success' | 'error') => void }>({
  pushToast: () => {},
});

export const useToast = () => useContext(ToastContext);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const pushToast = useCallback((message: string, tone: 'success' | 'error' = 'success') => {
    const id = Math.random().toString(36).slice(2, 9);
    setToasts((prev) => [...prev, { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  return (
    <ToastContext.Provider value={{ pushToast }}>
      {children}
      <div className="fixed bottom-20 sm:bottom-6 right-4 z-50 flex flex-col gap-2 max-w-sm pointer-events-none" aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-lg border text-sm font-medium ${
              t.tone === 'error'
                ? 'bg-red-600 text-white border-red-700'
                : 'bg-[var(--zr-surface)] text-[var(--zr-text)] border-[var(--zr-border)]'
            }`}
          >
            {t.tone === 'error' ? <AlertCircle className="size-4 shrink-0" /> : <CheckCircle2 className="size-4 text-emerald-500 shrink-0" />}
            <span>{t.message}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
};
