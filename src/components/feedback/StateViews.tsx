import { AlertCircle, Clock, Inbox, ShieldOff } from 'lucide-react';
import { type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Skeleton } from '@/components/ui/Skeleton';

export function LoadingState({ message }: { message?: string }) {
  const { t } = useTranslation();
  return (
    <div
      role="status"
      aria-live="polite"
      className="space-y-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6"
    >
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-5 w-20" />
      </div>
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-10 w-3/4" />
      <p className="sr-only">{message ?? t('states.loading')}</p>
    </div>
  );
}

export interface EmptyStateProps {
  title?: string;
  description?: string;
  action?: ReactNode;
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[var(--color-border-strong)] bg-[var(--color-surface)] p-8 text-center">
      <Inbox className="h-8 w-8 text-[var(--color-text-subtle)]" aria-hidden="true" />
      <h3 className="mt-3 text-sm font-semibold text-[var(--color-text)]">
        {title ?? t('states.emptyTitle')}
      </h3>
      <p className="mt-1 max-w-sm text-sm text-[var(--color-text-muted)]">
        {description ?? t('states.emptyDescription')}
      </p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export interface ErrorStateProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
}

export function ErrorState({ title, message, onRetry }: ErrorStateProps) {
  const { t } = useTranslation();
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-lg border border-[var(--color-critical-border)] bg-[var(--color-critical-bg)]/40 p-8 text-center"
    >
      <AlertCircle className="h-8 w-8 text-[var(--color-critical)]" aria-hidden="true" />
      <h3 className="mt-3 text-sm font-semibold text-[var(--color-critical)]">
        {title ?? t('states.errorTitle')}
      </h3>
      <p className="mt-1 max-w-sm text-sm text-[var(--color-text-muted)]">
        {message ?? t('errors.database')}
      </p>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 rounded-md bg-[var(--color-primary)] px-3.5 py-1.5 text-sm font-medium text-[var(--color-primary-foreground)] hover:bg-[var(--color-primary-hover)]"
        >
          {t('actions.retry')}
        </button>
      ) : null}
    </div>
  );
}

export interface FullPageErrorStateProps {
  title?: string;
  message?: string | null;
  onRetry: () => void;
  onSignOut?: () => void;
}

export function FullPageErrorState({
  title,
  message,
  onRetry,
  onSignOut,
}: FullPageErrorStateProps) {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--color-bg)] p-6">
      <div
        role="alert"
        className="w-full max-w-md rounded-xl border border-[var(--color-critical-border)] bg-[var(--color-surface)] p-6 text-center shadow-sm"
      >
        <AlertCircle
          className="mx-auto h-10 w-10 text-[var(--color-critical)]"
          aria-hidden="true"
        />
        <h1 className="mt-3 text-lg font-semibold text-[var(--color-text)]">
          {title ?? t('authContext.errorTitle')}
        </h1>
        <p className="mt-2 text-sm text-[var(--color-text-muted)]">
          {message ?? t('authContext.errorDescription')}
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onRetry}
            className="rounded-md bg-[var(--color-primary)] px-4 py-2 text-sm font-medium text-[var(--color-primary-foreground)] hover:bg-[var(--color-primary-hover)]"
          >
            {t('authContext.retry')}
          </button>
          {onSignOut ? (
            <button
              type="button"
              onClick={onSignOut}
              className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-2 text-sm font-medium text-[var(--color-text)] hover:bg-[var(--color-surface-muted)]"
            >
              {t('authContext.signOut')}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export interface MembershipNoticeStateProps {
  variant: 'invited' | 'disabled';
  organizationNames: readonly string[];
  onRetry: () => void;
  onSignOut: () => void;
}

export function MembershipNoticeState({
  variant,
  organizationNames,
  onRetry,
  onSignOut,
}: MembershipNoticeStateProps) {
  const { t } = useTranslation();
  const Icon = variant === 'invited' ? Clock : ShieldOff;
  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--color-bg)] p-6">
      <div
        role="status"
        className="w-full max-w-md rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 text-center shadow-sm"
      >
        <Icon className="mx-auto h-10 w-10 text-[var(--color-warning)]" aria-hidden="true" />
        <h1 className="mt-3 text-lg font-semibold text-[var(--color-text)]">
          {t(variant === 'invited' ? 'authContext.invitedTitle' : 'authContext.disabledTitle')}
        </h1>
        <p className="mt-2 text-sm text-[var(--color-text-muted)]">
          {t(
            variant === 'invited'
              ? 'authContext.invitedDescription'
              : 'authContext.disabledDescription',
          )}
        </p>
        {organizationNames.length > 0 ? (
          <div className="mt-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-muted)] px-3 py-2 text-left text-xs">
            <div className="font-semibold text-[var(--color-text-muted)]">
              {t('authContext.organizationsLabel')}
            </div>
            <ul className="mt-1 space-y-1 text-[var(--color-text)]">
              {organizationNames.map((name) => (
                <li key={name}>{name}</li>
              ))}
            </ul>
          </div>
        ) : null}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onRetry}
            className="rounded-md bg-[var(--color-primary)] px-4 py-2 text-sm font-medium text-[var(--color-primary-foreground)] hover:bg-[var(--color-primary-hover)]"
          >
            {t('authContext.retry')}
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-2 text-sm font-medium text-[var(--color-text)] hover:bg-[var(--color-surface-muted)]"
          >
            {t('authContext.signOut')}
          </button>
        </div>
      </div>
    </div>
  );
}
