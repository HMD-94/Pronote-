import React from 'react';
import { AlertTriangle, RefreshCw, RotateCcw } from 'lucide-react';
import { clearRefreshToken } from '../lib/offlineCache';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  onResetView?: () => void;
  onResetSession?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Erreur inattendue lors de l’affichage.',
    };
  }

  handleRetry = () => {
    this.setState({ hasError: false, errorMessage: '' });
    this.props.onResetView?.();
  };

  handleFullReconnect = async () => {
    await clearRefreshToken().catch(() => undefined);
    this.setState({ hasError: false, errorMessage: '' });
    if (this.props.onResetSession) {
      this.props.onResetSession();
    } else {
      window.location.reload();
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="theme-canvas min-h-[60vh] flex items-center justify-center p-6">
          <div className="theme-surface theme-border max-w-md w-full rounded-2xl border p-6 text-center space-y-4">
            <AlertTriangle className="h-10 w-10 text-amber-500 mx-auto" />
            <div>
              <h2 className="font-display text-lg font-bold">Une erreur d’affichage est survenue</h2>
              <p className="theme-muted text-xs mt-1.5 break-words">{this.state.errorMessage}</p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <button
                type="button"
                onClick={this.handleRetry}
                className="theme-accent-bg flex-1 rounded-xl px-4 py-2.5 text-sm font-semibold min-h-[44px] inline-flex items-center justify-center gap-2"
              >
                <RefreshCw className="h-4 w-4" />
                <span>Réessayer</span>
              </button>
              <button
                type="button"
                onClick={this.handleFullReconnect}
                className="theme-surface-alt theme-border flex-1 rounded-xl border px-4 py-2.5 text-sm font-semibold min-h-[44px] inline-flex items-center justify-center gap-2"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Se reconnecter</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
