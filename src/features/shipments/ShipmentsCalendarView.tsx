import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StatusBadge } from '@/components/feedback/StatusBadge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { cn } from '@/lib/utils/cn';
import type { ShipmentRow } from '@/services/shipment.service';

interface ShipmentsCalendarViewProps {
  rows: ShipmentRow[];
  onSelectShipment: (shipmentId: string) => void;
}

const WEEKDAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;

function toDateKey(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function shipmentDateKey(row: ShipmentRow): string | null {
  return (
    toDateKey(row.scheduled_dispatch) ??
    toDateKey(row.actual_dispatch) ??
    toDateKey(row.delivered_at) ??
    toDateKey(row.created_at)
  );
}

function pillClassForStatus(status: ShipmentRow['shipment_status']): string {
  if (status === 'delivered') {
    return 'border-[var(--color-success-border)] bg-[var(--color-success-bg)] text-[var(--color-success)]';
  }
  if (status === 'delivery_failed') {
    return 'border-[var(--color-critical-border)] bg-[var(--color-critical-bg)] text-[var(--color-critical)]';
  }
  if (status === 'in_transit' || status === 'dispatched') {
    return 'border-[var(--color-info-border)] bg-[var(--color-info-bg)] text-[var(--color-info)]';
  }
  if (status === 'ready' || status === 'assigned') {
    return 'border-[var(--color-warning-border)] bg-[var(--color-warning-bg)] text-[var(--color-warning)]';
  }
  return 'border-[var(--color-border)] bg-[var(--color-surface-muted)] text-[var(--color-text-muted)]';
}

export function ShipmentsCalendarView({ rows, onSelectShipment }: ShipmentsCalendarViewProps) {
  const { t, i18n } = useTranslation();
  const today = useMemo(() => new Date(), []);
  const todayKey = toDateKey(today.toISOString()) ?? '';

  const [monthCursor, setMonthCursor] = useState(
    () => new Date(today.getFullYear(), today.getMonth(), 1),
  );
  const [selectedDayKey, setSelectedDayKey] = useState<string>(todayKey);

  const byDate = useMemo(() => {
    const map = new Map<string, ShipmentRow[]>();
    for (const row of rows) {
      const key = shipmentDateKey(row);
      if (!key) continue;
      const list = map.get(key) ?? [];
      list.push(row);
      map.set(key, list);
    }
    return map;
  }, [rows]);

  const calendarCells = useMemo(() => {
    const year = monthCursor.getFullYear();
    const month = monthCursor.getMonth();
    const firstDayWeekday = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ dateKey: string | null; day: number | null }> = [];
    for (let i = 0; i < firstDayWeekday; i += 1) {
      cells.push({ dateKey: null, day: null });
    }
    for (let day = 1; day <= daysInMonth; day += 1) {
      const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      cells.push({ dateKey: key, day });
    }
    return cells;
  }, [monthCursor]);

  const monthLabel = monthCursor.toLocaleDateString(i18n.language, {
    month: 'long',
    year: 'numeric',
  });

  const selectedDayRows = byDate.get(selectedDayKey) ?? [];

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
          <CardTitle className="text-base">{monthLabel}</CardTitle>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              aria-label={t('shipmentsWorkspace.calendar.prevMonth')}
              onClick={() =>
                setMonthCursor((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1))
              }
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => {
                setMonthCursor(new Date(today.getFullYear(), today.getMonth(), 1));
                setSelectedDayKey(todayKey);
              }}
            >
              {t('shipmentsWorkspace.calendar.today')}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              aria-label={t('shipmentsWorkspace.calendar.nextMonth')}
              onClick={() =>
                setMonthCursor((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1))
              }
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
            {WEEKDAY_KEYS.map((dayKey) => (
              <div key={dayKey} className="py-1">
                {t(`shipmentsWorkspace.calendar.weekdays.${dayKey}`)}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {calendarCells.map((cell, idx) => {
              if (!cell.dateKey || cell.day === null) {
                return <div key={`empty-${idx}`} className="min-h-[72px] rounded-md bg-[var(--color-surface-muted)]/30 sm:min-h-[96px]" />;
              }
              const dayShipments = byDate.get(cell.dateKey) ?? [];
              const isToday = cell.dateKey === todayKey;
              const isSelected = cell.dateKey === selectedDayKey;
              return (
                <div
                  key={cell.dateKey}
                  onClick={() => setSelectedDayKey(cell.dateKey!)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedDayKey(cell.dateKey!);
                    }
                  }}
                  className={cn(
                    'flex min-h-[72px] cursor-pointer flex-col gap-1 rounded-md border p-1.5 text-left transition-colors sm:min-h-[96px]',
                    isSelected
                      ? 'border-[var(--color-primary)] bg-[var(--color-primary-subtle)]/35'
                      : 'border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[var(--color-primary)]/50',
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={cn(
                        'inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] font-semibold',
                        isToday
                          ? 'bg-[var(--color-primary)] text-white'
                          : 'text-[var(--color-text)]',
                      )}
                    >
                      {String(cell.day)}
                    </span>
                    {dayShipments.length > 0 ? (
                      <span className="text-[10px] font-medium text-[var(--color-text-muted)]">
                        {String(dayShipments.length)}
                      </span>
                    ) : null}
                  </div>
                  <div className="space-y-0.5 overflow-hidden">
                    {dayShipments.slice(0, 2).map((shp) => (
                      <button
                        key={shp.id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectShipment(shp.id);
                        }}
                        className={cn(
                          'block w-full truncate rounded border px-1 py-0.5 text-left text-[10px] font-medium hover:opacity-85',
                          pillClassForStatus(shp.shipment_status),
                        )}
                      >
                        {shp.shipment_number}
                      </button>
                    ))}
                    {dayShipments.length > 2 ? (
                      <div className="truncate px-1 text-[10px] text-[var(--color-text-muted)]">
                        {t('shipmentsWorkspace.calendar.moreCount', {
                          count: dayShipments.length - 2,
                        })}
                      </div>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">
            {t('shipmentsWorkspace.calendar.selectedDayTitle', { date: selectedDayKey })}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {selectedDayRows.length === 0 ? (
            <p className="text-xs text-[var(--color-text-muted)]">
              {t('shipmentsWorkspace.calendar.noShipmentsOnDay')}
            </p>
          ) : (
            <div className="divide-y divide-[var(--color-border)] text-sm">
              {selectedDayRows.map((shp) => (
                <div key={shp.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onSelectShipment(shp.id)}
                      className="cursor-pointer font-semibold text-[var(--color-primary)] hover:underline"
                    >
                      {shp.shipment_number}
                    </button>
                    <p className="truncate text-xs text-[var(--color-text-muted)]">
                      {shp.destination_address}
                    </p>
                  </div>
                  <StatusBadge
                    status={
                      shp.shipment_status === 'delivered'
                        ? 'healthy'
                        : shp.shipment_status === 'delivery_failed'
                          ? 'critical'
                          : 'pending'
                    }
                    label={t(`shipments.status.${shp.shipment_status}`)}
                  />
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
