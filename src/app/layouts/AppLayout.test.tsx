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

    expect(screen.getByText('Supply Sarthi')).toBeInTheDocument();
    expect(screen.getByAltText('Supply Sarthi')).toBeInTheDocument();
    expect(screen.getByText(/System:/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Home' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Stock' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Shipments' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Scan' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Insights' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Settings' })).toBeInTheDocument();

    expect(screen.getByRole('navigation', { name: 'Breadcrumb' })).toBeInTheDocument();

    // Open profile menu where language & theme switchers now live
    await user.click(screen.getByRole('button', { name: 'Account & preferences' }));
    const langButton = screen.getByRole('menuitem', { name: 'Language' });
    await user.click(langButton);

    expect(screen.getByText('सप्लाई सारथी')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'होम' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'स्टॉक' })).toBeInTheDocument();

    // Reset language to en for subsequent tests
    await user.click(screen.getByRole('menuitem', { name: 'भाषा' }));
    expect(screen.getByText('Supply Sarthi')).toBeInTheDocument();
  });
});
