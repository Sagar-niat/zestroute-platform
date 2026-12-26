import React from 'react';
import { Card } from './Card';
import { Button } from './Button';
import type { DietaryType, OrderStatus } from '@zestroute/shared';
import { ORDER_TIMELINE_STEPS } from '@zestroute/shared';
import { Check, Clock } from 'lucide-react';

export const StatCard: React.FC<{
  label: string;
  value: string | number;
  hint?: string;
  icon?: React.ReactNode;
  trend?: string;
}> = ({ label, value, hint, icon, trend }) => (
  <Card className="p-4 sm:p-5 flex flex-col gap-2">
    <div className="flex items-center justify-between gap-2 text-[var(--zr-text-muted)] text-xs font-semibold uppercase tracking-wider">
      <span>{label}</span>
      {icon}
    </div>
    <div className="flex items-baseline justify-between gap-2">
      <span className="text-2xl sm:text-3xl font-extrabold tracking-tight tabular-nums">{value}</span>
      {trend && <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">{trend}</span>}
    </div>
    {hint && <p className="text-xs text-[var(--zr-text-muted)]">{hint}</p>}
  </Card>
);

export const EmptyState: React.FC<{
  icon?: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}> = ({ icon, title, description, actionLabel, onAction }) => (
  <Card className="p-8 sm:p-10 text-center flex flex-col items-center justify-center gap-3">
    {icon && <div className="p-3 rounded-2xl bg-[var(--zr-surface-muted)] text-[var(--zr-brand)]">{icon}</div>}
    <h3 className="text-base font-bold">{title}</h3>
    <p className="text-sm text-[var(--zr-text-muted)] max-w-md">{description}</p>
    {actionLabel && onAction && (
      <Button onClick={onAction} size="sm" className="mt-1">
        {actionLabel}
      </Button>
    )}
  </Card>
);

export const ErrorState: React.FC<{
  message: string;
  onRetry?: () => void;
}> = ({ message, onRetry }) => (
  <Card className="p-6 border-red-500/30 bg-red-500/5 text-center flex flex-col items-center gap-3">
    <p className="text-sm font-semibold text-red-600 dark:text-red-400">{message}</p>
    {onRetry && (
      <Button variant="outline" size="sm" onClick={onRetry}>
        Try again
      </Button>
    )}
  </Card>
);

export const Skeleton: React.FC<{ className?: string }> = ({ className = 'h-6 w-full' }) => (
  <div className={`animate-pulse rounded-xl bg-[var(--zr-surface-muted)] ${className}`} aria-hidden="true" />
);

export const VegIndicator: React.FC<{ type: DietaryType; label?: boolean }> = ({ type, label = false }) => {
  const color =
    type === 'veg'
      ? 'border-emerald-600 text-emerald-600'
      : type === 'egg'
      ? 'border-amber-600 text-amber-600'
      : 'border-red-600 text-red-600';
  const dot = type === 'veg' ? 'bg-emerald-600' : type === 'egg' ? 'bg-amber-600' : 'bg-red-600';
  const text = type === 'veg' ? 'Veg' : type === 'egg' ? 'Egg' : 'Non-Veg';

  return (
    <span className="inline-flex items-center gap-1.5" title={text}>
      <span className={`inline-flex items-center justify-center size-4 rounded-sm border-2 ${color}`} aria-hidden="true">
        <span className={`size-2 rounded-full ${dot}`} />
      </span>
      {label ? <span className="text-xs font-medium">{text}</span> : <span className="sr-only">{text}</span>}
    </span>
  );
};

export const OrderTimeline: React.FC<{ status: OrderStatus }> = ({ status }) => {
  const activeIdx = ORDER_TIMELINE_STEPS.findIndex((s) => s.status === status);

  return (
    <ol className="space-y-3" aria-label="Order progress">
      {ORDER_TIMELINE_STEPS.map((step, idx) => {
        const done = activeIdx >= idx;
        const current = activeIdx === idx;
        return (
          <li key={step.status} className="flex items-start gap-3">
            <span
              className={`mt-0.5 size-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                done
                  ? 'bg-emerald-600 text-white'
                  : 'bg-[var(--zr-surface-muted)] text-[var(--zr-text-muted)] border border-[var(--zr-border)]'
              }`}
            >
              {done ? <Check className="size-3.5" aria-hidden="true" /> : <Clock className="size-3" aria-hidden="true" />}
            </span>
            <div className="min-w-0">
              <p className={`text-sm font-semibold ${current ? 'text-[var(--zr-brand)]' : ''}`}>{step.label}</p>
              <p className="text-xs text-[var(--zr-text-muted)]">{step.description}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
};
