import { useTranslation } from 'react-i18next';
import { useAuth } from '@/app/AuthProvider';
import { useTheme } from '@/app/ThemeProvider';
import { WorkspaceLayout, useWorkspaceTab } from '@/components/layout/WorkspaceLayout';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { AboutPage } from '@/features/settings/AboutPage';
import { OrganizationSettingsPage } from '@/features/settings/OrganizationSettingsPage';
import { UserManagementPage } from '@/features/settings/UserManagementPage';
import { hasPermission } from '@/lib/permissions';

export function SettingsWorkspacePage() {
  const { t, i18n } = useTranslation();
  const { activeRole } = useAuth();
  const { resolvedTheme, toggleTheme } = useTheme();
  const canOrg = hasPermission(activeRole, 'settings:org:write');
  const canPeople = hasPermission(activeRole, 'settings:users:read');

  const defaultTab = canOrg ? 'organization' : canPeople ? 'people' : 'preferences';
  const { activeTab, setActiveTab } = useWorkspaceTab(defaultTab, [
    'organization',
    'people',
    'preferences',
    'about',
  ]);

  return (
    <WorkspaceLayout
      title={t('ia.settings')}
      subtitle={t('ia.settingsSubtitle')}
      tabs={[
        { id: 'organization', label: t('settingsWorkspace.tabs.organization'), visible: canOrg },
        { id: 'people', label: t('settingsWorkspace.tabs.people'), visible: canPeople },
        { id: 'preferences', label: t('settingsWorkspace.tabs.preferences') },
        { id: 'about', label: t('settingsWorkspace.tabs.about') },
      ]}
      activeTab={activeTab}
      onTabChange={setActiveTab}
    >
      {activeTab === 'organization' && canOrg ? (
        <OrganizationSettingsPage />
      ) : activeTab === 'people' && canPeople ? (
        <UserManagementPage />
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
      ) : (
        <AboutPage />
      )}
    </WorkspaceLayout>
  );
}
