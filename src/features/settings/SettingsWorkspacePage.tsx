import { useTranslation } from 'react-i18next';
import { useAuth } from '@/app/AuthProvider';
import { useTheme } from '@/app/ThemeProvider';
import { WorkspaceLayout, useWorkspaceTab } from '@/components/layout/WorkspaceLayout';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { AboutPage } from '@/features/settings/AboutPage';
import { AuditLogsPanel } from '@/features/settings/AuditLogsPanel';
import { IntegrationsPanel } from '@/features/settings/IntegrationsPanel';
import { OrganizationSettingsPage } from '@/features/settings/OrganizationSettingsPage';
import { SystemHealthPanel } from '@/features/settings/SystemHealthPanel';
import { UserManagementPage } from '@/features/settings/UserManagementPage';
import { hasAnyPermission, hasPermission } from '@/lib/permissions';

export function SettingsWorkspacePage() {
  const { t, i18n } = useTranslation();
  const { activeRole } = useAuth();
  const { resolvedTheme, toggleTheme } = useTheme();
  const canOrg = hasPermission(activeRole, 'settings:org:write');
  const canPeople = hasPermission(activeRole, 'settings:users:read');
  const canAudit = hasAnyPermission(activeRole, ['audit:read', 'audit:operational', 'audit:self']);
  const canIntegrations = hasPermission(activeRole, 'integrations:read');
  const canHealth = hasPermission(activeRole, 'system:health:read');

  const defaultTab = canOrg ? 'organization' : canPeople ? 'people' : canAudit ? 'audit' : 'preferences';
  const { activeTab, setActiveTab } = useWorkspaceTab(defaultTab, [
    'organization',
    'people',
    'audit',
    'integrations',
    'health',
    'preferences',
    'about',
  ]);

  const isAllowed =
    (activeTab === 'organization' && canOrg) ||
    (activeTab === 'people' && canPeople) ||
    (activeTab === 'audit' && canAudit) ||
    (activeTab === 'integrations' && canIntegrations) ||
    (activeTab === 'health' && canHealth) ||
    activeTab === 'preferences' ||
    activeTab === 'about';

  return (
    <WorkspaceLayout
      title={t('ia.settings')}
      subtitle={t('ia.settingsSubtitle')}
      tabs={[
        { id: 'organization', label: t('settingsWorkspace.tabs.organization'), visible: canOrg },
        { id: 'people', label: t('settingsWorkspace.tabs.people'), visible: canPeople },
        { id: 'audit', label: t('settingsWorkspace.tabs.audit'), visible: canAudit },
        {
          id: 'integrations',
          label: t('settingsWorkspace.tabs.integrations'),
          visible: canIntegrations,
        },
        { id: 'health', label: t('settingsWorkspace.tabs.health'), visible: canHealth },
        { id: 'preferences', label: t('settingsWorkspace.tabs.preferences') },
        { id: 'about', label: t('settingsWorkspace.tabs.about') },
      ]}
      activeTab={isAllowed ? activeTab : defaultTab}
      onTabChange={setActiveTab}
    >
      {activeTab === 'organization' && canOrg ? (
        <OrganizationSettingsPage />
      ) : activeTab === 'people' && canPeople ? (
        <UserManagementPage />
      ) : activeTab === 'audit' && canAudit ? (
        <AuditLogsPanel />
      ) : activeTab === 'integrations' && canIntegrations ? (
        <IntegrationsPanel />
      ) : activeTab === 'health' && canHealth ? (
        <SystemHealthPanel />
      ) : activeTab === 'preferences' ? (
        <Card className="space-y-4 p-5">
          <p className="text-sm text-[var(--color-text-muted)]">
            {t('settingsWorkspace.preferencesHelp')}
          </p>
          <div className="flex flex-wrap gap-3">
            <Button variant="secondary" onClick={toggleTheme}>
              {resolvedTheme === 'dark' ? t('theme.light') : t('theme.dark')}
            </Button>
            <Button
              variant="secondary"
              onClick={() => void i18n.changeLanguage(i18n.language === 'hi' ? 'en' : 'hi')}
            >
              {t('topbar.language')}
            </Button>
          </div>
        </Card>
      ) : activeTab === 'about' ? (
        <AboutPage />
      ) : (
        <Card className="p-5 text-sm text-[var(--color-text-muted)]">
          {t('unauthorized.description')}
        </Card>
      )}
    </WorkspaceLayout>
  );
}
