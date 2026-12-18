import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/app/AuthProvider';
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog';
import { PageHeader } from '@/components/navigation/PageHeader';
import { DataTable, type DataTableColumn } from '@/components/tables/DataTable';
import { mapAppError } from '@/lib/errors';
import { hasPermission } from '@/lib/permissions';
import type { MovementType } from '@/lib/supabase/database.types';
import { generateOperationId } from '@/lib/validation/inventory';
import {
  fetchStockMovementsPage,
  inventoryKeys,
  reverseMovement,
  type StockMovementPageRow,
} from '@/services/inventory.service';

const MOVEMENT_TYPES: readonly MovementType[] = [
  'receipt',
  'putaway',
  'transfer',
  'dispatch',
  'return',
  'adjustment',
  'damage',
  'correction',
];

export function StockMovementsPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { activeOrg, activeRole } = useAuth();
  const orgId = activeOrg?.id ?? '';
  const canReverse = hasPermission(activeRole, 'inventory:reverse');

  const [page, setPage] = useState(1);
  const [movementType, setMovementType] = useState<MovementType | ''>('');
  const [reverseTarget, setReverseTarget] = useState<StockMovementPageRow | null>(null);
  const reverseOpIdRef = useRef<string>('');
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const query = useQuery({
    queryKey: inventoryKeys.movements(orgId, page, null, movementType || null),
    queryFn: () =>
      fetchStockMovementsPage({
        orgId,
        movementType: movementType || null,
        page,
        pageSize: 20,
      }),
    enabled: Boolean(orgId),
  });

  const reverseMutation = useMutation({
    mutationFn: (row: StockMovementPageRow) => {
      if (!reverseOpIdRef.current) {
        reverseOpIdRef.current = generateOperationId();
      }
      return reverseMovement({
        movementId: row.id,
        operationId: reverseOpIdRef.current,
        reason: 'Reversed from movements log',
      });
    },
    onSuccess: () => {
      reverseOpIdRef.current = '';
      setReverseTarget(null);
      setErrorKey(null);
      void queryClient.invalidateQueries({ queryKey: inventoryKeys.all });
    },
    onError: (err) => {
      setReverseTarget(null);
      setErrorKey(mapAppError(err).messageKey);
    },
  });

  const columns: DataTableColumn<StockMovementPageRow>[] = [
    { key: 'type', header: t('inventory.movementType'), render: (r) => r.movement_type },
    { key: 'sku', header: t('inventory.sku'), render: (r) => `${r.sku} - ${r.product_name}` },
    { key: 'batch', header: t('inventory.batchNumber'), render: (r) => r.batch_number },
    { key: 'qty', header: t('inventory.quantity'), render: (r) => String(r.quantity) },
    {
      key: 'fromTo',
      header: t('inventory.fromTo'),
      render: (r) => `${r.source_location_code ?? '-'} → ${r.destination_location_code ?? '-'}`,
    },
    { key: 'reason', header: t('inventory.reason'), render: (r) => r.reason || '-' },
    {
      key: 'created',
      header: t('inventory.timestamp'),
      render: (r) => new Date(r.created_at).toLocaleString(),
    },
  ];

  return (
    <div>
      <PageHeader
        title={t('inventory.movementsTitle')}
        description={t('inventory.movementsDescription')}
      />

      {errorKey ? (
        <div
          role="alert"
          className="mb-4 rounded-md border border-[var(--color-critical-border)] bg-[var(--color-critical-bg)] px-3 py-2 text-sm text-[var(--color-critical)]"
        >
          {t(errorKey)}
        </div>
      ) : null}

      <DataTable
        rows={query.data?.rows ?? []}
        columns={columns}
        getRowId={(r) => r.id}
        isLoading={query.isLoading}
        errorMessage={query.error ? t(mapAppError(query.error).messageKey) : undefined}
        onRetry={() => void query.refetch()}
        filterSlot={
          <select
            aria-label={t('inventory.movementType')}
            value={movementType}
            onChange={(e) => {
              setMovementType(e.target.value as MovementType | '');
              setPage(1);
            }}
            className="h-9 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
          >
            <option value="">{t('inventory.allTypes')}</option>
            {MOVEMENT_TYPES.map((mt) => (
              <option key={mt} value={mt}>
                {mt}
              </option>
            ))}
          </select>
        }
        page={page}
        pageSize={20}
        totalCount={query.data?.total ?? 0}
        onPageChange={setPage}
        rowActions={
          canReverse
            ? (row) =>
                row.movement_type !== 'correction' ? (
                  <button
                    type="button"
                    onClick={() => {
                      reverseOpIdRef.current = generateOperationId();
                      setReverseTarget(row);
                    }}
                    className="rounded-md border border-[var(--color-border)] px-2.5 py-1 text-xs font-medium text-[var(--color-critical)]"
                  >
                    {t('inventory.reverse')}
                  </button>
                ) : null
            : undefined
        }
      />

      <ConfirmDialog
        open={Boolean(reverseTarget)}
        title={t('inventory.reverseTitle')}
        description={t('inventory.reverseDescription')}
        destructive
        loading={reverseMutation.isPending}
        onCancel={() => setReverseTarget(null)}
        onConfirm={() => {
          if (reverseTarget) {
            reverseMutation.mutate(reverseTarget);
          }
        }}
      />
    </div>
  );
}
