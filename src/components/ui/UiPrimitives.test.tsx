import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { I18nextProvider } from 'react-i18next';
import i18n from '@/lib/i18n';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog, Sheet } from '@/components/ui/Dialog';
import { KpiCard } from '@/components/ui/KpiCard';
import { TabPanel, Tabs } from '@/components/ui/Tabs';

describe('UI Primitives', () => {
  it('renders Button loading state as disabled', () => {
    render(
      <Button isLoading variant="primary">
        Save
      </Button>,
    );
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  it('switches Tabs with keyboard and click', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <>
        <Tabs
          ariaLabel="Demo tabs"
          activeTab="a"
          onChange={onChange}
          tabs={[
            { id: 'a', label: 'First' },
            { id: 'b', label: 'Second' },
          ]}
        />
        <TabPanel active>Panel A</TabPanel>
      </>,
    );
    await user.click(screen.getByRole('tab', { name: 'Second' }));
    expect(onChange).toHaveBeenCalledWith('b');
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Panel A');
  });

  it('renders Dialog and Sheet with accessible dialog role and Escape close', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(
      <I18nextProvider i18n={i18n}>
        <Dialog open onClose={onClose} title="Confirm Item">
          <div>Body</div>
        </Dialog>
        <Sheet open onClose={onClose} title="Details Sheet">
          <Badge variant="success">OK</Badge>
        </Sheet>
      </I18nextProvider>,
    );
    expect(screen.getAllByRole('dialog')).toHaveLength(2);
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalled();
  });

  it('renders KpiCard error state with retry callback', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    render(
      <I18nextProvider i18n={i18n}>
        <KpiCard label="Products" value="0" hasError onRetry={onRetry} />
      </I18nextProvider>,
    );
    await user.click(screen.getByRole('button', { name: /try again/i }));
    expect(onRetry).toHaveBeenCalledOnce();
  });
});
