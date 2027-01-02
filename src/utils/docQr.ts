import type { InvoiceRecord, SuratJalan } from '../types.ts';

/**
 * Bentuk data QR verifikasi dokumen (Surat Jalan & Invoice).
 *
 * Modul ini sengaja bebas dari API Node (tanpa `node:crypto`) supaya bisa
 * dipakai bersama oleh server maupun browser. Operasi token yang butuh kunci
 * HMAC ada di `docQrToken.ts` (khusus server).
 */

export type DocQrKind = 'SURAT_JALAN' | 'INVOICE';

export interface DocQrField {
  label: string;
  value: string;
}

export interface DocQrPayload {
  v: 1;
  kind: DocQrKind;
  /** Nomor dokumen: noSurat / noInvoice. */
  doc: string;
  date: string;
  /** Importir (Surat Jalan) atau customer/vendor (Invoice). */
  party: string;
  /** Referensi operasional: no order & no container. */
  ref: string;
  /** Nama penandatangan pada dokumen. */
  sign: string;
  /** Nama perusahaan penerbit. */
  issuer: string;
  extra: DocQrField[];
}

/** Halaman verifikasi yang dibuka saat QR dipindai. */
export const DOC_VERIFY_PATH = '/verify/';

export function buildDocQrPayload(input: Omit<DocQrPayload, 'v'>): DocQrPayload {
  return { v: 1, ...input };
}

export function buildSuratJalanQrPayload(sj: SuratJalan, companyName: string): DocQrPayload {
  return buildDocQrPayload({
    kind: 'SURAT_JALAN',
    doc: sj.noSurat || '-',
    date: sj.tanggalSurat || '',
    party: sj.importir || '',
    ref: [sj.noOrder, sj.noContainer].filter(Boolean).join(' / '),
    sign: sj.pengirim || companyName || '',
    issuer: companyName || '',
    extra: [
      { label: 'No. Polisi Truck', value: sj.noPolisiTruck || '' },
      { label: 'Tujuan Bongkar', value: sj.tujuanBongkarNama || '' },
    ],
  });
}

export function buildInvoiceQrPayload(inv: InvoiceRecord, companyName: string): DocQrPayload {
  return buildDocQrPayload({
    kind: 'INVOICE',
    doc: inv.noInvoice || '-',
    date: inv.tanggalInvoice || '',
    party: inv.cnee || '',
    ref: inv.noOrder || '',
    sign: inv.makerName || inv.createdBy || companyName || '',
    issuer: companyName || '',
    extra: [
      { label: 'Status', value: inv.status || '' },
      { label: 'Total', value: `${inv.currency || 'IDR'} ${Number(inv.grandTotal) || 0}` },
    ],
  });
}

/** Membentuk tautan absolut halaman verifikasi dari token. */
export function buildDocVerifyUrl(token: string, origin: string): string {
  const base = String(origin || '').trim().replace(/\/+$/, '');
  return `${base}${DOC_VERIFY_PATH}${token}`;
}

/**
 * Membaca token dari path browser (`/verify/<token>`). Mengembalikan null bila
 * path tidak sesuai supaya aplikasi tetap berjalan normal.
 */
export function parseDocVerifyPath(pathname: string): string | null {
  const path = String(pathname || '');
  const index = path.indexOf(DOC_VERIFY_PATH);
  if (index === -1) return null;
  const token = path.slice(index + DOC_VERIFY_PATH.length).split(/[?#]/)[0];
  return token ? decodeURIComponent(token) : null;
}

export function formatDocQrKind(kind: DocQrKind): string {
  return kind === 'SURAT_JALAN' ? 'Surat Jalan' : 'Invoice';
}
