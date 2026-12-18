import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { HandoffChooserSheet } from './HandoffChooserSheet';
import { IncomingHandoffPrompt } from './IncomingHandoffPrompt';
import {
  formatDeviceLabelFromRow,
  isAlreadyCompletedError,
  isHandoffExpired,
  isVersionConflictError,
  type DeviceInfo,
  type ScanHandoffRow,
} from './handoff.service';
import { shouldShowIncomingHandoff } from './useScanHandoff';

const desktopDevice: DeviceInfo = {
  device_id: 'desktop-1',
  label: 'Chrome on Windows',
  type: 'desktop',
  last_seen: new Date().toISOString(),
};

function makeHandoff(overrides: Partial<ScanHandoffRow> = {}): ScanHandoffRow {
  return {
    id: 'handoff-1',
    organization_id: 'org-1',
    created_by: 'prof-1',
    source_device_id: 'phone-1',
    target_device_ids: ['desktop-1'],
    barcode: '8901234567890',
    format: 'EAN13',
    gs1: null,
    matched_product_ids: ['prod-1'],
    draft: { quantity: '5' },
    draft_version: 1,
    status: 'pending',
    claimed_by_device: null,
    completed_by_device: null,
    resulting_scan_id: null,
    expires_at: new Date(Date.now() + 600_000).toISOString(),
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    ...overrides,
  };
}

describe('cross-device scan handoff', () => {
  it('lets the user choose This phone, Desktop, or Both in an accessible dialog', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();

    render(
      <HandoffChooserSheet
        open
        barcode="8901234567890"
        otherDevices={[desktopDevice]}
        onClose={vi.fn()}
        onSelect={onSelect}
      />,
    );

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'This phone' }));
    expect(onSelect).toHaveBeenCalledWith({ mode: 'local' });

    await user.click(screen.getByRole('button', { name: 'Chrome on Windows' }));
    expect(onSelect).toHaveBeenCalledWith({ mode: 'remote', targetDevice: desktopDevice });

    await user.click(screen.getByRole('button', { name: 'Both' }));
    expect(onSelect).toHaveBeenCalledWith({ mode: 'both', targetDevice: desktopDevice });
  });

  it('filters incoming handoffs by org, target device, source device, status, and expiry', () => {
    const base = makeHandoff();
    expect(shouldShowIncomingHandoff(base, 'org-1', 'desktop-1')).toBe(true);
    expect(shouldShowIncomingHandoff(base, 'org-2', 'desktop-1')).toBe(false);
    expect(shouldShowIncomingHandoff(base, 'org-1', 'phone-1')).toBe(false);
    expect(shouldShowIncomingHandoff(base, 'org-1', 'desktop-2')).toBe(false);
    expect(
      shouldShowIncomingHandoff(
        makeHandoff({ status: 'completed', completed_by_device: 'phone-1' }),
        'org-1',
        'desktop-1',
      ),
    ).toBe(false);
    expect(
      shouldShowIncomingHandoff(
        makeHandoff({ expires_at: new Date(Date.now() - 1_000).toISOString() }),
        'org-1',
        'desktop-1',
      ),
    ).toBe(false);
  });

  it('shows incoming handoff prompt dialog and triggers openForm or dismiss', async () => {
    const user = userEvent.setup();
    const onAccept = vi.fn();
    const onDismiss = vi.fn();
    const row = makeHandoff();

    render(<IncomingHandoffPrompt handoff={row} onAccept={onAccept} onDismiss={onDismiss} />);

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('8901234567890')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Open form' }));
    expect(onAccept).toHaveBeenCalledWith(row);

    await user.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('detects version conflict, already_completed errors, expiry, and saver device labels', () => {
    expect(isVersionConflictError({ code: '40001', message: 'version_conflict' })).toBe(true);
    expect(isVersionConflictError({ code: '22023', message: 'other' })).toBe(false);

    expect(
      isAlreadyCompletedError(new Error('already_completed: handoff was already completed')),
    ).toBe(true);
    expect(isAlreadyCompletedError(new Error('network error'))).toBe(false);

    expect(isHandoffExpired(makeHandoff({ status: 'expired' }))).toBe(true);
    expect(
      isHandoffExpired(makeHandoff({ expires_at: new Date(Date.now() - 5_000).toISOString() })),
    ).toBe(true);
    expect(isHandoffExpired(makeHandoff())).toBe(false);

    expect(formatDeviceLabelFromRow('desktop-1', [desktopDevice], 'another device')).toBe(
      'Chrome on Windows',
    );
    expect(formatDeviceLabelFromRow('unknown-dev', [desktopDevice], 'another device')).toBe(
      'another device',
    );
  });
});
