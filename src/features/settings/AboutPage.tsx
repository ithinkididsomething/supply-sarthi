import { ExternalLink, Info } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/navigation/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';

const RELEASES_URL = 'https://github.com/ithinkididsomething/supply-sarthi/releases';

export function AboutPage() {
  const { t } = useTranslation();
  const appVersion = (import.meta.env.VITE_APP_VERSION as string | undefined) || '0.1.0';
  const buildMode = import.meta.env.MODE;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('about.title')}
        description={t('about.description')}
        breadcrumbs={[{ label: t('nav.overview'), to: '/' }, { label: t('nav.about') }]}
      />

      <Card className="max-w-xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Info className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
            <span>{t('app.name')}</span>
          </CardTitle>
          <Badge variant="info">{appVersion}</Badge>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-2">
            <span className="text-[var(--color-text-muted)]">{t('about.version')}</span>
            <span className="font-mono font-medium text-[var(--color-text)]">{appVersion}</span>
          </div>
          <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-2">
            <span className="text-[var(--color-text-muted)]">{t('about.environment')}</span>
            <span className="font-medium text-[var(--color-text)]">{buildMode}</span>
          </div>
          <div className="pt-2">
            <a
              href={RELEASES_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3.5 py-2 text-sm font-medium text-[var(--color-text)] hover:bg-[var(--color-surface-muted)]"
            >
              <span>{t('about.checkUpdates')}</span>
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </a>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
