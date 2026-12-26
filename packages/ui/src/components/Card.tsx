import React from 'react';

export const Card: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({ className = '', children, ...rest }) => (
  <div
    className={`rounded-2xl bg-[var(--zr-surface)] border border-[var(--zr-border)] shadow-xs ${className}`}
    {...rest}
  >
    {children}
  </div>
);

export type BadgeTone = 'neutral' | 'brand' | 'success' | 'warning' | 'danger' | 'info';

const toneClasses: Record<BadgeTone, string> = {
  neutral: 'bg-[var(--zr-surface-muted)] text-[var(--zr-text-muted)] border-[var(--zr-border)]',
  brand: 'bg-orange-500/12 text-orange-700 dark:text-orange-300 border-orange-500/25',
  success: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
  warning: 'bg-amber-500/14 text-amber-800 dark:text-amber-300 border-amber-500/30',
  danger: 'bg-red-500/12 text-red-700 dark:text-red-300 border-red-500/25',
  info: 'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25',
};

export const Badge: React.FC<{ tone?: BadgeTone; className?: string; children: React.ReactNode }> = ({
  tone = 'neutral',
  className = '',
  children,
}) => (
  <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${toneClasses[tone]} ${className}`}>
    {children}
  </span>
);
