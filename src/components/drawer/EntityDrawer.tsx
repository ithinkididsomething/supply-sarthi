import { type ReactNode, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Sheet } from '@/components/ui/Dialog';
import { cn } from '@/lib/utils/cn';

export type DrawerEntityType = 'product' | 'shipment' | 'location' | 'vehicle';

export interface ParsedDrawerState {
  type: DrawerEntityType;
  id: string;
}

export function parseDrawerParam(raw: string | null): ParsedDrawerState | null {
  if (!raw) return null;
  const idx = raw.indexOf(':');
  if (idx <= 0) return null;
  const type = raw.slice(0, idx) as DrawerEntityType;
  const id = raw.slice(idx + 1).trim();
  if (!id || !['product', 'shipment', 'location', 'vehicle'].includes(type)) {
    return null;
  }
  return { type, id };
}

export function useEntityDrawer() {
  const [searchParams, setSearchParams] = useSearchParams();
  const parsed = parseDrawerParam(searchParams.get('drawer'));

  const openDrawer = useCallback(
    (type: DrawerEntityType, id: string, extraParams?: Record<string, string>) => {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.set('drawer', `${type}:${id}`);
        if (extraParams) {
          for (const [k, v] of Object.entries(extraParams)) {
            next.set(k, v);
          }
        }
        return next;
      });
    },
    [setSearchParams],
  );

  const closeDrawer = useCallback(() => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('drawer');
      next.delete('dtab');
      return next;
    });
  }, [setSearchParams]);

  return { drawer: parsed, openDrawer, closeDrawer };
}

export interface DrawerTab {
  id: string;
  label: string;
}

export function EntityDrawer({
  open,
  onClose,
  title,
  subtitle,
  badge,
  headerActions,
  tabs,
  activeTab,
  onTabChange,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  badge?: ReactNode;
  headerActions?: ReactNode;
  tabs?: readonly DrawerTab[];
  activeTab?: string;
  onTabChange?: (tabId: string) => void;
  children: ReactNode;
}) {
  const visibleTabs = tabs?.slice(0, 5) ?? [];

  return (
    <Sheet open={open} onClose={onClose} title={title} side="right">
      <div className="space-y-4">
        {subtitle ? <p className="text-xs text-[var(--color-text-muted)]">{subtitle}</p> : null}
        {(badge || headerActions) ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] pb-3">
            <div>{badge}</div>
            <div className="flex flex-wrap items-center gap-2">{headerActions}</div>
          </div>
        ) : null}

        {visibleTabs.length > 0 && onTabChange ? (
          <div
            role="tablist"
            aria-label={title}
            className="flex items-center gap-1 overflow-x-auto border-b border-[var(--color-border)]"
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
                    'shrink-0 cursor-pointer border-b-2 px-3 py-2 text-xs font-medium transition-colors',
                    isActive
                      ? 'border-[var(--color-primary)] text-[var(--color-primary)]'
                      : 'border-transparent text-[var(--color-text-muted)] hover:text-[var(--color-text)]',
                  )}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        ) : null}

        <div>{children}</div>
      </div>
    </Sheet>
  );
}
