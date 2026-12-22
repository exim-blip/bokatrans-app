import React, { useState } from 'react';
import { Anchor, ArrowRight, Lock, ShieldCheck, User as UserIcon } from 'lucide-react';
import type { UserAccount } from '../types.ts';

interface LoginScreenProps {
  needsBootstrap: boolean;
  serverReachable?: boolean;
  onRetryConnection?: () => void;
  externalNotice?: string | null;
  appTitle: string;
  appLogoUrl?: string;
  onAuthenticated: (token: string, user: UserAccount) => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  needsBootstrap,
  serverReachable = true,
  onRetryConnection,
  externalNotice,
  appTitle,
  appLogoUrl,
  onAuthenticated,
}) => {
  const [name, setName] = useState('Super Administrator');
  const [username, setUsername] = useState(needsBootstrap ? 'superadmin' : '');
  const [password, setPassword] = useState('');
  const [seedTeamAccounts, setSeedTeamAccounts] = useState(true);
  const [teamDefaultPassword, setTeamDefaultPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function postJsonWithRetry(url: string, body: Record<string, unknown>) {
    let lastError: Error | null = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        const text = await res.text();
        let data: Record<string, unknown> = {};
        try {
          data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
        } catch {
          if (attempt === 0 && res.status >= 502) {
            await new Promise((r) => setTimeout(r, 900));
            continue;
          }
          throw new Error(
            `Server mengembalikan respons non-JSON (HTTP ${res.status}). Silakan muat ulang halaman.`
          );
        }
        return { res, data };
      } catch (err) {
        lastError = err as Error;
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 900));
        }
      }
    }
    throw lastError || new Error('Tidak dapat terhubung ke server.');
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (needsBootstrap) {
        if (seedTeamAccounts && teamDefaultPassword.trim().length < 6) {
          setError('Password awal untuk Admin & 4 User minimal 6 karakter.');
          setLoading(false);
          return;
        }
        const { res, data } = await postJsonWithRetry('/api/auth/bootstrap', {
          name,
          username,
          password,
          seedTeamAccounts,
          teamDefaultPassword,
        });
        if (!res.ok) {
          setError(String(data.error || 'Gagal mengaktifkan Super Admin.'));
          return;
        }
        onAuthenticated(String(data.token), data.user as UserAccount);
      } else {
        const { res, data } = await postJsonWithRetry('/api/auth/login', {
          username,
          password,
        });
        if (!res.ok) {
          setError(String(data.error || 'Username atau password salah.'));
          return;
        }
        onAuthenticated(String(data.token), data.user as UserAccount);
      }
    } catch (err) {
      const msg = (err as Error)?.message || '';
      setError(
        (err as Error)?.name === 'AbortError'
          ? 'Server terlalu lama merespons. Periksa koneksi database atau coba lagi beberapa saat.'
          : msg.includes('HTTP')
            ? msg
            : 'Tidak dapat terhubung ke server backend. Pastikan server berjalan lalu coba lagi.'
      );
      if (onRetryConnection) onRetryConnection();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col lg:flex-row">
      {/* Left Maritime Brand Panel */}
      <div className="lg:w-5/12 bg-slate-900 text-slate-100 p-8 lg:p-14 flex flex-col justify-center border-b lg:border-b-0 lg:border-r border-slate-800">
        <div>
          <div className="flex items-center gap-3 mb-10">
            {appLogoUrl ? (
              <img
                src={appLogoUrl}
                alt={appTitle}
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-lg object-contain shrink-0"
              />
            ) : (
              <div className="w-10 h-10 rounded-lg bg-blue-600 flex items-center justify-center text-white">
                <Anchor className="w-5 h-5" />
              </div>
            )}
            <span className="font-display font-bold text-xl tracking-tight text-white">
              {appTitle}
            </span>
          </div>

          <h1 className="font-display text-3xl lg:text-4xl font-bold tracking-tight text-white leading-tight max-w-md [text-wrap:balance]">
            Pusat Kontrol Operasional Kepabeanan, Logistik &amp; Penagihan Jasa Import
          </h1>
        </div>
      </div>

      {/* Right Login / First-Run Setup Form */}
      <div className="flex-1 bg-slate-50 flex items-center justify-center p-6 lg:p-12">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-8">
          <div className="flex items-center gap-2.5 mb-2">
            <ShieldCheck className="w-5 h-5 text-blue-700" />
            <h2 className="font-display text-xl font-bold text-slate-900">
              {needsBootstrap ? 'Aktivasi Awal Super Admin' : 'Masuk ke Sistem'}
            </h2>
          </div>
          <p className="text-sm text-slate-500 mb-6">
            {needsBootstrap
              ? 'Belum ada akun terdaftar. Tetapkan kredensial Super Admin utama untuk memulai.'
              : 'Masukkan User Login dan Password yang diberikan oleh Super Admin.'}
          </p>

          {!serverReachable && (
            <div
              role="alert"
              className="mb-5 px-4 py-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-center justify-between gap-3"
            >
              <span>Server sedang menyiapkan layanan.</span>
              {onRetryConnection && (
                <button
                  type="button"
                  onClick={onRetryConnection}
                  className="font-semibold underline hover:text-amber-950 cursor-pointer shrink-0"
                >
                  Coba Hubungkan Ulang
                </button>
              )}
            </div>
          )}

          {!error && externalNotice && (
            <div
              role="alert"
              className="mb-5 px-4 py-3 rounded-lg bg-amber-50 border border-amber-200 text-xs font-medium text-amber-800"
            >
              {externalNotice}
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mb-5 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-700"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {needsBootstrap && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Nama Super Admin
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                User Login (Username)
              </label>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="text"
                  required
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Contoh: superadmin / admin / user1"
                  className="w-full border border-slate-300 rounded-lg pl-10 pr-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="password"
                  required
                  minLength={needsBootstrap ? 6 : 1}
                  autoComplete={needsBootstrap ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={needsBootstrap ? 'Minimal 6 karakter' : 'Masukkan password Anda'}
                  className="w-full border border-slate-300 rounded-lg pl-10 pr-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            {needsBootstrap && (
              <div className="pt-2 border-t border-slate-100 space-y-3">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={seedTeamAccounts}
                    onChange={(e) => setSeedTeamAccounts(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                  />
                  <span className="text-xs text-slate-600 leading-relaxed">
                    Buat otomatis akun tim awal (1 Admin: <span className="font-mono">admin</span>{' '}
                    &amp; 4 User: <span className="font-mono">user1–user4</span>) yang dapat dikelola
                    nanti di menu Manajemen User.
                  </span>
                </label>

                {seedTeamAccounts && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Password Awal untuk Akun Admin &amp; 4 User
                    </label>
                    <input
                      type="password"
                      required={seedTeamAccounts}
                      minLength={6}
                      value={teamDefaultPassword}
                      onChange={(e) => setTeamDefaultPassword(e.target.value)}
                      placeholder="Minimal 6 karakter"
                      className="w-full border border-slate-300 rounded-lg px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full mt-2 bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white font-semibold py-2.5 px-4 rounded-lg text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <span>
                {loading
                  ? 'Memproses...'
                  : needsBootstrap
                    ? 'Aktifkan Sistem & Masuk'
                    : 'Masuk ke Workspace'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
