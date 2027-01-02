import type { CmsSettings, InvoiceRecord, SuratJalan } from '../types.ts';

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

/**
 * Tautan pendek yang dicetak pada QR.
 *
 * Token HMAC pada `DOC_VERIFY_PATH` panjangnya >500 karakter sehingga QR
 * membengkak sampai versi 23 (109x109 modul) dan tidak terbaca kamera ponsel.
 * QR kini hanya memuat tautan pendek `/v/q1_<kode>_<id>`; server yang menyusun
 * ulang payload bertanda tangan dari id dokumen. Rute `/verify/<token>` lama
 * tetap dilayani agar QR yang sudah tercetak lebih dulu tidak mati.
 */
export const DOC_QR_LINK_PATH = '/v/';

/** Awalan penanda versi tautan pendek, supaya format bisa berubah kelak. */
export const DOC_QR_TOKEN_PREFIX = 'q1_';

/** Rute server yang menyajikan gambar tanda tangan & stempel untuk halaman verifikasi. */
export const DOC_QR_IMAGE_PATH = '/api/qr-image/';

/** Kode jenis dokumen yang dipakai pada tautan pendek. */
export type DocQrKindCode = 'sj' | 'inv';

export interface DocQrLink {
  kindCode: DocQrKindCode;
  id: string;
}

export const DOC_QR_KIND_CODES: Record<DocQrKind, DocQrKindCode> = {
  SURAT_JALAN: 'sj',
  INVOICE: 'inv',
};

export function docQrKindFromCode(kindCode: string): DocQrKind | null {
  if (kindCode === 'sj') return 'SURAT_JALAN';
  if (kindCode === 'inv') return 'INVOICE';
  return null;
}

export function isDocQrKindCode(value: string): value is DocQrKindCode {
  return value === 'sj' || value === 'inv';
}

/** Membentuk tautan pendek yang dicetak pada QR dokumen. */
export function buildDocQrLink(kindCode: DocQrKindCode, id: string, origin = ''): string {
  const base = String(origin || '').trim().replace(/\/+$/, '');
  return `${base}${DOC_QR_LINK_PATH}${DOC_QR_TOKEN_PREFIX}${kindCode}_${encodeURIComponent(id)}`;
}

/**
 * Membaca tautan pendek dari path browser (`/v/q1_sj_sj-1`). Mengembalikan null
 * bila path tidak sesuai supaya aplikasi tetap berjalan normal.
 */
export function parseDocQrLink(pathname: string): DocQrLink | null {
  const path = String(pathname || '');
  const index = path.indexOf(DOC_QR_LINK_PATH);
  if (index === -1) return null;
  const raw = path.slice(index + DOC_QR_LINK_PATH.length).split(/[?#]/)[0];
  if (!raw.startsWith(DOC_QR_TOKEN_PREFIX)) return null;
  const match = /^(sj|inv)_(.+)$/.exec(raw.slice(DOC_QR_TOKEN_PREFIX.length));
  if (!match) return null;
  const id = decodeURIComponent(match[2]);
  return id ? { kindCode: match[1] as DocQrKindCode, id } : null;
}

/** URL gambar tanda tangan & stempel yang ditampilkan pada halaman verifikasi. */
export type DocQrImageSlot = 'sig' | 'stamp';

export function buildDocQrImageUrl(
  kindCode: DocQrKindCode,
  id: string,
  slot: DocQrImageSlot
): string {
  return `${DOC_QR_IMAGE_PATH}${kindCode}/${encodeURIComponent(id)}/${slot}`;
}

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

export function resolveSuratJalanQrImages(
  record: Pick<SuratJalan, 'pengirimSignatureStampUrl'>,
  settings: Pick<
    CmsSettings,
    'suratJalanQrSignatureUrl' | 'suratJalanQrStampUrl' | 'suratJalanQrSignatureStampUrl'
  >
): { signatureUrl: string; stampUrl: string } {
  const legacySignatureUrl = settings.suratJalanQrStampUrl
    ? ''
    : settings.suratJalanQrSignatureStampUrl || record.pengirimSignatureStampUrl || '';
  return {
    signatureUrl: settings.suratJalanQrSignatureUrl || legacySignatureUrl,
    stampUrl: settings.suratJalanQrStampUrl || '',
  };
}

export function resolveInvoiceQrImages(
  record: Pick<InvoiceRecord, 'signatureUrl' | 'stampUrl'>,
  settings: Pick<CmsSettings, 'defaultSignatureUrl' | 'companyStampUrl'>
): { signatureUrl: string; stampUrl: string } {
  return {
    signatureUrl: settings.defaultSignatureUrl || record.signatureUrl || '',
    stampUrl: settings.companyStampUrl || record.stampUrl || '',
  };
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
