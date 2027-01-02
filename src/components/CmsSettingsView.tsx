import React, { useCallback, useEffect, useState } from 'react';
import {
  Archive,
  Check,
  Copy,
  Database,
  Download,
  FileCode,
  HardDrive,
  RefreshCw,
  Save,
  Server,
  Settings,
  Trash2,
} from 'lucide-react';
import type { CmsDatabaseSnapshot, CmsSettings } from '../types.ts';
import { buildStandaloneHtmlBundle } from '../utils/htmlExporter.ts';
import { MYSQL_SCHEMA_SQL_TEXT, MYSQL_TABLES_DOC } from '../utils/mysqlSchema.ts';
import { NotifSettingsPanel } from './NotifSettingsPanel.tsx';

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

interface DatabaseBackupFileInfo {
  name: string;
  sizeBytes: number;
  createdAt: string;
  ageDays: number;
}

interface DatabaseBackupStatusResponse {
  enabled: boolean;
  hour: number;
  minute: number;
  keepDays: number;
  directory: string;
  filePrefix: string;
  scheduleLabel: string;
  nextRunAt: string;
  backups: DatabaseBackupFileInfo[];
  totalSizeBytes: number;
  lastRun: {
    ok: boolean;
    startedAt: string;
    reason: string;
    source?: string;
    fileName?: string;
    sizeBytes?: number;
    tableCount?: number;
    pruned: string[];
    error?: string;
  } | null;
  schedulerActive: boolean;
}

interface CmsSettingsViewProps {
  settings: CmsSettings;
  snapshot: CmsDatabaseSnapshot;
  authToken: string;
  onSaveSettings: (next: CmsSettings) => Promise<void>;
}

export const CmsSettingsView: React.FC<CmsSettingsViewProps> = ({
  settings,
  snapshot,
  authToken,
  onSaveSettings,
}) => {
  const [activeTab, setActiveTab] = useState<
    'branding' | 'qr' | 'cpanel_mysql' | 'notifikasi' | 'export'
  >('branding');
  const [form, setForm] = useState<CmsSettings>({ ...settings });
  const [copiedSql, setCopiedSql] = useState(false);
  const [syncStatus, setSyncStatus] = useState<string>('');
  const [syncError, setSyncError] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [dbStatus, setDbStatus] = useState<DatabaseStatusResponse | null>(null);
  const [dbLoading, setDbLoading] = useState(false);
  const [includeUsersInSql, setIncludeUsersInSql] = useState(true);
  const [backupStatus, setBackupStatus] = useState<DatabaseBackupStatusResponse | null>(null);
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupMessage, setBackupMessage] = useState('');
  const [backupError, setBackupError] = useState('');

  const loadBackupStatus = useCallback(async () => {
    if (!authToken) return;
    try {
      const res = await fetch('/api/database/backup', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        setBackupStatus((await res.json()) as DatabaseBackupStatusResponse);
      }
    } catch {
      // Status backup bersifat informatif; kegagalan muat tidak perlu mengganggu.
    }
  }, [authToken]);

  async function handleRunBackupNow() {
    setBackupBusy(true);
    setBackupMessage('');
    setBackupError('');
    try {
      const res = await fetch('/api/database/backup', {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        fileName?: string;
        sizeBytes?: number;
        tableCount?: number;
        error?: string;
      };
      if (!res.ok || data.ok === false) {
        setBackupError(data.error || 'Backup database gagal dijalankan.');
      } else {
        setBackupMessage(
          `Backup berhasil: ${data.fileName} (${Math.max(1, Math.round((data.sizeBytes ?? 0) / 1024))} KB, ${
            data.tableCount ?? 0
          } tabel).`
        );
      }
      await loadBackupStatus();
    } catch {
      setBackupError('Server tidak merespons permintaan backup.');
    } finally {
      setBackupBusy(false);
    }
  }

  async function handleDownloadBackup(fileName: string) {
    setBackupError('');
    try {
      const res = await fetch(`/api/database/backup/download?file=${encodeURIComponent(fileName)}`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (!res.ok) {
        setBackupError(`Gagal mengunduh ${fileName}.`);
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setBackupError(`Gagal mengunduh ${fileName}.`);
    }
  }

  async function handleDeleteBackup(fileName: string) {
    if (!window.confirm(`Hapus file backup ${fileName}? Tindakan ini tidak bisa dibatalkan.`)) return;
    setBackupError('');
    setBackupMessage('');
    try {
      const res = await fetch(`/api/database/backup?file=${encodeURIComponent(fileName)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (!res.ok) {
        setBackupError(`Gagal menghapus ${fileName}.`);
        return;
      }
      const data = (await res.json()) as { status?: DatabaseBackupStatusResponse };
      if (data.status) setBackupStatus(data.status);
      else await loadBackupStatus();
      setBackupMessage(`File ${fileName} dihapus.`);
    } catch {
      setBackupError(`Gagal menghapus ${fileName}.`);
    }
  }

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
      loadBackupStatus();
    }
  }, [activeTab, loadDbStatus, loadBackupStatus]);

  useEffect(() => {
    setForm({ ...settings });
  }, [settings]);

  async function saveGeneralSettings(nextForm: CmsSettings) {
    const {
      shipmentFieldOptions: _omitOptions,
      customShipmentColumns: _omitCols,
      invoiceTaxOptions: _omitTaxOptions,
      invoiceNoteOptions: _omitNoteOptions,
      invoiceServiceOptions: _omitServiceOptions,
      ...generalPayload
    } = nextForm;
    await onSaveSettings(generalPayload as CmsSettings);
  }

  async function handleSaveBranding(e: React.FormEvent) {
    e.preventDefault();
    if (activeTab === 'qr') {
      const qrImageSettings = [
        form.suratJalanQrSignatureUrl,
        form.suratJalanQrStampUrl,
        form.defaultSignatureUrl,
        form.companyStampUrl,
      ];
      if (
        qrImageSettings.some(
          (value) => value && !/^data:image\/[a-z0-9.+-]+;base64,/i.test(value)
        )
      ) {
        setSyncError('Aset gambar QR harus berupa file gambar yang diunggah, bukan URL eksternal.');
        setSyncStatus('');
        return;
      }
    }
    setBusy(true);
    try {
      const settingsToSave =
        activeTab === 'qr' ? { ...form, suratJalanQrSignatureStampUrl: '' } : form;
      await saveGeneralSettings(settingsToSave);
      setSyncStatus('Pengaturan CMS berhasil disimpan.');
      setSyncError('');
    } catch (err) {
      setSyncError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function handleUploadImage(
    e: React.ChangeEvent<HTMLInputElement>,
    field:
      | 'appLogoUrl'
      | 'kopLogoUrl'
      | 'companyStampUrl'
      | 'defaultSignatureUrl'
      | 'suratJalanQrSignatureUrl'
      | 'suratJalanQrStampUrl'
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
      setSyncError(
        'Server aplikasi tidak merespons permintaan uji koneksi. Pastikan aplikasi Node.js berjalan (cPanel → Setup Node.js App), lalu coba lagi.'
      );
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
            Kustomisasi identitas perusahaan, MySQL cPanel, dan ekspor 1-file HTML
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
            onClick={() => setActiveTab('cpanel_mysql')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'cpanel_mysql' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            cPanel &amp; MySQL
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('qr')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'qr' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            QR Dokumen
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('notifikasi')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'notifikasi' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Notifikasi Telegram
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
                    onChange={(e) => handleUploadImage(e, 'appLogoUrl')}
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
                    onChange={(e) => handleUploadImage(e, 'kopLogoUrl')}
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
              <label className="block font-semibold text-slate-700 mb-1">
                Kota Perusahaan (untuk Hormat Kami)
              </label>
              <input
                type="text"
                value={form.companyCity || ''}
                onChange={(e) => setForm({ ...form, companyCity: e.target.value })}
                placeholder="Contoh: Jakarta"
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
                Informasi Bank (Default Invoice)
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

      {/* TAB: QR DOKUMEN */}
      {activeTab === 'qr' && (
        <form
          onSubmit={handleSaveBranding}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 text-xs max-w-4xl"
        >
          <div className="space-y-1 border-b border-slate-200 pb-3">
            <h2 className="font-display text-base font-bold text-slate-900">
              QR Verifikasi Surat Jalan &amp; Invoice
            </h2>
            <p className="text-slate-500">
              Gambar tanda tangan dan stempel disimpan sebagai aset dokumen, ditampilkan pada
              halaman verifikasi QR, dan tidak dicetak pada lembar Surat Jalan maupun Invoice.
            </p>
          </div>

          <div className="space-y-5">
            <div className="border-t border-slate-200 pt-4">
              <h3 className="font-semibold text-slate-800 mb-1">Default Surat Jalan</h3>
              <p className="text-slate-500 mb-3">
                Tanda tangan dan stempel ditetapkan di sini untuk semua Surat Jalan. Unggah file
                gambar (maks 500 KB); URL eksternal tidak disajikan oleh endpoint QR.
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Tanda Tangan Pengirim
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={form.suratJalanQrSignatureUrl || ''}
                      onChange={(e) =>
                        setForm({ ...form, suratJalanQrSignatureUrl: e.target.value })
                      }
                      placeholder="Unggah gambar tanda tangan (PNG/JPG)"
                      className="min-w-0 flex-1 border border-slate-300 rounded-lg px-3 py-2"
                    />
                    <label className="px-3 py-2 border border-slate-300 rounded-lg bg-slate-50 hover:bg-slate-100 cursor-pointer font-semibold whitespace-nowrap">
                      Upload
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleUploadImage(e, 'suratJalanQrSignatureUrl')}
                      />
                    </label>
                  </div>
                  {form.suratJalanQrSignatureUrl && (
                    <img
                      src={form.suratJalanQrSignatureUrl}
                      alt="Pratinjau tanda tangan default Surat Jalan"
                      className="mt-2 max-h-20 max-w-48 object-contain border border-slate-200 rounded p-1"
                    />
                  )}
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Stempel Pengirim
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={form.suratJalanQrStampUrl || ''}
                      onChange={(e) => setForm({ ...form, suratJalanQrStampUrl: e.target.value })}
                      placeholder="Unggah gambar stempel (PNG/JPG)"
                      className="min-w-0 flex-1 border border-slate-300 rounded-lg px-3 py-2"
                    />
                    <label className="px-3 py-2 border border-slate-300 rounded-lg bg-slate-50 hover:bg-slate-100 cursor-pointer font-semibold whitespace-nowrap">
                      Upload
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleUploadImage(e, 'suratJalanQrStampUrl')}
                      />
                    </label>
                  </div>
                  {form.suratJalanQrStampUrl && (
                    <img
                      src={form.suratJalanQrStampUrl}
                      alt="Pratinjau stempel default Surat Jalan"
                      className="mt-2 max-h-20 max-w-48 object-contain border border-slate-200 rounded p-1"
                    />
                  )}
                </div>
              </div>
            </div>

            <div className="border-t border-slate-200 pt-4">
              <h3 className="font-semibold text-slate-800 mb-3">Default Invoice / Debit Note</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Tanda Tangan Pembuat Dokumen
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={form.defaultSignatureUrl || ''}
                      onChange={(e) => setForm({ ...form, defaultSignatureUrl: e.target.value })}
                      placeholder="Unggah gambar tanda tangan (PNG/JPG)"
                      className="min-w-0 flex-1 border border-slate-300 rounded-lg px-3 py-2"
                    />
                    <label className="px-3 py-2 border border-slate-300 rounded-lg bg-slate-50 hover:bg-slate-100 cursor-pointer font-semibold whitespace-nowrap">
                      Upload
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleUploadImage(e, 'defaultSignatureUrl')}
                      />
                    </label>
                  </div>
                  {form.defaultSignatureUrl && (
                    <img
                      src={form.defaultSignatureUrl}
                      alt="Pratinjau tanda tangan default Invoice"
                      className="mt-2 max-h-20 max-w-48 object-contain border border-slate-200 rounded p-1"
                    />
                  )}
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Stempel Perusahaan
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={form.companyStampUrl || ''}
                      onChange={(e) => setForm({ ...form, companyStampUrl: e.target.value })}
                      placeholder="Unggah gambar stempel (PNG/JPG)"
                      className="min-w-0 flex-1 border border-slate-300 rounded-lg px-3 py-2"
                    />
                    <label className="px-3 py-2 border border-slate-300 rounded-lg bg-slate-50 hover:bg-slate-100 cursor-pointer font-semibold whitespace-nowrap">
                      Upload
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleUploadImage(e, 'companyStampUrl')}
                      />
                    </label>
                  </div>
                  {form.companyStampUrl && (
                    <img
                      src={form.companyStampUrl}
                      alt="Pratinjau stempel perusahaan"
                      className="mt-2 max-h-20 max-w-48 object-contain border border-slate-200 rounded p-1"
                    />
                  )}
                </div>
              </div>
              <p className="text-slate-500 mt-3">
                Tautan verifikasi dan QR dibuat otomatis; kunci tanda tangan QR tetap dikelola di
                konfigurasi server, bukan di CMS. URL eksternal tidak disajikan oleh endpoint QR.
              </p>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 flex justify-end">
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2.5 bg-blue-700 hover:bg-blue-800 text-white rounded-lg font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>Simpan Pengaturan QR</span>
            </button>
          </div>
        </form>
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
              Surat Jalan, Invoice, Accounting, Alamat, Pengaturan, dan User) ke database MySQL di{' '}
              <span className="font-mono font-semibold">bokamuaratransco.web-id.id</span> lewat menu{' '}
              <strong>phpMyAdmin â†’ Import</strong>.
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

          {/* Backup Database: harian otomatis + pemicu manual + unduh file */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
              <div className="flex items-center gap-2.5">
                <Archive className="w-5 h-5 text-blue-700" />
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Cadangan Database (Backup)
                  </h2>
                  <p className="text-slate-500">
                    Backup otomatis dijalankan dari dalam aplikasi, lalu file lama dibersihkan sesuai
                    masa retensi. File tersimpan di server dan bisa diunduh kapan saja.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={backupBusy}
                  onClick={handleRunBackupNow}
                  className="px-4 py-2 bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white rounded-lg font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Database className={`w-3.5 h-3.5 ${backupBusy ? 'animate-pulse' : ''}`} />
                  <span>{backupBusy ? 'Membuat backup...' : 'Backup Database'}</span>
                </button>
                <button
                  type="button"
                  onClick={loadBackupStatus}
                  className="px-4 py-2 border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-lg font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Segarkan</span>
                </button>
              </div>
            </div>

            {backupMessage && (
              <div className="px-4 py-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900">
                {backupMessage}
              </div>
            )}
            {backupError && (
              <div className="px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-red-900">
                {backupError}
              </div>
            )}

            {backupStatus ? (
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div className="border border-slate-200 rounded-lg p-3.5 bg-slate-50">
                    <div className="text-[11px] font-semibold text-slate-500 uppercase">Jadwal Otomatis</div>
                    <div className="mt-1 font-semibold text-slate-900">
                      {backupStatus.enabled ? backupStatus.scheduleLabel : 'Dinonaktifkan'}
                    </div>
                  </div>
                  <div className="border border-slate-200 rounded-lg p-3.5 bg-slate-50">
                    <div className="text-[11px] font-semibold text-slate-500 uppercase">Backup Berikutnya</div>
                    <div className="mt-1 font-semibold text-slate-900">
                      {backupStatus.enabled
                        ? new Date(backupStatus.nextRunAt).toLocaleString('id-ID')
                        : '—'}
                    </div>
                  </div>
                  <div className="border border-slate-200 rounded-lg p-3.5 bg-slate-50">
                    <div className="text-[11px] font-semibold text-slate-500 uppercase">Retensi</div>
                    <div className="mt-1 font-semibold text-slate-900">
                      {backupStatus.keepDays} hari
                      {backupStatus.schedulerActive ? '' : ' · penjadwal tidak aktif'}
                    </div>
                  </div>
                  <div className="border border-slate-200 rounded-lg p-3.5 bg-slate-50">
                    <div className="text-[11px] font-semibold text-slate-500 uppercase">Tersimpan</div>
                    <div className="mt-1 font-semibold text-slate-900">
                      {backupStatus.backups.length} file ·{' '}
                      {(backupStatus.totalSizeBytes / 1024 / 1024).toFixed(2)} MB
                    </div>
                  </div>
                </div>

                <div className="font-mono text-[11px] text-slate-500 break-all">
                  Folder: {backupStatus.directory}
                </div>

                {backupStatus.lastRun && (
                  <div
                    className={`px-4 py-3 rounded-lg border ${
                      backupStatus.lastRun.ok
                        ? 'bg-slate-50 border-slate-200 text-slate-700'
                        : 'bg-amber-50 border-amber-200 text-amber-900'
                    }`}
                  >
                    <strong>Percobaan terakhir ({backupStatus.lastRun.reason}):</strong>{' '}
                    {backupStatus.lastRun.ok
                      ? `${backupStatus.lastRun.fileName} · ${backupStatus.lastRun.tableCount} tabel · sumber ${
                          backupStatus.lastRun.source
                        }`
                      : backupStatus.lastRun.error || 'gagal'}
                    <span className="text-slate-500">
                      {' '}
                      · {new Date(backupStatus.lastRun.startedAt).toLocaleString('id-ID')}
                    </span>
                    {backupStatus.lastRun.pruned.length > 0 && (
                      <span className="text-slate-500">
                        {' '}
                        · {backupStatus.lastRun.pruned.length} file lama dihapus
                      </span>
                    )}
                  </div>
                )}

                {backupStatus.backups.length === 0 ? (
                  <div className="text-slate-500 py-2">
                    Belum ada file backup. Klik <strong>Backup Database</strong> untuk membuat yang pertama.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border border-slate-200 rounded-lg overflow-hidden">
                      <thead className="bg-slate-50 text-slate-600">
                        <tr>
                          <th className="px-3 py-2 font-semibold whitespace-nowrap">Aksi</th>
                          <th className="px-3 py-2 font-semibold">Nama File</th>
                          <th className="px-3 py-2 font-semibold whitespace-nowrap">Ukuran</th>
                          <th className="px-3 py-2 font-semibold whitespace-nowrap">Dibuat</th>
                          <th className="px-3 py-2 font-semibold whitespace-nowrap">Umur</th>
                        </tr>
                      </thead>
                      <tbody>
                        {backupStatus.backups.map((file) => (
                          <tr key={file.name} className="border-t border-slate-200">
                            <td className="px-3 py-2">
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleDownloadBackup(file.name)}
                                  title="Unduh file backup"
                                  className="px-2.5 py-1.5 border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-md font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  <span>Unduh</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteBackup(file.name)}
                                  title="Hapus file backup"
                                  className="px-2.5 py-1.5 border border-red-200 hover:bg-red-50 text-red-700 rounded-md font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Hapus</span>
                                </button>
                              </div>
                            </td>
                            <td className="px-3 py-2 font-mono text-[11px] text-slate-800 break-all">
                              {file.name}
                            </td>
                            <td className="px-3 py-2 whitespace-nowrap text-slate-700">
                              {Math.max(1, Math.round(file.sizeBytes / 1024))} KB
                            </td>
                            <td className="px-3 py-2 whitespace-nowrap text-slate-700">
                              {new Date(file.createdAt).toLocaleString('id-ID')}
                            </td>
                            <td className="px-3 py-2 whitespace-nowrap text-slate-700">
                              {file.ageDays} hari
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <p className="text-slate-500 leading-relaxed">
                  Untuk memulihkan data, gunakan{' '}
                  <span className="font-mono font-semibold">scripts/backup/restore-db.sh</span> lewat SSH.
                  Memulihkan database akan menimpa seluruh data yang sedang aktif, jadi pastikan sudah
                  memilih file backup yang benar.
                </p>
              </div>
            ) : (
              <div className="text-slate-500 py-2">Memuat status backup...</div>
            )}
          </div>

          {/* Step-by-step cPanel Deploy Guide */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-xs">
            <h2 className="font-display text-base font-bold text-slate-900">
              Panduan Deploy &amp; Integrasi MySQL di bokamuaratransco.web-id.id
            </h2>
            <ol className="list-decimal list-inside space-y-2.5 text-slate-700 leading-relaxed">
              <li>
                <strong>Buat Database MySQL di cPanel:</strong> Buka menu{' '}
                <strong>MySQLÂ® Databases</strong> â†’ buat 1 database baru (mis.{' '}
                <span className="font-mono">usercpanel_bokatrans</span>), buat 1 user MySQL + password,
                lalu klik <strong>Add User To Database</strong> dan centang <strong>ALL PRIVILEGES</strong>.
              </li>
              <li>
                <strong>Import Data Awal (Opsional):</strong> Buka <strong>phpMyAdmin</strong> â†’ pilih
                database tersebut â†’ tab <strong>Import</strong> â†’ unggah file{' '}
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
                <strong>Create Application</strong> â†’ pilih Node.js versi <strong>20 / 22</strong>,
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
                Klik <strong>Save</strong> â†’ klik tombol <strong>Run NPM Install</strong> â†’ klik{' '}
                <strong>Restart</strong>. Aplikasi langsung terhubung ke MySQL cPanel Anda.
              </li>
            </ol>
          </div>

          {/* 15-Table MySQL Schema Reference */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h2 className="font-display text-base font-bold text-slate-900">
                Daftar 15 Tabel MySQL (InnoDB Â· utf8mb4)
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

      {/* TAB 4: NOTIFIKASI TELEGRAM */}
      {activeTab === 'notifikasi' && (
        <NotifSettingsPanel authToken={authToken} initialStatus={snapshot.notifStatus} />
      )}

      {/* TAB 5: EXPORT SINGLE-FILE HTML SPA */}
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
            maupun di-hosting statis, lengkap dengan penyimpanan LocalStorage browser.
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
