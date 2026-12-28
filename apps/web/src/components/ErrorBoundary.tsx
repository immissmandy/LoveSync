import { Component, type ErrorInfo, type ReactNode } from 'react';
import { SleepingCatEmpty } from '../art/Illustrations.js';

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(_err: Error, _info: ErrorInfo) {
    // Do not leak technical stack traces into the UI
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="grid min-h-[100dvh] place-items-center p-6 text-center">
          <div className="ls-card max-w-sm p-8">
            <div className="mx-auto mb-3 flex justify-center">
              <SleepingCatEmpty size={120} />
            </div>
            <h1 className="mb-2 text-xl font-extrabold">Kurze Pause</h1>
            <p className="mb-5 text-sm text-[var(--text-muted)]">
              Etwas ist unerwartet stehen geblieben. Ein kurzes Neuladen hilft meistens sofort.
            </p>
            <button
              type="button"
              className="ls-btn-primary"
              onClick={() => window.location.reload()}
            >
              Neu laden
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
