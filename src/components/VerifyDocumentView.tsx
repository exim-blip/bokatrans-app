import React, { useEffect, useState } from 'react';
import { AlertTriangle, Anchor, CheckCircle2, ShieldCheck } from 'lucide-react';
import {
  buildDocQrImageUrl,
  formatDocQrKind,
  type DocQrLink,
  type DocQrPayload,
} from '../utils/docQr.ts';
import { formatDateIdLong } from '../utils/formatters.ts';

interface VerifyDocumentViewProps {
  /** Tautan pendek `/v/q1_<kode>_<id>` yang kini tercetak pada QR. */
  link: DocQrLink | null;
  /** Token panjang `/verify/<token>` untuk QR yang sudah tercetak lebih dulu. */
  legacyToken: string | null;
  appTitle: string;
  appLogoUrl: string;
}

interface VerifyData {
  payload: DocQrPayload;
  hasSignature: boolean;
  hasStamp: boolean;
}

type VerifyState =
  | { phase: 'loading' }
  | { phase: 'valid'; data: VerifyData }
  | { phase: 'invalid'; reason: string }
  | { phase: 'error'; message: string };

function reasonMessage(reason: string): string {
  switch (reason) {
    case 'INVALID_SIGNATURE':
      return 'Tanda tangan digital QR tidak cocok. Dokumen ini tidak diterbitkan oleh sistem.';
    case 'UNSUPPORTED_VERSION':
      return 'Versi token verifikasi tidak dikenal. Perbarui aplikasi lalu pindai ulang.';
    case 'MALFORMED':
      return 'Isi QR tidak dapat dibaca sebagai token verifikasi BOKATRANS.';
    default:
      return 'QR tidak terdaftar pada sistem.';
  }
}

export const VerifyDocumentView: React.FC<VerifyDocumentViewProps> = ({
  link,
  legacyToken,
  appTitle,
  appLogoUrl,
}) => {
  const [state, setState] = useState<VerifyState>({ phase: 'loading' });
  const [settings, setSettings] = useState<{ appTitle: string; appLogoUrl: string }>({
    appTitle: '',
    appLogoUrl: '',
  });

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch('/api/public-settings', { cache: 'no-store' });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as { appTitle?: string; appLogoUrl?: string };
        if (!cancelled) {
          setSettings({ appTitle: data.appTitle || '', appLogoUrl: data.appLogoUrl || '' });
        }
      } catch {
        // Prop dari snapshot dipakai sebagai cadangan.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      try {
        if (link) {
          const res = await fetch(`/api/qr/${link.kindCode}/${encodeURIComponent(link.id)}`, {
            cache: 'no-store',
          });
          const data = (await res.json()) as {
            valid?: boolean;
            reason?: string;
            payload?: DocQrPayload;
            hasSignature?: boolean;
            hasStamp?: boolean;
          };
          if (cancelled) return;
          if (res.ok && data.valid && data.payload) {
            setState({
              phase: 'valid',
              data: {
                payload: data.payload,
                hasSignature: Boolean(data.hasSignature),
                hasStamp: Boolean(data.hasStamp),
              },
            });
          } else {
            setState({ phase: 'invalid', reason: data.reason || 'NOT_FOUND' });
          }
          return;
        }

        const res = await fetch(`/api/verify/${encodeURIComponent(legacyToken || '')}`, {
          cache: 'no-store',
        });
        const data = (await res.json()) as {
          valid?: boolean;
          reason?: string;
          payload?: DocQrPayload;
        };
        if (cancelled) return;
        if (res.ok && data.valid && data.payload) {
          setState({
            phase: 'valid',
            data: { payload: data.payload, hasSignature: false, hasStamp: false },
          });
        } else {
          setState({ phase: 'invalid', reason: data.reason || 'NOT_FOUND' });
        }
      } catch (err) {
        if (!cancelled) {
          setState({
            phase: 'error',
            message: (err as Error).message || 'Gagal menghubungi server verifikasi.',
          });
        }
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [link, legacyToken]);

  const displayTitle = settings.appTitle || appTitle || 'BOKATRANS';
  const displayLogo = settings.appLogoUrl || appLogoUrl;

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4 sm:p-6">
      <section className="w-full max-w-lg rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-xl">
        <header className="flex items-center gap-3 border-b border-slate-800 pb-4">
          {displayLogo ? (
            <img
              src={displayLogo}
              alt={displayTitle}
              referrerPolicy="no-referrer"
              className="h-10 w-auto max-w-[140px] object-contain"
            />
          ) : (
            <div className="flex h-10 w-10 items-center justify-center rounded bg-slate-800">
              <Anchor className="h-5 w-5" />
            </div>
          )}
          <div className="min-w-0">
            <div className="font-display text-sm font-bold uppercase tracking-wide">
              {displayTitle}
            </div>
            <div className="text-xs text-slate-400">Verifikasi Keaslian Dokumen</div>
          </div>
        </header>

        {state.phase === 'loading' && (
          <p className="py-8 text-center text-sm text-slate-400">Memeriksa token dokumen...</p>
        )}

        {state.phase === 'error' && (
          <div className="mt-5 flex items-start gap-3 rounded-xl border border-amber-900/70 bg-amber-950/40 p-4">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
            <div className="text-sm text-amber-200">{state.message}</div>
          </div>
        )}

        {state.phase === 'invalid' && (
          <div className="mt-5 flex items-start gap-3 rounded-xl border border-red-900/70 bg-red-950/40 p-4">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />
            <div className="text-sm text-red-200">
              <div className="font-semibold">Dokumen TIDAK VALID</div>
              <div className="mt-1 text-red-300/90">{reasonMessage(state.reason)}</div>
            </div>
          </div>
        )}

        {state.phase === 'valid' && (
          <>
            <div className="mt-5 flex items-start gap-3 rounded-xl border border-emerald-900/70 bg-emerald-950/40 p-4">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
              <div className="text-sm text-emerald-200">
                <div className="font-semibold">
                  DOKUMEN VALID — {formatDocQrKind(state.data.payload.kind)}
                </div>
                <div className="mt-1 text-emerald-300/90">
                  QR diterbitkan oleh sistem dan cocok dengan data arsip.
                </div>
              </div>
            </div>

            <dl className="mt-5 divide-y divide-slate-800 text-sm">
              <VerifyRow label="Nomor Dokumen" value={state.data.payload.doc} mono />
              <VerifyRow label="Tanggal" value={formatDateIdLong(state.data.payload.date)} />
              <VerifyRow
                label={state.data.payload.kind === 'SURAT_JALAN' ? 'Importir' : 'Customer / Vendor'}
                value={state.data.payload.party || '-'}
              />
              <VerifyRow
                label={
                  state.data.payload.kind === 'SURAT_JALAN' ? 'No. Order / Container' : 'No. Order'
                }
                value={state.data.payload.ref || '-'}
                mono
              />
              <VerifyRow
                label={state.data.payload.kind === 'SURAT_JALAN' ? 'Pengirim' : 'Ditandatangani Oleh'}
                value={state.data.payload.sign || '-'}
              />
              <VerifyRow label="Penerbit" value={state.data.payload.issuer || '-'} />
              {(state.data.payload.extra || []).map((field) => (
                <VerifyRow key={field.label} label={field.label} value={field.value || '-'} />
              ))}
            </dl>

            {link && (state.data.hasSignature || state.data.hasStamp) && (
              <div className="mt-5 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                  {state.data.payload.kind === 'SURAT_JALAN'
                    ? 'Tanda Tangan & Stempel Pengirim'
                    : 'Tanda Tangan & Stempel'}
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-4">
                  {state.data.hasSignature && state.data.hasStamp ? (
                    <figure className="flex flex-col items-center gap-2">
                      <div className="relative h-32 w-[200px] overflow-hidden rounded bg-white">
                        <img
                          src={buildDocQrImageUrl(link.kindCode, link.id, 'stamp')}
                          alt="Stempel dokumen"
                          className="absolute inset-0 m-auto max-h-32 max-w-full object-contain p-1"
                        />
                        <img
                          src={buildDocQrImageUrl(link.kindCode, link.id, 'sig')}
                          alt="Tanda tangan dokumen"
                          className="absolute inset-0 z-10 m-auto max-h-32 max-w-full object-contain p-1"
                        />
                      </div>
                      <figcaption className="text-[11px] text-slate-500">
                        Tanda tangan &amp; stempel
                      </figcaption>
                    </figure>
                  ) : (
                    <>
                      {state.data.hasSignature && (
                        <figure className="flex flex-col items-center gap-2">
                          <img
                            src={buildDocQrImageUrl(link.kindCode, link.id, 'sig')}
                            alt="Tanda tangan dokumen"
                            className="max-h-32 w-auto max-w-[200px] rounded bg-white object-contain p-1"
                          />
                          <figcaption className="text-[11px] text-slate-500">
                            Tanda tangan
                          </figcaption>
                        </figure>
                      )}
                      {state.data.hasStamp && (
                        <figure className="flex flex-col items-center gap-2">
                          <img
                            src={buildDocQrImageUrl(link.kindCode, link.id, 'stamp')}
                            alt="Stempel perusahaan"
                            className="max-h-32 w-auto max-w-[200px] rounded bg-white object-contain p-1"
                          />
                          <figcaption className="text-[11px] text-slate-500">Stempel</figcaption>
                        </figure>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}

            <p className="mt-5 flex items-center gap-2 text-xs text-slate-500">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              {state.data.payload.kind === 'SURAT_JALAN'
                ? 'Halaman ini menampilkan metadata arsip Surat Jalan. Cocokkan nomor dokumen dan nama pengirim dengan lembar cetak untuk memastikan keasliannya.'
                : 'Halaman ini menampilkan metadata arsip Invoice. Cocokkan nomor dokumen, nama pihak, dan total tagihan dengan lembar cetak untuk memastikan keasliannya.'}
            </p>
          </>
        )}
      </section>
    </main>
  );
};

const VerifyRow: React.FC<{ label: string; value: string; mono?: boolean }> = ({
  label,
  value,
  mono,
}) => (
  <div className="flex items-start justify-between gap-4 py-2">
    <dt className="text-slate-400">{label}</dt>
    <dd className={`text-right font-semibold text-slate-100 ${mono ? 'font-mono' : ''}`}>
      {value}
    </dd>
  </div>
);
