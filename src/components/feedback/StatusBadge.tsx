import { cn } from '@/lib/utils/cn';

export type SemanticStatus = 'healthy' | 'pending' | 'critical' | 'inactive';

const STATUS_STYLES: Record<SemanticStatus, string> = {
  healthy:
    'bg-[var(--color-success-bg)] text-[var(--color-success)] border-[var(--color-success-border)]',
  pending:
    'bg-[var(--color-warning-bg)] text-[var(--color-warning)] border-[var(--color-warning-border)]',
  critical:
    'bg-[var(--color-critical-bg)] text-[var(--color-critical)] border-[var(--color-critical-border)]',
  inactive:
    'bg-[var(--color-inactive-bg)] text-[var(--color-inactive)] border-[var(--color-inactive-border)]',
};

export interface StatusBadgeProps {
  status: SemanticStatus;
  label: string;
  className?: string;
}

export function StatusBadge({ status, label, className }: StatusBadgeProps) {
  return (
    <span
      data-status={status}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-[var(--radius-badge)] border px-2.5 py-0.5 text-xs font-medium',
        STATUS_STYLES[status],
        className,
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
      {label}
    </span>
  );
}
