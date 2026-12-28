import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

declare global {
  interface Window {
    __bokatransBooted?: boolean;
    __bokatransBootFailed?: () => void;
  }
}

window.__bokatransBooted = true;
try {
  sessionStorage.removeItem('bokatrans-boot-retry');
} catch {
  /* sessionStorage bisa tidak tersedia; tidak masalah. */
}

interface AppErrorBoundaryProps {
  children: React.ReactNode;
}

interface AppErrorBoundaryState {
  error: Error | null;
}

class AppErrorBoundary extends React.Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  constructor(props: AppErrorBoundaryProps) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Aplikasi gagal merender:', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
        <section className="w-full max-w-xl rounded-xl border border-red-900/70 bg-slate-900 p-6 shadow-xl">
          <h1 className="font-display text-lg font-bold">Aplikasi mengalami gangguan</h1>
          <p className="mt-2 text-sm text-slate-300">
            Halaman gagal ditampilkan. Muat ulang aplikasi; jika masalah berulang, kirim pesan
            error berikut ke administrator.
          </p>
          <pre className="mt-4 max-h-40 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-slate-950 p-3 text-xs text-red-300">
            {this.state.error.message || 'Kesalahan render tidak diketahui.'}
          </pre>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500"
          >
            Muat Ulang Aplikasi
          </button>
        </section>
      </main>
    );
  }
}

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>
);
