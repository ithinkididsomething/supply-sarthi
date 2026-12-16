import { Component, type ErrorInfo, type ReactNode } from 'react';
import { withTranslation, type WithTranslation } from 'react-i18next';

interface ErrorBoundaryOwnProps {
  children: ReactNode;
}

type ErrorBoundaryProps = ErrorBoundaryOwnProps & WithTranslation;

interface ErrorBoundaryState {
  hasError: boolean;
}

class ErrorBoundaryBase extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    const msg = error?.message ?? '';
    const isChunkError =
      msg.includes('Failed to fetch dynamically imported module') ||
      msg.includes('Importing a module script failed') ||
      error?.name === 'ChunkLoadError';
    if (isChunkError && !sessionStorage.getItem('ss_chunk_reloaded')) {
      sessionStorage.setItem('ss_chunk_reloaded', '1');
      window.location.reload();
      return;
    }
    console.error('Uncaught UI error:', error, info);
  }

  handleReload = () => {
    this.setState({ hasError: false });
    window.location.reload();
  };

  render() {
    const { t, children } = this.props;
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="flex min-h-screen flex-col items-center justify-center bg-[var(--color-bg)] p-6 text-center"
        >
          <div className="max-w-md rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-sm">
            <h1 className="text-lg font-semibold text-[var(--color-text)]">
              {t('errors.boundaryTitle')}
            </h1>
            <p className="mt-2 text-sm text-[var(--color-text-muted)]">
              {t('errors.boundaryDescription')}
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="mt-4 rounded-md bg-[var(--color-primary)] px-4 py-2 text-sm font-medium text-[var(--color-primary-foreground)] hover:bg-[var(--color-primary-hover)]"
            >
              {t('actions.reload')}
            </button>
          </div>
        </div>
      );
    }

    return children;
  }
}

export const ErrorBoundary = withTranslation()(ErrorBoundaryBase);
