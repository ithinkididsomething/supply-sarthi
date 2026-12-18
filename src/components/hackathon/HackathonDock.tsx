import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BarChart3,
  Boxes,
  ChevronDown,
  ChevronUp,
  Copy,
  Globe,
  Home,
  MapPin,
  Moon,
  QrCode,
  Radio,
  Sparkles,
  Sun,
  Truck,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/app/AuthProvider';
import { type HackathonPresetId, useHackathonMode } from '@/app/HackathonModeProvider';
import { useTheme } from '@/app/ThemeProvider';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { fetchProducts, inventoryKeys } from '@/services/inventory.service';
import { ingestSimulatedLocation, trackingKeys } from '@/services/tracking.service';
import { fetchVehicles, vehicleKeys } from '@/services/vehicle.service';

export function HackathonDock() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { activeOrg, activeRole, isDemoSession, setDemoRole } = useAuth();
  const orgId = activeOrg?.id ?? '';
  const { resolvedTheme, toggleTheme } = useTheme();
  const { pushToast } = useToast();
  const { enabled, setEnabled, activePreset, setActivePreset } = useHackathonMode();
  const [minimized, setMinimized] = useState(false);

  const productsQuery = useQuery({
    queryKey: inventoryKeys.products(orgId, 1, ''),
    queryFn: () => fetchProducts(orgId, 1, 1),
    enabled: enabled && Boolean(orgId),
    staleTime: 60_000,
  });

  const vehiclesQuery = useQuery({
    queryKey: vehicleKeys.list(orgId, 1, ''),
    queryFn: () => fetchVehicles(orgId, 1, 5),
    enabled: enabled && Boolean(orgId),
    staleTime: 60_000,
  });

  const pingMutation = useMutation({
    mutationFn: async () => {
      const firstVehicle = vehiclesQuery.data?.rows[0];
      if (!firstVehicle) {
        return null;
      }
      const jitterLat = 28.6139 + (Math.random() - 0.5) * 0.08;
      const jitterLng = 77.209 + (Math.random() - 0.5) * 0.08;
      await ingestSimulatedLocation({
        vehicleId: firstVehicle.id,
        latitude: Number(jitterLat.toFixed(5)),
        longitude: Number(jitterLng.toFixed(5)),
        eventIdentifier: `hack-${Date.now()}`,
      });
      return firstVehicle.vehicle_number;
    },
    onSuccess: async (vehicleNumber) => {
      if (vehicleNumber) {
        await queryClient.invalidateQueries({ queryKey: trackingKeys.all });
        pushToast({
          title: t('hackathon.gpsPingSuccess', { vehicle: vehicleNumber }),
          variant: 'success',
        });
      } else {
        pushToast({ title: t('hackathon.gpsPingFallback'), variant: 'info' });
      }
    },
  });

  if (!enabled) {
    return null;
  }

  const runPreset = (id: HackathonPresetId) => {
    setActivePreset(id);
    if (id === 'command-center') {
      navigate('/');
    } else if (id === 'connected-stock') {
      const firstProd = productsQuery.data?.rows[0]?.id;
      navigate(firstProd ? `/stock?tab=items&drawer=product:${firstProd}` : '/stock?tab=items');
    } else if (id === 'live-fleet') {
      navigate('/shipments?tab=map');
    } else if (id === 'scanner-demo') {
      navigate('/scan');
    } else if (id === 'insights-ops') {
      navigate('/insights?tab=operations');
    }
  };

  const handleCopyBarcode = async () => {
    try {
      await navigator.clipboard?.writeText('8901234567890');
    } catch {
      // Clipboard may be restricted in headless contexts
    }
    pushToast({ title: t('hackathon.barcodeCopied'), variant: 'success' });
  };

  const presets: Array<{ id: HackathonPresetId; label: string; icon: typeof Home }> = [
    { id: 'command-center', label: t('hackathon.presetCommand'), icon: Home },
    { id: 'connected-stock', label: t('hackathon.presetStock'), icon: Boxes },
    { id: 'live-fleet', label: t('hackathon.presetFleet'), icon: MapPin },
    { id: 'scanner-demo', label: t('hackathon.presetScan'), icon: QrCode },
    { id: 'insights-ops', label: t('hackathon.presetInsights'), icon: BarChart3 },
  ];

  return (
    <aside
      aria-label={t('hackathon.title')}
      className="fixed bottom-20 right-4 z-[var(--z-sticky)] w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-[var(--color-primary)]/40 bg-[var(--color-surface)]/95 shadow-[var(--shadow-lg)] backdrop-blur-md lg:bottom-4"
    >
      <div className="flex items-center justify-between gap-2 border-b border-[var(--color-border)] px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <Sparkles className="h-4 w-4 shrink-0 text-[var(--color-primary)]" aria-hidden="true" />
          <span className="truncate text-xs font-bold tracking-wide text-[var(--color-text)]">
            {t('hackathon.title')}
          </span>
          <Badge variant="info">{t('hackathon.badge')}</Badge>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setMinimized((prev) => !prev)}
            aria-label={minimized ? t('hackathon.expand') : t('hackathon.collapse')}
            className="cursor-pointer rounded-md p-1 text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)]"
          >
            {minimized ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setEnabled(false)}
            aria-label={t('hackathon.exit')}
            className="cursor-pointer rounded-md p-1 text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {!minimized ? (
        <div className="space-y-3 p-3.5">
          <p className="text-[11px] text-[var(--color-text-muted)]">{t('hackathon.subtitle')}</p>

          <div className="space-y-1.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-subtle)]">
              {t('hackathon.presetsLabel')}
            </div>
            <div className="grid grid-cols-1 gap-1.5">
              {presets.map((preset) => {
                const Icon = preset.icon;
                const isActive = activePreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => runPreset(preset.id)}
                    className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs font-medium transition-colors ${
                      isActive
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary-subtle)] text-[var(--color-primary)]'
                        : 'border-[var(--color-border)] bg-[var(--color-surface-muted)]/60 text-[var(--color-text)] hover:border-[var(--color-primary)]/60'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{preset.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5 border-t border-[var(--color-border)] pt-2.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-subtle)]">
              {t('hackathon.actionsLabel')}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {isDemoSession && setDemoRole ? (
                <select
                  aria-label={t('users.role')}
                  value={activeRole ?? 'admin'}
                  onChange={(e) =>
                    setDemoRole(
                      e.target.value as
                        | 'admin'
                        | 'warehouse_manager'
                        | 'inventory_staff'
                        | 'logistics_staff'
                        | 'viewer',
                    )
                  }
                  className="h-8 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2 text-xs font-medium"
                >
                  <option value="admin">{t('roles.admin')}</option>
                  <option value="warehouse_manager">{t('roles.warehouse_manager')}</option>
                  <option value="inventory_staff">{t('roles.inventory_staff')}</option>
                  <option value="logistics_staff">{t('roles.logistics_staff')}</option>
                  <option value="viewer">{t('roles.viewer')}</option>
                </select>
              ) : null}
              <Button
                size="sm"
                variant="secondary"
                isLoading={pingMutation.isPending}
                onClick={() => pingMutation.mutate()}
              >
                <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                {t('hackathon.simulateGps')}
              </Button>
              <Button size="sm" variant="secondary" onClick={() => void handleCopyBarcode()}>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                {t('hackathon.copyBarcode')}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => navigate('/m/driver')}>
                <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                {t('hackathon.driverTrip')}
              </Button>
              <Button size="sm" variant="ghost" onClick={toggleTheme}>
                {resolvedTheme === 'dark' ? (
                  <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => void i18n.changeLanguage(i18n.language === 'hi' ? 'en' : 'hi')}
              >
                <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{i18n.language.toUpperCase()}</span>
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </aside>
  );
}
