import {
  BellRing,
  Boxes,
  CheckCircle2,
  Globe,
  MapPin,
  QrCode,
  ShieldCheck,
  Smartphone,
  Truck,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Outlet } from 'react-router-dom';
import { APP_LOGO_SRC, APP_NAME } from '@/lib/config/brand';

export function AuthLayout() {
  const { t, i18n } = useTranslation();

  const toggleLanguage = () => {
    void i18n.changeLanguage(i18n.language.startsWith('hi') ? 'en' : 'hi');
  };

  const features = [
    {
      icon: Boxes,
      titleKey: 'landing.features.inventoryTitle',
      descKey: 'landing.features.inventoryDesc',
    },
    {
      icon: QrCode,
      titleKey: 'landing.features.scannerTitle',
      descKey: 'landing.features.scannerDesc',
    },
    {
      icon: Truck,
      titleKey: 'landing.features.logisticsTitle',
      descKey: 'landing.features.logisticsDesc',
    },
    {
      icon: ShieldCheck,
      titleKey: 'landing.features.rbacTitle',
      descKey: 'landing.features.rbacDesc',
    },
  ] as const;

  const stats = [
    { valueKey: 'landing.stats.hubsValue', labelKey: 'landing.stats.hubsLabel' },
    { valueKey: 'landing.stats.rolesValue', labelKey: 'landing.stats.rolesLabel' },
    { valueKey: 'landing.stats.formatsValue', labelKey: 'landing.stats.formatsLabel' },
  ] as const;

  return (
    <div className="min-h-screen bg-[var(--color-bg)] lg:grid lg:grid-cols-12">
      {/* Left Hero Showcase Panel */}
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-slate-950 via-blue-950 to-slate-900 p-10 text-white lg:col-span-7 lg:flex xl:p-14">
        {/* Ambient radial glows & subtle grid */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'radial-gradient(circle at 1px 1px, rgba(148, 163, 184, 0.55) 1px, transparent 0)',
            backgroundSize: '28px 28px',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-32 -left-24 h-96 w-96 rounded-full bg-blue-500/25 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -bottom-24 h-96 w-96 rounded-full bg-cyan-500/20 blur-3xl"
        />

        {/* Top Brand Row */}
        <div className="relative z-10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src={APP_LOGO_SRC}
              alt={APP_NAME}
              width={44}
              height={44}
              className="h-11 w-11 rounded-xl bg-white object-contain p-1 shadow-md ring-1 ring-white/20"
            />
            <div>
              <div className="text-lg font-bold tracking-tight text-white">{APP_NAME}</div>
              <div className="text-xs font-medium text-blue-200/90">{t('landing.badge')}</div>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-medium text-blue-100 backdrop-blur-sm">
            <Smartphone className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
            <span>{t('landing.platformPill')}</span>
          </span>
        </div>

        {/* Center Narrative + Glass Preview */}
        <div className="relative z-10 my-10 max-w-2xl space-y-8">
          <div className="space-y-4">
            <h1 className="text-4xl leading-tight font-extrabold tracking-tight text-white xl:text-5xl">
              {t('landing.heroTitle')}
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-slate-300">
              {t('landing.heroSubtitle')}
            </p>
          </div>

          {/* Connected Operations Pipeline Preview */}
          <div className="rounded-2xl border border-white/15 bg-white/[0.06] p-5 shadow-2xl backdrop-blur-md">
            <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
              <span className="text-xs font-semibold tracking-wider text-blue-200 uppercase">
                {t('landing.previewHeading')}
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('landing.previewStatus')}</span>
              </span>
            </div>

            <div className="grid grid-cols-3 gap-3">
              {stats.map((stat) => (
                <div
                  key={stat.labelKey}
                  className="rounded-xl border border-white/10 bg-slate-900/50 p-3"
                >
                  <div className="text-2xl font-bold tracking-tight text-white">
                    {t(stat.valueKey)}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-300">{t(stat.labelKey)}</div>
                </div>
              ))}
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-blue-100/90">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1">
                <MapPin className="h-3 w-3 text-cyan-300" aria-hidden="true" />
                <span>{t('landing.chips.locations')}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1">
                <BellRing className="h-3 w-3 text-amber-300" aria-hidden="true" />
                <span>{t('landing.chips.alerts')}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1">
                <CheckCircle2 className="h-3 w-3 text-emerald-300" aria-hidden="true" />
                <span>{t('landing.chips.tokens')}</span>
              </span>
            </div>
          </div>

          {/* Feature Grid */}
          <div className="grid grid-cols-2 gap-4">
            {features.map((feat) => {
              const Icon = feat.icon;
              return (
                <div
                  key={feat.titleKey}
                  className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-3.5 transition-colors hover:bg-white/[0.08]"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-500/20 text-cyan-300 ring-1 ring-blue-400/25">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-white">{t(feat.titleKey)}</div>
                    <div className="mt-0.5 text-xs leading-snug text-slate-300">
                      {t(feat.descKey)}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Bottom Footer Line */}
        <div className="relative z-10 flex items-center justify-between text-xs text-slate-400">
          <span>{t('landing.footerLeft')}</span>
          <span>{t('landing.footerRight')}</span>
        </div>
      </aside>

      {/* Right Authentication Column */}
      <main className="relative flex min-h-screen flex-col items-center justify-center px-4 py-8 sm:px-8 lg:col-span-5 lg:px-12">
        {/* Top utility toggle */}
        <div className="absolute top-4 right-4">
          <button
            type="button"
            onClick={toggleLanguage}
            aria-label={t('landing.switchLang')}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 text-xs font-medium text-[var(--color-text-muted)] shadow-xs transition-colors hover:border-[var(--color-border-strong)] hover:text-[var(--color-text)]"
          >
            <Globe className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{i18n.language.startsWith('hi') ? 'EN' : 'हिंदी'}</span>
          </button>
        </div>

        {/* Compact mobile hero banner */}
        <div className="mb-6 w-full max-w-md overflow-hidden rounded-2xl bg-gradient-to-br from-slate-950 via-blue-950 to-slate-900 p-5 text-white shadow-md lg:hidden">
          <div className="flex items-center gap-3">
            <img
              src={APP_LOGO_SRC}
              alt={APP_NAME}
              width={44}
              height={44}
              className="h-11 w-11 rounded-xl bg-white object-contain p-1 shadow-sm"
            />
            <div className="min-w-0">
              <div className="text-lg font-bold tracking-tight">{APP_NAME}</div>
              <div className="truncate text-xs text-blue-200">{t('landing.badge')}</div>
            </div>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-slate-300">{t('landing.mobileTagline')}</p>
        </div>

        {/* Auth Form Card */}
        <div className="w-full max-w-md rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-7 shadow-lg shadow-slate-950/5 sm:p-8">
          <div className="mb-6 space-y-1.5">
            <div className="hidden items-center gap-2.5 lg:flex">
              <img
                src={APP_LOGO_SRC}
                alt={APP_NAME}
                width={32}
                height={32}
                className="h-8 w-8 rounded-lg bg-white object-contain p-0.5 ring-1 ring-[var(--color-border)]"
              />
              <span className="text-xs font-semibold tracking-wider text-[var(--color-primary)] uppercase">
                {t('pages.authTitle')}
              </span>
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-[var(--color-text)]">
              {t('landing.welcomeTitle')}
            </h2>
            <p className="text-sm text-[var(--color-text-muted)]">{t('pages.authSubtitle')}</p>
          </div>
          <Outlet />
        </div>

        <p className="mt-6 text-center text-xs text-[var(--color-text-subtle)] lg:hidden">
          {t('landing.footerRight')}
        </p>
      </main>
    </div>
  );
}
