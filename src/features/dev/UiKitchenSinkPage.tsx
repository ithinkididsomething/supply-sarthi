import { Boxes, Moon, PackageCheck, Sun, Truck } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/app/ThemeProvider';
import { StatusBadge } from '@/components/feedback/StatusBadge';
import { EmptyState, ErrorState, LoadingState } from '@/components/feedback/StateViews';
import { PageHeader } from '@/components/navigation/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Dialog, Sheet } from '@/components/ui/Dialog';
import { Input, Select, Textarea } from '@/components/ui/Input';
import { KpiCard } from '@/components/ui/KpiCard';
import { SkeletonCard, SkeletonTable } from '@/components/ui/Skeleton';
import { TabPanel, Tabs } from '@/components/ui/Tabs';
import { useToast } from '@/components/ui/Toast';
import { Tooltip } from '@/components/ui/Tooltip';

export function UiKitchenSinkPage() {
  const { t } = useTranslation();
  const { resolvedTheme, toggleTheme } = useTheme();
  const { pushToast } = useToast();
  const [tab, setTab] = useState('all');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('devUi.title')}
        description={t('devUi.description')}
        actions={
          <Button variant="secondary" onClick={toggleTheme}>
            {resolvedTheme === 'dark' ? (
              <Sun className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4" aria-hidden="true" />
            )}
            {resolvedTheme === 'dark' ? t('theme.light') : t('theme.dark')}
          </Button>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>{t('devUi.buttons')}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          <Button variant="primary">{t('actions.save')}</Button>
          <Button variant="secondary">{t('actions.cancel')}</Button>
          <Button variant="outline">{t('actions.retry')}</Button>
          <Button variant="ghost">{t('actions.close')}</Button>
          <Button variant="destructive">{t('actions.confirm')}</Button>
          <Button variant="primary" isLoading>
            {t('actions.save')}
          </Button>
          <Button variant="primary" size="sm">
            {t('actions.create')}
          </Button>
          <Button variant="primary" size="lg">
            {t('actions.confirm')}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('devUi.badges')}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-2">
          <Badge variant="neutral">{t('nav.overview')}</Badge>
          <Badge variant="info">{t('nav.shipments')}</Badge>
          <Badge variant="success">{t('setupChecklist.done')}</Badge>
          <Badge variant="warning">{t('nav.alerts')}</Badge>
          <Badge variant="critical">{t('states.errorTitle')}</Badge>
          <StatusBadge status="healthy" label={t('tracking.freshness.live')} />
          <StatusBadge status="pending" label={t('tracking.freshness.delayed')} />
          <StatusBadge status="critical" label={t('tracking.freshness.stale')} />
          <StatusBadge status="inactive" label={t('tracking.freshness.offline')} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('devUi.inputs')}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-3">
          <Input placeholder={t('commandPalette.placeholder')} />
          <Select defaultValue="a">
            <option value="a">{t('actions.comfortable')}</option>
            <option value="b">{t('actions.compact')}</option>
          </Select>
          <Input hasError placeholder={t('errors.validation')} />
          <Textarea className="md:col-span-3" placeholder={t('commandPalette.placeholder')} />
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <KpiCard
          label={t('dashboard.kpis.activeProducts')}
          value="128"
          icon={Boxes}
          tone="info"
          sparkline={[12, 18, 16, 22, 26, 30]}
        />
        <KpiCard
          label={t('dashboard.kpis.availableUnits')}
          value="4,820"
          icon={PackageCheck}
          tone="success"
          sparkline={[40, 44, 42, 48, 52]}
        />
        <KpiCard label={t('dashboard.kpis.activeShipments')} value="14" icon={Truck} tone="warning" />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t('devUi.feedback')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Tabs
            ariaLabel={t('devUi.feedback')}
            activeTab={tab}
            onChange={setTab}
            tabs={[
              { id: 'all', label: t('nav.overview'), badge: 3 },
              { id: 'skeleton', label: t('states.loading') },
              { id: 'states', label: t('nav.alerts') },
            ]}
          />
          <TabPanel active={tab === 'all'} className="flex flex-wrap gap-3">
            <Button
              variant="secondary"
              onClick={() =>
                pushToast({
                  title: t('devUi.sampleToast'),
                  variant: 'success',
                  actionLabel: t('devUi.sampleUndo'),
                  onAction: () => {},
                })
              }
            >
              {t('devUi.triggerToast')}
            </Button>
            <Button variant="secondary" onClick={() => setDialogOpen(true)}>
              {t('devUi.openDialog')}
            </Button>
            <Button variant="secondary" onClick={() => setSheetOpen(true)}>
              {t('devUi.openSheet')}
            </Button>
            <Tooltip label={t('commandPalette.shortcut')}>
              <Button variant="outline">{t('commandPalette.title')}</Button>
            </Tooltip>
          </TabPanel>
          <TabPanel active={tab === 'skeleton'} className="grid gap-4 md:grid-cols-2">
            <SkeletonCard />
            <SkeletonTable rows={3} />
          </TabPanel>
          <TabPanel active={tab === 'states'} className="grid gap-4 md:grid-cols-3">
            <LoadingState />
            <EmptyState />
            <ErrorState onRetry={() => {}} />
          </TabPanel>
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} title={t('devUi.openDialog')}>
        <p className="text-sm text-[var(--color-text-muted)]">{t('devUi.description')}</p>
      </Dialog>
      <Sheet open={sheetOpen} onClose={() => setSheetOpen(false)} title={t('devUi.openSheet')}>
        <p className="text-sm text-[var(--color-text-muted)]">{t('devUi.description')}</p>
      </Sheet>
    </div>
  );
}
