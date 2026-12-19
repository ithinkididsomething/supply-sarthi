import { Compass, Moon, Sun } from 'lucide-react';
import { type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { getNextTheme, THEME_ORDER, type ResolvedTheme, useTheme } from '@/app/ThemeProvider';
import { cn } from '@/lib/utils/cn';

function ThemeIcon({ theme, className }: { theme: ResolvedTheme; className?: string }) {
  if (theme === 'dark') {
    return <Moon className={className} aria-hidden="true" />;
  }
  if (theme === 'horizon') {
    return <Compass className={className} aria-hidden="true" />;
  }
  return <Sun className={className} aria-hidden="true" />;
}

function getThemeLabelKey(theme: ResolvedTheme): string {
  if (theme === 'dark') return 'theme.darkShort';
  if (theme === 'horizon') return 'theme.horizonShort';
  return 'theme.lightShort';
}

export function ThemeToggle({
  variant = 'segmented',
  onSelect,
  className,
}: {
  variant?: 'segmented' | 'cycle';
  onSelect?: (theme: ResolvedTheme) => void;
  className?: string;
}) {
  const { t } = useTranslation();
  const { resolvedTheme, setTheme, toggleTheme } = useTheme();

  if (variant === 'cycle') {
    const currentLabel = t(getThemeLabelKey(resolvedTheme));
    const nextTheme = getNextTheme(resolvedTheme);
    const nextLabel = t(getThemeLabelKey(nextTheme));

    return (
      <button
        type="button"
        onClick={() => {
          toggleTheme();
          onSelect?.(nextTheme);
        }}
        aria-label={t('theme.currentAnnouncement', { theme: currentLabel, next: nextLabel })}
        className={cn(
          'inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-1.5 text-xs font-medium text-[var(--color-text)] transition-[background-color,color] duration-150 hover:bg-[var(--color-surface-muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus-ring)]',
          className,
        )}
      >
        <ThemeIcon theme={resolvedTheme} className="h-3.5 w-3.5 shrink-0 text-[var(--color-accent-text)]" />
        <span>{currentLabel}</span>
      </button>
    );
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      const next = THEME_ORDER[(idx + 1) % THEME_ORDER.length];
      if (next) {
        setTheme(next);
        onSelect?.(next);
      }
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      const prev = THEME_ORDER[(idx - 1 + THEME_ORDER.length) % THEME_ORDER.length];
      if (prev) {
        setTheme(prev);
        onSelect?.(prev);
      }
    }
  };

  return (
    <div
      role="radiogroup"
      aria-label={t('theme.selectLabel')}
      className={cn(
        'inline-grid grid-cols-3 gap-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-1',
        className,
      )}
    >
      {THEME_ORDER.map((mode, idx) => {
        const selected = resolvedTheme === mode;
        const label = t(getThemeLabelKey(mode));
        return (
          <button
            key={mode}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={label}
            tabIndex={selected ? 0 : -1}
            onClick={() => {
              setTheme(mode);
              onSelect?.(mode);
            }}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            className={cn(
              'inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-[background-color,color] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus-ring)]',
              selected
                ? 'bg-[var(--color-accent)] text-[var(--color-accent-foreground)] shadow-[var(--shadow-sm)]'
                : 'text-[var(--color-text-muted)] hover:bg-[var(--color-surface)] hover:text-[var(--color-text)]',
            )}
          >
            <ThemeIcon theme={mode} className="h-3.5 w-3.5 shrink-0" />
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
}
