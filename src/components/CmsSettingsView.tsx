import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Database,
  Download,
  FileCode,
  HardDrive,
  RefreshCw,
  Save,
  Server,
  Settings,
} from 'lucide-react';
import type { CmsDatabaseSnapshot, CmsSettings } from '../types.ts';
import { GOOGLE_APPS_SCRIPT_CODE, RELATIONAL_SCHEMA } from '../utils/gasTemplate.ts';
import { buildStandaloneHtmlBundle } from '../utils/htmlExporter.ts';
import { MYSQL_SCHEMA_SQL_TEXT, MYSQL_TABLES_DOC } from '../utils/mysqlSchema.ts';

interface DatabaseStatusResponse {
  driver: 'mysql' | 'json';
  connected: boolean;
  fallbackActive?: boolean;
  hostMasked?: string;
  port?: number;
  database?: string;
  ssl?: boolean;
  dataFilePath?: string;
  tables: Record<string, number>;
  error?: string;
}

interface CmsSettingsViewProps {
  settings: CmsSettings;
  snapshot: CmsDatabaseSnapshot;
  authToken: string;
  onSaveSettings: (next: CmsSettings) => Promise<void>;
  onSyncLogsUpdated?: () => Promise<void>;
}

export const CmsSettingsView: React.FC<CmsSettingsViewProps> = ({
  settings,
  snapshot,
  authToken,
  onSaveSettings,
  onSyncLogsUpdated,
}) => {
  const [activeTab, setActiveTab] = useState<'branding' | 'googlesheet' | 'cpanel_mysql' | 'export'>('branding');
  const [form, setForm] = useState<CmsSettings>({ ...settings });
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);
  const [syncStatus, setSyncStatus] = useState<string>('');
  const [syncError, setSyncError] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [dbStatus, setDbStatus] = useState<DatabaseStatusResponse | null>(null);
  const [dbLoading, setDbLoading] = useState(false);
  const [includeUsersInSql, setIncludeUsersInSql] = useState(true);

  const loadDbStatus = useCallback(async () => {
    if (!authToken) return;
    setDbLoading(true);
    try {
      const res = await fetch('/api/database/status', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        const data = (await res.json()) as DatabaseStatusResponse;
        setDbStatus(data);
      }
    } catch {
      // ignore transient error
    } finally {
      setDbLoading(false);
    }
  }, [authToken]);

  useEffect(() => {
    if (activeTab === 'cpanel_mysql') {
      loadDbStatus();
    }
  }, [activeTab, loadDbStatus]);

  useEffect(() => {
    setForm((prev) => ({
      ...settings,
      gasWebAppUrl: prev.gasWebAppUrl !== settings.gasWebAppUrl && busy ? prev.gasWebAppUrl : settings.gasWebAppUrl,
    }));
  }, [settings, busy]);

  async function saveGeneralSettings(nextForm: CmsSettings) {
    const {
      shipmentFieldOptions: _omitOptions,
      customShipmentColumns: _omitCols,
      invoiceTaxOptions: _omitTaxOptions,
      ...generalPayload
    } = nextForm;
    await onSaveSettings(generalPayload as CmsSettings);
  }

  async function handleSaveBranding(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await saveGeneralSettings(form);
      setSyncStatus('Pengaturan CMS & Kop Surat berhasil disimpan.');
      setSyncError('');
    } catch (err) {
      setSyncError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function handleUploadLogo(
    e: React.ChangeEvent<HTMLInputElement>,
    field: 'appLogoUrl' | 'kopLogoUrl' | 'companyStampUrl'
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 500 * 1024) {
      setSyncError('Ukuran file gambar maksimal 500KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setForm((prev) => ({ ...prev, [field]: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleGoogleSheetAction(mode: 'ping' | 'push') {
    setBusy(true);
    setSyncStatus('');
    setSyncError('');
    try {
      await saveGeneralSettings(form);
      const res = await fetch('/api/sheets/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ url: form.gasWebAppUrl, mode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSyncError(data.error || 'Gagal terhubung ke Google Apps Script.');
        return;
      }
      setSyncStatus(
        mode === 'ping'
          ? `Koneksi Apps Script OK (Status ${data.status}): ${data.response}`
          : `Berhasil menyinkronkan seluruh 15 tabel relasional ke Google Sheet!`
      );
      if (onSyncLogsUpdated) await onSyncLogsUpdated();
    } catch {
      setSyncError('Terjadi kesalahan jaringan saat menghubungi proxy server.');
    } finally {
      setBusy(false);
    }
  }

  function handleCopyAppsScript() {
    navigator.clipboard.writeText(GOOGLE_APPS_SCRIPT_CODE);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  }

  function handleDownloadAppsScript() {
    const blob = new Blob([GOOGLE_APPS_SCRIPT_CODE], { type: 'text/javascript;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Code.gs';
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleDownloadStandaloneHtml() {
    const html = buildStandaloneHtmlBundle(snapshot);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'bokatrans-cms-standalone.html';
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleTestDatabaseConnection() {
    setDbLoading(true);
    setSyncStatus('');
    setSyncError('');
    try {
      const res = await fetch('/api/database/test', {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      if (!res.ok || data.ok === false) {
        setSyncError(data.message || data.error || 'Gagal menguji koneksi database.');
      } else {
        setSyncStatus(data.message || 'Status database sehat.');
      }
      await loadDbStatus();
    } catch {
      setSyncError('Terjadi kesalahan jaringan saat memeriksa koneksi database.');
    } finally {
      setDbLoading(false);
    }
  }

  async function handleDownloadMysqlDump() {
    setBusy(true);
    setSyncStatus('');
    setSyncError('');
    try {
      const res = await fetch(
        `/api/database/export-sql?includeUsers=${includeUsersInSql ? '1' : '0'}`,
        {
          headers: { Authorization: `Bearer ${authToken}` },
        }
      );
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        setSyncError(errData.error || 'Gagal mengekspor file SQL.');
        return;
      }
      const sqlText = await res.text();
      const blob = new Blob([sqlText], { type: 'application/sql;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'bokatrans-cpanel-mysql.sql';
      a.click();
      URL.revokeObjectURL(url);
      setSyncStatus('File bokatrans-cpanel-mysql.sql siap di-import ke phpMyAdmin cPanel.');
    } catch {
      setSyncError('Gagal mengunduh dump SQL dari server.');
    } finally {
      setBusy(false);
    }
  }

  function handleCopyMysqlSchema() {
    navigator.clipboard.writeText(MYSQL_SCHEMA_SQL_TEXT);
    setCopiedSql(true);
    setTimeout(() => setCopiedSql(false), 2000);
  }

  function handleDownloadMysqlSchemaOnly() {
    const blob = new Blob([MYSQL_SCHEMA_SQL_TEXT], { type: 'application/sql;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'bokatrans-schema.sql';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
            Pengaturan CMS &amp; Integrasi Database
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Kustomisasi identitas perusahaan, Google Sheet Sync, MySQL cPanel, dan ekspor 1-file HTML
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
          <button
            type="button"
            onClick={() => setActiveTab('branding')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'branding' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Branding &amp; Kop Surat
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('googlesheet')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'googlesheet' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Google Sheet &amp; Apps Script
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('cpanel_mysql')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'cpanel_mysql' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            cPanel &amp; MySQL
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('export')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'export' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Export 1-File HTML SPA
          </button>
        </div>
      </div>

      {syncStatus && (
        <div className="px-4 py-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg text-xs font-medium">
          {syncStatus}
        </div>
      )}
      {syncError && (
        <div className="px-4 py-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-xs font-medium">
          {syncError}
        </div>
      )}

      {/* TAB 1: BRANDING & KOP SURAT */}
      {activeTab === 'branding' && (
        <form
          onSubmit={handleSaveBranding}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 text-xs max-w-4xl"
        >
          <div className="flex items-center gap-2 font-display text-base font-bold text-slate-900 border-b border-slate-200 pb-3">
            <Settings className="w-4 h-4 text-blue-700" />
            <span>Identitas Header Aplikasi &amp; Kop Surat Jalan / Invoice</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Judul Aplikasi (Header)
              </label>
              <input
                type="text"
                required
                value={form.appTitle}
                onChange={(e) => setForm({ ...form, appTitle: e.target.value })}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 font-semibold"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Logo Aplikasi Header (URL atau Upload Gambar)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={form.appLogoUrl}
                  onChange={(e) => setForm({ ...form, appLogoUrl: e.target.value })}
                  placeholder="https://... atau upload file"
                  className="flex-1 border border-slate-300 rounded-lg px-3 py-2"
                />
                <label className="px-3 py-2 border border-slate-300 rounded-lg bg-slate-50 hover:bg-slate-100 cursor-pointer font-semibold whitespace-nowrap">
                  Upload
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleUploadLogo(e, 'appLogoUrl')}
                  />
                </label>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Nama Perusahaan (Kop Surat Jalan &amp; Invoice)
              </label>
              <input
                type="text"
                required
                value={form.companyName}
                onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 font-semibold"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Logo Kop Surat (URL atau Upload Gambar)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={form.kopLogoUrl}
                  onChange={(e) => setForm({ ...form, kopLogoUrl: e.target.value })}
                  placeholder="https://... atau upload file"
                  className="flex-1 border border-slate-300 rounded-lg px-3 py-2"
                />
                <label className="px-3 py-2 border border-slate-300 rounded-lg bg-slate-50 hover:bg-slate-100 cursor-pointer font-semibold whitespace-nowrap">
                  Upload
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleUploadLogo(e, 'kopLogoUrl')}
                  />
                </label>
              </div>
            </div>

            <div className="md:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">
                Alamat Perusahaan (Kop Surat)
              </label>
              <textarea
                rows={2}
                required
                value={form.companyAddress}
                onChange={(e) => setForm({ ...form, companyAddress: e.target.value })}
                className="w-full border border-slate-300 rounded-lg px-3 py-2"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Telepon Kantor</label>
              <input
                type="text"
                value={form.companyPhone}
                onChange={(e) => setForm({ ...form, companyPhone: e.target.value })}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Email &amp; NPWP</label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="email"
                  value={form.companyEmail}
                  onChange={(e) => setForm({ ...form, companyEmail: e.target.value })}
                  placeholder="Email"
                  className="border border-slate-300 rounded-lg px-3 py-2"
                />
                <input
                  type="text"
                  value={form.companyNpwp}
                  onChange={(e) => setForm({ ...form, companyNpwp: e.target.value })}
                  placeholder="NPWP"
                  className="border border-slate-300 rounded-lg px-3 py-2 font-mono"
                />
              </div>
            </div>

            <div className="md:col-span-2 pt-3 border-t border-slate-200">
              <div className="font-display font-bold text-xs text-slate-900 uppercase tracking-wide mb-3">
                Informasi Bank &amp; Stempel Perusahaan (Default Invoice)
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Bank Company Name
                  </label>
                  <input
                    type="text"
                    value={form.bankCompanyName || ''}
                    onChange={(e) => setForm({ ...form, bankCompanyName: e.target.value })}
                    placeholder={form.companyName}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Bank Name</label>
                  <input
                    type="text"
                    value={form.bankName || ''}
                    onChange={(e) => setForm({ ...form, bankName: e.target.value })}
                    placeholder="Contoh: Bank Mandiri KCP Sunter"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Bank Address</label>
                  <input
                    type="text"
                    value={form.bankAddress || ''}
                    onChange={(e) => setForm({ ...form, bankAddress: e.target.value })}
                    placeholder="Alamat cabang bank"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Account Number</label>
                  <input
                    type="text"
                    value={form.bankAccountNumber || ''}
                    onChange={(e) => setForm({ ...form, bankAccountNumber: e.target.value })}
                    placeholder="Nomor rekening"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Stempel Perusahaan Default (URL atau Upload Gambar PNG)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={form.companyStampUrl || ''}
                      onChange={(e) => setForm({ ...form, companyStampUrl: e.target.value })}
                      placeholder="https://... atau upload file stempel transparan"
                      className="flex-1 border border-slate-300 rounded-lg px-3 py-2"
                    />
                    <label className="px-3 py-2 border border-slate-300 rounded-lg bg-slate-50 hover:bg-slate-100 cursor-pointer font-semibold whitespace-nowrap">
                      Upload
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleUploadLogo(e, 'companyStampUrl')}
                      />
                    </label>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 flex justify-end">
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2.5 bg-blue-700 hover:bg-blue-800 text-white rounded-lg font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>Simpan Pengaturan CMS</span>
            </button>
          </div>
        </form>
      )}

      {/* TAB 2: GOOGLE SHEET & APPS SCRIPT */}
      {activeTab === 'googlesheet' && (
        <div className="space-y-6">
          {/* Connector Box */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-xs">
            <div className="flex items-center gap-2 font-display text-base font-bold text-slate-900">
              <Database className="w-4 h-4 text-blue-700" />
              <span>Koneksi Langsung Google Apps Script Web App</span>
            </div>
            <div className="flex flex-col md:flex-row gap-3">
              <input
                type="url"
                value={form.gasWebAppUrl}
                onChange={(e) => setForm({ ...form, gasWebAppUrl: e.target.value })}
                placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                className="flex-1 border border-slate-300 rounded-lg px-3.5 py-2.5 font-mono"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => handleGoogleSheetAction('ping')}
                className="px-4 py-2.5 border border-slate-300 hover:bg-slate-50 rounded-lg font-semibold cursor-pointer whitespace-nowrap"
              >
                Tes Koneksi
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleGoogleSheetAction('push')}
                className="px-4 py-2.5 bg-blue-700 hover:bg-blue-800 text-white rounded-lg font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Sinkronkan Semua Data ke Sheet</span>
              </button>
            </div>
            <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                <input
                  type="checkbox"
                  checked={form.autoSyncGoogleSheet !== false}
                  onChange={(e) =>
                    setForm({ ...form, autoSyncGoogleSheet: e.target.checked })
                  }
                  className="w-4 h-4 rounded border-slate-300 text-blue-700 cursor-pointer"
                />
                <span className="font-semibold">
                  Sinkronisasi Otomatis ke Google Sheet setiap ada perubahan data (Shipment, PIB,
                  Invoice, Surat Jalan, Pembukuan, User)
                </span>
              </label>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setSyncStatus('');
                  setSyncError('');
                  try {
                    await saveGeneralSettings(form);
                    setSyncStatus('Konfigurasi Google Sheet & sinkronisasi otomatis berhasil disimpan.');
                  } catch (err) {
                    setSyncError((err as Error).message);
                  } finally {
                    setBusy(false);
                  }
                }}
                className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Simpan Pengaturan Sheet</span>
              </button>
            </div>
          </div>

          {/* Step-by-step Indonesian Tutorial */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-xs">
            <h2 className="font-display text-base font-bold text-slate-900">
              Panduan Terperinci Mengaplikasikan ke Google Sheet
            </h2>
            <ol className="list-decimal list-inside space-y-2.5 text-slate-700 leading-relaxed">
              <li>
                Buka <strong>Google Drive / Google Sheets</strong> dan buat Spreadsheet kosong baru
                (beri nama misalnya <span className="font-mono font-semibold">BOKATRANS_DB</span>).
              </li>
              <li>
                Klik menu <strong>Ekstensi (Extensions) → Apps Script</strong> pada bilah atas Google
                Sheet.
              </li>
              <li>
                Hapus isi default file <span className="font-mono font-semibold">Code.gs</span>, lalu{' '}
                <strong>Salin &amp; Paste</strong> seluruh script{' '}
                <span className="font-mono font-semibold">Code.gs</span> di bawah ini dan tekan{' '}
                <strong>Simpan (Ctrl+S)</strong>.
              </li>
              <li>
                Pada toolbar atas editor Apps Script, pilih fungsi{' '}
                <span className="font-mono font-semibold text-blue-700">setupDatabase</span> lalu klik{' '}
                <strong>Jalankan (Run)</strong>. Berikan izin akses saat diminta Google. Script
                otomatis membuat <strong>15 tabel relasional</strong> lengkap dengan header &amp;
                Primary/Foreign Key!
              </li>
              <li>
                Klik tombol <strong>Terapkan (Deploy) → Deployment Baru (New deployment)</strong> →
                pilih jenis <strong>Aplikasi Web (Web App)</strong>. Atur{' '}
                <em>Jalankan sebagai (Execute as):</em> <strong>Saya (Me)</strong> dan{' '}
                <em>Yang memiliki akses:</em> <strong>Siapa saja (Anyone)</strong>, lalu klik{' '}
                <strong>Deploy</strong>.
              </li>
              <li>
                Salin <strong>URL Web App</strong> (<span className="font-mono">https://script.google.com/macros/s/.../exec</span>)
                dan tempel ke kolom koneksi di atas, lalu klik{' '}
                <strong>Sinkronkan Semua Data ke Sheet</strong>.
              </li>
            </ol>
          </div>

          {/* Relational Schema Table Viewer */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h2 className="font-display text-base font-bold text-slate-900">
                Skema Database Relasional SQL Berbasis Google Sheet (15 Tabel)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Multi-container tanpa batas dipisah ke tabel{' '}
                <span className="font-mono">Shipment_Containers</span> dan proses PIB dipisah ke{' '}
                <span className="font-mono">Kepabeanan_PIB</span>
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-6">
              {RELATIONAL_SCHEMA.map((tbl) => (
                <div
                  key={tbl.sheetName}
                  className="border border-slate-200 rounded-lg p-4 space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-slate-900 text-sm">
                      {tbl.sheetName}
                    </span>
                    <span className="font-mono text-[11px] text-blue-700">
                      PK: {tbl.primaryKey}
                    </span>
                  </div>
                  <p className="text-slate-600">{tbl.description}</p>
                  {tbl.foreignKeys.length > 0 && (
                    <div className="font-mono text-[11px] text-amber-700">
                      FK: {tbl.foreignKeys.join(' · ')}
                    </div>
                  )}
                  <div className="pt-2 border-t border-slate-100 space-y-1">
                    {tbl.columns.map((col) => (
                      <div key={col.name} className="flex justify-between gap-2 font-mono text-[11px]">
                        <span className="text-slate-800 font-semibold">{col.name}</span>
                        <span className="text-slate-500 truncate">{col.type}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Code.gs Box */}
          <div className="bg-slate-900 text-slate-100 rounded-xl overflow-hidden border border-slate-800">
            <div className="px-5 py-3 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-mono font-semibold">
                <Code2 className="w-4 h-4 text-blue-400" />
                <span>Code.gs (Google Apps Script Auto-Setup &amp; REST API)</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyAppsScript}
                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 rounded text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedCode ? 'Tersalin' : 'Salin Code.gs'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadAppsScript}
                  className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 rounded text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Code.gs</span>
                </button>
              </div>
            </div>
            <pre className="p-5 text-[11px] font-mono overflow-x-auto max-h-96 leading-relaxed text-slate-300">
              {GOOGLE_APPS_SCRIPT_CODE}
            </pre>
          </div>
        </div>
      )}

      {/* TAB 3: CPANEL & MYSQL */}
      {activeTab === 'cpanel_mysql' && (
        <div className="space-y-6">
          {/* Active Storage Status */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
              <div className="flex items-center gap-2.5">
                <Server className="w-5 h-5 text-blue-700" />
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Status Penyimpanan Database Server
                  </h2>
                  <p className="text-slate-500">
                    Otomatis memakai MySQL saat variabel <span className="font-mono">MYSQL_HOST</span>,{' '}
                    <span className="font-mono">MYSQL_DATABASE</span>, dan{' '}
                    <span className="font-mono">MYSQL_USER</span> diisi di cPanel
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={dbLoading}
                onClick={handleTestDatabaseConnection}
                className="px-4 py-2 bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white rounded-lg font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${dbLoading ? 'animate-spin' : ''}`} />
                <span>{dbLoading ? 'Memeriksa...' : 'Tes Koneksi & Refresh Status'}</span>
              </button>
            </div>

            {dbStatus ? (
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="border border-slate-200 rounded-lg p-3.5 bg-slate-50">
                    <div className="text-[11px] font-semibold text-slate-500 uppercase">Mode Driver</div>
                    <div className="mt-1 font-display text-sm font-bold text-slate-900 flex items-center gap-2">
                      <HardDrive className="w-4 h-4 text-blue-700" />
                      <span>
                        {dbStatus.driver === 'mysql'
                          ? dbStatus.connected
                            ? 'MySQL cPanel (Aktif)'
                            : 'Fallback JSON Lokal'
                          : 'JSON Lokal (Fallback)'}
                      </span>
                    </div>
                  </div>
                  <div className="border border-slate-200 rounded-lg p-3.5 bg-slate-50">
                    <div className="text-[11px] font-semibold text-slate-500 uppercase">Target Penyimpanan</div>
                    <div className="mt-1 font-mono text-xs font-semibold text-slate-800 truncate">
                      {dbStatus.driver === 'mysql' && dbStatus.connected
                        ? `${dbStatus.hostMasked}:${dbStatus.port} / ${dbStatus.database}`
                        : dbStatus.driver === 'mysql' && dbStatus.fallbackActive
                          ? `${dbStatus.dataFilePath || 'cms-db.json'} (MySQL: ${dbStatus.hostMasked})`
                          : dbStatus.dataFilePath || 'cms-db.json'}
                    </div>
                  </div>
                  <div className="border border-slate-200 rounded-lg p-3.5 bg-slate-50">
                    <div className="text-[11px] font-semibold text-slate-500 uppercase">Status Koneksi</div>
                    <div
                      className={`mt-1 text-sm font-bold ${
                        dbStatus.connected
                          ? 'text-emerald-700'
                          : dbStatus.fallbackActive
                            ? 'text-amber-700'
                            : 'text-red-700'
                      }`}
                    >
                      {dbStatus.connected
                        ? 'Terhubung & Siap'
                        : dbStatus.fallbackActive
                          ? 'MySQL Gagal (Berjalan via JSON)'
                          : 'Terputus'}
                    </div>
                  </div>
                </div>

                {!dbStatus.connected && dbStatus.error && (
                  <div className="px-4 py-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs">
                    <strong>Info Koneksi MySQL:</strong> {dbStatus.error}
                  </div>
                )}

                <div>
                  <div className="font-semibold text-slate-700 mb-2">
                    Jumlah Data Tersimpan per Tabel
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                    {Object.entries(dbStatus.tables).map(([tbl, count]) => (
                      <div
                        key={tbl}
                        className="border border-slate-200 rounded-lg px-3 py-2 flex items-center justify-between gap-2 bg-white"
                      >
                        <span className="font-mono text-[11px] text-slate-700 truncate" title={tbl}>
                          {tbl}
                        </span>
                        <span className="font-mono font-bold text-slate-900">{count}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-slate-500 py-2">Memuat status database...</div>
            )}
          </div>

          {/* Export SQL Dump for phpMyAdmin */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-xs">
            <div className="flex items-center gap-2 font-display text-base font-bold text-slate-900">
              <Database className="w-4 h-4 text-blue-700" />
              <span>Ekspor Database MySQL (.sql) untuk phpMyAdmin cPanel</span>
            </div>
            <p className="text-slate-600 leading-relaxed max-w-3xl">
              Gunakan fitur ini untuk memindahkan seluruh data operasional saat ini (Shipment, PIB,
              Surat Jalan, Invoice, Pembukuan, Alamat, Pengaturan, dan User) ke database MySQL di{' '}
              <span className="font-mono font-semibold">bokamuaratransco.web-id.id</span> lewat menu{' '}
              <strong>phpMyAdmin → Import</strong>.
            </p>
            <label className="flex items-center gap-2 cursor-pointer text-slate-700">
              <input
                type="checkbox"
                checked={includeUsersInSql}
                onChange={(e) => setIncludeUsersInSql(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-blue-700"
              />
              <span className="font-semibold">
                Sertakan data akun pengguna &amp; password hash (cms_users) di dalam file .sql
              </span>
            </label>
            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={handleDownloadMysqlDump}
                className="px-4 py-2.5 bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white rounded-lg font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Download Full Database (.sql)</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadMysqlSchemaOnly}
                className="px-4 py-2.5 border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-lg font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Download Schema Kosong (schema.sql)</span>
              </button>
              <button
                type="button"
                onClick={handleCopyMysqlSchema}
                className="px-4 py-2.5 border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-lg font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                {copiedSql ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                <span>{copiedSql ? 'Schema SQL Tersalin' : 'Salin Schema SQL'}</span>
              </button>
            </div>
          </div>

          {/* Step-by-step cPanel Deploy Guide */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-xs">
            <h2 className="font-display text-base font-bold text-slate-900">
              Panduan Deploy &amp; Integrasi MySQL di bokamuaratransco.web-id.id
            </h2>
            <ol className="list-decimal list-inside space-y-2.5 text-slate-700 leading-relaxed">
              <li>
                <strong>Buat Database MySQL di cPanel:</strong> Buka menu{' '}
                <strong>MySQL® Databases</strong> → buat 1 database baru (mis.{' '}
                <span className="font-mono">usercpanel_bokatrans</span>), buat 1 user MySQL + password,
                lalu klik <strong>Add User To Database</strong> dan centang <strong>ALL PRIVILEGES</strong>.
              </li>
              <li>
                <strong>Import Data Awal (Opsional):</strong> Buka <strong>phpMyAdmin</strong> → pilih
                database tersebut → tab <strong>Import</strong> → unggah file{' '}
                <span className="font-mono font-semibold">bokatrans-cpanel-mysql.sql</span> di atas.
                (Jika dilewati, server tetap otomatis membuat 15 tabel saat pertama kali dijalankan.)
              </li>
              <li>
                <strong>Build Aplikasi untuk cPanel:</strong> Di komputer lokal/project ini jalankan{' '}
                <span className="font-mono font-semibold bg-slate-100 px-1.5 py-0.5 rounded">
                  npm run build:cpanel
                </span>{' '}
                untuk menghasilkan folder <span className="font-mono font-semibold">dist/</span> dan
                file server produksi <span className="font-mono font-semibold">server.js</span>.
              </li>
              <li>
                <strong>Upload File ke File Manager cPanel:</strong> Unggah{' '}
                <span className="font-mono">server.js</span>, folder{' '}
                <span className="font-mono">dist/</span>,{' '}
                <span className="font-mono">package.json</span>, dan folder{' '}
                <span className="font-mono">public/</span> ke direktori aplikasi Anda (mis.{' '}
                <span className="font-mono">bokatrans-cms</span>).
              </li>
              <li>
                <strong>Konfigurasi Setup Node.js App di cPanel:</strong> Klik{' '}
                <strong>Create Application</strong> → pilih Node.js versi <strong>20 / 22</strong>,
                Application mode: <strong>Production</strong>, Application root:{' '}
                <span className="font-mono">bokatrans-cms</span>, Application startup file:{' '}
                <span className="font-mono font-semibold">server.js</span>.
              </li>
              <li>
                <strong>Tambahkan Environment Variables di Setup Node.js App:</strong>
                <div className="mt-2 bg-slate-900 text-slate-200 rounded-lg p-3.5 font-mono text-[11px] space-y-1 overflow-x-auto">
                  <div>NODE_ENV=production</div>
                  <div>MYSQL_HOST=localhost</div>
                  <div>MYSQL_PORT=3306</div>
                  <div>MYSQL_DATABASE=nama_database_cpanel_anda</div>
                  <div>MYSQL_USER=nama_user_mysql_anda</div>
                  <div>MYSQL_PASSWORD=password_user_mysql_anda</div>
                  <div>SESSION_SECRET=isi_string_acak_panjang_minimal_32_karakter</div>
                </div>
              </li>
              <li>
                Klik <strong>Save</strong> → klik tombol <strong>Run NPM Install</strong> → klik{' '}
                <strong>Restart</strong>. Aplikasi langsung terhubung ke MySQL cPanel Anda.
              </li>
            </ol>
          </div>

          {/* 15-Table MySQL Schema Reference */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h2 className="font-display text-base font-bold text-slate-900">
                Daftar 15 Tabel MySQL (InnoDB · utf8mb4)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Kompatibel dengan MySQL 5.7+, MySQL 8.0, dan MariaDB 10.x pada shared hosting cPanel
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-6 text-xs">
              {MYSQL_TABLES_DOC.map((tbl) => (
                <div key={tbl.tableName} className="border border-slate-200 rounded-lg p-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-slate-900">{tbl.tableName}</span>
                    <span className="font-mono text-[11px] text-blue-700">PK: {tbl.primaryKey}</span>
                  </div>
                  <p className="text-slate-600 leading-relaxed">{tbl.description}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: EXPORT SINGLE-FILE HTML SPA */}
      {activeTab === 'export' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 max-w-3xl text-xs">
          <div className="flex items-center gap-2 font-display text-base font-bold text-slate-900">
            <FileCode className="w-5 h-5 text-blue-700" />
            <span>Download Versi Single-File HTML + Tailwind CSS + Vanilla JS</span>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed">
            Ekspor seluruh struktur data saat ini menjadi satu file HTML mandiri (
            <span className="font-mono font-semibold">bokatrans-cms-standalone.html</span>) berbasis
            HTML, Tailwind CSS CDN, dan Vanilla JavaScript yang dapat dibuka langsung di browser
            maupun di-hosting statis, lengkap dengan koneksi Google Apps Script Web App Anda.
          </p>
          <button
            type="button"
            onClick={handleDownloadStandaloneHtml}
            className="px-5 py-2.5 bg-blue-700 hover:bg-blue-800 text-white rounded-lg font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Download bokatrans-cms-standalone.html</span>
          </button>
        </div>
      )}
    </div>
  );
};
