import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Application ErrorBoundary:', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0A0A0E] text-[#F8F9FA] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-3xl border border-white/10 bg-[#13141A] p-8 text-center shadow-2xl">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#E5B84B]/15 text-[#E5B84B]">
              <AlertTriangle className="w-7 h-7" />
            </div>
            <h1 className="mt-4 text-xl font-bold text-white">
              Something went wrong
            </h1>
            <p className="mt-2 text-sm text-white/65">
              Please reload WORLD MOVIE to restore your connection.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#E5B84B] px-5 py-2.5 text-sm font-bold text-[#0A0A0E] hover:bg-[#d4a537] transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Reload App</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
