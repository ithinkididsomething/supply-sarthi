import { type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PageHeader } from '@/components/navigation/PageHeader';
import { cn } from '@/lib/utils/cn';

export interface WorkspaceTab {
  id: string;
  label: string;
  count?: number;
  visible?: boolean;
}

export function useWorkspaceTab(defaultTab: string, validTabs: readonly string[]) {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab');
  const activeTab = rawTab && validTabs.includes(rawTab) ? rawTab : defaultTab;

  const setActiveTab = (tabId: string) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('tab', tabId);
      return next;
    });
  };

  return { activeTab, setActiveTab };
}

export function WorkspaceLayout({
  title,
  subtitle,
  actions,
  tabs,
  activeTab,
  onTabChange,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  tabs: readonly WorkspaceTab[];
  activeTab: string;
  onTabChange: (tabId: string) => void;
  children: ReactNode;
}) {
  const visibleTabs = tabs.filter((tab) => tab.visible !== false).slice(0, 5);

  return (
    <div className="space-y-4">
      <PageHeader title={title} description={subtitle} actions={actions} />

      <div
        role="tablist"
        aria-label={title}
        className="flex items-center gap-1 overflow-x-auto border-b border-[var(--color-border)] pb-0"
      >
        {visibleTabs.map((tab) => {
          const isActive = tab.id === activeTab;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onTabChange(tab.id)}
              className={cn(
                'inline-flex shrink-0 cursor-pointer items-center gap-2 border-b-2 px-3.5 py-2.5 text-sm font-medium transition-colors',
                isActive
                  ? 'border-[var(--color-accent)] text-[var(--color-text)]'
                  : 'border-transparent text-[var(--color-text-muted)] hover:border-[var(--color-border-strong)] hover:text-[var(--color-text)]',
              )}
            >
              <span>{tab.label}</span>
              {typeof tab.count === 'number' ? (
                <span
                  className={cn(
                    'rounded-[var(--radius-badge)] px-2 py-0.5 text-xs',
                    isActive
                      ? 'bg-[var(--color-primary-subtle)] text-[var(--color-primary)]'
                      : 'bg-[var(--color-surface-muted)] text-[var(--color-text-muted)]',
                  )}
                >
                  {tab.count}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      <div>{children}</div>
    </div>
  );
}
