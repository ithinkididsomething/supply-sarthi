import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { ThemeProvider, useTheme } from '@/app/ThemeProvider';
import { ThemeToggle } from '@/components/ui/ThemeToggle';

function ThemeProbe() {
  const { theme, resolvedTheme, toggleTheme } = useTheme();
  return (
    <div>
      <div data-testid="theme">{theme}</div>
      <div data-testid="resolved">{resolvedTheme}</div>
      <button type="button" onClick={toggleTheme}>
        Cycle
      </button>
      <ThemeToggle variant="segmented" />
      <ThemeToggle variant="cycle" />
    </div>
  );
}

describe('ThemeProvider & ThemeToggle', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.classList.remove('dark');
  });

  it('cycles light -> dark -> horizon -> light and persists selection', async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider>
        <ThemeProbe />
      </ThemeProvider>,
    );

    expect(screen.getByTestId('resolved').textContent).toBe('light');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');

    await user.click(screen.getByRole('button', { name: 'Cycle' }));
    expect(screen.getByTestId('resolved').textContent).toBe('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(window.localStorage.getItem('ss_theme')).toBe('dark');

    await user.click(screen.getByRole('button', { name: 'Cycle' }));
    expect(screen.getByTestId('resolved').textContent).toBe('horizon');
    expect(document.documentElement.getAttribute('data-theme')).toBe('horizon');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(window.localStorage.getItem('ss_theme')).toBe('horizon');

    await user.click(screen.getByRole('button', { name: 'Cycle' }));
    expect(screen.getByTestId('resolved').textContent).toBe('light');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
  });

  it('supports keyboard navigation and direct selection on segmented ThemeToggle', async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider>
        <ThemeProbe />
      </ThemeProvider>,
    );

    const horizonRadio = screen.getByRole('radio', { name: 'Horizon' });
    await user.click(horizonRadio);

    expect(horizonRadio).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByTestId('resolved').textContent).toBe('horizon');
    expect(window.localStorage.getItem('ss_theme')).toBe('horizon');

    horizonRadio.focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByTestId('resolved').textContent).toBe('light');
  });

  it('restores horizon theme from localStorage on initial mount', () => {
    window.localStorage.setItem('ss_theme', 'horizon');
    render(
      <ThemeProvider>
        <ThemeProbe />
      </ThemeProvider>,
    );

    expect(screen.getByTestId('theme').textContent).toBe('horizon');
    expect(screen.getByTestId('resolved').textContent).toBe('horizon');
    expect(document.documentElement.getAttribute('data-theme')).toBe('horizon');
  });
});
