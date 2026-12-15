import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AppLayout } from '@/app/layouts/AppLayout';
import { AppProviders } from '@/app/providers';

function renderShell() {
  const router = createMemoryRouter(
    [
      {
        path: '/',
        element: <AppLayout />,
        children: [
          {
            index: true,
            element: <div>Overview Content</div>,
            handle: { titleKey: 'nav.overview' },
          },
        ],
      },
    ],
    { initialEntries: ['/'] },
  );

  return render(
    <AppProviders>
      <RouterProvider router={router} />
    </AppProviders>,
  );
}

describe('AppLayout smoke test', () => {
  it('renders all Blueprint §4.1 sidebar sections and switches language key', async () => {
    const user = userEvent.setup();
    renderShell();

    expect(screen.getByText('SUPPLY SARTHI')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Overview' })).toBeInTheDocument();
    expect(screen.getByText('Inventory')).toBeInTheDocument();
    expect(screen.getByText('Warehouse')).toBeInTheDocument();
    expect(screen.getByText('Logistics')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Alerts' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Reports' })).toBeInTheDocument();
    expect(screen.getByText('Settings')).toBeInTheDocument();

    const langButton = screen.getByRole('button', { name: 'Language' });
    await user.click(langButton);

    expect(screen.getByText('सप्लाई सारथी')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'अवलोकन' })).toBeInTheDocument();

    // Reset language to en for subsequent tests
    await user.click(screen.getByRole('button', { name: 'भाषा' }));
    expect(screen.getByText('SUPPLY SARTHI')).toBeInTheDocument();
  });
});
