import React, { useEffect, useState } from 'react';
import { AlertTriangle, Anchor, CheckCircle2, ShieldCheck } from 'lucide-react';
import { formatDocQrKind, type DocQrPayload } from '../utils/docQr.ts';
import { formatDateIdLong } from '../utils/formatters.ts';

interface VerifyDocumentViewProps {
  token: string;
  appTitle: string;
  appLogoUrl: string;
}

type VerifyState =
  | { phase: 'loading' }
  | { phase: 'valid'; payload: DocQrPayload }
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
  token,
  appTitle,
  appLogoUrl,
}) => {
  const [state, setState] = useState<VerifyState>({ phase: 'loading' });

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      try {
        const res = await fetch(`/api/verify/${encodeURIComponent(token)}`, { cache: 'no-store' });
        const data = (await res.json()) as { valid?: boolean; reason?: string; payload?: DocQrPayload };
        if (cancelled) return;
        if (res.ok && data.valid && data.payload) {
          setState({ phase: 'valid', payload: data.payload });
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
  }, [token]);

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4 sm:p-6">
      <section className="w-full max-w-lg rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-xl">
        <header className="flex items-center gap-3 border-b border-slate-800 pb-4">
          {appLogoUrl ? (
            <img
              src={appLogoUrl}
              alt={appTitle}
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
              {appTitle || 'BOKATRANS'}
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
                  DOKUMEN VALID — {formatDocQrKind(state.payload.kind)}
                </div>
                <div className="mt-1 text-emerald-300/90">
                  QR diterbitkan oleh sistem dan cocok dengan data arsip.
                </div>
              </div>
            </div>

            <dl className="mt-5 divide-y divide-slate-800 text-sm">
              <VerifyRow label="Nomor Dokumen" value={state.payload.doc} mono />
              <VerifyRow label="Tanggal" value={formatDateIdLong(state.payload.date)} />
              <VerifyRow
                label={state.payload.kind === 'SURAT_JALAN' ? 'Importir' : 'Customer / Vendor'}
                value={state.payload.party || '-'}
              />
              <VerifyRow
                label={state.payload.kind === 'SURAT_JALAN' ? 'No. Order / Container' : 'No. Order'}
                value={state.payload.ref || '-'}
                mono
              />
              <VerifyRow label="Ditandatangani Oleh" value={state.payload.sign || '-'} />
              <VerifyRow label="Penerbit" value={state.payload.issuer || '-'} />
              {(state.payload.extra || []).map((field) => (
                <VerifyRow key={field.label} label={field.label} value={field.value || '-'} />
              ))}
            </dl>

            <p className="mt-5 flex items-center gap-2 text-xs text-slate-500">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              Halaman ini hanya menampilkan metadata. Tanda tangan dan stempel pada dokumen
              dicetak terpisah dan tetap harus diperiksa secara visual.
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
