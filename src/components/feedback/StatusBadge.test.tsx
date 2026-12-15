import fs from 'node:fs';
import path from 'node:path';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StatusBadge } from '@/components/feedback/StatusBadge';
import en from '@/locales/en.json';
import hi from '@/locales/hi.json';

describe('StatusBadge', () => {
  it('renders semantic status attribute and label', () => {
    render(<StatusBadge status="critical" label="Critical" />);
    const badge = screen.getByText('Critical').closest('[data-status]');
    expect(badge).toHaveAttribute('data-status', 'critical');
  });
});

describe('i18n & lint enforcement', () => {
  it('keeps en and hi locale top-level sections aligned', () => {
    expect(Object.keys(hi).sort()).toEqual(Object.keys(en).sort());
  });

  it('enforces react/jsx-no-literals in eslint config', () => {
    const configPath = path.resolve(process.cwd(), 'eslint.config.js');
    const content = fs.readFileSync(configPath, 'utf8');
    expect(content).toContain("'react/jsx-no-literals'");
  });
});
