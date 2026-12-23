import React, { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Anchor,
  ChevronDown,
  ChevronRight,
  Database,
  ExternalLink,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  MapPin,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Plus,
  Receipt,
  RefreshCw,
  Settings,
  Ship,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Truck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { LoginScreen } from './components/LoginScreen.tsx';
import { ExcelDataActions } from './components/ExcelDataActions.tsx';

// Lazy-loaded module views: each chunk is only fetched when its page is opened.
const AccountingDashboardView = lazy(() =>
  import('./components/AccountingDashboardView.tsx').then((m) => ({ default: m.AccountingDashboardView }))
);
const AlamatGudangView = lazy(() =>
  import('./components/AlamatView.tsx').then((m) => ({ default: m.AlamatGudangView }))
);
const AlamatPenagihanView = lazy(() =>
  import('./components/AlamatView.tsx').then((m) => ({ default: m.AlamatPenagihanView }))
);
const CmsSettingsView = lazy(() =>
  import('./components/CmsSettingsView.tsx').then((m) => ({ default: m.CmsSettingsView }))
);
const DashboardOperational = lazy(() =>
  import('./components/DashboardOperational.tsx').then((m) => ({ default: m.DashboardOperational }))
);
const DataShipmentView = lazy(() =>
  import('./components/DataShipmentView.tsx').then((m) => ({ default: m.DataShipmentView }))
);
const FinanceInvoiceView = lazy(() =>
  import('./components/FinanceInvoiceView.tsx').then((m) => ({ default: m.FinanceInvoiceView }))
);
const KepabeananView = lazy(() =>
  import('./components/KepabeananView.tsx').then((m) => ({ default: m.KepabeananView }))
);
const PembukuanView = lazy(() =>
  import('./components/PembukuanView.tsx').then((m) => ({ default: m.PembukuanView }))
);
const AccountingMasterView = lazy(() =>
  import('./components/accounting/AccountingMasterView.tsx').then((m) => ({
    default: m.AccountingMasterView,
  }))
);
const AccountingTransactionView = lazy(() =>
  import('./components/accounting/AccountingTransactionView.tsx').then((m) => ({
    default: m.AccountingTransactionView,
  }))
);
const AccountingJournalView = lazy(() =>
  import('./components/accounting/AccountingJournalView.tsx').then((m) => ({
    default: m.AccountingJournalView,
  }))
);
const AccountingReportView = lazy(() =>
  import('./components/accounting/AccountingReportView.tsx').then((m) => ({
    default: m.AccountingReportView,
  }))
);
const AccountingSettingsView = lazy(() =>
  import('./components/accounting/AccountingSettingsView.tsx').then((m) => ({
    default: m.AccountingSettingsView,
  }))
);
const PlanShipmentView = lazy(() =>
  import('./components/PlanShipmentView.tsx').then((m) => ({ default: m.PlanShipmentView }))
);
const SuratJalanView = lazy(() =>
  import('./components/SuratJalanView.tsx').then((m) => ({ default: m.SuratJalanView }))
);
const UserManagementView = lazy(() =>
  import('./components/UserManagementView.tsx').then((m) => ({ default: m.UserManagementView }))
);
import type {
  AccountingAccount,
  AccountingConfig,
  AccountingEntry,
  AlamatGudang,
  AlamatPenagihan,
  CmsDatabaseSnapshot,
  CmsSettings,
  HeaderQuickLink,
  HeaderQuickLinkCategory,
  InvoiceNoteOptions,
  InvoiceServiceOptions,
  InvoiceRecord,
  InvoiceTaxOptions,
  KepabeananPib,
  ModulePermission,
  PlanShipment,
  Shipment,
  ShipmentFieldOptions,
  ShipmentStatus,
  ShipmentTrackingLink,
  SuratJalan,
  UserAccount,
} from './types.ts';
import { formatDateId, getDaysUntilEta } from './utils/formatters.ts';
import {
  ACCOUNTING_GROUP_LABEL,
  ACCOUNTING_SHEET_DEFS,
  type AccountingSheetGroup,
} from './utils/accounting.ts';
import { getModuleCrud, mergeModuleCrud, OPERATIONAL_MODULE_DEFS } from './utils/permissions.ts';
import { createInitialSnapshot } from './utils/seedData.ts';
import { EXCEL_TEMPLATES } from './utils/excelTemplates.ts';

type MenuGroupKey =
  | 'job_control'
  | 'finance'
  | 'accounting'
  | 'pembukuan'
  | 'surat_jalan'
  | 'alamat'
  | 'admin';

const ACCOUNTING_SHEET_GROUPS: AccountingSheetGroup[] = [
  'MASTER',
  'TRANSAKSI',
  'LAPORAN',
  'PENGATURAN',
];
const AUTH_TOKEN_STORAGE_KEY = 'bokatrans.auth-token';

// Requests abort after this delay so a stalled database surfaces a clear timeout message.
const API_REQUEST_TIMEOUT_MS = 60_000;
const API_RETRY_TIMEOUT_MS = 60_000;

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

/** Runs a fetch with an abort timeout, retrying while the server reports 503 (database warming up). */
async function fetchWithRetry(
  input: RequestInfo | URL,
  init: RequestInit = {},
  timeoutMs = 15_000,
  totalTimeoutMs = API_RETRY_TIMEOUT_MS
): Promise<Response> {
  const startedAt = Date.now();
  for (;;) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    let response: Response;
    try {
      response = await fetch(input, { ...init, signal: controller.signal });
    } finally {
      window.clearTimeout(timer);
    }

    if (response.status !== 503) return response;

    const retryAfterSeconds = Number(response.headers.get('Retry-After'));
    const waitMs =
      Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0
        ? Math.min(retryAfterSeconds * 1000, 5_000)
        : 2_000;
    const remaining = totalTimeoutMs - (Date.now() - startedAt);
    if (remaining <= 0) {
      const payload = (await response.json().catch(() => null)) as { error?: unknown } | null;
      const detail = payload && typeof payload.error === 'string' ? payload.error : 'Database belum siap.';
      throw new Error(`${detail} Waktu tunggu habis; periksa koneksi MySQL di cPanel.`);
    }
    await response.body?.cancel();
    await new Promise((resolve) => setTimeout(resolve, Math.min(waitMs, remaining)));
  }
}

function getInitialPage(user: UserAccount): ModulePermission {
  if (user.role !== 'super_admin' && !getModuleCrud(user, 'dashboard').read) {
    const firstReadable = OPERATIONAL_MODULE_DEFS.find((module) => getModuleCrud(user, module.key).read);
    return firstReadable ? firstReadable.key : 'data_shipment';
  }
  return 'dashboard';
}

function canImportModule(user: UserAccount, ...modules: ModulePermission[]): boolean {
  return modules.some((module) => {
    const permission = getModuleCrud(user, module);
    return permission.create && permission.update;
  });
}

function canReadPage(user: UserAccount, page: ModulePermission): boolean {
  if (page === 'list_surat_jalan') {
    return (
      getModuleCrud(user, 'list_surat_jalan').read ||
      getModuleCrud(user, 'generator_surat_jalan').read
    );
  }
  if (page === 'rekap_penjualan') {
    return (
      getModuleCrud(user, 'rekap_penjualan').read ||
      getModuleCrud(user, 'penjualan').read
    );
  }
  if (page === 'rekap_pembelian') {
    return (
      getModuleCrud(user, 'rekap_pembelian').read ||
      getModuleCrud(user, 'pembelian').read
    );
  }
  return getModuleCrud(user, page).read;
}

const HEADER_QUICK_LINK_CATEGORIES: { value: HeaderQuickLinkCategory; label: string }[] = [
  { value: 'storage', label: 'Storage' },
  { value: 'depo-jakarta', label: 'Depo — Jakarta' },
  { value: 'depo-semarang', label: 'Depo — Semarang' },
  { value: 'depo-surabaya', label: 'Depo — Surabaya' },
];

interface HeaderQuickLinksModalProps {
  links: HeaderQuickLink[];
  onSave: (nextLinks: HeaderQuickLink[]) => Promise<void>;
  onClose: () => void;
}

function HeaderQuickLinksModal({ links, onSave, onClose }: HeaderQuickLinksModalProps) {
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [category, setCategory] = useState<HeaderQuickLinkCategory>('storage');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function resetForm() {
    setEditingId(null);
    setName('');
    setUrl('');
    setCategory('storage');
    setError(null);
  }

  async function persist(nextLinks: HeaderQuickLink[]): Promise<boolean> {
    setSaving(true);
    setError(null);
    try {
      await onSave(nextLinks);
      return true;
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal menyimpan tautan Storage dan Depo.'
      );
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextName = name.trim();
    const nextUrl = url.trim();
    if (!nextName || !nextUrl) {
      setError('Nama dan URL wajib diisi.');
      return;
    }
    const nextLink: HeaderQuickLink = {
      id: editingId || `header-link-${crypto.randomUUID()}`,
      name: nextName,
      url: nextUrl,
      category,
    };
    const ok = await persist(
      editingId ? links.map((l) => (l.id === editingId ? nextLink : l)) : [...links, nextLink]
    );
    if (ok) resetForm();
  }

  async function handleDelete(link: HeaderQuickLink) {
    if (!window.confirm(`Hapus tautan ${link.name}?`)) return;
    const ok = await persist(links.filter((l) => l.id !== link.id));
    if (ok && editingId === link.id) resetForm();
  }

  return (
    <div className="no-print fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="header-quick-links-title"
        className="flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 id="header-quick-links-title" className="font-display text-base font-bold text-slate-900">
              Kelola Tautan Storage &amp; Depo
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Tambahkan tautan baru atau ubah tautan yang sudah ada. URL harus menggunakan HTTPS.
            </p>
          </div>
          <button
            type="button"
            aria-label="Tutup pengelolaan tautan"
            onClick={onClose}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 border-b border-slate-100 p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-slate-700">
              Kategori
              <select
                value={category}
                onChange={(e) => {
                  const found = HEADER_QUICK_LINK_CATEGORIES.find(
                    (c) => c.value === e.target.value
                  );
                  if (found) setCategory(found.value);
                }}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 font-normal focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {HEADER_QUICK_LINK_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Nama tautan
              <input
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setError(null);
                }}
                maxLength={80}
                required
                placeholder="Contoh: NPCT1"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 font-normal focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </label>
          </div>
          <label className="block text-xs font-semibold text-slate-700">
            URL (HTTPS)
            <input
              type="url"
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                setError(null);
              }}
              maxLength={2048}
              required
              placeholder="https://..."
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 font-normal focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </label>
          {error && (
            <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
            )}
            <button
              type="submit"
              disabled={saving || (!editingId && links.length >= 100)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {editingId ? <Pencil className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              {saving ? 'Menyimpan...' : editingId ? 'Simpan perubahan' : 'Tambah tautan'}
            </button>
          </div>
        </form>

        <div className="overflow-y-auto p-4">
          <div className="mb-2 text-[11px] font-semibold text-slate-500">
            DAFTAR TAUTAN ({links.length})
          </div>
          <div className="space-y-3">
            {HEADER_QUICK_LINK_CATEGORIES.map((c) => {
              const groupLinks = links.filter((l) => l.category === c.value);
              return (
                <section key={c.value}>
                  <h3 className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    {c.label}
                  </h3>
                  {groupLinks.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-slate-200 px-3 py-2 text-[11px] text-slate-400">
                      Belum ada tautan
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                      {groupLinks.map((link) => (
                        <div key={link.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-800">{link.name}</div>
                            <div className="truncate text-[11px] text-slate-500">{link.url}</div>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => {
                                setEditingId(link.id);
                                setName(link.name);
                                setUrl(link.url);
                                setCategory(link.category);
                                setError(null);
                              }}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-900 disabled:opacity-50"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Ubah
                            </button>
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => void handleDelete(link)}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:text-rose-800 disabled:opacity-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Hapus
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        </div>

        <div className="flex justify-end border-t border-slate-200 p-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            Selesai
          </button>
        </div>
      </div>
    </div>
  );
}

interface TrackingLinksModalProps {
  links: ShipmentTrackingLink[];
  onSave: (nextLinks: ShipmentTrackingLink[]) => Promise<void>;
  onClose: () => void;
}

function TrackingLinksModal({ links, onSave, onClose }: TrackingLinksModalProps) {
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function resetForm() {
    setEditingId(null);
    setName('');
    setUrl('');
    setError(null);
  }

  async function persist(nextLinks: ShipmentTrackingLink[]): Promise<boolean> {
    setSaving(true);
    setError(null);
    try {
      await onSave(nextLinks);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan tautan tracking.');
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextName = name.trim();
    const nextUrl = url.trim();
    if (!nextName || !nextUrl) {
      setError('Nama dan URL wajib diisi.');
      return;
    }
    const nextLink: ShipmentTrackingLink = {
      id: editingId || `tracking-link-${crypto.randomUUID()}`,
      name: nextName,
      url: nextUrl,
    };
    const ok = await persist(
      editingId ? links.map((l) => (l.id === editingId ? nextLink : l)) : [...links, nextLink]
    );
    if (ok) resetForm();
  }

  async function handleDelete(link: ShipmentTrackingLink) {
    if (!window.confirm(`Hapus tautan ${link.name}?`)) return;
    const ok = await persist(links.filter((l) => l.id !== link.id));
    if (ok && editingId === link.id) resetForm();
  }

  return (
    <div className="no-print fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="tracking-links-title"
        className="flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 id="tracking-links-title" className="font-display text-base font-bold text-slate-900">
              Kelola Tautan Tracking Shipment
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Tambahkan atau ubah tautan pelayaran. Tautan harus menggunakan HTTPS.
            </p>
          </div>
          <button
            type="button"
            aria-label="Tutup pengelolaan tautan tracking"
            onClick={() => {
              resetForm();
              onClose();
            }}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 border-b border-slate-100 p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-slate-700">
              Nama pelayaran
              <input
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setError(null);
                }}
                maxLength={80}
                required
                placeholder="Contoh: COSCO"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 font-normal focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              URL tracking (HTTPS)
              <input
                type="url"
                value={url}
                onChange={(e) => {
                  setUrl(e.target.value);
                  setError(null);
                }}
                maxLength={2048}
                required
                placeholder="https://..."
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 font-normal focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </label>
          </div>
          {error && (
            <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
            )}
            <button
              type="submit"
              disabled={saving || (!editingId && links.length >= 100)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {editingId ? <Pencil className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              {saving ? 'Menyimpan...' : editingId ? 'Simpan perubahan' : 'Tambah tautan'}
            </button>
          </div>
        </form>

        <div className="overflow-y-auto p-4">
          <div className="mb-2 text-[11px] font-semibold text-slate-500">
            DAFTAR TAUTAN ({links.length})
          </div>
          {links.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 px-3 py-5 text-center text-xs text-slate-500">
              Belum ada tautan. Tambahkan tautan tracking pelayaran di atas.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {links.map((link) => (
                <div key={link.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-800">{link.name}</div>
                    <div className="truncate text-[11px] text-slate-500">{link.url}</div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => {
                        setEditingId(link.id);
                        setName(link.name);
                        setUrl(link.url);
                        setError(null);
                      }}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-900 disabled:opacity-50"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Ubah
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleDelete(link)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:text-rose-800 disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Hapus
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex justify-end border-t border-slate-200 p-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            Selesai
          </button>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [authChecked, setAuthChecked] = useState(false);
  const [sessionRestoring, setSessionRestoring] = useState(true);
  const [needsBootstrap, setNeedsBootstrap] = useState(false);
  const [serverReachable, setServerReachable] = useState(true);
  const [authToken, setAuthToken] = useState<string>('');
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [snapshot, setSnapshot] = useState<CmsDatabaseSnapshot>(createInitialSnapshot);
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [refreshingData, setRefreshingData] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [syncSuccess, setSyncSuccess] = useState<string | null>(null);

  const [activePage, setActivePage] = useState<ModulePermission>('dashboard');
  const [shipmentStatusShortcut, setShipmentStatusShortcut] = useState<ShipmentStatus | 'ALL'>('ALL');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [openTrackingMenu, setOpenTrackingMenu] = useState(false);
  const [openStorageMenu, setOpenStorageMenu] = useState(false);
  const [openDepoMenu, setOpenDepoMenu] = useState(false);
  const [openDepoCategory, setOpenDepoCategory] = useState<HeaderQuickLinkCategory | null>(null);
  const [showHeaderLinksModal, setShowHeaderLinksModal] = useState(false);
  const [showTrackingLinksModal, setShowTrackingLinksModal] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<MenuGroupKey, boolean>>({
    job_control: false,
    finance: false,
    accounting: false,
    pembukuan: false,
    surat_jalan: false,
    alamat: false,
    admin: false,
  });

  const checkAuthStatus = useCallback(async () => {
    setAuthChecked(false);
    setSessionRestoring(true);
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await fetchWithRetry('/api/auth/status', { cache: 'no-store' }, 15_000);
        if (res.ok) {
          const data = await res.json();
          setNeedsBootstrap(Boolean(data.needsBootstrap));
          setServerReachable(true);
          setAuthChecked(true);
          return;
        }
      } catch {
        // retry after short delay
      }
      if (attempt < 2) {
        await new Promise((r) => setTimeout(r, 800));
      }
    }
    setServerReachable(false);
    setAuthChecked(true);
  }, []);

  // Check initial bootstrap status on mount
  useEffect(() => {
    checkAuthStatus();
  }, [checkAuthStatus]);

  const handleSessionExpired = useCallback((message?: string) => {
    sessionStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
    setAuthToken('');
    setCurrentUser(null);
    setUsers([]);
    setActionError(null);
    setSyncSuccess(null);
    setAuthNotice(
      message || 'Sesi login telah berakhir atau server baru diperbarui. Silakan masuk kembali.'
    );
  }, []);

  const refreshUsers = useCallback(async () => {
    if (!authToken || currentUser?.role !== 'super_admin') return;
    try {
      const uRes = await fetchWithRetry(
        '/api/users',
        { headers: { Authorization: `Bearer ${authToken}` } },
        15_000
      );
      if (uRes.status === 401) {
        handleSessionExpired('Sesi login telah berakhir. Silakan masuk kembali.');
        return;
      }
      if (uRes.ok) {
        const uData = await uRes.json();
        setUsers(uData.users || []);
      }
    } catch {
      // ignore transient network errors on background refresh
    }
  }, [authToken, currentUser?.role, handleSessionExpired]);

  const loadSnapshot = useCallback(
    async (token: string, user: UserAccount) => {
      setLoadingData(true);
      setActionError(null);
      setSyncSuccess(null);
      try {
        const res = await fetchWithRetry(
          '/api/snapshot',
          { headers: { Authorization: `Bearer ${token}` } },
          API_REQUEST_TIMEOUT_MS
        );
        if (res.status === 401) {
          handleSessionExpired('Sesi login telah berakhir. Silakan masuk kembali.');
          return;
        }
        if (!res.ok) {
          throw new Error(`Gagal memuat data aplikasi (HTTP ${res.status}).`);
        }
        const data = (await res.json()) as {
          user?: UserAccount;
          snapshot?: CmsDatabaseSnapshot;
        };
        if (!data.snapshot) {
          throw new Error('Respons data aplikasi tidak lengkap.');
        }
        setSnapshot(data.snapshot);
        if (data.user) {
          setCurrentUser(data.user);
        }
        document.title = data.snapshot.settings.appTitle || 'BOKATRANS CMS';
        if (user.role === 'super_admin') {
          const uRes = await fetchWithRetry(
            '/api/users',
            { headers: { Authorization: `Bearer ${token}` } },
            15_000
          );
          if (uRes.status === 401) {
            handleSessionExpired('Sesi login telah berakhir. Silakan masuk kembali.');
            return;
          }
          if (uRes.ok) {
            const uData = await uRes.json();
            setUsers(uData.users || []);
          }
        }
      } catch (error) {
        setActionError(
          isAbortError(error)
            ? 'Server terlalu lama memuat data. Periksa koneksi database lalu coba refresh data.'
            : error instanceof Error
              ? error.message
              : 'Gagal memuat data aplikasi.'
        );
      } finally {
        setLoadingData(false);
      }
    },
    [handleSessionExpired]
  );

  useEffect(() => {
    if (!authChecked) return;

    let cancelled = false;
    const restoreSession = async () => {
      const token = sessionStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
      if (!token || needsBootstrap || !serverReachable) {
        setSessionRestoring(false);
        return;
      }

      try {
        const res = await fetchWithRetry(
          '/api/snapshot',
          {
            headers: { Authorization: `Bearer ${token}` },
            cache: 'no-store',
          },
          API_REQUEST_TIMEOUT_MS
        );
        if (res.status === 401) {
          sessionStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
          if (!cancelled) {
            setAuthNotice('Sesi login telah berakhir. Silakan masuk kembali.');
          }
          return;
        }
        if (!res.ok) {
          throw new Error(`Gagal memulihkan sesi (HTTP ${res.status}).`);
        }

        const data = (await res.json()) as {
          user?: UserAccount;
          snapshot?: CmsDatabaseSnapshot;
        };
        if (!data.user || !data.snapshot) {
          throw new Error('Respons pemulihan sesi tidak lengkap.');
        }
        if (cancelled) return;

        setAuthToken(token);
        setCurrentUser(data.user);
        setSnapshot(data.snapshot);
        setActivePage(getInitialPage(data.user));
        document.title = data.snapshot.settings.appTitle || 'BOKATRANS CMS';

        if (data.user.role === 'super_admin') {
          const usersRes = await fetchWithRetry(
            '/api/users',
            {
              headers: { Authorization: `Bearer ${token}` },
              cache: 'no-store',
            },
            15_000
          );
          if (usersRes.status === 401) {
            handleSessionExpired('Sesi login telah berakhir. Silakan masuk kembali.');
            return;
          }
          if (!usersRes.ok) {
            throw new Error(`Gagal memuat daftar pengguna (HTTP ${usersRes.status}).`);
          }
          const usersData = (await usersRes.json()) as { users?: UserAccount[] };
          if (!cancelled) setUsers(usersData.users || []);
        }
      } catch (error) {
        if (!cancelled) {
          setAuthNotice(
            error instanceof Error
              ? isAbortError(error)
                ? 'Pemulihan sesi terlalu lama. Periksa koneksi database lalu coba hubungkan ulang.'
                : error.message
              : 'Terjadi kesalahan saat memulihkan sesi login.'
          );
        }
      } finally {
        if (!cancelled) setSessionRestoring(false);
      }
    };

    void restoreSession();
    return () => {
      cancelled = true;
    };
  }, [authChecked, handleSessionExpired, needsBootstrap, serverReachable]);

  function canAccess(perm: ModulePermission): boolean {
    return getModuleCrud(currentUser, perm).read;
  }

  function handleAuthenticated(token: string, user: UserAccount) {
    let sessionPersistenceFailed = false;
    try {
      sessionStorage.setItem(AUTH_TOKEN_STORAGE_KEY, token);
    } catch {
      sessionPersistenceFailed = true;
    }
    setAuthToken(token);
    setCurrentUser(user);
    setAuthNotice(null);
    setNeedsBootstrap(false);
    setActionError(
      sessionPersistenceFailed
        ? 'Login berhasil, tetapi sesi tidak dapat disimpan untuk pemulihan setelah reload.'
        : null
    );
    setShipmentStatusShortcut('ALL');
    setActivePage(getInitialPage(user));
    loadSnapshot(token, user);
  }

  async function handleLogout() {
    if (authToken) {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      }).catch(() => {});
    }
    sessionStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
    setAuthToken('');
    setCurrentUser(null);
    setUsers([]);
    setActionError(null);
    setSyncSuccess(null);
    setShipmentStatusShortcut('ALL');
  }

  // Generic Server Mutator
  async function mutateEndpoint<T>(
    endpoint: string,
    payload: Record<string, unknown>,
    onSuccess: (data: T) => void
  ) {
    setActionError(null);
    const res = await fetch(endpoint, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify(payload),
    });
    const text = await res.text();
    let data: Record<string, unknown> = {};
    try {
      data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
    } catch {
      throw new Error(`Server mengembalikan respons tidak valid (HTTP ${res.status}).`);
    }
    if (res.status === 401) {
      const msg = String(data.error || 'Sesi login telah berakhir. Silakan masuk kembali.');
      handleSessionExpired(msg);
      throw new Error(msg);
    }
    if (!res.ok) {
      const msg = String(data.error || 'Gagal menyimpan perubahan.');
      setActionError(msg);
      throw new Error(msg);
    }
    onSuccess(data as T);
  }

  // Header quick links (Storage & Depo) + tracking links helpers
  const headerQuickLinks = useMemo(
    () => snapshot.settings.headerQuickLinks ?? [],
    [snapshot.settings.headerQuickLinks]
  );
  const trackingLinks = useMemo(
    () => snapshot.settings.shipmentTrackingLinks ?? [],
    [snapshot.settings.shipmentTrackingLinks]
  );
  const quickLinksByCategory = useCallback(
    (category: HeaderQuickLinkCategory) => headerQuickLinks.filter((l) => l.category === category),
    [headerQuickLinks]
  );

  function closeHeaderMenus() {
    setOpenTrackingMenu(false);
    setOpenStorageMenu(false);
    setOpenDepoMenu(false);
    setOpenDepoCategory(null);
  }

  async function handleRefreshData() {
    if (!authToken || refreshingData) return;
    setRefreshingData(true);
    setActionError(null);
    setSyncSuccess(null);
    try {
      const res = await fetchWithRetry(
        '/api/snapshot',
        {
          headers: { Authorization: `Bearer ${authToken}` },
          cache: 'no-store',
        },
        API_REQUEST_TIMEOUT_MS
      );
      if (res.status === 401) {
        handleSessionExpired('Sesi login telah berakhir. Silakan masuk kembali.');
        return;
      }
      if (!res.ok) throw new Error(`Gagal memuat ulang data (HTTP ${res.status}).`);

      const data = (await res.json()) as {
        user?: UserAccount;
        snapshot?: CmsDatabaseSnapshot;
      };
      if (!data.user || !data.snapshot) {
        throw new Error('Respons server untuk pemuatan ulang data tidak lengkap.');
      }
      setSnapshot(data.snapshot);
      setCurrentUser(data.user);
      document.title = data.snapshot.settings.appTitle || 'BOKATRANS CMS';
      if (!canReadPage(data.user, activePage)) {
        setActivePage(getInitialPage(data.user));
      }

      if (data.user.role === 'super_admin') {
        const usersRes = await fetchWithRetry(
          '/api/users',
          {
            headers: { Authorization: `Bearer ${authToken}` },
            cache: 'no-store',
          },
          15_000
        );
        if (usersRes.status === 401) {
          handleSessionExpired('Sesi login telah berakhir. Silakan masuk kembali.');
          return;
        }
        if (!usersRes.ok) {
          throw new Error(`Gagal memuat ulang daftar pengguna (HTTP ${usersRes.status}).`);
        }
        const usersData = (await usersRes.json()) as { users?: UserAccount[] };
        setUsers(usersData.users || []);
      } else {
        setUsers([]);
      }
      setSyncSuccess('Data terbaru berhasil dimuat dari server.');
    } catch (error) {
      setActionError(
        error instanceof Error
          ? isAbortError(error)
            ? 'Server terlalu lama memuat data. Periksa koneksi database lalu coba lagi.'
            : error.message
          : 'Terjadi kesalahan saat memuat ulang data.'
      );
    } finally {
      setRefreshingData(false);
    }
  }

  // Footer running text: shipments with ETA < 4 days and not SELESAI
  const etaAlerts = useMemo(() => {
    return snapshot.shipments
      .filter((s) => {
        const d = getDaysUntilEta(s.eta);
        return d !== null && d < 4 && s.status !== 'SELESAI';
      })
      .sort((a, b) => a.eta.localeCompare(b.eta));
  }, [snapshot.shipments]);

  const etaMarqueeText = useMemo(() => {
    if (etaAlerts.length === 0) {
      return 'Semua shipment dalam jadwal aman — tidak ada kapal dengan ETA kurang dari 4 hari saat ini.';
    }
    return etaAlerts
      .map((s) => {
        const days = getDaysUntilEta(s.eta);
        const tag =
          days !== null && days < 0
            ? `TERLEWAT ${Math.abs(days)} HARI`
            : days === 0
              ? 'TIBA HARI INI'
              : `H-${days}`;
        const vesselInfo = s.vessel || '-';
        const podInfo = s.pod || '-';
        const contCount = s.containers?.length || 0;
        const contPart = contCount > 0 ? ` · ${contCount} Cont` : '';
        return `[${tag}] Order ${s.noOrder} · ${s.cnee} · ${vesselInfo} · POD ${podInfo}${contPart} · ETA ${formatDateId(s.eta)} (${s.status})`;
      })
      .join('   ◆   ');
  }, [etaAlerts]);

  function toggleGroup(key: MenuGroupKey) {
    setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  function handleNavigate(page: ModulePermission, filterStatus?: ShipmentStatus) {
    if (!canAccess(page)) return;
    setActionError(null);
    if (filterStatus) setShipmentStatusShortcut(filterStatus);
    else if (page !== 'data_shipment') setShipmentStatusShortcut('ALL');
    setActivePage(page);
  }

  if (!authChecked || sessionRestoring) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-300 flex items-center justify-center text-sm font-medium">
        Memuat sistem...
      </div>
    );
  }

  if (!currentUser) {
    return (
      <LoginScreen
        needsBootstrap={needsBootstrap}
        serverReachable={serverReachable}
        onRetryConnection={checkAuthStatus}
        externalNotice={authNotice}
        appTitle={snapshot.settings.appTitle}
        appLogoUrl={snapshot.settings.appLogoUrl}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  if (!authChecked || sessionRestoring) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-300 flex items-center justify-center text-sm font-medium">
        Memuat sistem...
      </div>
    );
  }

  if (!currentUser) {
    return (
      <LoginScreen
        needsBootstrap={needsBootstrap}
        serverReachable={serverReachable}
        onRetryConnection={checkAuthStatus}
        externalNotice={authNotice}
        appTitle={snapshot.settings.appTitle}
        appLogoUrl={snapshot.settings.appLogoUrl}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  const navBtnClass = (active: boolean) =>
    `w-full text-left px-3 py-2 rounded-lg text-xs font-medium flex items-center gap-2.5 transition-colors cursor-pointer ${
      active
        ? 'bg-blue-600 text-white font-semibold'
        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
    }`;

  const subNavBtnClass = (active: boolean) =>
    `w-full text-left pl-9 pr-3 py-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
      active
        ? 'bg-blue-600/20 text-blue-300 font-semibold'
        : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-100'
    }`;

  const accountingSheets = ACCOUNTING_SHEET_DEFS.filter((s) => canAccess(s.key));
  const accountingConfig = snapshot.accounting ?? createInitialSnapshot().accounting!;
  const accountingSheetKey = ACCOUNTING_SHEET_DEFS.find((s) => s.key === activePage)?.key ?? null;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 pb-10">
      {/* HEADER (Bagian Atas): Custom Logo, Judul, Hide Sidebar Toggle, & User Login */}
      <header className="no-print h-14 bg-white border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            className="p-2 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer shrink-0"
            title={sidebarOpen ? 'Sembunyikan Menu Navigasi' : 'Tampilkan Menu Navigasi'}
            aria-label="Toggle Sidebar"
          >
            {sidebarOpen ? (
              <PanelLeftClose className="w-4 h-4" />
            ) : (
              <PanelLeftOpen className="w-4 h-4" />
            )}
          </button>

          <div className="flex items-center gap-2.5 min-w-0">
            {snapshot.settings.appLogoUrl ? (
              <img
                src={snapshot.settings.appLogoUrl}
                alt={snapshot.settings.appTitle}
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded-lg object-contain shrink-0"
              />
            ) : (
              <div className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
                <Anchor className="w-4 h-4" />
              </div>
            )}
            <span className="font-display font-bold text-base text-slate-900 tracking-tight truncate whitespace-nowrap">
              {snapshot.settings.appTitle}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1 sm:gap-3.5 shrink-0">
          <a
            href="https://insw.go.id/intr"
            target="_blank"
            rel="noopener noreferrer"
            title="Buka INSW untuk mencari HS Code"
            aria-label="Cek HS Code di INSW"
            className="px-2 sm:px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Cek HS Code</span>
          </a>

          {/* Dropdown Tautan Tracking Pelayaran */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setOpenTrackingMenu((v) => !v);
                setOpenStorageMenu(false);
                setOpenDepoMenu(false);
                setOpenDepoCategory(null);
              }}
              aria-expanded={openTrackingMenu}
              aria-haspopup="menu"
              aria-label="Buka tautan tracking shipment"
              title="Tautan tracking shipment"
              className="px-2 sm:px-3 py-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Ship className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Tracking</span>
              <ChevronDown className="hidden sm:block w-3 h-3" />
            </button>
            {openTrackingMenu && (
              <div
                role="menu"
                aria-label="Tautan tracking shipment"
                className="absolute right-0 top-full z-50 mt-2 w-72 overflow-hidden rounded-xl border border-slate-200 bg-white p-2 shadow-xl"
              >
                <div className="px-2 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Tracking Pelayaran
                </div>
                {trackingLinks.length === 0 ? (
                  <div className="px-2 py-3 text-xs text-slate-500">
                    Belum ada tautan tracking yang tersedia.
                  </div>
                ) : (
                  trackingLinks.map((link) => (
                    <a
                      key={link.id}
                      role="menuitem"
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => setOpenTrackingMenu(false)}
                      className="flex items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-blue-50 hover:text-blue-800"
                    >
                      <span className="truncate">{link.name}</span>
                      <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    </a>
                  ))
                )}
                {currentUser.role === 'super_admin' && (
                  <div className="mt-1 border-t border-slate-100 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setOpenTrackingMenu(false);
                        setShowTrackingLinksModal(true);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-blue-700 hover:bg-blue-50"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                      Kelola tautan tracking
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Dropdown Tautan Storage */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setOpenStorageMenu((v) => (v ? false : true));
                setOpenTrackingMenu(false);
                setOpenDepoMenu(false);
                setOpenDepoCategory(null);
              }}
              aria-expanded={openStorageMenu}
              aria-haspopup="menu"
              aria-label="Buka tautan Storage"
              title="Tautan Storage"
              className="px-2 sm:px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <MapPin className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Storage</span>
              <ChevronDown className="hidden sm:block w-3 h-3" />
            </button>
            {openStorageMenu && (
              <div
                role="menu"
                aria-label="Tautan Storage"
                className="absolute right-0 top-full z-50 mt-2 w-72 overflow-hidden rounded-xl border border-slate-200 bg-white p-2 shadow-xl"
              >
                <div className="px-2 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Storage
                </div>
                {quickLinksByCategory('storage').length === 0 ? (
                  <div className="px-2 py-2 text-xs text-slate-400">Belum ada tautan</div>
                ) : (
                  quickLinksByCategory('storage').map((link) => (
                    <a
                      key={link.id}
                      role="menuitem"
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={closeHeaderMenus}
                      className="flex items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-emerald-50 hover:text-emerald-800"
                    >
                      <span className="truncate">{link.name}</span>
                      <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    </a>
                  ))
                )}
                {currentUser.role === 'super_admin' && (
                  <div className="mt-1 border-t border-slate-100 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setOpenStorageMenu(false);
                        setShowHeaderLinksModal(true);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                      Kelola tautan lokasi
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Dropdown Tautan Depo */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setOpenDepoMenu((v) => !v);
                setOpenDepoCategory(null);
                setOpenTrackingMenu(false);
                setOpenStorageMenu(false);
              }}
              aria-expanded={openDepoMenu}
              aria-haspopup="menu"
              aria-label="Buka tautan Depo"
              title="Tautan Depo"
              className="px-2 sm:px-3 py-1.5 rounded-lg border border-violet-200 bg-violet-50 hover:bg-violet-100 text-violet-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <MapPin className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Depo</span>
              <ChevronDown className="hidden sm:block w-3 h-3" />
            </button>
            {openDepoMenu && (
              <div
                role="menu"
                aria-label="Tautan Depo"
                className="absolute right-0 top-full z-50 mt-2 w-72 overflow-hidden rounded-xl border border-slate-200 bg-white p-2 shadow-xl"
              >
                <div className="px-2 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Pilih Lokasi Depo
                </div>
                {(
                  [
                    ['depo-jakarta', 'Jakarta'],
                    ['depo-semarang', 'Semarang'],
                    ['depo-surabaya', 'Surabaya'],
                  ] as const
                ).map(([category, label]) => {
                  const links = quickLinksByCategory(category);
                  const expanded = openDepoCategory === category;
                  return (
                    <div key={category}>
                      <button
                        type="button"
                        aria-expanded={expanded}
                        onClick={() => setOpenDepoCategory(expanded ? null : category)}
                        className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-violet-50 hover:text-violet-800"
                      >
                        <span>{label}</span>
                        <ChevronDown
                          className={`h-3.5 w-3.5 transition-transform ${expanded ? 'rotate-180' : ''}`}
                        />
                      </button>
                      {expanded && (
                        <div className="ml-2 border-l border-slate-200 pl-2">
                          {links.length === 0 ? (
                            <div className="px-2.5 py-2 text-[11px] text-slate-400">
                              Belum ada tautan
                            </div>
                          ) : (
                            links.map((link) => (
                              <a
                                key={link.id}
                                role="menuitem"
                                href={link.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={closeHeaderMenus}
                                className="flex items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-violet-50 hover:text-violet-800"
                              >
                                <span className="truncate">{link.name}</span>
                                <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                              </a>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
                {currentUser.role === 'super_admin' && (
                  <div className="mt-1 border-t border-slate-100 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        closeHeaderMenus();
                        setShowHeaderLinksModal(true);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-violet-700 hover:bg-violet-50"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                      Kelola tautan lokasi
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={refreshingData || loadingData}
            onClick={handleRefreshData}
            title="Muat ulang data terbaru dari server"
            aria-label="Muat ulang data"
            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshingData ? 'animate-spin' : ''}`} />
            <span className="hidden lg:inline">{refreshingData ? 'Memuat...' : 'Refresh Data'}</span>
          </button>

          <div className="hidden sm:flex items-center gap-2 text-xs text-slate-600">
            <span className="font-semibold text-slate-900">{currentUser.name}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-slate-500">
              {currentUser.role === 'super_admin'
                ? 'Super Admin'
                : currentUser.role === 'admin'
                  ? 'Admin'
                  : 'User'}
            </span>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Logout</span>
          </button>
        </div>
      </header>

      {/* BODY: Left Collapsible Sidebar + Main Workspace */}
      <div className="flex-1 flex">
        {sidebarOpen && (
          <aside className="no-print w-64 sticky top-14 self-start h-[calc(100vh-6rem)] overflow-y-auto overscroll-contain sidebar-scroll bg-slate-900 text-slate-100 border-r border-slate-800 p-3.5 pb-6 flex flex-col gap-1.5 shrink-0">
            {/* Dashboard Operational */}
            {canAccess('dashboard') && (
              <button
                type="button"
                onClick={() => handleNavigate('dashboard')}
                className={navBtnClass(activePage === 'dashboard')}
              >
                <LayoutDashboard className="w-4 h-4 shrink-0" />
                <span>Dashboard Operational</span>
              </button>
            )}

            {/* Dashboard Accounting */}
            {canAccess('dashboard_pembukuan') && (
              <button
                type="button"
                onClick={() => handleNavigate('dashboard_pembukuan')}
                className={navBtnClass(activePage === 'dashboard_pembukuan')}
              >
                <Wallet className="w-4 h-4 shrink-0" />
                <span>Dashboard Accounting</span>
              </button>
            )}

            {/* Job Control Group */}
            {(canAccess('plan_shipment') ||
              canAccess('data_shipment') ||
              canAccess('kepabeanan')) && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => toggleGroup('job_control')}
                  className="w-full px-3 py-2 rounded-lg text-xs font-semibold text-slate-200 hover:bg-slate-800 flex items-center justify-between cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <Database className="w-4 h-4 text-blue-400 shrink-0" />
                    <span>Job Control</span>
                  </span>
                  {openGroups.job_control ? (
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  )}
                </button>
                {openGroups.job_control && (
                  <div className="mt-1 space-y-0.5">
                    {canAccess('plan_shipment') && (
                      <button
                        type="button"
                        onClick={() => handleNavigate('plan_shipment')}
                        className={subNavBtnClass(activePage === 'plan_shipment')}
                      >
                        Plan Shipment
                      </button>
                    )}
                    {canAccess('data_shipment') && (
                      <button
                        type="button"
                        onClick={() => handleNavigate('data_shipment')}
                        className={subNavBtnClass(activePage === 'data_shipment')}
                      >
                        Data Shipment
                      </button>
                    )}
                    {canAccess('kepabeanan') && (
                      <button
                        type="button"
                        onClick={() => handleNavigate('kepabeanan')}
                        className={subNavBtnClass(activePage === 'kepabeanan')}
                      >
                        Data Kepabeanan (PIB)
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Surat Jalan Group */}
            {(canAccess('generator_surat_jalan') || canAccess('list_surat_jalan')) && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => toggleGroup('surat_jalan')}
                  className="w-full px-3 py-2 rounded-lg text-xs font-semibold text-slate-200 hover:bg-slate-800 flex items-center justify-between cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <Truck className="w-4 h-4 text-blue-400 shrink-0" />
                    <span>Surat Jalan</span>
                  </span>
                  {openGroups.surat_jalan ? (
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  )}
                </button>
                {openGroups.surat_jalan && (
                  <div className="mt-1 space-y-0.5">
                    {canAccess('generator_surat_jalan') && (
                      <button
                        type="button"
                        onClick={() => handleNavigate('generator_surat_jalan')}
                        className={subNavBtnClass(activePage === 'generator_surat_jalan')}
                      >
                        Generator Surat Jalan
                      </button>
                    )}
                    {canAccess('list_surat_jalan') && (
                      <button
                        type="button"
                        onClick={() => handleNavigate('list_surat_jalan')}
                        className={subNavBtnClass(activePage === 'list_surat_jalan')}
                      >
                        List Surat Jalan
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Finance Group */}
            {(canAccess('penjualan') ||
              canAccess('rekap_penjualan') ||
              canAccess('pembelian') ||
              canAccess('rekap_pembelian')) && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => toggleGroup('finance')}
                  className="w-full px-3 py-2 rounded-lg text-xs font-semibold text-slate-200 hover:bg-slate-800 flex items-center justify-between cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <Receipt className="w-4 h-4 text-blue-400 shrink-0" />
                    <span>Finance</span>
                  </span>
                  {openGroups.finance ? (
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  )}
                </button>
                {openGroups.finance && (
                  <div className="mt-1 space-y-0.5">
                    {canAccess('penjualan') && (
                      <button
                        type="button"
                        onClick={() => handleNavigate('penjualan')}
                        className={subNavBtnClass(activePage === 'penjualan')}
                      >
                        Sales Invoice
                      </button>
                    )}
                    {canAccess('rekap_penjualan') && (
                      <button
                        type="button"
                        onClick={() => handleNavigate('rekap_penjualan')}
                        className={subNavBtnClass(activePage === 'rekap_penjualan')}
                      >
                        Rekap Sales Invoice
                      </button>
                    )}
                    {canAccess('pembelian') && (
                      <button
                        type="button"
                        onClick={() => handleNavigate('pembelian')}
                        className={subNavBtnClass(activePage === 'pembelian')}
                      >
                        Purchase Invoice
                      </button>
                    )}
                    {canAccess('rekap_pembelian') && (
                      <button
                        type="button"
                        onClick={() => handleNavigate('rekap_pembelian')}
                        className={subNavBtnClass(activePage === 'rekap_pembelian')}
                      >
                        Rekap Purchase Invoice
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Accounting Group — 15 sheet Excel-style EMKL bookkeeping */}
            {accountingSheets.some((s) => canAccess(s.key)) && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => toggleGroup('accounting')}
                  className="w-full px-3 py-2 rounded-lg text-xs font-semibold text-slate-200 hover:bg-slate-800 flex items-center justify-between cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <Wallet className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>Accounting</span>
                  </span>
                  {openGroups.accounting ? (
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  )}
                </button>
                {openGroups.accounting && (
                  <div className="mt-1 space-y-2">
                    {ACCOUNTING_SHEET_GROUPS.map((group) => {
                      const items = accountingSheets.filter((s) => s.group === group);
                      if (items.length === 0) return null;
                      return (
                        <div key={group}>
                          <p className="pl-9 pr-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                            {ACCOUNTING_GROUP_LABEL[group]}
                          </p>
                          <div className="space-y-0.5">
                            {items.map((s) => (
                              <button
                                key={s.key}
                                type="button"
                                onClick={() => handleNavigate(s.key)}
                                className={subNavBtnClass(activePage === s.key)}
                                title={s.subtitle}
                              >
                                <span className="font-mono text-[10px] text-slate-500 mr-1.5">
                                  {s.no}
                                </span>
                                {s.title}
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Legacy Buku Kas Group */}
            {canAccess('pembukuan') && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => toggleGroup('pembukuan')}
                  className="w-full px-3 py-2 rounded-lg text-xs font-semibold text-slate-200 hover:bg-slate-800 flex items-center justify-between cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <Wallet className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>Accounting (Legacy)</span>
                  </span>
                  {openGroups.pembukuan ? (
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  )}
                </button>
                {openGroups.pembukuan && (
                  <div className="mt-1 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => handleNavigate('pembukuan')}
                      className={subNavBtnClass(activePage === 'pembukuan')}
                    >
                      Buku Kas, Jurnal &amp; Laporan
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* ALAMAT Group */}
            {(canAccess('alamat_gudang') || canAccess('alamat_penagihan')) && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => toggleGroup('alamat')}
                  className="w-full px-3 py-2 rounded-lg text-xs font-semibold text-slate-200 hover:bg-slate-800 flex items-center justify-between cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <MapPin className="w-4 h-4 text-blue-400 shrink-0" />
                    <span>ALAMAT</span>
                  </span>
                  {openGroups.alamat ? (
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  )}
                </button>
                {openGroups.alamat && (
                  <div className="mt-1 space-y-0.5">
                    {canAccess('alamat_gudang') && (
                      <button
                        type="button"
                        onClick={() => handleNavigate('alamat_gudang')}
                        className={subNavBtnClass(activePage === 'alamat_gudang')}
                      >
                        Alamat Gudang
                      </button>
                    )}
                    {canAccess('alamat_penagihan') && (
                      <button
                        type="button"
                        onClick={() => handleNavigate('alamat_penagihan')}
                        className={subNavBtnClass(activePage === 'alamat_penagihan')}
                      >
                        Alamat Penagihan
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Export & Import Excel */}
            {canAccess('excel_import_export') && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => handleNavigate('excel_import_export')}
                  className={navBtnClass(activePage === 'excel_import_export')}
                >
                  <FileSpreadsheet className="w-4 h-4 shrink-0" />
                  <span>Export &amp; Import Excel</span>
                </button>
              </div>
            )}

            {/* Administrasi CMS (Hanya Super Admin) */}
            {currentUser.role === 'super_admin' && (
              <div className="pt-2 mt-2 border-t border-slate-800 space-y-1">
                <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <ShieldCheck className="w-3 h-3" />
                  <span>Administrasi Super Admin</span>
                </div>
                <button
                  type="button"
                  onClick={() => handleNavigate('manajemen_user')}
                  className={navBtnClass(activePage === 'manajemen_user')}
                >
                  <Users className="w-4 h-4 shrink-0" />
                  <span>Manajemen User</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleNavigate('pengaturan_cms')}
                  className={navBtnClass(activePage === 'pengaturan_cms')}
                >
                  <Settings className="w-4 h-4 shrink-0" />
                  <span>Pengaturan CMS</span>
                </button>
              </div>
            )}
          </aside>
        )}

        {/* Main Content Viewport */}
        <main className="flex-1 min-w-0 p-5 lg:p-7 overflow-x-hidden">
          <div className="hidden">
            {activePage === 'plan_shipment' && (
              <ExcelDataActions
                title="Plan Shipment"
                fileName="plan-shipment"
                records={snapshot.planShipments}
                template={EXCEL_TEMPLATES.planShipments}
                requiredFields={['noInvoice', 'namaImportir']}
                canImport={canImportModule(currentUser, 'plan_shipment')}
                onImport={async (items, summary) =>
                  mutateEndpoint<{
                    planShipments: PlanShipment[];
                    activityLogs: CmsDatabaseSnapshot['activityLogs'];
                  }>(
                    '/api/plan-shipments',
                    {
                      items,
                      action: 'UPDATE',
                      details: `Impor Excel: ${summary.added} baru, ${summary.updated} diperbarui`,
                    },
                    (data) =>
                      setSnapshot((prev) => ({
                        ...prev,
                        planShipments: data.planShipments,
                        activityLogs: data.activityLogs,
                      }))
                  )
                }
              />
            )}
            {activePage === 'data_shipment' && (
              <ExcelDataActions
                title="Shipment"
                fileName="data-shipment"
                records={snapshot.shipments}
                template={EXCEL_TEMPLATES.shipments}
                requiredFields={['noOrder', 'cnee']}
                canImport={canImportModule(currentUser, 'data_shipment')}
                onImport={async (items, summary) =>
                  mutateEndpoint<{
                    shipments: Shipment[];
                    planShipments: PlanShipment[];
                    kepabeanan: KepabeananPib[];
                    activityLogs: CmsDatabaseSnapshot['activityLogs'];
                  }>(
                    '/api/shipments',
                    {
                      items,
                      action: 'UPDATE',
                      details: `Impor Excel: ${summary.added} baru, ${summary.updated} diperbarui`,
                    },
                    (data) =>
                      setSnapshot((prev) => ({
                        ...prev,
                        shipments: data.shipments,
                        planShipments: data.planShipments,
                        kepabeanan: data.kepabeanan,
                        activityLogs: data.activityLogs,
                      }))
                  )
                }
              />
            )}
            {activePage === 'kepabeanan' && (
              <ExcelDataActions
                title="Kepabeanan"
                fileName="kepabeanan"
                records={snapshot.kepabeanan}
                template={EXCEL_TEMPLATES.kepabeanan}
                requiredFields={['noOrder', 'shipmentId']}
                canImport={canImportModule(currentUser, 'kepabeanan')}
                onImport={async (items, summary) =>
                  mutateEndpoint<{
                    kepabeanan: KepabeananPib[];
                    shipments: Shipment[];
                    activityLogs: CmsDatabaseSnapshot['activityLogs'];
                  }>(
                    '/api/kepabeanan',
                    {
                      items,
                      action: 'UPDATE',
                      details: `Impor Excel: ${summary.added} baru, ${summary.updated} diperbarui`,
                    },
                    (data) =>
                      setSnapshot((prev) => ({
                        ...prev,
                        kepabeanan: data.kepabeanan,
                        shipments: data.shipments,
                        activityLogs: data.activityLogs,
                      }))
                  )
                }
              />
            )}
            {activePage === 'list_surat_jalan' && (
              <ExcelDataActions
                title="Surat Jalan"
                fileName="surat-jalan"
                records={snapshot.suratJalanList}
                template={EXCEL_TEMPLATES.suratJalan}
                requiredFields={['noSurat', 'shipmentId']}
                canImport={canImportModule(
                  currentUser,
                  'generator_surat_jalan',
                  'list_surat_jalan'
                )}
                onImport={async (items, summary) =>
                  mutateEndpoint<{
                    suratJalanList: SuratJalan[];
                    activityLogs: CmsDatabaseSnapshot['activityLogs'];
                  }>(
                    '/api/surat-jalan',
                    {
                      items,
                      action: 'UPDATE',
                      details: `Impor Excel: ${summary.added} baru, ${summary.updated} diperbarui`,
                    },
                    (data) =>
                      setSnapshot((prev) => ({
                        ...prev,
                        suratJalanList: data.suratJalanList,
                        activityLogs: data.activityLogs,
                      }))
                  )
                }
              />
            )}
            {activePage === 'rekap_penjualan' && (
              <ExcelDataActions
                title="Invoice"
                fileName="invoice"
                records={snapshot.invoices}
                template={EXCEL_TEMPLATES.invoices}
                requiredFields={['noInvoice', 'shipmentId']}
                canImport={canImportModule(
                  currentUser,
                  'penjualan',
                  'rekap_penjualan'
                )}
                onImport={async (items, summary) =>
                  mutateEndpoint<{
                    invoices: InvoiceRecord[];
                    shipments: Shipment[];
                    activityLogs: CmsDatabaseSnapshot['activityLogs'];
                  }>(
                    '/api/invoices',
                    {
                      items,
                      action: 'UPDATE',
                      details: `Impor Excel: ${summary.added} baru, ${summary.updated} diperbarui`,
                    },
                    (data) =>
                      setSnapshot((prev) => ({
                        ...prev,
                        invoices: data.invoices,
                        shipments: data.shipments,
                        activityLogs: data.activityLogs,
                      }))
                  )
                }
              />
            )}
            {activePage === 'alamat_gudang' && (
              <ExcelDataActions
                title="Alamat Gudang"
                fileName="alamat-gudang"
                records={snapshot.alamatGudang}
                template={EXCEL_TEMPLATES.alamatGudang}
                requiredFields={['namaGudang']}
                canImport={canImportModule(currentUser, 'alamat_gudang')}
                onImport={async (items, summary) =>
                  mutateEndpoint<{
                    alamatGudang: AlamatGudang[];
                    activityLogs: CmsDatabaseSnapshot['activityLogs'];
                  }>(
                    '/api/alamat-gudang',
                    {
                      items,
                      action: 'UPDATE',
                      details: `Impor Excel: ${summary.added} baru, ${summary.updated} diperbarui`,
                    },
                    (data) =>
                      setSnapshot((prev) => ({
                        ...prev,
                        alamatGudang: data.alamatGudang,
                        activityLogs: data.activityLogs,
                      }))
                  )
                }
              />
            )}
            {activePage === 'alamat_penagihan' && (
              <ExcelDataActions
                title="Alamat Penagihan"
                fileName="alamat-penagihan"
                records={snapshot.alamatPenagihan}
                template={EXCEL_TEMPLATES.alamatPenagihan}
                requiredFields={['cnee']}
                canImport={canImportModule(currentUser, 'alamat_penagihan')}
                onImport={async (items, summary) =>
                  mutateEndpoint<{
                    alamatPenagihan: AlamatPenagihan[];
                    activityLogs: CmsDatabaseSnapshot['activityLogs'];
                  }>(
                    '/api/alamat-penagihan',
                    {
                      items,
                      action: 'UPDATE',
                      details: `Impor Excel: ${summary.added} baru, ${summary.updated} diperbarui`,
                    },
                    (data) =>
                      setSnapshot((prev) => ({
                        ...prev,
                        alamatPenagihan: data.alamatPenagihan,
                        activityLogs: data.activityLogs,
                      }))
                  )
                }
              />
            )}
            {activePage === 'pembukuan' && (
              <>
                <ExcelDataActions
                  title="Transaksi Accounting"
                  fileName="transaksi-accounting"
                  records={snapshot.accountingEntries || []}
                  template={EXCEL_TEMPLATES.accountingEntries}
                  requiredFields={[
                    'noBukti',
                    'tanggal',
                    'tipe',
                    'kategori',
                    'akunId',
                    'nominal',
                    'statusPembayaran',
                    'pihakTerkait',
                    'metodePembayaran',
                    'uraian',
                  ]}
                  canImport={canImportModule(currentUser, 'pembukuan')}
                  onImport={async (items, summary) =>
                    mutateEndpoint<{
                      accountingEntries: AccountingEntry[];
                      accountingAccounts: AccountingAccount[];
                      invoices: InvoiceRecord[];
                      activityLogs: CmsDatabaseSnapshot['activityLogs'];
                    }>(
                      '/api/accounting',
                      {
                        items,
                        action: 'UPDATE',
                        details: `Impor Excel transaksi: ${summary.added} baru, ${summary.updated} diperbarui`,
                      },
                      (data) =>
                        setSnapshot((prev) => ({
                          ...prev,
                          accountingEntries: data.accountingEntries,
                          accountingAccounts: data.accountingAccounts,
                          invoices: data.invoices,
                          activityLogs: data.activityLogs,
                        }))
                    )
                  }
                />
                <ExcelDataActions
                  title="Akun Kas/Bank"
                  fileName="akun-kas-bank"
                  records={snapshot.accountingAccounts || []}
                  template={EXCEL_TEMPLATES.accountingAccounts}
                  requiredFields={['kodeAkun', 'namaAkun', 'tipe', 'saldoAwal', 'mataUang']}
                  canImport={canImportModule(currentUser, 'pembukuan')}
                  onImport={async (accounts, summary) =>
                    mutateEndpoint<{
                      accountingEntries: AccountingEntry[];
                      accountingAccounts: AccountingAccount[];
                      invoices: InvoiceRecord[];
                      activityLogs: CmsDatabaseSnapshot['activityLogs'];
                    }>(
                      '/api/accounting',
                      {
                        items: snapshot.accountingEntries || [],
                        accounts,
                        action: 'UPDATE',
                        details: `Impor Excel akun: ${summary.added} baru, ${summary.updated} diperbarui`,
                      },
                      (data) =>
                        setSnapshot((prev) => ({
                          ...prev,
                          accountingEntries: data.accountingEntries,
                          accountingAccounts: data.accountingAccounts,
                          invoices: data.invoices,
                          activityLogs: data.activityLogs,
                        }))
                    )
                  }
                />
              </>
            )}
          </div>

          {syncSuccess && (
            <div className="mb-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center justify-between gap-3">
              <span>{syncSuccess}</span>
              <button
                type="button"
                onClick={() => setSyncSuccess(null)}
                className="font-semibold text-emerald-900 hover:underline cursor-pointer shrink-0"
              >
                Tutup
              </button>
            </div>
          )}
          {actionError && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center justify-between gap-3">
              <span>{actionError}</span>
              <button
                type="button"
                onClick={() => setActionError(null)}
                className="font-semibold text-red-800 hover:underline cursor-pointer shrink-0"
              >
                Tutup
              </button>
            </div>
          )}
          {loadingData ? (
            <div className="py-12 text-center text-sm text-slate-500 flex items-center justify-center gap-2">
              <FileSpreadsheet className="w-4 h-4 animate-spin" />
              <span>Memuat database operasional...</span>
            </div>
          ) : (
            <Suspense
              fallback={
                <div className="py-12 text-center text-sm text-slate-500 flex items-center justify-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 animate-spin" />
                  <span>Memuat modul...</span>
                </div>
              }
            >
              {activePage === 'excel_import_export' && canAccess('excel_import_export') && (
                <div className="space-y-4">
                  <div className="bg-white border border-slate-200 rounded-xl px-5 py-4">
                    <h1 className="font-display text-xl font-bold text-slate-900">
                      Export &amp; Import Excel
                    </h1>
                    <p className="mt-1 text-xs text-slate-500">
                      Pusat unduh template/export dan impor data berdasarkan modul yang memiliki
                      izin akses.
                    </p>
                  </div>

                  {canAccess('plan_shipment') && (
                    <ExcelDataActions
                      title="Plan Shipment"
                      description="Ekspor rencana pengiriman atau impor data Plan Shipment secara massal."
                      fileName="plan-shipment"
                      records={snapshot.planShipments}
                      template={EXCEL_TEMPLATES.planShipments}
                      requiredFields={['noInvoice', 'namaImportir']}
                      canImport={canImportModule(currentUser, 'plan_shipment')}
                      onImport={async (items, summary) =>
                        mutateEndpoint<{
                          planShipments: PlanShipment[];
                          activityLogs: CmsDatabaseSnapshot['activityLogs'];
                        }>(
                          '/api/plan-shipments',
                          {
                            items,
                            action: 'UPDATE',
                            details: `Impor Excel: ${summary.added} baru, ${summary.updated} diperbarui`,
                          },
                          (data) =>
                            setSnapshot((prev) => ({
                              ...prev,
                              planShipments: data.planShipments,
                              activityLogs: data.activityLogs,
                            }))
                        )
                      }
                    />
                  )}

                  {canAccess('data_shipment') && (
                    <ExcelDataActions
                      title="Data Shipment"
                      description="Ekspor shipment aktif atau impor pembaruan dan shipment baru melalui Excel."
                      fileName="data-shipment"
                      records={snapshot.shipments}
                      template={EXCEL_TEMPLATES.shipments}
                      requiredFields={['noOrder', 'cnee']}
                      canImport={canImportModule(currentUser, 'data_shipment')}
                      onImport={async (items, summary) =>
                        mutateEndpoint<{
                          shipments: Shipment[];
                          planShipments: PlanShipment[];
                          kepabeanan: KepabeananPib[];
                          activityLogs: CmsDatabaseSnapshot['activityLogs'];
                        }>(
                          '/api/shipments',
                          {
                            items,
                            action: 'UPDATE',
                            details: `Impor Excel: ${summary.added} baru, ${summary.updated} diperbarui`,
                          },
                          (data) =>
                            setSnapshot((prev) => ({
                              ...prev,
                              shipments: data.shipments,
                              planShipments: data.planShipments,
                              kepabeanan: data.kepabeanan,
                              activityLogs: data.activityLogs,
                            }))
                        )
                      }
                    />
                  )}

                  {canAccess('kepabeanan') && (
                    <ExcelDataActions
                      title="Data Kepabeanan (PIB)"
                      description="Ekspor atau impor data kepabeanan, nomor PIB, respon, dan tahapan proses."
                      fileName="kepabeanan"
                      records={snapshot.kepabeanan}
                      template={EXCEL_TEMPLATES.kepabeanan}
                      requiredFields={['noOrder', 'shipmentId']}
                      canImport={canImportModule(currentUser, 'kepabeanan')}
                      onImport={async (items, summary) =>
                        mutateEndpoint<{
                          kepabeanan: KepabeananPib[];
                          shipments: Shipment[];
                          activityLogs: CmsDatabaseSnapshot['activityLogs'];
                        }>(
                          '/api/kepabeanan',
                          {
                            items,
                            action: 'UPDATE',
                            details: `Impor Excel: ${summary.added} baru, ${summary.updated} diperbarui`,
                          },
                          (data) =>
                            setSnapshot((prev) => ({
                              ...prev,
                              kepabeanan: data.kepabeanan,
                              shipments: data.shipments,
                              activityLogs: data.activityLogs,
                            }))
                        )
                      }
                    />
                  )}

                  {(canAccess('generator_surat_jalan') || canAccess('list_surat_jalan')) && (
                    <ExcelDataActions
                      title="Surat Jalan"
                      description="Ekspor daftar surat jalan atau impor data surat jalan dan item pengiriman."
                      fileName="surat-jalan"
                      records={snapshot.suratJalanList}
                      template={EXCEL_TEMPLATES.suratJalan}
                      requiredFields={['noSurat', 'shipmentId']}
                      canImport={canImportModule(
                        currentUser,
                        'generator_surat_jalan',
                        'list_surat_jalan'
                      )}
                      onImport={async (items, summary) =>
                        mutateEndpoint<{
                          suratJalanList: SuratJalan[];
                          activityLogs: CmsDatabaseSnapshot['activityLogs'];
                        }>(
                          '/api/surat-jalan',
                          {
                            items,
                            action: 'UPDATE',
                            details: `Impor Excel: ${summary.added} baru, ${summary.updated} diperbarui`,
                          },
                          (data) =>
                            setSnapshot((prev) => ({
                              ...prev,
                              suratJalanList: data.suratJalanList,
                              activityLogs: data.activityLogs,
                            }))
                        )
                      }
                    />
                  )}

                  {(canAccess('penjualan') || canAccess('rekap_penjualan')) && (
                    <ExcelDataActions
                      title="Invoice"
                      description="Ekspor atau impor data Invoice dan Debit Note beserta nominal serta statusnya."
                      fileName="invoice"
                      records={snapshot.invoices}
                      template={EXCEL_TEMPLATES.invoices}
                      requiredFields={['noInvoice', 'shipmentId']}
                      canImport={canImportModule(
                        currentUser,
                        'penjualan',
                        'rekap_penjualan'
                      )}
                      onImport={async (items, summary) =>
                        mutateEndpoint<{
                          invoices: InvoiceRecord[];
                          shipments: Shipment[];
                          activityLogs: CmsDatabaseSnapshot['activityLogs'];
                        }>(
                          '/api/invoices',
                          {
                            items,
                            action: 'UPDATE',
                            details: `Impor Excel: ${summary.added} baru, ${summary.updated} diperbarui`,
                          },
                          (data) =>
                            setSnapshot((prev) => ({
                              ...prev,
                              invoices: data.invoices,
                              shipments: data.shipments,
                              activityLogs: data.activityLogs,
                            }))
                        )
                      }
                    />
                  )}

                  {canAccess('alamat_gudang') && (
                    <ExcelDataActions
                      title="Alamat Gudang"
                      description="Ekspor master alamat gudang atau impor alamat gudang baru secara massal."
                      fileName="alamat-gudang"
                      records={snapshot.alamatGudang}
                      template={EXCEL_TEMPLATES.alamatGudang}
                      requiredFields={['namaGudang']}
                      canImport={canImportModule(currentUser, 'alamat_gudang')}
                      onImport={async (items, summary) =>
                        mutateEndpoint<{
                          alamatGudang: AlamatGudang[];
                          activityLogs: CmsDatabaseSnapshot['activityLogs'];
                        }>(
                          '/api/alamat-gudang',
                          {
                            items,
                            action: 'UPDATE',
                            details: `Impor Excel: ${summary.added} baru, ${summary.updated} diperbarui`,
                          },
                          (data) =>
                            setSnapshot((prev) => ({
                              ...prev,
                              alamatGudang: data.alamatGudang,
                              activityLogs: data.activityLogs,
                            }))
                        )
                      }
                    />
                  )}

                  {canAccess('alamat_penagihan') && (
                    <ExcelDataActions
                      title="Alamat Penagihan"
                      description="Ekspor master CNEE dan NPWP atau impor alamat penagihan baru."
                      fileName="alamat-penagihan"
                      records={snapshot.alamatPenagihan}
                      template={EXCEL_TEMPLATES.alamatPenagihan}
                      requiredFields={['cnee']}
                      canImport={canImportModule(currentUser, 'alamat_penagihan')}
                      onImport={async (items, summary) =>
                        mutateEndpoint<{
                          alamatPenagihan: AlamatPenagihan[];
                          activityLogs: CmsDatabaseSnapshot['activityLogs'];
                        }>(
                          '/api/alamat-penagihan',
                          {
                            items,
                            action: 'UPDATE',
                            details: `Impor Excel: ${summary.added} baru, ${summary.updated} diperbarui`,
                          },
                          (data) =>
                            setSnapshot((prev) => ({
                              ...prev,
                              alamatPenagihan: data.alamatPenagihan,
                              activityLogs: data.activityLogs,
                            }))
                        )
                      }
                    />
                  )}

                  {canAccess('pembukuan') && (
                    <>
                      <ExcelDataActions
                        title="Transaksi Accounting"
                        description="Ekspor buku transaksi atau impor jurnal, kas, dan laporan accounting."
                        fileName="transaksi-accounting"
                        records={snapshot.accountingEntries || []}
                        template={EXCEL_TEMPLATES.accountingEntries}
                        requiredFields={[
                          'noBukti',
                          'tanggal',
                          'tipe',
                          'kategori',
                          'akunId',
                          'nominal',
                          'statusPembayaran',
                          'pihakTerkait',
                          'metodePembayaran',
                          'uraian',
                        ]}
                        canImport={canImportModule(currentUser, 'pembukuan')}
                        onImport={async (items, summary) =>
                          mutateEndpoint<{
                            accountingEntries: AccountingEntry[];
                            accountingAccounts: AccountingAccount[];
                            invoices: InvoiceRecord[];
                            activityLogs: CmsDatabaseSnapshot['activityLogs'];
                          }>(
                            '/api/accounting',
                            {
                              items,
                              action: 'UPDATE',
                              details: `Impor Excel transaksi: ${summary.added} baru, ${summary.updated} diperbarui`,
                            },
                            (data) =>
                              setSnapshot((prev) => ({
                                ...prev,
                                accountingEntries: data.accountingEntries,
                                accountingAccounts: data.accountingAccounts,
                                invoices: data.invoices,
                                activityLogs: data.activityLogs,
                              }))
                          )
                        }
                      />
                      <ExcelDataActions
                        title="Akun Kas/Bank"
                        description="Ekspor akun kas dan bank atau impor konfigurasi akun accounting."
                        fileName="akun-kas-bank"
                        records={snapshot.accountingAccounts || []}
                        template={EXCEL_TEMPLATES.accountingAccounts}
                        requiredFields={['kodeAkun', 'namaAkun', 'tipe', 'saldoAwal', 'mataUang']}
                        canImport={canImportModule(currentUser, 'pembukuan')}
                        onImport={async (accounts, summary) =>
                          mutateEndpoint<{
                            accountingEntries: AccountingEntry[];
                            accountingAccounts: AccountingAccount[];
                            invoices: InvoiceRecord[];
                            activityLogs: CmsDatabaseSnapshot['activityLogs'];
                          }>(
                            '/api/accounting',
                            {
                              items: snapshot.accountingEntries || [],
                              accounts,
                              action: 'UPDATE',
                              details: `Impor Excel akun: ${summary.added} baru, ${summary.updated} diperbarui`,
                            },
                            (data) =>
                              setSnapshot((prev) => ({
                                ...prev,
                                accountingEntries: data.accountingEntries,
                                accountingAccounts: data.accountingAccounts,
                                invoices: data.invoices,
                                activityLogs: data.activityLogs,
                              }))
                          )
                        }
                      />
                    </>
                  )}
                </div>
              )}

              {activePage === 'dashboard' && canAccess('dashboard') && (
                <DashboardOperational
                  shipments={snapshot.shipments}
                  planShipments={snapshot.planShipments}
                  invoices={snapshot.invoices}
                  activityLogs={snapshot.activityLogs}
                  kepabeanan={snapshot.kepabeanan}
                  onNavigate={handleNavigate}
                />
              )}

              {activePage === 'plan_shipment' && canAccess('plan_shipment') && (
                <PlanShipmentView
                  planShipments={snapshot.planShipments}
                  podOptions={snapshot.settings.shipmentFieldOptions?.pods}
                  userId={currentUser.id}
                  crud={getModuleCrud(currentUser, 'plan_shipment')}
                  onSavePlanShipments={async (nextItems: PlanShipment[], action, details) => {
                    await mutateEndpoint<{
                      planShipments: PlanShipment[];
                      activityLogs: CmsDatabaseSnapshot['activityLogs'];
                    }>('/api/plan-shipments', { items: nextItems, action, details }, (d) =>
                      setSnapshot((prev) => ({
                        ...prev,
                        planShipments: d.planShipments,
                        activityLogs: d.activityLogs,
                      }))
                    );
                  }}
                />
              )}

              {activePage === 'data_shipment' && canAccess('data_shipment') && (
                <DataShipmentView
                  shipments={snapshot.shipments}
                  planShipments={snapshot.planShipments}
                  kepabeanan={snapshot.kepabeanan}
                  fieldOptions={snapshot.settings.shipmentFieldOptions}
                  userId={currentUser.id}
                  crud={getModuleCrud(currentUser, 'data_shipment')}
                  initialStatusFilter={shipmentStatusShortcut}
                  onSaveShipments={async (
                    nextItems: Shipment[],
                    nextPlans: PlanShipment[] | undefined,
                    nextKep: KepabeananPib[] | undefined,
                    action,
                    details
                  ) => {
                    await mutateEndpoint<{
                      shipments: Shipment[];
                      planShipments: PlanShipment[];
                      kepabeanan: KepabeananPib[];
                      activityLogs: CmsDatabaseSnapshot['activityLogs'];
                    }>(
                      '/api/shipments',
                      {
                        items: nextItems,
                        planShipments: nextPlans,
                        kepabeanan: nextKep,
                        action,
                        details,
                      },
                      (d) =>
                        setSnapshot((prev) => ({
                          ...prev,
                          shipments: d.shipments,
                          planShipments: d.planShipments,
                          kepabeanan: d.kepabeanan,
                          activityLogs: d.activityLogs,
                        }))
                    );
                  }}
                  onSaveFieldOptions={async (nextOptions: ShipmentFieldOptions) => {
                    await mutateEndpoint<{
                      settings: CmsSettings;
                      activityLogs: CmsDatabaseSnapshot['activityLogs'];
                    }>(
                      '/api/shipments/field-options',
                      { shipmentFieldOptions: nextOptions },
                      (d) =>
                        setSnapshot((prev) => ({
                          ...prev,
                          settings: d.settings,
                          activityLogs: d.activityLogs,
                        }))
                    );
                  }}
                />
              )}

              {activePage === 'kepabeanan' && canAccess('kepabeanan') && (
                <KepabeananView
                  kepabeanan={snapshot.kepabeanan}
                  shipments={snapshot.shipments}
                  userId={currentUser.id}
                  workTypeOptions={snapshot.settings.shipmentFieldOptions?.workTypes}
                  responOptions={snapshot.settings.kepabeananResponOptions}
                  crud={getModuleCrud(currentUser, 'kepabeanan')}
                  onSaveKepabeanan={async (
                    nextItems: KepabeananPib[],
                    nextShipments: Shipment[] | undefined,
                    action,
                    details
                  ) => {
                    await mutateEndpoint<{
                      kepabeanan: KepabeananPib[];
                      shipments: Shipment[];
                      activityLogs: CmsDatabaseSnapshot['activityLogs'];
                    }>(
                      '/api/kepabeanan',
                      { items: nextItems, shipments: nextShipments, action, details },
                      (d) =>
                        setSnapshot((prev) => ({
                          ...prev,
                          kepabeanan: d.kepabeanan,
                          shipments: d.shipments,
                          activityLogs: d.activityLogs,
                        }))
                    );
                  }}
                  onSaveResponOptions={async (nextResponOptions: string[]) => {
                    await mutateEndpoint<{
                      settings: CmsSettings;
                      activityLogs: CmsDatabaseSnapshot['activityLogs'];
                    }>(
                      '/api/kepabeanan/respon-options',
                      { options: nextResponOptions },
                      (d) =>
                        setSnapshot((prev) => ({
                          ...prev,
                          settings: d.settings,
                          activityLogs: d.activityLogs,
                        }))
                    );
                  }}
                />
              )}

              {(activePage === 'generator_surat_jalan' ||
                activePage === 'list_surat_jalan') &&
                (canAccess('generator_surat_jalan') || canAccess('list_surat_jalan')) && (
                  <SuratJalanView
                    mode={activePage === 'generator_surat_jalan' ? 'generator' : 'list'}
                    settings={snapshot.settings}
                    shipments={snapshot.shipments}
                    alamatGudang={snapshot.alamatGudang}
                    suratJalanList={snapshot.suratJalanList}
                    currentUserName={currentUser.name}
                    generatorCrud={getModuleCrud(currentUser, 'generator_surat_jalan')}
                    listCrud={getModuleCrud(currentUser, 'list_surat_jalan')}
                    onSwitchMode={(m) =>
                      setActivePage(m === 'generator' ? 'generator_surat_jalan' : 'list_surat_jalan')
                    }
                    onSaveSuratJalanList={async (nextItems: SuratJalan[], action, details) => {
                      await mutateEndpoint<{
                        suratJalanList: SuratJalan[];
                        activityLogs: CmsDatabaseSnapshot['activityLogs'];
                      }>('/api/surat-jalan', { items: nextItems, action, details }, (d) =>
                        setSnapshot((prev) => ({
                          ...prev,
                          suratJalanList: d.suratJalanList,
                          activityLogs: d.activityLogs,
                        }))
                      );
                    }}
                  />
                )}

              {(activePage === 'penjualan' || activePage === 'rekap_penjualan') &&
                (canAccess('penjualan') || canAccess('rekap_penjualan')) && (
                  <FinanceInvoiceView
                    mode={activePage === 'penjualan' ? 'generator' : 'list'}
                    settings={snapshot.settings}
                    shipments={snapshot.shipments}
                    planShipments={snapshot.planShipments}
                    alamatPenagihan={snapshot.alamatPenagihan}
                    alamatGudang={snapshot.alamatGudang}
                    invoices={snapshot.invoices}
                    currentUserName={currentUser.name}
                    generatorCrud={getModuleCrud(currentUser, 'penjualan')}
                    listCrud={getModuleCrud(currentUser, 'rekap_penjualan')}
                    onSwitchMode={(m) =>
                      setActivePage(m === 'generator' ? 'penjualan' : 'rekap_penjualan')
                    }
                    onSaveInvoices={async (
                      nextItems: InvoiceRecord[],
                      nextShipments: Shipment[] | undefined,
                      action,
                      details
                    ) => {
                      await mutateEndpoint<{
                        invoices: InvoiceRecord[];
                        shipments: Shipment[];
                        activityLogs: CmsDatabaseSnapshot['activityLogs'];
                      }>(
                        '/api/invoices',
                        { items: nextItems, shipments: nextShipments, action, details },
                        (d) =>
                          setSnapshot((prev) => ({
                            ...prev,
                            invoices: d.invoices,
                            shipments: d.shipments,
                            activityLogs: d.activityLogs,
                          }))
                      );
                    }}
                    onSaveTaxOptions={async (nextTaxOptions: InvoiceTaxOptions) => {
                      await mutateEndpoint<{
                        settings: CmsSettings;
                        activityLogs: CmsDatabaseSnapshot['activityLogs'];
                      }>(
                        '/api/invoices/tax-options',
                        { invoiceTaxOptions: nextTaxOptions },
                        (d) =>
                          setSnapshot((prev) => ({
                            ...prev,
                            settings: d.settings,
                            activityLogs: d.activityLogs,
                          }))
                      );
                    }}
                    onSaveNoteOptions={async (nextNoteOptions: InvoiceNoteOptions) => {
                      await mutateEndpoint<{
                        settings: CmsSettings;
                        activityLogs: CmsDatabaseSnapshot['activityLogs'];
                      }>(
                        '/api/invoices/note-options',
                        { invoiceNoteOptions: nextNoteOptions },
                        (d) =>
                          setSnapshot((prev) => ({
                            ...prev,
                            settings: d.settings,
                            activityLogs: d.activityLogs,
                          }))
                      );
                    }}
                    onSaveServiceOptions={async (nextServiceOptions: InvoiceServiceOptions) => {
                      await mutateEndpoint<{
                        settings: CmsSettings;
                        activityLogs: CmsDatabaseSnapshot['activityLogs'];
                      }>(
                        '/api/invoices/service-options',
                        { invoiceServiceOptions: nextServiceOptions },
                        (d) =>
                          setSnapshot((prev) => ({
                            ...prev,
                            settings: d.settings,
                            activityLogs: d.activityLogs,
                          }))
                      );
                    }}
                  />
                )}

              {(activePage === 'pembelian' || activePage === 'rekap_pembelian') &&
                (canAccess('pembelian') || canAccess('rekap_pembelian')) && (
                  <FinanceInvoiceView
                    mode={activePage === 'pembelian' ? 'generator' : 'list'}
                    variant="PURCHASE"
                    settings={snapshot.settings}
                    shipments={snapshot.shipments}
                    planShipments={snapshot.planShipments}
                    alamatPenagihan={snapshot.alamatPenagihan}
                    alamatGudang={snapshot.alamatGudang}
                    invoices={snapshot.invoices}
                    currentUserName={currentUser.name}
                    generatorCrud={getModuleCrud(currentUser, 'pembelian')}
                    listCrud={getModuleCrud(currentUser, 'rekap_pembelian')}
                    onSwitchMode={(m) =>
                      setActivePage(m === 'generator' ? 'pembelian' : 'rekap_pembelian')
                    }
                    onSaveInvoices={async (
                      nextItems: InvoiceRecord[],
                      nextShipments: Shipment[] | undefined,
                      action,
                      details
                    ) => {
                      await mutateEndpoint<{
                        invoices: InvoiceRecord[];
                        shipments: Shipment[];
                        activityLogs: CmsDatabaseSnapshot['activityLogs'];
                      }>(
                        '/api/invoices',
                        { items: nextItems, shipments: nextShipments, action, details },
                        (d) =>
                          setSnapshot((prev) => ({
                            ...prev,
                            invoices: d.invoices,
                            shipments: d.shipments,
                            activityLogs: d.activityLogs,
                          }))
                      );
                    }}
                    onSaveTaxOptions={async (nextTaxOptions: InvoiceTaxOptions) => {
                      await mutateEndpoint<{
                        settings: CmsSettings;
                        activityLogs: CmsDatabaseSnapshot['activityLogs'];
                      }>(
                        '/api/invoices/tax-options',
                        { invoiceTaxOptions: nextTaxOptions },
                        (d) =>
                          setSnapshot((prev) => ({
                            ...prev,
                            settings: d.settings,
                            activityLogs: d.activityLogs,
                          }))
                      );
                    }}
                    onSaveNoteOptions={async (nextNoteOptions: InvoiceNoteOptions) => {
                      await mutateEndpoint<{
                        settings: CmsSettings;
                        activityLogs: CmsDatabaseSnapshot['activityLogs'];
                      }>(
                        '/api/invoices/note-options',
                        { invoiceNoteOptions: nextNoteOptions },
                        (d) =>
                          setSnapshot((prev) => ({
                            ...prev,
                            settings: d.settings,
                            activityLogs: d.activityLogs,
                          }))
                      );
                    }}
                    onSaveServiceOptions={async (nextServiceOptions: InvoiceServiceOptions) => {
                      await mutateEndpoint<{
                        settings: CmsSettings;
                        activityLogs: CmsDatabaseSnapshot['activityLogs'];
                      }>(
                        '/api/invoices/service-options',
                        { invoiceServiceOptions: nextServiceOptions },
                        (d) =>
                          setSnapshot((prev) => ({
                            ...prev,
                            settings: d.settings,
                            activityLogs: d.activityLogs,
                          }))
                      );
                    }}
                  />
                )}

              {activePage === 'alamat_gudang' && canAccess('alamat_gudang') && (
                <AlamatGudangView
                  items={snapshot.alamatGudang}
                  crud={getModuleCrud(currentUser, 'alamat_gudang')}
                  onSave={async (next: AlamatGudang[], action, details) => {
                    await mutateEndpoint<{
                      alamatGudang: AlamatGudang[];
                      activityLogs: CmsDatabaseSnapshot['activityLogs'];
                    }>('/api/alamat-gudang', { items: next, action, details }, (d) =>
                      setSnapshot((prev) => ({
                        ...prev,
                        alamatGudang: d.alamatGudang,
                        activityLogs: d.activityLogs,
                      }))
                    );
                  }}
                />
              )}

              {activePage === 'alamat_penagihan' && canAccess('alamat_penagihan') && (
                <AlamatPenagihanView
                  items={snapshot.alamatPenagihan}
                  crud={getModuleCrud(currentUser, 'alamat_penagihan')}
                  onSave={async (next: AlamatPenagihan[], action, details) => {
                    await mutateEndpoint<{
                      alamatPenagihan: AlamatPenagihan[];
                      activityLogs: CmsDatabaseSnapshot['activityLogs'];
                    }>('/api/alamat-penagihan', { items: next, action, details }, (d) =>
                      setSnapshot((prev) => ({
                        ...prev,
                        alamatPenagihan: d.alamatPenagihan,
                        activityLogs: d.activityLogs,
                      }))
                    );
                  }}
                />
              )}

              {activePage === 'dashboard_pembukuan' && canAccess('dashboard_pembukuan') && (
                <AccountingDashboardView
                  accounts={snapshot.accountingAccounts || []}
                  entries={snapshot.accountingEntries || []}
                  shipments={snapshot.shipments}
                  invoices={snapshot.invoices}
                  currentUser={currentUser}
                  users={users}
                  authToken={authToken}
                  canOpenPembukuan={canAccess('pembukuan')}
                  onNavigate={(p) => handleNavigate(p)}
                  onUsersUpdated={setUsers}
                />
              )}

              {activePage === 'pembukuan' && canAccess('pembukuan') && (
                <PembukuanView
                  accounts={snapshot.accountingAccounts || []}
                  entries={snapshot.accountingEntries || []}
                  shipments={snapshot.shipments}
                  invoices={snapshot.invoices}
                  currentUserName={currentUser.name}
                  crud={getModuleCrud(currentUser, 'pembukuan')}
                  canUpdateInvoice={
                    getModuleCrud(currentUser, 'rekap_penjualan').update ||
                    getModuleCrud(currentUser, 'penjualan').update
                  }
                  onSaveAccounting={async (
                    nextEntries: AccountingEntry[],
                    nextAccounts: AccountingAccount[] | undefined,
                    nextInvoices: InvoiceRecord[] | undefined,
                    action,
                    details
                  ) => {
                    await mutateEndpoint<{
                      accountingEntries: AccountingEntry[];
                      accountingAccounts: AccountingAccount[];
                      invoices: InvoiceRecord[];
                      activityLogs: CmsDatabaseSnapshot['activityLogs'];
                    }>(
                      '/api/accounting',
                      {
                        items: nextEntries,
                        accounts: nextAccounts,
                        invoices: nextInvoices,
                        action,
                        details,
                      },
                      (d) =>
                        setSnapshot((prev) => ({
                          ...prev,
                          accountingEntries: d.accountingEntries,
                          accountingAccounts: d.accountingAccounts,
                          invoices: d.invoices,
                          activityLogs: d.activityLogs,
                        }))
                    );
                  }}
                />
              )}

              {accountingSheetKey && canAccess(accountingSheetKey) && (
                <Suspense
                  fallback={
                    <div className="p-10 text-center text-xs text-slate-500">
                      Memuat sheet akuntansi…
                    </div>
                  }
                >
                  {(accountingSheetKey === 'acc_coa' ||
                    accountingSheetKey === 'acc_customer' ||
                    accountingSheetKey === 'acc_vendor') && (
                    <AccountingMasterView
                      sheet={accountingSheetKey}
                      config={accountingConfig}
                      crud={getModuleCrud(currentUser, accountingSheetKey)}
                      onSaveCoa={async (next, action, details) => {
                        await mutateEndpoint<{
                          accounting: AccountingConfig;
                          activityLogs: CmsDatabaseSnapshot['activityLogs'];
                        }>('/api/accounting/config', { config: { coa: next }, action, details }, (d) =>
                          setSnapshot((prev) => ({
                            ...prev,
                            accounting: d.accounting,
                            activityLogs: d.activityLogs,
                          }))
                        );
                      }}
                      onSaveParty={async (kind, next, action, details) => {
                        await mutateEndpoint<{
                          accounting: AccountingConfig;
                          activityLogs: CmsDatabaseSnapshot['activityLogs'];
                        }>(
                          '/api/accounting/config',
                          {
                            config: kind === 'CUSTOMER' ? { customers: next } : { vendors: next },
                            action,
                            details,
                          },
                          (d) =>
                            setSnapshot((prev) => ({
                              ...prev,
                              accounting: d.accounting,
                              activityLogs: d.activityLogs,
                            }))
                        );
                      }}
                    />
                  )}

                  {(accountingSheetKey === 'acc_sales_invoice' ||
                    accountingSheetKey === 'acc_purchase_invoice' ||
                    accountingSheetKey === 'acc_kas_bank') && (
                    <AccountingTransactionView
                      sheet={accountingSheetKey}
                      config={accountingConfig}
                      settings={snapshot.settings}
                      shipments={snapshot.shipments}
                      planShipments={snapshot.planShipments}
                      alamatPenagihan={snapshot.alamatPenagihan}
                      alamatGudang={snapshot.alamatGudang}
                      invoices={snapshot.invoices}
                      currentUserName={currentUser.name}
                      generatorCrud={mergeModuleCrud(currentUser, [
                        accountingSheetKey === 'acc_sales_invoice' ? 'penjualan' : 'pembelian',
                        accountingSheetKey === 'acc_sales_invoice'
                          ? 'acc_sales_invoice'
                          : 'acc_purchase_invoice',
                      ])}
                      listCrud={mergeModuleCrud(currentUser, [
                        accountingSheetKey === 'acc_sales_invoice'
                          ? 'rekap_penjualan'
                          : 'rekap_pembelian',
                        accountingSheetKey === 'acc_sales_invoice'
                          ? 'acc_sales_invoice'
                          : 'acc_purchase_invoice',
                      ])}
                      crud={getModuleCrud(currentUser, accountingSheetKey)}
                      onSaveInvoices={async (nextItems, nextShipments, action, details) => {
                        await mutateEndpoint<{
                          invoices: InvoiceRecord[];
                          shipments: Shipment[];
                          activityLogs: CmsDatabaseSnapshot['activityLogs'];
                        }>(
                          '/api/invoices',
                          {
                            items: nextItems,
                            shipments: nextShipments,
                            action,
                            details,
                          },
                          (d) =>
                            setSnapshot((prev) => ({
                              ...prev,
                              invoices: d.invoices,
                              shipments: d.shipments,
                              activityLogs: d.activityLogs,
                            }))
                        );
                      }}
                      onSaveTaxOptions={async (nextTaxOptions) => {
                        await mutateEndpoint<{
                          settings: CmsSettings;
                          activityLogs: CmsDatabaseSnapshot['activityLogs'];
                        }>('/api/invoices/tax-options', { invoiceTaxOptions: nextTaxOptions }, (d) =>
                          setSnapshot((prev) => ({
                            ...prev,
                            settings: d.settings,
                            activityLogs: d.activityLogs,
                          }))
                        );
                      }}
                      onSaveNoteOptions={async (nextNoteOptions) => {
                        await mutateEndpoint<{
                          settings: CmsSettings;
                          activityLogs: CmsDatabaseSnapshot['activityLogs'];
                        }>('/api/invoices/note-options', { invoiceNoteOptions: nextNoteOptions }, (d) =>
                          setSnapshot((prev) => ({
                            ...prev,
                            settings: d.settings,
                            activityLogs: d.activityLogs,
                          }))
                        );
                      }}
                      onSaveServiceOptions={async (nextServiceOptions) => {
                        await mutateEndpoint<{
                          settings: CmsSettings;
                          activityLogs: CmsDatabaseSnapshot['activityLogs'];
                        }>('/api/invoices/service-options', { invoiceServiceOptions: nextServiceOptions }, (d) =>
                          setSnapshot((prev) => ({
                            ...prev,
                            settings: d.settings,
                            activityLogs: d.activityLogs,
                          }))
                        );
                      }}
                      onSaveCashBank={async (next, action, details) => {                        await mutateEndpoint<{
                          accounting: AccountingConfig;
                          activityLogs: CmsDatabaseSnapshot['activityLogs'];
                        }>(
                          '/api/accounting/config',
                          { config: { cashBank: next }, action, details },
                          (d) =>
                            setSnapshot((prev) => ({
                              ...prev,
                              accounting: d.accounting,
                              activityLogs: d.activityLogs,
                            }))
                        );
                      }}
                    />
                  )}

                  {accountingSheetKey === 'acc_jurnal_umum' && (
                    <AccountingJournalView
                      config={accountingConfig}
                      invoices={snapshot.invoices}
                      crud={getModuleCrud(currentUser, 'acc_jurnal_umum')}
                      onSaveJournals={async (next, action, details) => {
                        await mutateEndpoint<{
                          accounting: AccountingConfig;
                          activityLogs: CmsDatabaseSnapshot['activityLogs'];
                        }>(
                          '/api/accounting/config',
                          { config: { journals: next }, action, details },
                          (d) =>
                            setSnapshot((prev) => ({
                              ...prev,
                              accounting: d.accounting,
                              activityLogs: d.activityLogs,
                            }))
                        );
                      }}
                    />
                  )}

                  {(accountingSheetKey === 'acc_buku_besar' ||
                    accountingSheetKey === 'acc_rekap_hpp' ||
                    accountingSheetKey === 'acc_neraca_lajur' ||
                    accountingSheetKey === 'acc_laba_rugi' ||
                    accountingSheetKey === 'acc_neraca' ||
                    accountingSheetKey === 'acc_rekonsiliasi_fiskal' ||
                    accountingSheetKey === 'acc_laporan_pajak') && (
                    <AccountingReportView
                      sheet={accountingSheetKey}
                      config={accountingConfig}
                      invoices={snapshot.invoices}
                    />
                  )}

                  {accountingSheetKey === 'acc_pengaturan' && (
                    <AccountingSettingsView
                      config={accountingConfig}
                      crud={getModuleCrud(currentUser, 'acc_pengaturan')}
                      onSave={async (patch, details) => {
                        await mutateEndpoint<{
                          accounting: AccountingConfig;
                          activityLogs: CmsDatabaseSnapshot['activityLogs'];
                        }>('/api/accounting/config', { config: patch, details }, (d) =>
                          setSnapshot((prev) => ({
                            ...prev,
                            accounting: d.accounting,
                            activityLogs: d.activityLogs,
                          }))
                        );
                      }}
                    />
                  )}
                </Suspense>
              )}

              {activePage === 'manajemen_user' && currentUser.role === 'super_admin' && (
                <UserManagementView
                  users={users}
                  currentUserId={currentUser.id}
                  authToken={authToken}
                  onUsersUpdated={setUsers}
                  onRefreshUsers={refreshUsers}
                  onSessionExpired={handleSessionExpired}
                />
              )}

              {activePage === 'pengaturan_cms' && currentUser.role === 'super_admin' && (
                <CmsSettingsView
                  settings={snapshot.settings}
                  snapshot={snapshot}
                  authToken={authToken}
                  onSaveSettings={async (nextSettings) => {
                    await mutateEndpoint<{
                      settings: CmsSettings;
                      activityLogs: CmsDatabaseSnapshot['activityLogs'];
                    }>('/api/settings', nextSettings as unknown as Record<string, unknown>, (d) => {
                      document.title = d.settings.appTitle || 'BOKATRANS CMS';
                      setSnapshot((prev) => ({
                        ...prev,
                        settings: d.settings,
                        activityLogs: d.activityLogs,
                      }));
                    });
                  }}
                />
              )}
            </Suspense>
          )}
        </main>
      </div>

      {/* FOOTER (Bagian Bawah): Tetap diam di bawah layar (tidak ikut bergeser saat scroll) + Text Berjalan ETA < 4 Hari */}
      <footer className="no-print fixed bottom-0 inset-x-0 z-30 w-full bg-slate-900 border-t border-slate-800 text-amber-300 h-10 flex items-center overflow-hidden eta-marquee-container">
        <div className="bg-amber-600 text-slate-950 font-display font-bold text-[11px] px-3.5 h-full flex items-center shrink-0 tracking-wide">
          ALERT ETA &lt; 4 HARI ({etaAlerts.length})
        </div>
        <div className="flex-1 min-w-0 overflow-hidden">
          <div
            className={`eta-marquee-track font-mono text-xs ${
              etaAlerts.length > 3 ? 'eta-marquee-track-slow' : ''
            }`}
          >
            <span className="shrink-0 pr-12">{etaMarqueeText} &nbsp; ◆</span>
            <span className="shrink-0 pr-12" aria-hidden="true">
              {etaMarqueeText} &nbsp; ◆
            </span>
            <span className="shrink-0 pr-12" aria-hidden="true">
              {etaMarqueeText} &nbsp; ◆
            </span>
            <span className="shrink-0 pr-12" aria-hidden="true">
              {etaMarqueeText} &nbsp; ◆
            </span>
          </div>
        </div>
      </footer>

      {showHeaderLinksModal && currentUser.role === 'super_admin' && (
        <HeaderQuickLinksModal
          links={headerQuickLinks}
          onClose={() => setShowHeaderLinksModal(false)}
          onSave={async (nextLinks) => {
            await mutateEndpoint<{
              settings: CmsSettings;
              activityLogs: CmsDatabaseSnapshot['activityLogs'];
            }>(
              '/api/settings/header-quick-links',
              { headerQuickLinks: nextLinks },
              (d) =>
                setSnapshot((prev) => ({
                  ...prev,
                  settings: d.settings,
                  activityLogs: d.activityLogs,
                }))
            );
          }}
        />
      )}

      {showTrackingLinksModal && currentUser.role === 'super_admin' && (
        <TrackingLinksModal
          links={trackingLinks}
          onClose={() => setShowTrackingLinksModal(false)}
          onSave={async (nextLinks) => {
            await mutateEndpoint<{
              settings: CmsSettings;
              activityLogs: CmsDatabaseSnapshot['activityLogs'];
            }>(
              '/api/settings/shipment-tracking-links',
              { shipmentTrackingLinks: nextLinks },
              (d) =>
                setSnapshot((prev) => ({
                  ...prev,
                  settings: d.settings,
                  activityLogs: d.activityLogs,
                }))
            );
          }}
        />
      )}
    </div>
  );
}
