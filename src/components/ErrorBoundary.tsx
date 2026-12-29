import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    let msg = error.message || 'Terjadi kesalahan yang tidak terduga.';
    try {
      const parsed = JSON.parse(msg);
      if (parsed?.error) {
        msg = `Kesalahan ${parsed.operationType?.toUpperCase() || 'Basis Data'} pada ${parsed.path || 'data'}: ${parsed.error}`;
      }
    } catch {
      // pesan error biasa
    }
    return { hasError: true, message: msg };
  }

  componentDidCatch(error: Error) {
    console.error('Application boundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F6F9FC] p-6">
          <div className="w-full max-w-md bg-white border border-[#E2EAF3] rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-3 text-[#D6455D]">
              <AlertCircle className="w-6 h-6 shrink-0" />
              <h1 className="text-lg font-display font-semibold text-[#142033]">Terjadi kesalahan</h1>
            </div>
            <p className="text-sm text-[#5A6B82] break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#2F80ED] text-white text-sm font-medium hover:bg-[#256BD1] transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              Muat ulang aplikasi
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
