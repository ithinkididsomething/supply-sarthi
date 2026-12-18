import { ArrowRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { PageHeader } from '@/components/navigation/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';

const HELP_MAPPINGS = [
  { oldKey: 'nav.overview', newKey: 'ia.home', to: '/' },
  { oldKey: 'nav.allProducts', newKey: 'stockWorkspace.tabs.items', to: '/stock?tab=items' },
  { oldKey: 'nav.stockOverview', newKey: 'stockWorkspace.tabs.items', to: '/stock?tab=items' },
  { oldKey: 'nav.stockMovements', newKey: 'stockWorkspace.tabs.movements', to: '/stock?tab=movements' },
  { oldKey: 'nav.warehouseOverview', newKey: 'warehouseScope.manage', to: '/stock?tab=locations&manage=warehouses' },
  { oldKey: 'nav.storageLocations', newKey: 'stockWorkspace.tabs.locations', to: '/stock?tab=locations' },
  { oldKey: 'nav.shipments', newKey: 'shipmentsWorkspace.tabs.shipments', to: '/shipments?tab=shipments' },
  { oldKey: 'nav.dispatchManagement', newKey: 'shipmentsWorkspace.tabs.shipments', to: '/shipments?tab=shipments&status=ready' },
  { oldKey: 'nav.vehicles', newKey: 'shipmentsWorkspace.tabs.vehicles', to: '/shipments?tab=vehicles' },
  { oldKey: 'nav.liveTracking', newKey: 'shipmentsWorkspace.tabs.map', to: '/shipments?tab=map' },
  { oldKey: 'nav.cvCapture', newKey: 'ia.scan', to: '/scan' },
  { oldKey: 'nav.detections', newKey: 'nav.detections', to: '/scan?tab=detections' },
  { oldKey: 'nav.alerts', newKey: 'insightsWorkspace.tabs.alerts', to: '/insights?tab=alerts' },
  { oldKey: 'nav.reports', newKey: 'ia.insights', to: '/insights?tab=inventory' },
  { oldKey: 'nav.organizationSettings', newKey: 'settingsWorkspace.tabs.organization', to: '/settings?tab=organization' },
  { oldKey: 'nav.userManagement', newKey: 'settingsWorkspace.tabs.people', to: '/settings?tab=people' },
] as const;

export function HelpFindThingsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <div className="space-y-4">
      <PageHeader title={t('helpPage.title')} description={t('helpPage.subtitle')} />

      <Card className="overflow-hidden">
        <div className="divide-y divide-[var(--color-border)]">
          {HELP_MAPPINGS.map((row) => (
            <div
              key={row.oldKey}
              className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
            >
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <span className="text-[var(--color-text-muted)]">{t(row.oldKey)}</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[var(--color-text-subtle)]" aria-hidden="true" />
                <span className="font-medium text-[var(--color-text)]">{t(row.newKey)}</span>
              </div>
              <Button size="sm" variant="secondary" onClick={() => navigate(row.to)}>
                {t('helpPage.openAction')}
              </Button>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
