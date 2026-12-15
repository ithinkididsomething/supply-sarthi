import { type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

export interface FormFieldProps {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  required?: boolean;
  children: ReactNode;
}

export function FormField({ id, label, error, hint, required, children }: FormFieldProps) {
  const { t } = useTranslation();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-[var(--color-text)]">
        <span>{label}</span>
        {required ? (
          <span className="ml-1 text-[var(--color-critical)]" aria-hidden="true">
            {t('form.requiredMark')}
          </span>
        ) : null}
      </label>
      {children}
      {error ? (
        <p role="alert" className="text-xs text-[var(--color-critical)]">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-[var(--color-text-subtle)]">{hint}</p>
      ) : null}
    </div>
  );
}
