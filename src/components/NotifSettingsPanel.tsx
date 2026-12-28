import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Clock,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  Save,
  Send,
  Trash2,
} from 'lucide-react';
import type {
  NotifConfig,
  NotifEventConfig,
  NotifIntegrationStatus,
  NotifTriggerKind,
  ShipmentStatus,
} from '../types.ts';
import { renderNotifTemplate, type NotifContext } from '../utils/notifEngine.ts';

interface NotifSettingsPanelProps {
  authToken: string;
  /** Ringkasan status integrasi dari snapshot (boleh tidak ada). */
  initialStatus?: NotifIntegrationStatus;
}

const SHIPMENT_STATUSES: ShipmentStatus[] = [
  'DRAFT',
  'SPJM',
  'SPJK',
  'SPPB',
  'DELIVERY',
  'INVOICE',
  'SELESAI',
];

const TRIGGER_LABELS: Record<NotifTriggerKind, string> = {
  ETA_LESS_THAN: 'ETA kurang dari N hari',
  ETA_OVERDUE: 'ETA sudah terlewat (kapal delay)',
  STATUS_IS: 'Shipment berstatus tertentu',
  RESPON_IS: 'Dokumen kepabeanan berespon tertentu',
  DAYS_SINCE_STATUS_OVER: 'Sudah lebih dari N hari pada status tertentu',
};

const PLACEHOLDERS = [
  'noOrder',
  'cnee',
  'vessel',
  'pol',
  'pod',
  'eta',
  'etaTag',
  'status',
  'noAju',
  'nopenPib',
  'respon',
  'tglSppb',
  'threshold',
  'overdueDays',
  'daysSince',
  'containers',
];

const SAMPLE_CONTEXT: NotifContext = {
  noOrder: '26001',
  cnee: 'PT CONTOH IMPORT',
  vessel: 'MV SAMPLE VESSEL',
  pol: 'JAKARTA',
  pod: 'SURABAYA',
  eta: '05 Jan 2027',
  status: 'SPJM',
  noAju: '000000-000000-20260101-000001',
  nopenPib: 'NOPEN-123456',
  respon: 'SPPB',
  tglSppb: '04 Jan 2027',
  threshold: '4',
  etaTag: '3 HARI LAGI',
  overdueDays: '0',
  daysSince: '2',
  containers: '2',
};

interface NotifResponse {
  notifConfig: NotifConfig;
  notifStatus: NotifIntegrationStatus;
}

export const NotifSettingsPanel: React.FC<NotifSettingsPanelProps> = ({
  authToken,
  initialStatus,
}) => {
  const [config, setConfig] = useState<NotifConfig | null>(null);
  const [status, setStatus] = useState<NotifIntegrationStatus | undefined>(initialStatus);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<'save' | 'test' | 'run' | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [runResult, setRunResult] = useState<{ sent: number; total: number } | null>(null);
  const [previewEventId, setPreviewEventId] = useState<string>('');

  const loadConfig = useCallback(async () => {
    if (!authToken) return;
    setLoading(true);
    try {
      const res = await fetch('/api/settings/notif', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = (await res.json().catch(() => ({}))) as Partial<NotifResponse> & { error?: string };
      if (!res.ok || !data.notifConfig) {
        setError(data.error || 'Gagal memuat pengaturan notifikasi.');
        return;
      }
      setConfig(data.notifConfig);
      if (data.notifStatus) setStatus(data.notifStatus);
      setError('');
    } catch {
      setError('Terjadi kesalahan jaringan saat memuat pengaturan notifikasi.');
    } finally {
      setLoading(false);
    }
  }, [authToken]);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  const previewEvent = useMemo(
    () => config?.events.find((e) => e.id === previewEventId) ?? config?.events[0],
    [config, previewEventId]
  );

  const previewText = useMemo(
    () => (previewEvent ? renderNotifTemplate(previewEvent.template, SAMPLE_CONTEXT) : ''),
    [previewEvent]
  );

  function updateEvent(id: string, patch: Partial<NotifEventConfig>) {
    setConfig((prev) =>
      prev
        ? { ...prev, events: prev.events.map((e) => (e.id === id ? { ...e, ...patch } : e)) }
        : prev
    );
  }

  function addCustomEvent() {
    setConfig((prev) => {
      if (!prev) return prev;
      const id = `kustom-${Date.now().toString(36)}`;
      return {
        ...prev,
        events: [
          ...prev.events,
          {
            id,
            label: 'Peristiwa Kustom Baru',
            enabled: true,
            trigger: 'STATUS_IS',
            status: 'SPJM',
            template: '📌 *{{status}}*\nOrder: {{noOrder}}\nCNEE: {{cnee}}\nETA: {{eta}}',
            builtIn: false,
          },
        ],
      };
    });
  }

  function removeEvent(id: string) {
    setConfig((prev) => (prev ? { ...prev, events: prev.events.filter((e) => e.id !== id) } : prev));
  }

  function validate(): string | null {
    if (!config) return 'Konfigurasi belum dimuat.';
    if (config.events.length > 50) return 'Jumlah peristiwa maksimal 50.';
    for (const e of config.events) {
      if (!e.label.trim()) return 'Nama peristiwa wajib diisi.';
      if (!e.template.trim()) return `Template pesan "${e.label}" wajib diisi.`;
      if (e.template.length > 2000) return `Template "${e.label}" melebihi 2000 karakter.`;
      if ((e.trigger === 'STATUS_IS' || e.trigger === 'DAYS_SINCE_STATUS_OVER') && !e.status) {
        return `Peristiwa "${e.label}" memerlukan status shipment.`;
      }
      if (e.trigger === 'RESPON_IS' && !(e.respon || '').trim()) {
        return `Peristiwa "${e.label}" memerlukan respon kepabeanan.`;
      }
      if (e.trigger === 'DAYS_SINCE_STATUS_OVER') {
        const days = Number(e.thresholdDays);
        if (!Number.isFinite(days) || days < 0 || days > 365) {
          return `Ambang hari "${e.label}" harus antara 0 dan 365.`;
        }
      }
    }
    return null;
  }

  async function handleSave() {
    const invalid = validate();
    if (invalid) {
      setError(invalid);
      setNotice('');
      return;
    }
    setBusy('save');
    setNotice('');
    setError('');
    try {
      const res = await fetch('/api/settings/notif', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          enabled: config!.enabled,
          sendHour: config!.sendHour,
          realtimeOnSave: config!.realtimeOnSave,
          events: config!.events,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<NotifResponse> & { error?: string };
      if (!res.ok || !data.notifConfig) {
        setError(data.error || 'Gagal menyimpan pengaturan notifikasi.');
        return;
      }
      setConfig(data.notifConfig);
      if (data.notifStatus) setStatus(data.notifStatus);
      setNotice('Pengaturan notifikasi Telegram berhasil disimpan.');
    } catch {
      setError('Terjadi kesalahan jaringan saat menyimpan pengaturan.');
    } finally {
      setBusy(null);
    }
  }

  async function handleTest() {
    setBusy('test');
    setNotice('');
    setError('');
    setRunResult(null);
    try {
      const res = await fetch('/api/settings/notif/test', {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        notifStatus?: NotifIntegrationStatus;
      };
      if (data.notifStatus) setStatus(data.notifStatus);
      if (!res.ok || !data.ok) {
        setError(data.error || 'Gagal mengirim pesan uji ke Telegram.');
        return;
      }
      setNotice('Pesan uji berhasil dikirim ke grup Telegram.');
    } catch {
      setError('Terjadi kesalahan jaringan saat mengirim pesan uji.');
    } finally {
      setBusy(null);
    }
  }

  async function handleRun() {
    setBusy('run');
    setNotice('');
    setError('');
    setRunResult(null);
    try {
      const res = await fetch('/api/settings/notif/run', {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        sent?: number;
        total?: number;
        error?: string;
        notifStatus?: NotifIntegrationStatus;
      };
      if (data.notifStatus) setStatus(data.notifStatus);
      if (!res.ok || !data.ok) {
        setError(data.error || 'Gagal menjalankan pemeriksaan notifikasi.');
        return;
      }
      setRunResult({ sent: data.sent ?? 0, total: data.total ?? 0 });
      setNotice(
        `Pemeriksaan selesai: ${data.sent ?? 0} notifikasi terkirim dari ${data.total ?? 0} yang cocok.`
      );
    } catch {
      setError('Terjadi kesalahan jaringan saat menjalankan notifikasi.');
    } finally {
      setBusy(null);
    }
  }

  if (loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-xs text-slate-500 flex items-center gap-2 max-w-4xl">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>Memuat pengaturan notifikasi…</span>
      </div>
    );
  }

  if (!config) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 max-w-4xl text-xs">
        <div className="px-4 py-3 bg-red-50 border border-red-200 text-red-700 rounded-lg font-medium">
          {error || 'Pengaturan notifikasi tidak tersedia.'}
        </div>
        <button
          type="button"
          onClick={() => void loadConfig()}
          className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-lg font-semibold inline-flex items-center gap-2 cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" />
          <span>Coba Lagi</span>
        </button>
      </div>
    );
  }

  const telegramReady = status?.telegramConfigured ?? false;

  return (
    <div className="space-y-5 max-w-5xl">
      {notice && (
        <div className="px-4 py-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg text-xs font-medium">
          {notice}
        </div>
      )}
      {error && (
        <div className="px-4 py-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-xs font-medium">
          {error}
        </div>
      )}

      {/* Status integrasi */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-xs">
        <div className="flex items-center gap-2 font-display text-base font-bold text-slate-900 border-b border-slate-200 pb-3">
          <Bell className="w-4 h-4 text-blue-700" />
          <span>Status Integrasi Telegram</span>
        </div>

        <div
          className={`flex items-start gap-2 px-4 py-3 rounded-lg border font-medium ${
            telegramReady
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-amber-50 border-amber-200 text-amber-800'
          }`}
        >
          {telegramReady ? (
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          )}
          <div className="space-y-1">
            {telegramReady ? (
              <p>
                Bot Telegram terkonfigurasi. Chat ID tujuan:{' '}
                <span className="font-mono font-bold">{status?.chatIdMasked}</span>
              </p>
            ) : (
              <>
                <p>Bot Telegram belum dikonfigurasi.</p>
                <p className="font-normal">
                  Isi <span className="font-mono font-bold">TELEGRAM_BOT_TOKEN</span> dan{' '}
                  <span className="font-mono font-bold">TELEGRAM_CHAT_ID</span> di cPanel →{' '}
                  <span className="font-semibold">Setup Node.js App → Environment Variables</span>, lalu
                  Restart aplikasi. Lihat <span className="font-mono">DEPLOY.md</span> untuk langkah
                  lengkap.
                </p>
              </>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="border border-slate-200 rounded-lg p-3 space-y-0.5">
            <p className="text-slate-500">Terkirim hari ini</p>
            <p className="font-display text-lg font-bold text-slate-900">
              {status?.sentTodayCount ?? 0}
            </p>
          </div>
          <div className="border border-slate-200 rounded-lg p-3 space-y-0.5">
            <p className="text-slate-500">Pemeriksaan terakhir</p>
            <p className="font-semibold text-slate-900">
              {status?.lastRunAt
                ? new Date(status.lastRunAt).toLocaleString('id-ID')
                : 'Belum pernah dijalankan'}
            </p>
          </div>
          <div className="border border-slate-200 rounded-lg p-3 space-y-0.5">
            <p className="text-slate-500">Ringkasan terakhir</p>
            <p className="font-semibold text-slate-900">{status?.lastRunSummary || '-'}</p>
          </div>
        </div>

        {status?.lastError && (
          <div className="flex items-start gap-2 px-4 py-3 bg-red-50 border border-red-200 text-red-700 rounded-lg">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>
              <span className="font-bold">Error terakhir: </span>
              {status.lastError}
            </span>
          </div>
        )}
      </div>

      {/* Pengaturan umum */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-xs">
        <div className="flex items-center gap-2 font-display text-base font-bold text-slate-900 border-b border-slate-200 pb-3">
          <Clock className="w-4 h-4 text-blue-700" />
          <span>Jadwal &amp; Mode Pengiriman</span>
        </div>

        <label className="flex items-start gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={config.enabled}
            onChange={(e) => setConfig({ ...config, enabled: e.target.checked })}
            className="mt-0.5 w-4 h-4 accent-blue-700 cursor-pointer"
          />
          <span>
            <span className="block font-semibold text-slate-800">Aktifkan notifikasi Telegram</span>
            <span className="block text-slate-500">
              Jika dimatikan, tidak ada notifikasi yang dikirim (baik terjadwal maupun real-time).
            </span>
          </span>
        </label>

        <label className="flex items-start gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={config.realtimeOnSave}
            onChange={(e) => setConfig({ ...config, realtimeOnSave: e.target.checked })}
            className="mt-0.5 w-4 h-4 accent-blue-700 cursor-pointer"
          />
          <span>
            <span className="block font-semibold text-slate-800">
              Kirim juga saat data disimpan (real-time)
            </span>
            <span className="block text-slate-500">
              Notifikasi langsung dikirim ketika Data Shipment atau Kepabeanan diperbarui.
            </span>
          </span>
        </label>

        <div className="max-w-xs">
          <label className="block font-semibold text-slate-700 mb-1">
            Jam pengiriman otomatis harian (WIB)
          </label>
          <select
            value={config.sendHour}
            onChange={(e) => setConfig({ ...config, sendHour: Number(e.target.value) })}
            className="w-full border border-slate-300 rounded-lg px-3 py-2 cursor-pointer"
          >
            {Array.from({ length: 24 }, (_, h) => (
              <option key={h} value={h}>
                {String(h).padStart(2, '0')}:00 WIB
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Daftar peristiwa */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-xs">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2 font-display text-base font-bold text-slate-900">
            <Send className="w-4 h-4 text-blue-700" />
            <span>Peristiwa Notifikasi ({config.events.length})</span>
          </div>
          <button
            type="button"
            onClick={addCustomEvent}
            className="px-3 py-1.5 border border-slate-300 rounded-lg bg-slate-50 hover:bg-slate-100 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah Peristiwa</span>
          </button>
        </div>

        <div className="space-y-4">
          {config.events.map((event) => (
            <div key={event.id} className="border border-slate-200 rounded-lg p-4 space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={event.enabled}
                    onChange={(e) => updateEvent(event.id, { enabled: e.target.checked })}
                    className="w-4 h-4 accent-blue-700 cursor-pointer"
                  />
                  <span className="font-semibold text-slate-700">Aktif</span>
                </label>

                <input
                  type="text"
                  value={event.label}
                  maxLength={120}
                  onChange={(e) => updateEvent(event.id, { label: e.target.value })}
                  className="flex-1 min-w-[200px] border border-slate-300 rounded-lg px-3 py-2 font-semibold"
                />

                <span className="font-mono text-[11px] px-2 py-1 rounded bg-slate-100 text-slate-600">
                  {event.builtIn ? 'bawaan' : 'kustom'}
                </span>

                {!event.builtIn && (
                  <button
                    type="button"
                    onClick={() => removeEvent(event.id)}
                    className="px-2.5 py-1.5 border border-red-200 text-red-700 rounded-lg bg-red-50 hover:bg-red-100 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Jenis Pemicu</label>
                  <select
                    value={event.trigger}
                    disabled={Boolean(event.builtIn)}
                    onChange={(e) =>
                      updateEvent(event.id, { trigger: e.target.value as NotifTriggerKind })
                    }
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 cursor-pointer disabled:bg-slate-100 disabled:cursor-not-allowed"
                  >
                    {(Object.keys(TRIGGER_LABELS) as NotifTriggerKind[]).map((kind) => (
                      <option key={kind} value={kind}>
                        {TRIGGER_LABELS[kind]}
                      </option>
                    ))}
                  </select>
                </div>

                {(event.trigger === 'ETA_LESS_THAN' ||
                  event.trigger === 'DAYS_SINCE_STATUS_OVER') && (
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Ambang Hari</label>
                    <input
                      type="number"
                      min={0}
                      max={365}
                      value={event.thresholdDays ?? 1}
                      onChange={(e) => updateEvent(event.id, { thresholdDays: Number(e.target.value) })}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2"
                    />
                  </div>
                )}

                {(event.trigger === 'STATUS_IS' || event.trigger === 'DAYS_SINCE_STATUS_OVER') && (
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Status Shipment</label>
                    <select
                      value={event.status ?? ''}
                      onChange={(e) =>
                        updateEvent(event.id, { status: e.target.value as ShipmentStatus })
                      }
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 cursor-pointer"
                    >
                      <option value="">— pilih status —</option>
                      {SHIPMENT_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {event.trigger === 'RESPON_IS' && (
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Respon Kepabeanan
                    </label>
                    <input
                      type="text"
                      value={event.respon ?? ''}
                      maxLength={60}
                      placeholder="mis. SPPB"
                      onChange={(e) => updateEvent(event.id, { respon: e.target.value })}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Template Pesan</label>
                <textarea
                  rows={6}
                  value={event.template}
                  maxLength={2000}
                  onChange={(e) => updateEvent(event.id, { template: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono text-[11px] leading-relaxed"
                />
                <div className="flex items-center justify-between gap-3 mt-1">
                  <p className="text-slate-500">
                    Placeholder:{' '}
                    <span className="font-mono">{PLACEHOLDERS.map((p) => `{{${p}}}`).join(' ')}</span>
                  </p>
                  <button
                    type="button"
                    onClick={() => setPreviewEventId(event.id)}
                    className="text-blue-700 font-semibold hover:underline cursor-pointer whitespace-nowrap"
                  >
                    Lihat pratinjau
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Pratinjau */}
      {previewEvent && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3 text-xs">
          <div className="flex items-center gap-2 font-display text-base font-bold text-slate-900 border-b border-slate-200 pb-3">
            <Send className="w-4 h-4 text-blue-700" />
            <span>Pratinjau Pesan — {previewEvent.label}</span>
          </div>
          <pre className="whitespace-pre-wrap font-mono text-[11px] bg-slate-900 text-slate-100 rounded-lg p-4 overflow-x-auto">
            {previewText}
          </pre>
          <p className="text-slate-500">
            Pratinjau memakai data contoh. Karakter khusus (<span className="font-mono">_ * [ ] `</span>)
            otomatis di-escape agar pesan Telegram tidak gagal dikirim.
          </p>
        </div>
      )}

      {/* Aksi */}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={busy !== null}
          className="px-5 py-2.5 bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white rounded-lg font-semibold inline-flex items-center gap-2 cursor-pointer"
        >
          {busy === 'save' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          <span>Simpan Pengaturan</span>
        </button>
        <button
          type="button"
          onClick={() => void handleTest()}
          disabled={busy !== null}
          className="px-5 py-2.5 border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-800 rounded-lg font-semibold inline-flex items-center gap-2 cursor-pointer"
        >
          {busy === 'test' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          <span>Kirim Pesan Uji</span>
        </button>
        <button
          type="button"
          onClick={() => void handleRun()}
          disabled={busy !== null}
          className="px-5 py-2.5 border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-800 rounded-lg font-semibold inline-flex items-center gap-2 cursor-pointer"
        >
          {busy === 'run' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
          <span>Jalankan Pemeriksaan Sekarang</span>
        </button>
        <button
          type="button"
          onClick={() => void loadConfig()}
          disabled={busy !== null}
          className="px-4 py-2.5 text-slate-600 hover:text-slate-900 disabled:opacity-60 font-semibold inline-flex items-center gap-2 cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" />
          <span>Muat Ulang</span>
        </button>
        {runResult && (
          <span className="text-slate-600 font-medium">
            Hasil: {runResult.sent}/{runResult.total} terkirim
          </span>
        )}
      </div>
    </div>
  );
};
