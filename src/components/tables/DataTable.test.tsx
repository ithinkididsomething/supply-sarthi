import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { DataTable } from '@/components/tables/DataTable';

interface Item {
  id: string;
  name: string;
}

const columns = [{ key: 'name', header: 'Name', sortable: true, render: (r: Item) => r.name }];

describe('DataTable', () => {
  it('renders loading state', () => {
    render(<DataTable rows={[]} columns={columns} getRowId={(r) => r.id} isLoading />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading...');
  });

  it('renders error state and triggers retry', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    render(
      <DataTable
        rows={[]}
        columns={columns}
        getRowId={(r) => r.id}
        errorMessage="Unable to load"
        onRetry={onRetry}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Unable to load');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('renders empty state when rows are empty', () => {
    render(<DataTable rows={[]} columns={columns} getRowId={(r) => r.id} />);
    expect(screen.getByText('No records found')).toBeInTheDocument();
  });

  it('renders rows, triggers sort, and paginates', async () => {
    const user = userEvent.setup();
    const onSortChange = vi.fn();
    const onPageChange = vi.fn();
    render(
      <DataTable
        rows={[{ id: '1', name: 'Pallet A' }]}
        columns={columns}
        getRowId={(r) => r.id}
        onSortChange={onSortChange}
        page={1}
        pageSize={1}
        totalCount={2}
        onPageChange={onPageChange}
      />,
    );
    expect(screen.getByText('Pallet A')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Name' }));
    expect(onSortChange).toHaveBeenCalledWith({ key: 'name', direction: 'asc' });
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(onPageChange).toHaveBeenCalledWith(2);
  });
});
