import type { LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Skeleton } from '@/components/ui/Skeleton';
import { cn } from '@/lib/utils/cn';

export function KpiCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'neutral',
  sparkline,
  isLoading,
  hasError,
  onRetry,
}: {
  label: string;
  value: string;
  hint?: string;
  icon?: LucideIcon;
  tone?: 'neutral' | 'success' | 'warning' | 'critical' | 'info';
  sparkline?: readonly number[];
  isLoading?: boolean;
  hasError?: boolean;
  onRetry?: () => void;
}) {
  const { t } = useTranslation();

  if (isLoading) {
    return (
      <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-[var(--shadow-sm)]">
        <Skeleton className="h-3.5 w-24" />
        <Skeleton className="mt-3 h-7 w-20" />
        <Skeleton className="mt-2 h-3 w-32" />
      </div>
    );
  }

  const toneIconBg: Record<typeof tone, string> = {
    neutral: 'bg-[var(--color-surface-muted)] text-[var(--color-text-muted)]',
    success: 'bg-[var(--color-success-bg)] text-[var(--color-success)]',
    warning: 'bg-[var(--color-warning-bg)] text-[var(--color-warning)]',
    critical: 'bg-[var(--color-critical-bg)] text-[var(--color-critical)]',
    info: 'bg-[var(--color-info-bg)] text-[var(--color-info)]',
  };

  const maxSpark = sparkline && sparkline.length > 0 ? Math.max(...sparkline, 1) : 1;

  return (
    <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-[var(--shadow-sm)] transition-shadow duration-150 hover:shadow-[var(--shadow-md)]">
      <div className="flex items-start justify-between gap-2">
        <div className="text-xs font-medium text-[var(--color-text-muted)]">{label}</div>
        {Icon ? (
          <span className={cn('inline-flex h-8 w-8 items-center justify-center rounded-lg', toneIconBg[tone])}>
            <Icon className="h-4 w-4" aria-hidden="true" />
          </span>
        ) : null}
      </div>

      {hasError ? (
        <div className="mt-3 flex items-center justify-between gap-2 text-xs text-[var(--color-critical)]">
          <span>{t('errors.generic')}</span>
          {onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              className="font-semibold underline cursor-pointer"
            >
              {t('actions.retry')}
            </button>
          ) : null}
        </div>
      ) : (
        <>
          <div className="mt-2 flex items-end justify-between gap-2">
            <div className="text-2xl font-bold tracking-tight text-[var(--color-text)]">{value}</div>
            {sparkline && sparkline.length > 1 ? (
              <div className="flex h-6 items-end gap-0.5" aria-hidden="true">
                {sparkline.map((pt, i) => (
                  <span
                    key={i}
                    className="w-1.5 rounded-t bg-[var(--color-primary)] opacity-70"
                    style={{ height: `${Math.max(20, Math.round((pt / maxSpark) * 100))}%` }}
                  />
                ))}
              </div>
            ) : null}
          </div>
          {hint ? <div className="mt-1 text-xs text-[var(--color-text-subtle)]">{hint}</div> : null}
        </>
      )}
    </div>
  );
}
