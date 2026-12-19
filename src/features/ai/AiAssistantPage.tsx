import { AlertTriangle, Bot, RefreshCw, Send, Trash2, TrendingDown } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useAuth } from '@/app/AuthProvider';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/Skeleton';
import { useAiAssistant } from '@/features/ai/useAiAssistant';

const MAX_PROMPT_LENGTH = 800;

export function AiAssistantPage() {
  const { t } = useTranslation();
  const { activeOrg } = useAuth();
  const orgId = activeOrg?.id ?? '';
  const [promptInput, setPromptInput] = useState('');
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  const {
    messages,
    askQuestion,
    clearChat,
    isAsking,
    askError,
    reorderData,
    isGeneratingReorder,
    reorderError,
    generateReorderInsights,
  } = useAiAssistant(orgId);

  useEffect(() => {
    const el = chatScrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages.length, isAsking]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = promptInput.trim();
    if (!trimmed || isAsking || !orgId) return;
    askQuestion(trimmed);
    setPromptInput('');
  };

  const quickPrompts = [
    { key: 'lowStock', text: t('ai.quickPrompts.lowStock') },
    { key: 'expiring', text: t('ai.quickPrompts.expiring') },
    { key: 'locations', text: t('ai.quickPrompts.locations') },
    { key: 'shipments', text: t('ai.quickPrompts.shipments') },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="space-y-1">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--color-primary-subtle)] text-[var(--color-primary)]">
            <Bot className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-[var(--color-text)]">{t('ai.title')}</h1>
            <p className="text-sm text-[var(--color-text-muted)]">{t('ai.subtitle')}</p>
          </div>
        </div>
      </header>

      <div
        role="note"
        className="flex items-start gap-2.5 rounded-lg border border-[var(--color-warning-border)] bg-[var(--color-warning-bg)] px-4 py-3 text-sm text-[var(--color-text)]"
      >
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-warning)]" aria-hidden="true" />
        <span>{t('ai.advisoryBanner')}</span>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="flex flex-col lg:col-span-7">
          <CardHeader className="border-b border-[var(--color-border)] pb-3">
            <div>
              <CardTitle>{t('ai.qaTitle')}</CardTitle>
              <CardDescription>{t('ai.qaDescription')}</CardDescription>
            </div>
            {messages.length > 0 ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={clearChat}
                aria-label={t('ai.clearChat')}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('ai.clearChat')}</span>
              </Button>
            ) : null}
          </CardHeader>

          <CardContent className="flex flex-1 flex-col gap-4 pt-4">
            <div className="flex flex-wrap gap-2">
              {quickPrompts.map((qp) => (
                <button
                  key={qp.key}
                  type="button"
                  disabled={isAsking || !orgId}
                  onClick={() => askQuestion(qp.text)}
                  className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-muted)] px-3 py-1.5 text-left text-xs font-medium text-[var(--color-text)] transition-colors duration-150 hover:border-[var(--color-primary)] hover:bg-[var(--color-primary-subtle)] disabled:opacity-50 cursor-pointer"
                >
                  {qp.text}
                </button>
              ))}
            </div>

            <div
              ref={chatScrollRef}
              className="min-h-[260px] max-h-[420px] flex-1 space-y-3 overflow-y-auto rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-3"
            >
              {messages.length === 0 && !isAsking ? (
                <p className="py-12 text-center text-sm text-[var(--color-text-muted)]">
                  {t('ai.emptyChat')}
                </p>
              ) : null}

              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={
                    msg.role === 'user'
                      ? 'ml-8 rounded-lg bg-[var(--color-primary)] px-3.5 py-2.5 text-sm text-[var(--color-primary-foreground)]'
                      : 'mr-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-2.5 text-sm text-[var(--color-text)]'
                  }
                >
                  <div className="mb-1 text-xs font-semibold opacity-80">
                    {msg.role === 'user' ? t('ai.youLabel') : t('ai.assistantLabel')}
                  </div>
                  <p className="whitespace-pre-wrap leading-relaxed">{msg.text}</p>

                  {msg.toolsUsed && msg.toolsUsed.length > 0 ? (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-[var(--color-border)] pt-2">
                      <span className="text-xs text-[var(--color-text-muted)]">{t('ai.toolsUsed')}</span>
                      {msg.toolsUsed.map((tool) => (
                        <span
                          key={tool}
                          className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface-muted)] px-1.5 py-0.5 font-mono text-xs text-[var(--color-text-muted)]"
                        >
                          {tool}
                        </span>
                      ))}
                    </div>
                  ) : null}

                  {msg.suggestedActions && msg.suggestedActions.length > 0 ? (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {msg.suggestedActions.map((action) => (
                        <Link
                          key={`${action.route}-${action.label_key}`}
                          to={action.route}
                          className="inline-flex items-center rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-muted)] px-2.5 py-1 text-xs font-medium text-[var(--color-primary)] hover:bg-[var(--color-primary-subtle)]"
                        >
                          {t(action.label_key)}
                        </Link>
                      ))}
                    </div>
                  ) : null}
                </div>
              ))}

              {isAsking ? (
                <div className="mr-4 space-y-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3">
                  <div className="text-xs font-medium text-[var(--color-text-muted)]">
                    {t('ai.sending')}
                  </div>
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-4 w-1/2" />
                </div>
              ) : null}
            </div>

            {askError ? (
              <div
                role="alert"
                className="rounded-lg border border-[var(--color-critical-border)] bg-[var(--color-critical-bg)] px-3 py-2 text-xs text-[var(--color-critical)]"
              >
                {askError}
              </div>
            ) : null}

            <form onSubmit={handleSubmit} className="space-y-2">
              <label htmlFor="ai-prompt-input" className="sr-only">
                {t('ai.promptLabel')}
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  id="ai-prompt-input"
                  type="text"
                  maxLength={MAX_PROMPT_LENGTH}
                  value={promptInput}
                  onChange={(e) => setPromptInput(e.target.value)}
                  placeholder={t('ai.promptPlaceholder')}
                  disabled={isAsking || !orgId}
                  className="h-10 flex-1 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 text-sm text-[var(--color-text)] placeholder:text-[var(--color-text-subtle)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus-ring)] disabled:opacity-50"
                />
                <Button
                  type="submit"
                  isLoading={isAsking}
                  disabled={!promptInput.trim() || !orgId}
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                  <span>{isAsking ? t('ai.sending') : t('ai.send')}</span>
                </Button>
              </div>
              <div className="text-right text-xs text-[var(--color-text-muted)]">
                {t('ai.maxCharsHint', { max: MAX_PROMPT_LENGTH })}
              </div>
            </form>
          </CardContent>
        </Card>

        <Card className="flex flex-col lg:col-span-5">
          <CardHeader className="border-b border-[var(--color-border)] pb-3">
            <div className="flex items-start gap-2">
              <TrendingDown className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-primary)]" aria-hidden="true" />
              <div>
                <CardTitle>{t('ai.reorderTitle')}</CardTitle>
                <CardDescription>{t('ai.reorderDescription')}</CardDescription>
              </div>
            </div>
          </CardHeader>

          <CardContent className="flex flex-1 flex-col gap-4 pt-4">
            <div>
              <Button
                type="button"
                variant="primary"
                isLoading={isGeneratingReorder}
                disabled={!orgId}
                onClick={() => void generateReorderInsights()}
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>{reorderData ? t('ai.refreshReorder') : t('ai.generateReorder')}</span>
              </Button>
            </div>

            {isGeneratingReorder ? (
              <div className="space-y-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-4">
                <p className="text-xs text-[var(--color-text-muted)]">{t('ai.loading')}</p>
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-5/6" />
                <Skeleton className="h-4 w-2/3" />
              </div>
            ) : null}

            {reorderError ? (
              <div
                role="alert"
                className="rounded-lg border border-[var(--color-critical-border)] bg-[var(--color-critical-bg)] px-3 py-2 text-xs text-[var(--color-critical)]"
              >
                {reorderError}
              </div>
            ) : null}

            {reorderData && !isGeneratingReorder ? (
              <div className="space-y-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-4">
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-[var(--color-text)]">
                  {reorderData.answer}
                </p>

                {reorderData.suggested_actions.length > 0 ? (
                  <div className="flex flex-wrap gap-2 border-t border-[var(--color-border)] pt-3">
                    {reorderData.suggested_actions.map((action) => (
                      <Link
                        key={`${action.route}-${action.label_key}`}
                        to={action.route}
                        className="inline-flex items-center rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-1.5 text-xs font-medium text-[var(--color-primary)] hover:bg-[var(--color-primary-subtle)]"
                      >
                        {t(action.label_key)}
                      </Link>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
