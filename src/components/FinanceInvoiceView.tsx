import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Anchor,
  Check,
  CheckCircle2,
  Edit3,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Search,
  Settings2,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  AccountingParty,
  AlamatGudang,
  CmsSettings,
  CrudPermission,
  InvoiceDocType,
  InvoiceLineItem,
  InvoiceNoteOptions,
  InvoiceRecord,
  InvoiceRecordKind,
  InvoiceServiceOptions,
  InvoiceTaxOption,
  InvoiceTaxOptions,
  PlanShipment,
  Shipment,
} from '../types.ts';
import {
  formatCurrency,
  formatDateId,
  formatDateIdLong,
  formatInvoiceDocumentNumber,
  getNextInvoiceSeq,
  resolveInvoiceDocType,
  resolveInvoiceRecordKind,
  summarizeContainers,
  terbilangIdr,
} from '../utils/formatters.ts';
import { QRCodeSVG } from 'qrcode.react';
import { buildDocQrLink, buildInvoiceQrPayload } from '../utils/docQr.ts';

interface FinanceInvoiceViewProps {
  mode: 'generator' | 'list';
  variant?: InvoiceRecordKind;
  settings: CmsSettings;
  shipments: Shipment[];
  planShipments?: PlanShipment[];
  customers: AccountingParty[];
  vendors?: AccountingParty[];
  alamatGudang?: AlamatGudang[];
  invoices: InvoiceRecord[];
  docQrTokens?: Record<string, string>;
  currentUserName: string;
  generatorCrud: CrudPermission;
  listCrud: CrudPermission;
  onSaveInvoices: (
    nextItems: InvoiceRecord[],
    nextShipments: Shipment[] | undefined,
    action: 'CREATE' | 'UPDATE' | 'DELETE',
    details: string
  ) => Promise<void>;
  onSaveTaxOptions: (nextTaxOptions: InvoiceTaxOptions) => Promise<void>;
  onSaveNoteOptions: (nextNoteOptions: InvoiceNoteOptions) => Promise<void>;
  onSaveServiceOptions: (nextServiceOptions: InvoiceServiceOptions) => Promise<void>;
  onSwitchMode: (mode: 'generator' | 'list') => void;
}

const DEFAULT_TAX_OPTIONS: InvoiceTaxOptions = {
  ppnOptions: [
    { id: 'ppn-0', rate: 0, label: '0% (Non PPN)' },
    { id: 'ppn-1_1', rate: 1.1, label: '1.1% (Freight/Jasa)' },
    { id: 'ppn-11', rate: 11, label: '11% (PPN Umum)' },
  ],
  pph23Options: [
    { id: 'pph-0', rate: 0, label: '0% (Tanpa PPh 23)' },
    { id: 'pph-2', rate: 2, label: '2% (Jasa Non-Reimburse)' },
  ],
};

const DEFAULT_NOTE_OPTIONS: InvoiceNoteOptions = {
  billingNoteOptions: [
    'Pembayaran ditujukan ke rekening perusahaan sebelum jatuh tempo.',
    'Mohon melakukan pembayaran sebelum tanggal jatuh tempo sesuai nominal tagihan.',
  ],
  catatanOptions: [
    'Bukti transfer harap dikirimkan ke email finance dengan mencantumkan No. Invoice / Debit Note.',
    'Bukti transfer harap dikirimkan ke email exim@bokatrans.com dengan mencantumkan No. Invoice.',
  ],
};

const DEFAULT_SERVICE_OPTIONS: InvoiceServiceOptions = {
  salesOptions: [
    'Jasa Customs Clearance Import (PPJK)',
    'Reimbursement Biaya Pelayaran / Kepabeanan',
    'Trucking / Pengiriman Door to Door',
    'Handling & Dokumentasi Kepabeanan',
    'Biaya Storage / Penumpukan',
  ],
  purchaseOptions: [
    'Jasa Customs Clearance Import (PPJK)',
    'Reimbursement Biaya Pelayaran / Kepabeanan',
    'Trucking / Pengiriman Door to Door',
    'Handling & Dokumentasi Kepabeanan',
    'Biaya Storage / Penumpukan',
  ],
};

function deriveShipmentRefFields(
  shp: Shipment | undefined,
  planShipments: PlanShipment[],
  fallbackDate: string
) {
  if (!shp) {
    return {
      noOrder: '',
      refNoInvoice: '',
      refDate: fallbackDate,
      noAju: '',
      noBl: '',
      vessel: '',
      pol: '',
      pod: '',
      cargoType: '',
      gwKgs: '',
      cbm: '',
      party: '',
    };
  }
  const sum = summarizeContainers(shp);
  const matchedPlan = planShipments.find(
    (p) =>
      p.noInvoice &&
      shp.noInv &&
      p.noInvoice.trim().toLowerCase() === shp.noInv.trim().toLowerCase()
  );
  const cargoType =
    sum.partySummary === 'LCL'
      ? 'LCL'
      : sum.partySummary && sum.partySummary !== '-'
        ? `FCL (${sum.partySummary})`
        : '';
  const gwKgs = sum.totalKgs > 0 ? `${sum.totalKgs.toLocaleString('id-ID')} KGS` : '';
  const cbm = sum.totalCbm > 0 ? `${sum.totalCbm} CBM` : '';

  return {
    noOrder: shp.noOrder || '',
    refNoInvoice: shp.noInv || '',
    refDate: matchedPlan?.tglInvoice || shp.tglBl || fallbackDate,
    noAju: shp.noAju || '',
    noBl: shp.noBl || '',
    vessel: shp.vessel || '',
    pol: shp.pol || '',
    pod: shp.pod || '',
    cargoType,
    gwKgs,
    cbm,
    party: sum.partySummary || '',
  };
}

interface InvoiceDocumentSheetProps {
  doc: InvoiceRecord;
  settings: CmsSettings;
  shipments: Shipment[];
  planShipments: PlanShipment[];
  variant: 'preview' | 'print';
  partyLabel?: string;
  printRef?: React.Ref<HTMLDivElement>;
  printScale?: number;
  isPreparingPrint?: boolean;
  /** Tautan verifikasi QR; kosong berarti QR tidak dicetak. */
  verifyUrl?: string;
}

/** Baris tabel dokumen: minimal `minRows` baris; baris tanpa uraian dibiarkan kosong. */
export function buildInvoiceSheetRows(
  items: InvoiceLineItem[],
  minRows = 9
): Array<InvoiceLineItem | null> {
  const filled = items.filter((it) => (it.deskripsi || '').trim() !== '');
  const total = Math.max(minRows, filled.length);
  return Array.from({ length: total }, (_, i) => filled[i] ?? null);
}

const InvoiceDocumentSheet: React.FC<InvoiceDocumentSheetProps> = ({
  doc,
  settings,
  shipments,
  planShipments,
  variant,
  partyLabel = 'Ditagihkan Kepada',
  printRef,
  printScale = 1,
  isPreparingPrint = false,
  verifyUrl,
}) => {
  const isPrint = variant === 'print';
  const docType = resolveInvoiceDocType(doc);
  const logo = settings.kopLogoUrl || settings.appLogoUrl;
  const linkedShipment = useMemo(
    () =>
      shipments.find(
        (s) =>
          (doc.shipmentId && s.id === doc.shipmentId) ||
          (doc.noOrder && s.noOrder === doc.noOrder)
      ),
    [shipments, doc.shipmentId, doc.noOrder]
  );
  const derivedRef = useMemo(
    () => deriveShipmentRefFields(linkedShipment, planShipments, doc.tanggalInvoice),
    [linkedShipment, planShipments, doc.tanggalInvoice]
  );

  const shipmentRefRows: Array<{ label: string; value: string; mono?: boolean }> = [
    { label: 'No. Order', value: doc.noOrder || derivedRef.noOrder || '-', mono: true },
    { label: 'No. AJU', value: doc.noAju || derivedRef.noAju || '-', mono: true },
    { label: 'No. B/L', value: doc.noBl || derivedRef.noBl || '-', mono: true },
    { label: 'Vessel / Voyage', value: doc.vessel || derivedRef.vessel || '-' },
    { label: 'POL', value: doc.pol || derivedRef.pol || '-' },
    { label: 'POD', value: doc.pod || derivedRef.pod || '-' },
    { label: 'Cargo Type', value: doc.cargoType || derivedRef.cargoType || '-', mono: true },
    { label: 'GW (KGS)', value: doc.gwKgs || derivedRef.gwKgs || '-', mono: true },
    { label: 'CBM', value: doc.cbm || derivedRef.cbm || '-', mono: true },
  ];

  const bankCompanyName = doc.bankCompanyName || settings.bankCompanyName || settings.companyName;
  const bankName = doc.bankName || settings.bankName || '-';
  const bankAddress = doc.bankAddress || settings.bankAddress || '-';
  const bankAccountNumber = doc.bankAccountNumber || settings.bankAccountNumber || '-';
  const makerName = doc.makerName || doc.createdBy || '-';
  const signatureUrl = doc.signatureUrl ?? settings.defaultSignatureUrl ?? '';
  const stampUrl = doc.stampUrl ?? settings.companyStampUrl ?? '';
  const companyCity = (settings.companyCity || '').trim();
  const sheetRows = useMemo(() => buildInvoiceSheetRows(doc.items, 9), [doc.items]);

  return (
    <div
      ref={isPrint ? printRef : undefined}
      className={
        isPrint
          ? 'hidden print-only print-a4-sheet print-a4-invoice text-[11px] text-slate-900 space-y-3.5'
          : 'invoice-doc-frame rounded-xl text-xs space-y-4'
      }
      style={
        isPrint
          ? {
              zoom: printScale,
              ...(isPreparingPrint
                ? {
                    display: 'block',
                    position: 'fixed',
                    left: '-10000px',
                    top: 0,
                    visibility: 'hidden',
                  }
                : {}),
            }
          : undefined
      }
    >
      {/* KOP SURAT */}
      <div
        className={`flex items-start justify-between border-b-2 border-slate-900 gap-4 ${
          isPrint ? 'pb-3' : 'pb-4'
        }`}
      >
        <div className={`flex items-center min-w-0 ${isPrint ? 'gap-4' : 'gap-3'}`}>
          {logo ? (
            <img
              src={logo}
              alt={settings.companyName}
              referrerPolicy="no-referrer"
              className={
                isPrint
                  ? 'h-14 w-auto max-w-[185px] object-contain shrink-0'
                  : 'h-11 md:h-12 w-auto max-w-[156px] object-contain shrink-0'
              }
            />
          ) : (
            <div
              className={`${
                isPrint ? 'w-12 h-12' : 'w-10 h-10'
              } bg-slate-900 text-white rounded flex items-center justify-center shrink-0`}
            >
              <Anchor className={isPrint ? 'w-6 h-6' : 'w-5 h-5'} />
            </div>
          )}
          <div className="min-w-0">
            <div
              className={`font-display font-bold uppercase text-slate-900 ${
                isPrint ? 'text-base' : 'text-sm'
              }`}
            >
              {settings.companyName}
            </div>
            <div className={`${isPrint ? 'text-[10.5px] max-w-md' : 'text-[11px] max-w-xs'} text-slate-600`}>
              {settings.companyAddress}
            </div>
            <div className={`${isPrint ? 'text-[10.5px]' : 'text-[11px]'} text-slate-500 font-mono`}>
              Telp: {settings.companyPhone} · NPWP: {settings.companyNpwp}
            </div>
          </div>
        </div>
        <div className="text-right shrink-0">
          <div
            className={`font-display font-extrabold tracking-tight text-slate-900 ${
              isPrint ? 'text-2xl' : 'text-xl'
            }`}
          >
            {docType === 'DEBIT_NOTE' ? 'DEBIT NOTE' : 'INVOICE'}
          </div>
          <div className={`font-mono font-bold ${isPrint ? 'text-sm text-slate-900' : 'text-blue-700'}`}>
            {doc.noInvoice}
          </div>
          <div className="text-slate-600 mt-0.5 text-[11px]">
            Tanggal: <span className="font-mono">{formatDateId(doc.tanggalInvoice)}</span>
          </div>
          {doc.jatuhTempo && (
            <div className="text-slate-500 text-[10.5px]">
              Jatuh Tempo: <span className="font-mono">{formatDateId(doc.jatuhTempo)}</span>
            </div>
          )}
        </div>
      </div>

      {/* DITAGIHKAN KEPADA + DIKIRIMKAN KEPADA (Kiri) & REFERENSI SHIPMENT (Kanan) */}
      <div
        className={`grid ${isPrint ? 'grid-cols-2' : 'grid-cols-1 md:grid-cols-2'} gap-3 items-start`}
      >
        <div className="flex flex-col gap-2.5">
          <div className="flex-1">
            <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500 mb-1">
              {partyLabel}
            </div>
            <div className="font-bold text-slate-900">{doc.cnee || '-'}</div>
            <div className="font-mono text-slate-600 mt-0.5 text-[11px]">
              NPWP: {doc.npwp || '-'}
            </div>
            <div className="text-slate-600 mt-1 leading-relaxed text-[11px]">
              {doc.alamatCnee || '-'}
            </div>
          </div>

          <div className="flex-1">
            <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500 mb-1">
              IMPORTIR
            </div>
            <div className="space-y-1 text-[11px]">
              <div className="font-semibold text-slate-900">{doc.shippingCnee || '-'}</div>
              <div className="text-slate-700 leading-relaxed">{doc.shippingAddress || '-'}</div>
            </div>
          </div>
        </div>

        <div>
          <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500 mb-1.5 pb-1">
            Referensi Shipment
          </div>
          <div className="space-y-0.5 text-[11px] leading-snug">
            {shipmentRefRows.map((row) => (
              <div key={row.label} className="flex justify-between gap-2">
                <span className="text-slate-500 shrink-0">{row.label}:</span>
                <span
                  className={`text-right break-all ${
                    row.mono ? 'font-mono' : ''
                  } ${row.label === 'No. Order' ? 'font-semibold text-slate-900' : 'text-slate-800'}`}
                >
                  {row.value}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* TABEL URAIAN JASA */}
      <table
        className={`invoice-items-table w-full border border-collapse ${
          isPrint ? 'border-slate-400' : 'border-slate-300'
        }`}
      >
        <thead className="bg-slate-100 text-slate-700">
          <tr>
            <th
              className={`border px-2.5 py-1.5 text-left ${
                isPrint ? 'border-slate-400' : 'border-slate-300'
              }`}
            >
              Uraian Jasa
            </th>
            <th
              className={`border px-2 py-1.5 text-center w-12 ${
                isPrint ? 'border-slate-400' : 'border-slate-300'
              }`}
            >
              Qty
            </th>
            <th
              className={`border px-2.5 py-1.5 text-right ${
                isPrint ? 'border-slate-400' : 'border-slate-300'
              }`}
            >
              Harga Satuan
            </th>
            <th
              className={`border px-2.5 py-1.5 text-right ${
                isPrint ? 'border-slate-400' : 'border-slate-300'
              }`}
            >
              Jumlah
            </th>
          </tr>
        </thead>
        <tbody>
          {sheetRows.map((it, rowIdx) => {
            const cellBorder = isPrint ? 'border-slate-400' : 'border-slate-300';
            return (
              <tr key={it?.id ?? `blank-${rowIdx}`}>
                <td className={`border px-2.5 py-1.5 ${cellBorder}`}>
                  {it ? <div className="font-medium text-slate-900">{it.deskripsi}</div> : null}
                </td>
                <td className={`border px-2 py-1.5 text-center font-mono ${cellBorder}`}>
                  {it ? it.qty : ''}
                </td>
                <td className={`border px-2.5 py-1.5 text-right font-mono ${cellBorder}`}>
                  {it ? formatCurrency(it.hargaSatuan, doc.currency) : ''}
                </td>
                <td className={`border px-2.5 py-1.5 text-right font-mono font-semibold ${cellBorder}`}>
                  {it ? formatCurrency(it.jumlah, doc.currency) : ''}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {/* TERBILANG & TOTAL TAGIHAN */}
      <div
        className={`flex flex-col sm:flex-row justify-between gap-4 border-b pb-3 ${
          isPrint ? 'border-slate-400' : 'border-slate-200'
        }`}
      >
        <div className="text-[11px] text-slate-700 max-w-sm">
          <div className="font-bold text-slate-800 uppercase text-[10px]">Terbilang:</div>
          <div className="italic mt-0.5 font-medium text-slate-900">
            {terbilangIdr(doc.grandTotal)}
          </div>
        </div>
        <div className="w-64 space-y-1 font-mono text-[11px] shrink-0">
          <div className="flex justify-between">
            <span className="text-slate-500">Subtotal:</span>
            <span>{formatCurrency(doc.subtotal, doc.currency)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">PPN ({doc.ppnRate}%):</span>
            <span>{formatCurrency(doc.ppnAmount, doc.currency)}</span>
          </div>
          <div className="flex justify-between text-red-600">
            <span>PPh 23 ({doc.pph23Rate}%):</span>
            <span>-{formatCurrency(doc.pph23Amount, doc.currency)}</span>
          </div>
          <div
            className={`flex justify-between text-sm font-bold text-slate-900 border-t pt-1.5 ${
              isPrint ? 'border-slate-900' : 'border-slate-300'
            }`}
          >
            <span>TOTAL TAGIHAN:</span>
            <span>{formatCurrency(doc.grandTotal, doc.currency)}</span>
          </div>
        </div>
      </div>

      {/* BANK INFORMATION (Kiri) & PEMBUAT INVOICE + TANDA TANGAN + STEMPEL (Kanan) */}
      <div
        className={`grid ${isPrint ? 'grid-cols-12' : 'grid-cols-1 md:grid-cols-12'} gap-4 items-stretch`}
      >
        <div
          className={`${isPrint ? 'col-span-7' : 'md:col-span-7'}`}
        >
          <div className="text-[10px] font-bold uppercase tracking-wide text-slate-600 mb-1.5 pb-1">
            Bank Information
          </div>
          <div className="grid grid-cols-[9rem_1fr] gap-x-2 gap-y-1 text-[11px]">
            <span className="text-slate-500">Company Name:</span>
            <span className="font-semibold text-slate-900">{bankCompanyName || '-'}</span>
            <span className="text-slate-500">Bank Name:</span>
            <span className="font-semibold text-slate-900">{bankName || '-'}</span>
            <span className="text-slate-500">Bank Address:</span>
            <span className="text-slate-700">{bankAddress || '-'}</span>
            <span className="text-slate-500">Account Number:</span>
            <span className="font-mono font-bold text-slate-900">{bankAccountNumber || '-'}</span>
          </div>
        </div>

        <div
          className={`${isPrint ? 'col-span-5' : 'md:col-span-5'} flex flex-col justify-between text-center`}
        >
          <div>
            <div className="text-[10px] font-semibold text-slate-700">
              {companyCity
                ? `${companyCity}, ${formatDateIdLong(doc.tanggalInvoice)}`
                : formatDateIdLong(doc.tanggalInvoice)}
            </div>
            <div className="text-[10px] text-slate-500 mt-0.5">{settings.companyName}</div>
          </div>

          <div className="relative h-20 my-1.5 flex items-center justify-center">
            {stampUrl && (
              <img
                src={stampUrl}
                alt="Stempel Perusahaan"
                referrerPolicy="no-referrer"
                className="h-16 w-auto max-w-[110px] object-contain opacity-90 pointer-events-none select-none"
              />
            )}
            {signatureUrl && (
              <img
                src={signatureUrl}
                alt="Tanda Tangan Pembuat Invoice"
                referrerPolicy="no-referrer"
                className={`h-14 w-auto max-w-[130px] object-contain ${
                  stampUrl ? 'absolute inset-0 m-auto' : ''
                }`}
              />
            )}
            {!stampUrl && !signatureUrl && (
              <span className="text-[9.5px] text-slate-400 italic no-print">
                (Tanda Tangan &amp; Stempel Perusahaan)
              </span>
            )}
          </div>

          {verifyUrl && (
            <div className="flex flex-col items-center gap-0.5 mb-1">
              <QRCodeSVG
                value={verifyUrl}
                size={52}
                level="L"
                marginSize={0}
                bgColor="#ffffff"
                fgColor="#000000"
                title="Verifikasi dokumen"
              />
              <span className="text-[7px] leading-tight text-slate-600">
                Pindai untuk verifikasi dokumen
              </span>
            </div>
          )}

          <div>
            <div className="font-semibold text-slate-900 border-b border-slate-400 pb-0.5 mx-4">
              {makerName}
            </div>
          </div>
        </div>
      </div>

      {/* INFORMASI MENGENAI TAGIHAN (tanpa bingkai, tanpa judul) */}
      <div className="text-[11px] text-slate-700 whitespace-pre-line leading-relaxed">
        {doc.billingNote || '-'}
      </div>
    </div>
  );
};

export const FinanceInvoiceView: React.FC<FinanceInvoiceViewProps> = ({
  mode,
  variant = 'SALE',
  settings,
  shipments,
  planShipments = [],
  customers,
  vendors = [],
  alamatGudang = [],
  invoices,
  docQrTokens,
  currentUserName,
  generatorCrud,
  listCrud,
  onSaveInvoices,
  onSaveTaxOptions,
  onSaveNoteOptions,
  onSaveServiceOptions,
  onSwitchMode,
}) => {
  const isPurchase = variant === 'PURCHASE';
  const partyLabel = isPurchase ? 'Vendor' : 'Ditagihkan Kepada';
  // Penamaan diselaraskan dengan modul Accounting: Sales Invoice / Purchase Invoice.
  const recordNoun = isPurchase ? 'Purchase Invoice' : 'Sales Invoice';
  const canCreate = generatorCrud.create || listCrud.create;
  const canUpdate = generatorCrud.update || listCrud.update;
  const canDelete = generatorCrud.delete || listCrud.delete;

  /**
   * QR memuat tautan pendek `/v/q1_inv_<id>` supaya jumlah modulnya kecil dan
   * tetap terbaca kamera ponsel pada ukuran cetak. Token HMAC panjang tidak
   * lagi dicetak; server menyusun ulang payload bertanda tangan dari id.
   */
  const buildVerifyUrl = (record: InvoiceRecord): string | undefined => {
    const origin = typeof window === 'undefined' ? '' : window.location.origin;
    if (!origin || !record.id) return undefined;
    return buildDocQrLink('inv', record.id, origin);
  };
  const canManageTaxOptions = canCreate || canUpdate;
  const today = new Date().toISOString().slice(0, 10);

  const variantInvoices = useMemo(
    () => invoices.filter((i) => resolveInvoiceRecordKind(i) === variant),
    [invoices, variant]
  );

  // Bill To / Vendor diambil dari Master COA bagian Master Customer (atau Master Vendor untuk pembelian).
  const billingParties = useMemo(
    () => (isPurchase ? vendors : customers).filter((p) => p.aktif !== false),
    [isPurchase, vendors, customers]
  );

  const taxOptions: InvoiceTaxOptions = useMemo(
    () => ({
      ppnOptions: settings.invoiceTaxOptions?.ppnOptions ?? DEFAULT_TAX_OPTIONS.ppnOptions,
      pph23Options: settings.invoiceTaxOptions?.pph23Options ?? DEFAULT_TAX_OPTIONS.pph23Options,
    }),
    [settings.invoiceTaxOptions]
  );

  const noteOptions: InvoiceNoteOptions = useMemo(
    () => ({
      billingNoteOptions:
        settings.invoiceNoteOptions?.billingNoteOptions ?? DEFAULT_NOTE_OPTIONS.billingNoteOptions,
      catatanOptions:
        settings.invoiceNoteOptions?.catatanOptions ?? DEFAULT_NOTE_OPTIONS.catatanOptions,
    }),
    [settings.invoiceNoteOptions]
  );

  const serviceOptions: InvoiceServiceOptions = useMemo(
    () => ({
      salesOptions:
        settings.invoiceServiceOptions?.salesOptions ?? DEFAULT_SERVICE_OPTIONS.salesOptions,
      purchaseOptions:
        settings.invoiceServiceOptions?.purchaseOptions ?? DEFAULT_SERVICE_OPTIONS.purchaseOptions,
    }),
    [settings.invoiceServiceOptions]
  );

  const serviceOptionList = isPurchase ? serviceOptions.purchaseOptions : serviceOptions.salesOptions;

  function buildAutoDocNumber(
    docType: InvoiceDocType,
    pod: string,
    noOrder: string,
    excludeId?: string
  ): string {
    const seq = getNextInvoiceSeq(variantInvoices, docType, excludeId, variant);
    return formatInvoiceDocumentNumber(docType, pod, noOrder, seq, variant);
  }

  function resolveDefaultRate(options: InvoiceTaxOption[], preferredRate: number): number {
    if (options.some((o) => o.rate === preferredRate)) return preferredRate;
    return options[0]?.rate ?? 0;
  }

  function getBlankLineItem(index: number, existingId?: string): InvoiceLineItem {
    return {
      id: existingId || `itm-${Date.now()}-${index}`,
      deskripsi: '',
      kategori: 'Jasa Import / Clearance',
      qty: 0,
      satuan: 'Job',
      hargaSatuan: 0,
      jumlah: 0,
    };
  }

  function createEmptyForm(docType: InvoiceDocType = 'INVOICE'): InvoiceRecord {
    const defaultPpn = resolveDefaultRate(taxOptions.ppnOptions, 1.1);
    const defaultPph = resolveDefaultRate(taxOptions.pph23Options, 2);
    const defaultItems = Array.from({ length: 9 }, (_, i) => getBlankLineItem(i));
    const subtotal = 0;
    const ppnAmount = 0;
    const pph23Amount = 0;
    return {
      id: `inv-${Date.now()}`,
      recordKind: variant,
      docType,
      noInvoice: buildAutoDocNumber(docType, '', ''),
      tanggalInvoice: today,
      jatuhTempo: '',
      shipmentId: '',
      noOrder: '',
      refNoInvoice: '',
      refDate: today,
      noBl: '',
      noAju: '',
      vessel: '',
      pol: '',
      pod: '',
      cargoType: '',
      gwKgs: '',
      cbm: '',
      party: '',
      billingId: '',
      cnee: '',
      npwp: '',
      alamatCnee: '',
      shippingCnee: '',
      shippingAddress: '',
      currency: 'IDR',
      items: defaultItems,
      subtotal,
      ppnRate: defaultPpn,
      ppnAmount,
      pph23Rate: defaultPph,
      pph23Amount,
      grandTotal: subtotal + ppnAmount - pph23Amount,
      status: 'UNPAID',
      bankCompanyName: settings.bankCompanyName || settings.companyName,
      bankName: settings.bankName || '',
      bankAddress: settings.bankAddress || '',
      bankAccountNumber: settings.bankAccountNumber || '',
      makerName: currentUserName,
      signatureUrl: settings.defaultSignatureUrl || '',
      stampUrl: settings.companyStampUrl || '',
      billingNote: noteOptions.billingNoteOptions[0] || `Pembayaran ditujukan ke rekening ${settings.bankName || settings.companyName} sebelum jatuh tempo.`,
      catatan: noteOptions.catatanOptions[0] || `Bukti transfer harap dikirimkan ke ${settings.companyEmail || 'email finance'} dengan mencantumkan No. Invoice / Debit Note.`,
      createdBy: currentUserName,
      createdAt: new Date().toISOString(),
    };
  }

  function hydrateInvoiceForEdit(inv: InvoiceRecord): InvoiceRecord {
    const linked = shipments.find(
      (s) => (inv.shipmentId && s.id === inv.shipmentId) || (inv.noOrder && s.noOrder === inv.noOrder)
    );
    const derived = deriveShipmentRefFields(linked, planShipments, inv.tanggalInvoice);
    const fixedTotals =
      inv.pph23Rate > 0 && inv.pph23Amount === 0 && inv.subtotal > 0
        ? recalculateTotals(inv.items, inv.ppnRate, inv.pph23Rate)
        : null;
    return {
      ...inv,
      ...(fixedTotals || {}),
      recordKind: variant,
      docType: resolveInvoiceDocType(inv),
      refNoInvoice: inv.refNoInvoice ?? derived.refNoInvoice,
      refDate: inv.refDate ?? derived.refDate,
      pol: inv.pol ?? derived.pol,
      pod: inv.pod ?? derived.pod,
      cargoType: inv.cargoType ?? derived.cargoType,
      gwKgs: inv.gwKgs ?? derived.gwKgs,
      cbm: inv.cbm ?? derived.cbm,
      shippingCnee: inv.shippingCnee ?? inv.cnee,
      shippingAddress: inv.shippingAddress ?? inv.alamatCnee,
      bankCompanyName: inv.bankCompanyName ?? (settings.bankCompanyName || settings.companyName),
      bankName: inv.bankName ?? (settings.bankName || ''),
      bankAddress: inv.bankAddress ?? (settings.bankAddress || ''),
      bankAccountNumber: inv.bankAccountNumber ?? (settings.bankAccountNumber || ''),
      makerName: inv.makerName ?? inv.createdBy ?? currentUserName,
      signatureUrl: inv.signatureUrl ?? (settings.defaultSignatureUrl || ''),
      stampUrl: inv.stampUrl ?? (settings.companyStampUrl || ''),
      billingNote: inv.billingNote ?? '',
    };
  }

  const [form, setForm] = useState<InvoiceRecord>(() => createEmptyForm('INVOICE'));
  const [manualDocNoEdited, setManualDocNoEdited] = useState(false);
  const [markShipmentInvoice, setMarkShipmentInvoice] = useState(true);
  const [searchList, setSearchList] = useState('');
  const [listTypeFilter, setListTypeFilter] = useState<'ALL' | InvoiceDocType>('ALL');
  const [listBillToFilter, setListBillToFilter] = useState('ALL');
  const [listCneeFilter, setListCneeFilter] = useState('ALL');
  const [listStatusFilter, setListStatusFilter] = useState<'ALL' | InvoiceRecord['status']>('ALL');
  const [printTarget, setPrintTarget] = useState<InvoiceRecord | null>(null);
  const [isPreparingPrint, setIsPreparingPrint] = useState(false);
  const [isPrintReady, setIsPrintReady] = useState(false);
  const [printScale, setPrintScale] = useState(1);
  const [printError, setPrintError] = useState<string | null>(null);
  const printSheetRef = useRef<HTMLDivElement>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  useEffect(() => {
    if (!isPreparingPrint) return;

    const sheet = printSheetRef.current;
    if (!sheet) {
      setIsPreparingPrint(false);
      setPrintError('Dokumen cetak gagal disiapkan. Muat ulang halaman lalu coba kembali.');
      return;
    }

    // Tinggi area cetak yang tersedia: A4 (297mm) − margin @page (2×10mm) − padding bingkai (2×10mm)
    const availableHeight = ((297 - 20 - 20) * 96) / 25.4;
    const contentHeight = sheet.getBoundingClientRect().height;
    const scale =
      contentHeight > 0 ? Math.min(1, availableHeight / contentHeight) : 1;

    setPrintScale(scale);
    setIsPreparingPrint(false);
    setIsPrintReady(true);
  }, [isPreparingPrint]);

  useEffect(() => {
    if (isPrintReady) window.print();
  }, [isPrintReady]);

  useEffect(() => {
    const handleAfterPrint = () => {
      setPrintTarget(null);
      setIsPreparingPrint(false);
      setIsPrintReady(false);
      setPrintScale(1);
      setPrintError(null);
    };

    window.addEventListener('afterprint', handleAfterPrint);
    return () => window.removeEventListener('afterprint', handleAfterPrint);
  }, []);

  // Customizable Tax Options Modal State
  const [showTaxModal, setShowTaxModal] = useState(false);
  const [taxModalTab, setTaxModalTab] = useState<'ppnOptions' | 'pph23Options'>('ppnOptions');
  const [newTaxRate, setNewTaxRate] = useState('');
  const [newTaxLabel, setNewTaxLabel] = useState('');
  const [editingTaxId, setEditingTaxId] = useState<string | null>(null);
  const [editingTaxRate, setEditingTaxRate] = useState('');
  const [editingTaxLabel, setEditingTaxLabel] = useState('');
  const [taxError, setTaxError] = useState<string | null>(null);
  const [savingTax, setSavingTax] = useState(false);

  // Customizable Invoice Note Options Modal State
  const [showNoteModal, setShowNoteModal] = useState(false);
  const [noteModalTab, setNoteModalTab] = useState<'billingNoteOptions' | 'catatanOptions'>(
    'billingNoteOptions'
  );
  const [newNoteText, setNewNoteText] = useState('');
  const [editingNoteIndex, setEditingNoteIndex] = useState<number | null>(null);
  const [editingNoteText, setEditingNoteText] = useState('');
  const [noteError, setNoteError] = useState<string | null>(null);
  const [savingNote, setSavingNote] = useState(false);

  // Customizable "Uraian Jasa" Dropdown Options Modal State
  const [showServiceModal, setShowServiceModal] = useState(false);
  const [serviceModalTab, setServiceModalTab] = useState<'salesOptions' | 'purchaseOptions'>(
    'salesOptions'
  );
  const [newServiceText, setNewServiceText] = useState('');
  const [editingServiceIndex, setEditingServiceIndex] = useState<number | null>(null);
  const [editingServiceText, setEditingServiceText] = useState('');
  const [serviceError, setServiceError] = useState<string | null>(null);
  const [savingService, setSavingService] = useState(false);

  function recalculateTotals(
    items: InvoiceLineItem[],
    ppnRate: number,
    pph23Rate: number
  ): { subtotal: number; ppnAmount: number; pph23Amount: number; grandTotal: number } {
    const subtotal = items.reduce((sum, it) => sum + (Number(it.jumlah) || 0), 0);
    const ppnAmount = Math.round((subtotal * ppnRate) / 100);
    const pph23Amount = Math.round((subtotal * pph23Rate) / 100);
    const grandTotal = subtotal + ppnAmount - pph23Amount;
    return { subtotal, ppnAmount, pph23Amount, grandTotal };
  }

  function updateLineItems(
    nextItems: InvoiceLineItem[],
    ppnRate = form.ppnRate,
    pph23Rate = form.pph23Rate
  ) {
    const totals = recalculateTotals(nextItems, ppnRate, pph23Rate);
    setForm((prev) => ({
      ...prev,
      items: nextItems,
      ppnRate,
      pph23Rate,
      ...totals,
    }));
  }

  function handleDocTypeChange(nextType: InvoiceDocType) {
    const exists = invoices.some((i) => i.id === form.id);
    const nextNo = buildAutoDocNumber(
      nextType,
      form.pod || '',
      form.noOrder || '',
      exists ? form.id : undefined
    );
    setManualDocNoEdited(false);

    const isUntouchedDefaultItem =
      !exists &&
      form.items.every((it) => it.deskripsi.trim() === '' && !it.hargaSatuan);

    const nextItems = isUntouchedDefaultItem
      ? form.items.map((it, index) => getBlankLineItem(index, it.id))
      : form.items;
    const totals = recalculateTotals(nextItems, form.ppnRate, form.pph23Rate);

    setForm((prev) => ({
      ...prev,
      docType: nextType,
      noInvoice: nextNo,
      items: nextItems,
      ...totals,
    }));
  }

  function handleSelectShipment(shipmentId: string) {
    const shp = shipments.find((s) => s.id === shipmentId);
    if (!shp) return;
    const ref = deriveShipmentRefFields(shp, planShipments, form.tanggalInvoice || today);
    const matchedBilling = billingParties.find(
      (b) => b.nama.trim().toLowerCase() === shp.cnee.trim().toLowerCase()
    );
    const resolvedCnee = matchedBilling?.nama || shp.cnee;
    const resolvedAlamat = matchedBilling?.alamat || form.alamatCnee;
    const currentType = resolveInvoiceDocType(form);
    const exists = invoices.some((i) => i.id === form.id);
    const shouldAutoNumber = !manualDocNoEdited || !exists;
    const nextDocNo = shouldAutoNumber
      ? buildAutoDocNumber(currentType, ref.pod, ref.noOrder, exists ? form.id : undefined)
      : form.noInvoice;

    setForm((prev) => ({
      ...prev,
      shipmentId: shp.id,
      noInvoice: nextDocNo,
      noOrder: ref.noOrder,
      refNoInvoice: ref.refNoInvoice,
      refDate: ref.refDate,
      noBl: ref.noBl,
      noAju: ref.noAju,
      vessel: ref.vessel,
      pol: ref.pol,
      pod: ref.pod,
      cargoType: ref.cargoType,
      gwKgs: ref.gwKgs,
      cbm: ref.cbm,
      party: ref.party,
      billingId: matchedBilling?.id || prev.billingId,
      cnee: resolvedCnee,
      npwp: matchedBilling?.npwp || prev.npwp,
      alamatCnee: resolvedAlamat,
      shippingCnee: prev.shippingCnee || resolvedCnee,
      shippingAddress: prev.shippingAddress || resolvedAlamat,
    }));
  }

  function handleSelectBilling(billingId: string) {
    const b = billingParties.find((x) => x.id === billingId);
    if (!b) return;
    setForm((prev) => ({
      ...prev,
      billingId: b.id,
      cnee: b.nama,
      npwp: b.npwp,
      alamatCnee: b.alamat,
      shippingCnee: prev.shippingCnee || b.nama,
      shippingAddress: prev.shippingAddress || b.alamat,
    }));
  }

  function handleSelectWarehouseShipping(warehouseId: string) {
    const wh = alamatGudang.find((w) => w.id === warehouseId);
    if (!wh) return;
    setForm((prev) => ({
      ...prev,
      shippingCnee: prev.shippingCnee || prev.cnee || wh.namaGudang,
      shippingAddress: `${wh.namaGudang} — ${wh.alamatLengkap}${wh.pic ? ` (PIC: ${wh.pic})` : ''}`,
    }));
  }

  function handleImageUpload(
    e: React.ChangeEvent<HTMLInputElement>,
    field: 'signatureUrl' | 'stampUrl'
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 500 * 1024) {
      setUploadError('Ukuran gambar tanda tangan / stempel maksimal 500KB.');
      return;
    }
    setUploadError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setForm((prev) => ({ ...prev, [field]: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  }

  async function saveTaxOptionsList(nextOptions: InvoiceTaxOptions) {
    setSavingTax(true);
    setTaxError(null);
    try {
      await onSaveTaxOptions(nextOptions);
    } catch (err) {
      setTaxError((err as Error).message || 'Gagal menyimpan daftar PPN & PPh 23.');
      throw err;
    } finally {
      setSavingTax(false);
    }
  }

  async function handleAddTaxOption(e: React.FormEvent) {
    e.preventDefault();
    const rateNum = Number(newTaxRate);
    if (!Number.isFinite(rateNum) || rateNum < 0 || rateNum > 100) {
      setTaxError('Persentase harus berupa angka antara 0 sampai 100.');
      return;
    }
    const cleanLabel = newTaxLabel.trim() || `${rateNum}%`;
    const list = taxOptions[taxModalTab];
    const nextItem: InvoiceTaxOption = {
      id: `${taxModalTab === 'ppnOptions' ? 'ppn' : 'pph'}-${Date.now()}`,
      rate: rateNum,
      label: cleanLabel,
    };
    await saveTaxOptionsList({
      ...taxOptions,
      [taxModalTab]: [...list, nextItem],
    });
    setNewTaxRate('');
    setNewTaxLabel('');
  }

  async function handleSaveEditedTaxOption(optionId: string) {
    const rateNum = Number(editingTaxRate);
    if (!Number.isFinite(rateNum) || rateNum < 0 || rateNum > 100) {
      setTaxError('Persentase harus berupa angka antara 0 sampai 100.');
      return;
    }
    const cleanLabel = editingTaxLabel.trim() || `${rateNum}%`;
    const list = taxOptions[taxModalTab];
    const oldItem = list.find((o) => o.id === optionId);
    const nextList = list.map((o) =>
      o.id === optionId ? { ...o, rate: rateNum, label: cleanLabel } : o
    );
    await saveTaxOptionsList({
      ...taxOptions,
      [taxModalTab]: nextList,
    });
    if (oldItem) {
      if (taxModalTab === 'ppnOptions' && form.ppnRate === oldItem.rate) {
        updateLineItems(form.items, rateNum, form.pph23Rate);
      } else if (taxModalTab === 'pph23Options' && form.pph23Rate === oldItem.rate) {
        updateLineItems(form.items, form.ppnRate, rateNum);
      }
    }
    setEditingTaxId(null);
  }

  async function handleDeleteTaxOption(optionId: string) {
    const list = taxOptions[taxModalTab];
    const nextList = list.filter((o) => o.id !== optionId);
    await saveTaxOptionsList({
      ...taxOptions,
      [taxModalTab]: nextList,
    });
    if (editingTaxId === optionId) {
      setEditingTaxId(null);
    }
  }

  async function saveNoteOptionsList(nextOptions: InvoiceNoteOptions) {
    setSavingNote(true);
    setNoteError(null);
    try {
      await onSaveNoteOptions(nextOptions);
    } catch (err) {
      setNoteError((err as Error).message || 'Gagal menyimpan daftar teks standar invoice.');
      throw err;
    } finally {
      setSavingNote(false);
    }
  }

  async function handleAddNoteOption(e: React.FormEvent) {
    e.preventDefault();
    const text = newNoteText.trim();
    if (!text) return;
    if (noteOptions[noteModalTab].some((t) => t.toLowerCase() === text.toLowerCase())) {
      setNoteError('Teks tersebut sudah ada di daftar.');
      return;
    }
    try {
      await saveNoteOptionsList({
        ...noteOptions,
        [noteModalTab]: [...noteOptions[noteModalTab], text],
      });
    } catch {
      return;
    }
    setNewNoteText('');
  }

  async function handleSaveEditedNoteOption(index: number) {
    const text = editingNoteText.trim();
    if (!text) {
      setNoteError('Teks standar tidak boleh kosong.');
      return;
    }
    const list = noteOptions[noteModalTab];
    if (list.some((t, i) => i !== index && t.toLowerCase() === text.toLowerCase())) {
      setNoteError('Teks tersebut sudah ada di daftar.');
      return;
    }
    const previous = list[index];
    const nextList = list.filter((_, i) => i !== index);
    nextList.splice(index, 0, text);
    try {
      await saveNoteOptionsList({ ...noteOptions, [noteModalTab]: nextList });
    } catch {
      return;
    }
    if (noteModalTab === 'billingNoteOptions' && form.billingNote === previous) {
      setForm((prev) => ({ ...prev, billingNote: text }));
    } else if (noteModalTab === 'catatanOptions' && form.catatan === previous) {
      setForm((prev) => ({ ...prev, catatan: text }));
    }
    setEditingNoteIndex(null);
    setEditingNoteText('');
  }

  async function handleDeleteNoteOption(index: number) {
    const list = noteOptions[noteModalTab];
    const previous = list[index];
    if (
      !window.confirm(
        `Hapus teks standar "${previous.length > 60 ? `${previous.slice(0, 60)}…` : previous}"?`
      )
    ) {
      return;
    }
    try {
      await saveNoteOptionsList({
        ...noteOptions,
        [noteModalTab]: list.filter((_, i) => i !== index),
      });
    } catch {
      return;
    }
    if (editingNoteIndex === index) setEditingNoteIndex(null);
  }

  async function saveServiceOptionsList(nextOptions: InvoiceServiceOptions) {
    setSavingService(true);
    setServiceError(null);
    try {
      await onSaveServiceOptions(nextOptions);
    } catch (err) {
      setServiceError((err as Error).message || 'Gagal menyimpan daftar Uraian Jasa.');
      throw err;
    } finally {
      setSavingService(false);
    }
  }

  async function handleAddServiceOption(e: React.FormEvent) {
    e.preventDefault();
    const text = newServiceText.trim();
    if (!text) return;
    if (serviceOptions[serviceModalTab].some((t) => t.toLowerCase() === text.toLowerCase())) {
      setServiceError('Uraian tersebut sudah ada di daftar.');
      return;
    }
    try {
      await saveServiceOptionsList({
        ...serviceOptions,
        [serviceModalTab]: [...serviceOptions[serviceModalTab], text],
      });
    } catch {
      return;
    }
    setNewServiceText('');
  }

  async function handleSaveEditedServiceOption(index: number) {
    const text = editingServiceText.trim();
    if (!text) {
      setServiceError('Uraian jasa tidak boleh kosong.');
      return;
    }
    const list = serviceOptions[serviceModalTab];
    if (list.some((t, i) => i !== index && t.toLowerCase() === text.toLowerCase())) {
      setServiceError('Uraian tersebut sudah ada di daftar.');
      return;
    }
    const previous = list[index];
    const nextList = list.filter((_, i) => i !== index);
    nextList.splice(index, 0, text);
    try {
      await saveServiceOptionsList({ ...serviceOptions, [serviceModalTab]: nextList });
    } catch {
      return;
    }
    // Ikut memperbarui baris item pada form yang masih memakai uraian lama.
    const nextItems = form.items.map((x) =>
      x.deskripsi === previous ? { ...x, deskripsi: text } : x
    );
    updateLineItems(nextItems);
    setEditingServiceIndex(null);
    setEditingServiceText('');
  }

  async function handleDeleteServiceOption(index: number) {
    const list = serviceOptions[serviceModalTab];
    const previous = list[index];
    if (
      !window.confirm(
        `Hapus uraian "${previous.length > 60 ? `${previous.slice(0, 60)}…` : previous}"?`
      )
    ) {
      return;
    }
    try {
      await saveServiceOptionsList({
        ...serviceOptions,
        [serviceModalTab]: list.filter((_, i) => i !== index),
      });
    } catch {
      return;
    }
    if (editingServiceIndex === index) setEditingServiceIndex(null);
  }

  async function saveInvoiceRecord(): Promise<InvoiceRecord | null> {
    const exists = invoices.some((i) => i.id === form.id);
    if (exists ? !canUpdate : !canCreate) return null;
    const docType = resolveInvoiceDocType(form);
    const finalNoInvoice =
      !exists && !manualDocNoEdited
        ? buildAutoDocNumber(docType, form.pod || '', form.noOrder || '')
        : form.noInvoice;
    const normalizedForm: InvoiceRecord = {
      ...form,
      recordKind: variant,
      docType,
      noInvoice: finalNoInvoice,
    };
    const nextInvoices = exists
      ? invoices.map((i) => (i.id === normalizedForm.id ? normalizedForm : i))
      : [normalizedForm, ...invoices];

    let nextShipments: Shipment[] | undefined;
    if (!isPurchase && markShipmentInvoice && normalizedForm.shipmentId) {
      nextShipments = shipments.map((s) =>
        s.id === normalizedForm.shipmentId && s.status !== 'SELESAI'
          ? { ...s, status: normalizedForm.status === 'PAID' ? 'SELESAI' : 'INVOICE' }
          : s
      );
    }

    const docLabel =
      docType === 'DEBIT_NOTE' ? 'Debit Note' : isPurchase ? 'Purchase Invoice' : 'Sales Invoice';
    await onSaveInvoices(
      nextInvoices,
      nextShipments,
      exists ? 'UPDATE' : 'CREATE',
      `${exists ? 'Memperbarui' : 'Menerbitkan'} ${docLabel} ${normalizedForm.noInvoice} untuk ${normalizedForm.cnee}`
    );
    return normalizedForm;
  }

  function prepareInvoicePrint(doc: InvoiceRecord) {
    setPrintError(null);
    setPrintTarget(doc);
    setPrintScale(1);
    setIsPrintReady(false);
    setIsPreparingPrint(true);
  }

  async function handleSaveAndPrint() {
    const saved = await saveInvoiceRecord();
    if (!saved) return;
    prepareInvoicePrint(saved);
  }

  async function handleTogglePaid(inv: InvoiceRecord) {
    if (!canUpdate) return;
    const nextStatus: InvoiceRecord['status'] = inv.status === 'PAID' ? 'UNPAID' : 'PAID';
    const nextInvoices = invoices.map((i) =>
      i.id === inv.id ? { ...i, status: nextStatus } : i
    );
    const nextShipments = !isPurchase && inv.shipmentId
      ? shipments.map((s) =>
          s.id === inv.shipmentId
            ? { ...s, status: nextStatus === 'PAID' ? ('SELESAI' as const) : ('INVOICE' as const) }
            : s
        )
      : undefined;
    await onSaveInvoices(
      nextInvoices,
      nextShipments,
      'UPDATE',
      `Mengubah status ${resolveInvoiceDocType(inv) === 'DEBIT_NOTE' ? 'Debit Note' : 'Invoice'} ${inv.noInvoice} menjadi ${nextStatus}`
    );
  }

  const filteredList = useMemo(() => {
    const q = searchList.trim().toLowerCase();
    return variantInvoices.filter((i) => {
      if (listTypeFilter !== 'ALL' && resolveInvoiceDocType(i) !== listTypeFilter) {
        return false;
      }
      if (listBillToFilter !== 'ALL' && (i.cnee || '') !== listBillToFilter) {
        return false;
      }
      if (listCneeFilter !== 'ALL' && (i.shippingCnee || i.cnee || '') !== listCneeFilter) {
        return false;
      }
      if (listStatusFilter !== 'ALL' && i.status !== listStatusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        (i.noInvoice || '').toLowerCase().includes(q) ||
        (i.cnee || '').toLowerCase().includes(q) ||
        (i.shippingCnee || '').toLowerCase().includes(q) ||
        (i.noOrder || '').toLowerCase().includes(q)
      );
    });
  }, [
    variantInvoices,
    searchList,
    listTypeFilter,
    listBillToFilter,
    listCneeFilter,
    listStatusFilter,
  ]);

  const partyOptions = useMemo(() => {
    const set = new Set<string>();
    for (const i of variantInvoices) {
      const name = (i.cnee || '').trim();
      if (name) set.add(name);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [variantInvoices]);

  const billToOptions = partyOptions;

  const cneeOptions = useMemo(() => {
    const set = new Set<string>();
    for (const i of variantInvoices) {
      const name = (i.shippingCnee || i.cnee || '').trim();
      if (name) set.add(name);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [variantInvoices]);

  const activeDoc = printTarget || form;
  const activeDocType = resolveInvoiceDocType(form);
  const isExistingRecord = variantInvoices.some((i) => i.id === form.id);
  const canSaveCurrent = isExistingRecord ? canUpdate : canCreate;

  const hasCurrentPpn = taxOptions.ppnOptions.some((o) => o.rate === form.ppnRate);
  const hasCurrentPph = taxOptions.pph23Options.some((o) => o.rate === form.pph23Rate);

  return (
    <div className="space-y-5">
      {printError && (
        <div role="alert" className="no-print rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {printError}
        </div>
      )}
      {/* Header */}
      <div className="no-print flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
            {mode === 'generator'
              ? isPurchase
                ? 'Purchase Invoice — Tagihan Vendor'
                : 'Sales Invoice — Tagihan Pelanggan'
              : isPurchase
                ? 'Rekap Purchase Invoice'
                : 'Rekap Sales Invoice'}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {isPurchase
              ? 'Tagihan dari vendor atas jasa customs clearance & logistik, terintegrasi dengan Data Shipment & Master Vendor (NPWP)'
              : 'Penagihan jasa customs clearance & logistik terintegrasi dengan Data Shipment & Master Customer (NPWP)'}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          {generatorCrud.read && (
            <button
              type="button"
              onClick={() => onSwitchMode('generator')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                mode === 'generator' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {recordNoun}
            </button>
          )}
          {listCrud.read && (
            <button
              type="button"
              onClick={() => onSwitchMode('list')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                mode === 'list' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Rekap {recordNoun} ({variantInvoices.length})
            </button>
          )}
        </div>
      </div>

      {/* GENERATOR */}
      {mode === 'generator' && (
        <div className="no-print grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left Form */}
          <div className="xl:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
              <div className="font-display text-sm font-bold text-slate-900">
                Detail Tagihan Jasa Import
              </div>
              {canCreate && (
                <button
                  type="button"
                  onClick={() => {
                    setManualDocNoEdited(false);
                    setForm(createEmptyForm(activeDocType));
                  }}
                  className="px-2.5 py-1 border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 rounded-md font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>Dokumen Baru</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Format Dokumen
                </label>
                <select
                  value={activeDocType}
                  onChange={(e) => handleDocTypeChange(e.target.value as InvoiceDocType)}
                  className="w-full border border-blue-300 bg-blue-50/50 rounded-lg px-3 py-2 font-semibold text-slate-900"
                >
                  <option value="INVOICE">INVOICE</option>
                  <option value="DEBIT_NOTE">DEBIT NOTE</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Referensi Shipment (No. Order)
                </label>
                <select
                  value={form.shipmentId}
                  onChange={(e) => handleSelectShipment(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                >
                  <option value="">-- Pilih Data Shipment --</option>
                  {shipments.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.noOrder} — {s.cnee}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {isPurchase
                    ? 'Master Vendor (Nama & NPWP)'
                    : 'Master Customer (Nama & NPWP)'}
                </label>
                <select
                  value={form.billingId}
                  onChange={(e) => handleSelectBilling(e.target.value)}
                  className="w-full border border-blue-300 bg-blue-50/40 rounded-lg px-3 py-2"
                >
                  <option value="">
                    {isPurchase
                      ? `-- Pilih ${partyLabel} dari Master Vendor --`
                      : `-- Pilih ${partyLabel} dari Master Customer --`}
                  </option>
                  {billingParties.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.nama} (NPWP: {b.npwp})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="sm:col-span-2">
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-slate-700">
                    {activeDocType === 'DEBIT_NOTE' ? 'No. Debit Note' : 'No. Invoice'}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setManualDocNoEdited(false);
                      setForm((prev) => ({
                        ...prev,
                        noInvoice: buildAutoDocNumber(
                          activeDocType,
                          prev.pod || '',
                          prev.noOrder || '',
                          isExistingRecord ? prev.id : undefined
                        ),
                      }));
                    }}
                    className="text-[10.5px] font-semibold text-blue-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    title="Buat ulang nomor otomatis sesuai format"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Auto</span>
                  </button>
                </div>
                <input
                  type="text"
                  value={form.noInvoice}
                  onChange={(e) => {
                    setManualDocNoEdited(true);
                    setForm({ ...form, noInvoice: e.target.value });
                  }}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono font-bold text-blue-700"
                />
                <div className="text-[10px] text-slate-500 mt-1 font-mono">
                  {activeDocType === 'DEBIT_NOTE'
                    ? 'Format: DN-{NoOrder}-{NoUrut}'
                    : 'Format: IN{JKT/SBY/SRG}-{NoOrder}-{NoUrut}'}
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {activeDocType === 'DEBIT_NOTE' ? 'Tgl Debit Note' : 'Tgl Invoice'}
                </label>
                <input
                  type="date"
                  value={form.tanggalInvoice}
                  onChange={(e) => setForm({ ...form, tanggalInvoice: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Jatuh Tempo</label>
                <input
                  type="date"
                  value={form.jatuhTempo}
                  onChange={(e) => setForm({ ...form, jatuhTempo: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                />
              </div>
            </div>

            {/* Editable Referensi Shipment Detail Fields */}
            <div className="pt-2 border-t border-slate-200 space-y-2.5">
              <div className="font-semibold text-slate-800">
                Detail Referensi Shipment (Otomatis dari Shipment / Dapat Diedit)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    No. Order
                  </label>
                  <input
                    type="text"
                    value={form.noOrder}
                    onChange={(e) => {
                      const nextNoOrder = e.target.value;
                      setForm((prev) => ({
                        ...prev,
                        noOrder: nextNoOrder,
                        noInvoice:
                          !manualDocNoEdited || !isExistingRecord
                            ? buildAutoDocNumber(
                                activeDocType,
                                prev.pod || '',
                                nextNoOrder,
                                isExistingRecord ? prev.id : undefined
                              )
                            : prev.noInvoice,
                      }));
                    }}
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    No. AJU
                  </label>
                  <input
                    type="text"
                    value={form.noAju}
                    onChange={(e) => setForm({ ...form, noAju: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    No. B/L
                  </label>
                  <input
                    type="text"
                    value={form.noBl}
                    onChange={(e) => setForm({ ...form, noBl: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Vessel / Voyage
                  </label>
                  <input
                    type="text"
                    value={form.vessel}
                    onChange={(e) => setForm({ ...form, vessel: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">POL</label>
                  <input
                    type="text"
                    value={form.pol || ''}
                    onChange={(e) => setForm({ ...form, pol: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">POD</label>
                  <input
                    type="text"
                    value={form.pod || ''}
                    onChange={(e) => {
                      const nextPod = e.target.value;
                      setForm((prev) => ({
                        ...prev,
                        pod: nextPod,
                        noInvoice:
                          !manualDocNoEdited || !isExistingRecord
                            ? buildAutoDocNumber(
                                activeDocType,
                                nextPod,
                                prev.noOrder || '',
                                isExistingRecord ? prev.id : undefined
                              )
                            : prev.noInvoice,
                      }));
                    }}
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Cargo Type
                  </label>
                  <input
                    type="text"
                    value={form.cargoType || ''}
                    onChange={(e) => setForm({ ...form, cargoType: e.target.value })}
                    placeholder="Contoh: FCL (1x40ft) / LCL"
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    GW (KGS)
                  </label>
                  <input
                    type="text"
                    value={form.gwKgs || ''}
                    onChange={(e) => setForm({ ...form, gwKgs: e.target.value })}
                    placeholder="Contoh: 11.800 KGS"
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">CBM</label>
                  <input
                    type="text"
                    value={form.cbm || ''}
                    onChange={(e) => setForm({ ...form, cbm: e.target.value })}
                    placeholder="Contoh: 26.4 CBM"
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono"
                  />
                </div>
              </div>
            </div>

            {/* DITAGIHKAN KEPADA / VENDOR */}
            <div className="pt-2 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {isPurchase ? 'Vendor (Penagih)' : 'Ditagihkan Kepada (CNEE)'}
                </label>
                <input
                  type="text"
                  value={form.cnee}
                  onChange={(e) => setForm({ ...form, cnee: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">NPWP</label>
                <input
                  type="text"
                  value={form.npwp}
                  onChange={(e) => setForm({ ...form, npwp: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">
                  Alamat {partyLabel}
                </label>
                <textarea
                  rows={2}
                  value={form.alamatCnee}
                  onChange={(e) => setForm({ ...form, alamatCnee: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>
            </div>

            {/* DIKIRIMKAN KEPADA */}
            <div className="pt-2 border-t border-slate-200 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-800">Dikirimkan Kepada</span>
                <div className="flex items-center gap-2">
                  {alamatGudang.length > 0 && (
                    <select
                      defaultValue=""
                      onChange={(e) => {
                        if (e.target.value) handleSelectWarehouseShipping(e.target.value);
                        e.target.value = '';
                      }}
                      className="border border-slate-300 rounded px-2 py-1 text-[11px] bg-slate-50"
                    >
                      <option value="">-- Ambil dari Alamat Gudang --</option>
                      {alamatGudang.map((wh) => (
                        <option key={wh.id} value={wh.id}>
                          {wh.namaGudang}
                        </option>
                      ))}
                    </select>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        shippingCnee: prev.cnee,
                        shippingAddress: prev.alamatCnee,
                      }))
                    }
                    className="px-2 py-1 text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded cursor-pointer"
                  >
                    Samakan Tagihan
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">CNEE</label>
                  <input
                    type="text"
                    value={form.shippingCnee || ''}
                    onChange={(e) => setForm({ ...form, shippingCnee: e.target.value })}
                    placeholder="Nama perusahaan penerima dokumen/barang"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Alamat Pengiriman
                  </label>
                  <textarea
                    rows={2}
                    value={form.shippingAddress || ''}
                    onChange={(e) => setForm({ ...form, shippingAddress: e.target.value })}
                    placeholder="Alamat tujuan pengiriman dokumen / invoice"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>
              </div>
            </div>

            {/* Itemized Import Service Charges */}
            <div className="pt-2 border-t border-slate-200 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-800">
                  {activeDocType === 'DEBIT_NOTE'
                    ? 'Uraian Jasa / Biaya (Debit Note)'
                    : 'Uraian Jasa (Invoice)'}
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-slate-500">
                    {form.items.length} baris · Qty, harga &amp; jumlah aktif setelah uraian diisi
                  </span>
                  {canManageTaxOptions && (
                    <button
                      type="button"
                      onClick={() => {
                        setServiceModalTab(isPurchase ? 'purchaseOptions' : 'salesOptions');
                        setServiceError(null);
                        setShowServiceModal(true);
                      }}
                      className="px-2.5 py-1 border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 rounded-md font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <SlidersHorizontal className="w-3 h-3" />
                      <span>Kelola Uraian Jasa</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-12 gap-1.5 px-2 text-[10px] font-bold uppercase tracking-wide text-slate-500">
                <span className="col-span-8">Uraian Jasa</span>
                <span className="col-span-1 text-right">Qty</span>
                <span className="col-span-2 text-right">Harga Satuan</span>
                <span className="col-span-1 text-right">Jumlah</span>
              </div>

              <div className="space-y-2">
                {form.items.map((it) => (
                  <div
                    key={it.id}
                    className="grid grid-cols-12 gap-1.5 items-center p-2 border border-slate-200 rounded-lg bg-slate-50/50"
                  >
                    <div className="col-span-8 flex items-center gap-1.5 min-w-0">
                      <select
                        value={it.deskripsi}
                        onChange={(e) => {
                          const next = form.items.map((x) =>
                            x.id === it.id ? { ...x, deskripsi: e.target.value } : x
                          );
                          updateLineItems(next);
                        }}
                        title={it.deskripsi || 'Pilih uraian jasa'}
                        className="flex-1 min-w-0 border border-slate-300 bg-white rounded px-2 py-1.5 cursor-pointer"
                      >
                        <option value="">-- Pilih Uraian Jasa --</option>
                        {it.deskripsi && !serviceOptionList.includes(it.deskripsi) && (
                          <option value={it.deskripsi}>{it.deskripsi}</option>
                        )}
                        {serviceOptionList.map((text, index) => (
                          <option key={`${index}-${text}`} value={text}>
                            {text}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={it.deskripsi}
                        onChange={(e) => {
                          const next = form.items.map((x) =>
                            x.id === it.id ? { ...x, deskripsi: e.target.value } : x
                          );
                          updateLineItems(next);
                        }}
                        placeholder="Atau ketik manual..."
                        className="w-40 shrink-0 border border-slate-300 bg-white rounded px-2 py-1.5"
                      />
                    </div>
                    <input
                      type="number"
                      min={0}
                      disabled={it.deskripsi.trim() === ''}
                      value={it.deskripsi.trim() === '' ? '' : it.qty}
                      onChange={(e) => {
                        const qty = Number(e.target.value) || 0;
                        const next = form.items.map((x) =>
                          x.id === it.id ? { ...x, qty, jumlah: qty * x.hargaSatuan } : x
                        );
                        updateLineItems(next);
                      }}
                      className="col-span-1 border border-slate-300 bg-white rounded px-1.5 py-1.5 font-mono text-right disabled:bg-slate-100 disabled:text-slate-400"
                    />
                    <input
                      type="number"
                      disabled={it.deskripsi.trim() === ''}
                      value={it.deskripsi.trim() === '' ? '' : it.hargaSatuan}
                      onChange={(e) => {
                        const harga = Number(e.target.value) || 0;
                        const next = form.items.map((x) =>
                          x.id === it.id ? { ...x, hargaSatuan: harga, jumlah: x.qty * harga } : x
                        );
                        updateLineItems(next);
                      }}
                      className="col-span-2 border border-slate-300 bg-white rounded px-2 py-1.5 font-mono text-right disabled:bg-slate-100 disabled:text-slate-400"
                    />
                    <div className="col-span-1 text-right font-mono text-[11px] text-slate-700 truncate">
                      {it.deskripsi.trim() === ''
                        ? ''
                        : formatCurrency(it.jumlah, form.currency)}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Tax & Status */}
            <div className="pt-2 border-t border-slate-200 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-800">Pajak &amp; Status Invoice</span>
                {canManageTaxOptions && (
                  <button
                    type="button"
                    onClick={() => {
                      setTaxModalTab('ppnOptions');
                      setTaxError(null);
                      setShowTaxModal(true);
                    }}
                    className="px-2.5 py-1 border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 rounded-md font-semibold inline-flex items-center gap-1.5 text-[11px] cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3 h-3" />
                    <span>Kelola Daftar PPN &amp; PPh 23</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">PPN (%)</label>
                  <select
                    value={form.ppnRate}
                    onChange={(e) =>
                      updateLineItems(form.items, Number(e.target.value), form.pph23Rate)
                    }
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-2 font-mono"
                  >
                    {!hasCurrentPpn && (
                      <option value={form.ppnRate}>{form.ppnRate}% (Saat Ini)</option>
                    )}
                    {taxOptions.ppnOptions.map((opt) => (
                      <option key={opt.id} value={opt.rate}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Potongan PPh 23
                  </label>
                  <select
                    value={form.pph23Rate}
                    onChange={(e) =>
                      updateLineItems(form.items, form.ppnRate, Number(e.target.value))
                    }
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-2 font-mono"
                  >
                    {!hasCurrentPph && (
                      <option value={form.pph23Rate}>{form.pph23Rate}% (Saat Ini)</option>
                    )}
                    {taxOptions.pph23Options.map((opt) => (
                      <option key={opt.id} value={opt.rate}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Status</label>
                  <select
                    value={form.status}
                    onChange={(e) =>
                      setForm({ ...form, status: e.target.value as InvoiceRecord['status'] })
                    }
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-2 font-semibold"
                  >
                    <option value="DRAFT">DRAFT</option>
                    <option value="UNPAID">UNPAID</option>
                    <option value="PAID">PAID</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Bank Information & Pembuat Invoice / Stempel / TTD */}
            <div className="pt-2 border-t border-slate-200 space-y-3">
              <div className="font-semibold text-slate-800">
                Bank Information &amp; Pengesahan Invoice
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Company Name (Bank)
                  </label>
                  <input
                    type="text"
                    value={form.bankCompanyName || ''}
                    onChange={(e) => setForm({ ...form, bankCompanyName: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Bank Name
                  </label>
                  <input
                    type="text"
                    value={form.bankName || ''}
                    onChange={(e) => setForm({ ...form, bankName: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Bank Address
                  </label>
                  <input
                    type="text"
                    value={form.bankAddress || ''}
                    onChange={(e) => setForm({ ...form, bankAddress: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Account Number
                  </label>
                  <input
                    type="text"
                    value={form.bankAccountNumber || ''}
                    onChange={(e) => setForm({ ...form, bankAccountNumber: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Nama Pembuat Invoice
                  </label>
                  <input
                    type="text"
                    value={form.makerName || ''}
                    onChange={(e) => setForm({ ...form, makerName: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Tanda Tangan (PNG/JPG)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <label className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded-lg bg-slate-50 hover:bg-slate-100 cursor-pointer font-semibold inline-flex items-center justify-center gap-1">
                      <Upload className="w-3 h-3" />
                      <span>{form.signatureUrl ? 'Ganti TTD' : 'Upload TTD'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleImageUpload(e, 'signatureUrl')}
                      />
                    </label>
                    {form.signatureUrl && (
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, signatureUrl: '' })}
                        className="p-1.5 border border-slate-300 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                        title="Hapus Tanda Tangan"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Stempel Perusahaan (PNG)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <label className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded-lg bg-slate-50 hover:bg-slate-100 cursor-pointer font-semibold inline-flex items-center justify-center gap-1">
                      <Upload className="w-3 h-3" />
                      <span>{form.stampUrl ? 'Ganti Stempel' : 'Upload Stempel'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleImageUpload(e, 'stampUrl')}
                      />
                    </label>
                    {form.stampUrl && (
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, stampUrl: '' })}
                        className="p-1.5 border border-slate-300 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                        title="Hapus Stempel"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
              {uploadError && <div className="text-[11px] text-red-600">{uploadError}</div>}
            </div>

            {/* Teks Standar Invoice: Informasi Mengenai Tagihan */}
            <div className="pt-2 border-t border-slate-200 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-800">Teks Standar Invoice</span>
                {canManageTaxOptions && (
                  <button
                    type="button"
                    onClick={() => {
                      setNoteModalTab('billingNoteOptions');
                      setNoteError(null);
                      setShowNoteModal(true);
                    }}
                    className="px-2.5 py-1 border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 rounded-md font-semibold inline-flex items-center gap-1.5 text-[11px] cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3 h-3" />
                    <span>Kelola Daftar Pilihan</span>
                  </button>
                )}
              </div>
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="font-semibold text-slate-700">Informasi Mengenai Tagihan</label>
                  <select
                    value=""
                    onChange={(e) => {
                      if (e.target.value) setForm({ ...form, billingNote: e.target.value });
                    }}
                    className="max-w-[55%] border border-slate-300 rounded px-2 py-1 text-[11px] bg-slate-50"
                  >
                    <option value="">-- Pilih Teks Standar --</option>
                    {noteOptions.billingNoteOptions.map((text, index) => (
                      <option key={`${index}-${text}`} value={text}>
                        {text}
                      </option>
                    ))}
                  </select>
                </div>
                <textarea
                  rows={2}
                  value={form.billingNote || ''}
                  onChange={(e) => setForm({ ...form, billingNote: e.target.value })}
                  placeholder="Informasi rekening pembayaran, tenggat waktu, atau ketentuan tagihan..."
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>
            </div>

            {!isPurchase && (
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={markShipmentInvoice}
                  onChange={(e) => setMarkShipmentInvoice(e.target.checked)}
                />
                <span className="text-slate-600">
                  Otomatis ubah status Shipment terkait menjadi INVOICE (atau SELESAI jika PAID)
                </span>
              </label>
            )}

            <div className="pt-3 border-t border-slate-200 flex flex-wrap gap-2">
              {canSaveCurrent && (
                <>
                  <button
                    type="button"
                    onClick={saveInvoiceRecord}
                    className="flex-1 px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>
                      {isExistingRecord
                        ? `Update ${isPurchase ? 'Purchase Invoice' : 'Sales Invoice'}`
                        : `Simpan ke Rekap ${recordNoun}`}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveAndPrint}
                    className="flex-1 px-4 py-2.5 bg-blue-700 hover:bg-blue-800 text-white rounded-lg font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Simpan &amp; Cetak A4</span>
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => prepareInvoicePrint(form)}
                className="w-full px-4 py-2 border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-lg font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Cetak Langsung A4 Tanpa Simpan</span>
              </button>
            </div>
          </div>

          {/* Right Live Invoice Preview */}
          <div className="xl:col-span-6">
            <InvoiceDocumentSheet
              doc={form}
              settings={settings}
              shipments={shipments}
              planShipments={planShipments}
              variant="preview"
              partyLabel={partyLabel}
              verifyUrl={buildVerifyUrl(form)}
            />
          </div>
        </div>
      )}

      {/* REKAP PENJUALAN */}
      {mode === 'list' && (
        <div className="no-print space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={searchList}
                  onChange={(e) => setSearchList(e.target.value)}
                  placeholder={
                    isPurchase
                      ? 'Cari No. Purchase Invoice / DN, Vendor, CNEE, No. Order...'
                      : 'Cari No. Sales Invoice / DN, Bill To, CNEE, No. Order...'
                  }
                  className="pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-xs w-72"
                />
              </div>
              <select
                value={listTypeFilter}
                onChange={(e) => setListTypeFilter(e.target.value as 'ALL' | InvoiceDocType)}
                className="border border-slate-300 rounded-lg px-3 py-2 text-xs font-semibold text-slate-700 bg-white"
              >
                <option value="ALL">Semua Format</option>
                <option value="INVOICE">INVOICE</option>
                <option value="DEBIT_NOTE">DEBIT NOTE</option>
              </select>
              <select
                value={listBillToFilter}
                onChange={(e) => setListBillToFilter(e.target.value)}
                className="border border-slate-300 rounded-lg px-3 py-2 text-xs font-semibold text-slate-700 bg-white max-w-52"
                title={isPurchase ? 'Filter Vendor (Penagih)' : 'Filter Bill To (Ditagihkan Kepada)'}
              >
                <option value="ALL">{isPurchase ? 'Vendor: Semua' : 'Bill To: Semua'}</option>
                {billToOptions.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
              <select
                value={listCneeFilter}
                onChange={(e) => setListCneeFilter(e.target.value)}
                className="border border-slate-300 rounded-lg px-3 py-2 text-xs font-semibold text-slate-700 bg-white max-w-52"
                title="Filter CNEE (Dikirimkan Kepada)"
              >
                <option value="ALL">CNEE: Semua</option>
                {cneeOptions.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
              <select
                value={listStatusFilter}
                onChange={(e) =>
                  setListStatusFilter(e.target.value as 'ALL' | InvoiceRecord['status'])
                }
                className="border border-slate-300 rounded-lg px-3 py-2 text-xs font-semibold text-slate-700 bg-white"
                title="Filter Status Pembayaran"
              >
                <option value="ALL">Status: Semua</option>
                <option value="PAID">PAID</option>
                <option value="UNPAID">UNPAID</option>
                <option value="DRAFT">DRAFT</option>
              </select>
            </div>
            {generatorCrud.read && canCreate && (
              <button
                type="button"
                onClick={() => {
                  setManualDocNoEdited(false);
                  setForm(createEmptyForm('INVOICE'));
                  onSwitchMode('generator');
                }}
                className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-xs font-semibold cursor-pointer"
              >
                + Buat {isPurchase ? 'Purchase Invoice' : 'Sales Invoice / Debit Note'} Baru
              </button>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-auto max-h-[70vh]">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold sticky top-0 z-10">
                  <tr>
                    <th className="px-4 py-3 text-left">Aksi</th>
                    <th className="px-4 py-3 whitespace-nowrap">Format</th>
                    <th className="px-4 py-3 whitespace-nowrap">No. Dokumen</th>
                    <th className="px-4 py-3 whitespace-nowrap">Tanggal</th>
                    <th className="px-4 py-3 whitespace-nowrap">No. Order</th>
                    <th className="px-4 py-3">{isPurchase ? 'Vendor' : 'Bill To'}</th>
                    <th className="px-4 py-3">CNEE</th>
                    <th className="px-4 py-3 text-right">Grand Total</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredList.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-10 text-center text-slate-500">
                        {isPurchase
                          ? 'Belum ada data Purchase Invoice tersimpan.'
                          : 'Belum ada Invoice / Debit Note tersimpan.'}
                      </td>
                    </tr>
                  ) : (
                    filteredList.map((inv) => {
                      const rowType = resolveInvoiceDocType(inv);
                      return (
                      <tr key={inv.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 text-left whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {canUpdate && (
                              <button
                                type="button"
                                onClick={() => handleTogglePaid(inv)}
                                className="p-1.5 text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 rounded cursor-pointer"
                                title="Tandai Lunas / Belum Lunas"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => prepareInvoicePrint(inv)}
                              className="p-1.5 text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded cursor-pointer"
                              title="Cetak Invoice A4"
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </button>
                            {generatorCrud.read && canUpdate && (
                              <button
                                type="button"
                                onClick={() => {
                                  setManualDocNoEdited(true);
                                  setForm(hydrateInvoiceForEdit(inv));
                                  onSwitchMode('generator');
                                }}
                                className="p-1.5 text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded cursor-pointer"
                                title="Edit Dokumen"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {canDelete && (
                              <button
                                type="button"
                                onClick={() =>
                                  onSaveInvoices(
                                    invoices.filter((x) => x.id !== inv.id),
                                    undefined,
                                    'DELETE',
                                    `Menghapus ${rowType === 'DEBIT_NOTE' ? 'Debit Note' : 'Invoice'} ${inv.noInvoice}`
                                  )
                                }
                                className="p-1.5 text-slate-600 hover:text-red-700 hover:bg-red-50 rounded cursor-pointer"
                                title="Hapus"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono font-bold whitespace-nowrap">
                          <span
                            className={
                              rowType === 'DEBIT_NOTE' ? 'text-purple-700' : 'text-slate-700'
                            }
                          >
                            {rowType === 'DEBIT_NOTE' ? 'DEBIT NOTE' : 'INVOICE'}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono font-bold text-blue-700 whitespace-nowrap">
                          {inv.noInvoice}
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-600 whitespace-nowrap">
                          {formatDateId(inv.tanggalInvoice)}
                        </td>
                        <td className="px-4 py-3 font-mono font-semibold">{inv.noOrder || '-'}</td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">{inv.cnee || '-'}</div>
                          <div className="font-mono text-slate-500">{inv.npwp || '-'}</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">
                            {inv.shippingCnee || inv.cnee || '-'}
                          </div>
                          <div className="text-slate-500">{inv.shippingAddress || '-'}</div>
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                          {formatCurrency(inv.grandTotal, inv.currency)}
                        </td>
                        <td className="px-4 py-3 font-mono font-bold">
                          <span
                            className={
                              inv.status === 'PAID'
                                ? 'text-emerald-700'
                                : inv.status === 'UNPAID'
                                  ? 'text-amber-700'
                                  : 'text-slate-500'
                            }
                          >
                            {inv.status}
                          </span>
                        </td>
                      </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* MODAL KELOLA DAFTAR PPN & PPh 23 */}
      {showTaxModal && (
        <div className="no-print fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl w-full max-w-lg max-h-[88vh] flex flex-col overflow-hidden text-xs shadow-xl">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
              <div className="flex items-center gap-2 font-display font-bold text-sm text-slate-900">
                <Settings2 className="w-4 h-4 text-blue-700" />
                <span>Kelola Daftar Dropdown PPN &amp; Potongan PPh 23</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowTaxModal(false);
                  setEditingTaxId(null);
                  setTaxError(null);
                }}
                className="p-1 text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex border-b border-slate-200 px-5 pt-2 gap-2 bg-slate-50">
              <button
                type="button"
                onClick={() => {
                  setTaxModalTab('ppnOptions');
                  setEditingTaxId(null);
                  setTaxError(null);
                }}
                className={`px-3.5 py-2 font-semibold border-b-2 cursor-pointer transition-colors ${
                  taxModalTab === 'ppnOptions'
                    ? 'border-blue-700 text-blue-700'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Daftar PPN ({taxOptions.ppnOptions.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setTaxModalTab('pph23Options');
                  setEditingTaxId(null);
                  setTaxError(null);
                }}
                className={`px-3.5 py-2 font-semibold border-b-2 cursor-pointer transition-colors ${
                  taxModalTab === 'pph23Options'
                    ? 'border-blue-700 text-blue-700'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Daftar Potongan PPh 23 ({taxOptions.pph23Options.length})
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto flex-1">
              <p className="text-[11px] text-slate-500">
                Semua pilihan bawaan dapat diubah persentase maupun labelnya, dihapus, atau diganti
                sepenuhnya sesuai kebutuhan.
              </p>

              {taxError && (
                <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-[11px]">
                  {taxError}
                </div>
              )}

              <div className="space-y-2">
                {taxOptions[taxModalTab].length === 0 ? (
                  <div className="p-4 text-center border border-dashed border-slate-300 rounded-lg text-slate-500">
                    Daftar kosong. Tambahkan pilihan baru di bawah.
                  </div>
                ) : (
                  taxOptions[taxModalTab].map((opt) => (
                    <div
                      key={opt.id}
                      className="flex items-center justify-between gap-2 p-2.5 border border-slate-200 rounded-lg bg-slate-50/50"
                    >
                      {editingTaxId === opt.id ? (
                        <div className="flex-1 flex items-center gap-2">
                          <input
                            type="number"
                            step="0.1"
                            min={0}
                            max={100}
                            value={editingTaxRate}
                            onChange={(e) => setEditingTaxRate(e.target.value)}
                            className="w-20 border border-slate-300 bg-white rounded px-2 py-1 font-mono"
                            placeholder="%"
                          />
                          <input
                            type="text"
                            value={editingTaxLabel}
                            onChange={(e) => setEditingTaxLabel(e.target.value)}
                            className="flex-1 border border-slate-300 bg-white rounded px-2 py-1"
                            placeholder="Label dropdown"
                          />
                          <button
                            type="button"
                            disabled={savingTax}
                            onClick={() => handleSaveEditedTaxOption(opt.id)}
                            className="p-1.5 bg-blue-700 text-white rounded hover:bg-blue-800 cursor-pointer"
                            title="Simpan Perubahan"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingTaxId(null)}
                            className="p-1.5 border border-slate-300 text-slate-600 rounded hover:bg-slate-100 cursor-pointer"
                            title="Batal"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="font-mono font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded shrink-0">
                              {opt.rate}%
                            </span>
                            <span className="font-medium text-slate-800 truncate">{opt.label}</span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={savingTax}
                              onClick={() => {
                                setEditingTaxId(opt.id);
                                setEditingTaxRate(String(opt.rate));
                                setEditingTaxLabel(opt.label);
                                setTaxError(null);
                              }}
                              className="p-1.5 text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded cursor-pointer"
                              title="Edit Pilihan"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={savingTax}
                              onClick={() => handleDeleteTaxOption(opt.id)}
                              className="p-1.5 text-slate-600 hover:text-red-700 hover:bg-red-50 rounded cursor-pointer"
                              title="Hapus Pilihan"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  ))
                )}
              </div>

              <form
                onSubmit={handleAddTaxOption}
                className="pt-3 border-t border-slate-200 space-y-2"
              >
                <div className="font-semibold text-slate-800">Tambah Pilihan Baru</div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    step="0.1"
                    min={0}
                    max={100}
                    required
                    value={newTaxRate}
                    onChange={(e) => setNewTaxRate(e.target.value)}
                    placeholder="Rate (%)"
                    className="w-24 border border-slate-300 rounded-lg px-2.5 py-2 font-mono"
                  />
                  <input
                    type="text"
                    required
                    value={newTaxLabel}
                    onChange={(e) => setNewTaxLabel(e.target.value)}
                    placeholder={
                      taxModalTab === 'ppnOptions'
                        ? 'Contoh: 12% (PPN Tarif Baru)'
                        : 'Contoh: 1.5% (PPh Jasa Khusus)'
                    }
                    className="flex-1 border border-slate-300 rounded-lg px-2.5 py-2"
                  />
                  <button
                    type="submit"
                    disabled={savingTax}
                    className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* MODAL KELOLA DAFTAR TEKS STANDAR INVOICE */}
      {showNoteModal && (
        <div className="no-print fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl w-full max-w-lg max-h-[88vh] flex flex-col overflow-hidden text-xs shadow-xl">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
              <div className="flex items-center gap-2 font-display font-bold text-sm text-slate-900">
                <Settings2 className="w-4 h-4 text-blue-700" />
                <span>Kelola Daftar Pilihan Invoice</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowNoteModal(false);
                  setEditingNoteIndex(null);
                  setNoteError(null);
                }}
                className="p-1 text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex border-b border-slate-200 px-5 pt-2 gap-2 bg-slate-50">
              <button
                type="button"
                onClick={() => {
                  setNoteModalTab('billingNoteOptions');
                  setEditingNoteIndex(null);
                  setNoteError(null);
                }}
                className={`px-3.5 py-2 font-semibold border-b-2 cursor-pointer transition-colors ${
                  noteModalTab === 'billingNoteOptions'
                    ? 'border-blue-700 text-blue-700'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Informasi Tagihan ({noteOptions.billingNoteOptions.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setNoteModalTab('catatanOptions');
                  setEditingNoteIndex(null);
                  setNoteError(null);
                }}
                className={`px-3.5 py-2 font-semibold border-b-2 cursor-pointer transition-colors ${
                  noteModalTab === 'catatanOptions'
                    ? 'border-blue-700 text-blue-700'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Keterangan ({noteOptions.catatanOptions.length})
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto flex-1">
              <p className="text-[11px] text-slate-500">
                Tambahkan, ubah, atau hapus teks standar yang akan muncul pada dropdown invoice.
              </p>

              {noteError && (
                <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-[11px]">
                  {noteError}
                </div>
              )}

              <div className="space-y-2">
                {noteOptions[noteModalTab].length === 0 ? (
                  <div className="p-4 text-center border border-dashed border-slate-300 rounded-lg text-slate-500">
                    Daftar kosong. Tambahkan pilihan baru di bawah.
                  </div>
                ) : (
                  noteOptions[noteModalTab].map((text, index) => (
                    <div
                      key={`${index}-${text}`}
                      className="flex items-center gap-2 p-2.5 border border-slate-200 rounded-lg bg-slate-50/50"
                    >
                      {editingNoteIndex === index ? (
                        <>
                          <textarea
                            rows={2}
                            value={editingNoteText}
                            onChange={(e) => setEditingNoteText(e.target.value)}
                            className="flex-1 border border-slate-300 bg-white rounded px-2 py-1"
                          />
                          <button
                            type="button"
                            disabled={savingNote}
                            onClick={() => handleSaveEditedNoteOption(index)}
                            className="px-2 py-1.5 bg-blue-700 text-white rounded hover:bg-blue-800 cursor-pointer inline-flex items-center gap-1 font-semibold"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Update</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingNoteIndex(null)}
                            className="p-1.5 border border-slate-300 text-slate-600 rounded hover:bg-slate-100 cursor-pointer"
                            title="Batal"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </>
                      ) : (
                        <>
                          <span className="flex-1 min-w-0 text-slate-800 whitespace-pre-wrap">
                            {text}
                          </span>
                          <button
                            type="button"
                            disabled={savingNote}
                            onClick={() => {
                              setEditingNoteIndex(index);
                              setEditingNoteText(text);
                              setNoteError(null);
                            }}
                            className="px-2 py-1.5 text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded cursor-pointer inline-flex items-center gap-1 font-semibold"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            disabled={savingNote}
                            onClick={() => handleDeleteNoteOption(index)}
                            className="px-2 py-1.5 text-slate-600 hover:text-red-700 hover:bg-red-50 rounded cursor-pointer inline-flex items-center gap-1 font-semibold"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Hapus</span>
                          </button>
                        </>
                      )}
                    </div>
                  ))
                )}
              </div>

              <form
                onSubmit={handleAddNoteOption}
                className="pt-3 border-t border-slate-200 space-y-2"
              >
                <div className="font-semibold text-slate-800">Tambah Teks Standar Baru</div>
                <div className="flex items-center gap-2">
                  <textarea
                    rows={2}
                    required
                    value={newNoteText}
                    onChange={(e) => setNewNoteText(e.target.value)}
                    placeholder="Masukkan teks standar invoice"
                    className="flex-1 border border-slate-300 rounded-lg px-2.5 py-2"
                  />                  <button
                    type="submit"
                    disabled={savingNote}
                    className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {showServiceModal && (
        <div className="no-print fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl w-full max-w-lg max-h-[88vh] flex flex-col overflow-hidden text-xs shadow-xl">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
              <div className="flex items-center gap-2 font-display font-bold text-sm text-slate-900">
                <Settings2 className="w-4 h-4 text-blue-700" />
                <span>Kelola Daftar Uraian Jasa</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowServiceModal(false);
                  setEditingServiceIndex(null);
                  setServiceError(null);
                }}
                className="p-1 text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex border-b border-slate-200 px-5 pt-2 gap-2 bg-slate-50">
              <button
                type="button"
                onClick={() => {
                  setServiceModalTab('salesOptions');
                  setEditingServiceIndex(null);
                  setServiceError(null);
                }}
                className={`px-3.5 py-2 font-semibold border-b-2 cursor-pointer transition-colors ${
                  serviceModalTab === 'salesOptions'
                    ? 'border-blue-700 text-blue-700'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Penjualan ({serviceOptions.salesOptions.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setServiceModalTab('purchaseOptions');
                  setEditingServiceIndex(null);
                  setServiceError(null);
                }}
                className={`px-3.5 py-2 font-semibold border-b-2 cursor-pointer transition-colors ${
                  serviceModalTab === 'purchaseOptions'
                    ? 'border-blue-700 text-blue-700'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Pembelian ({serviceOptions.purchaseOptions.length})
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto flex-1">
              <p className="text-[11px] text-slate-500">
                Daftar ini muncul pada dropdown kolom Uraian Jasa. Anda dapat menambah, mengubah, dan
                menghapus pilihan.
              </p>

              {serviceError && (
                <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-[11px]">
                  {serviceError}
                </div>
              )}

              <div className="space-y-2">
                {serviceOptions[serviceModalTab].length === 0 ? (
                  <div className="p-4 text-center border border-dashed border-slate-300 rounded-lg text-slate-500">
                    Daftar kosong. Tambahkan uraian baru di bawah.
                  </div>
                ) : (
                  serviceOptions[serviceModalTab].map((text, index) => (
                    <div
                      key={`${index}-${text}`}
                      className="flex items-center gap-2 p-2.5 border border-slate-200 rounded-lg bg-slate-50/50"
                    >
                      {editingServiceIndex === index ? (
                        <>
                          <input
                            type="text"
                            value={editingServiceText}
                            onChange={(e) => setEditingServiceText(e.target.value)}
                            className="flex-1 border border-slate-300 bg-white rounded px-2 py-1"
                          />
                          <button
                            type="button"
                            disabled={savingService}
                            onClick={() => handleSaveEditedServiceOption(index)}
                            className="px-2 py-1.5 bg-blue-700 text-white rounded hover:bg-blue-800 cursor-pointer inline-flex items-center gap-1 font-semibold"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Update</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingServiceIndex(null)}
                            className="p-1.5 border border-slate-300 text-slate-600 rounded hover:bg-slate-100 cursor-pointer"
                            title="Batal"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </>
                      ) : (
                        <>
                          <span className="flex-1 min-w-0 text-slate-800">{text}</span>
                          <button
                            type="button"
                            disabled={savingService}
                            onClick={() => {
                              setEditingServiceIndex(index);
                              setEditingServiceText(text);
                              setServiceError(null);
                            }}
                            className="px-2 py-1.5 text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded cursor-pointer inline-flex items-center gap-1 font-semibold"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            disabled={savingService}
                            onClick={() => handleDeleteServiceOption(index)}
                            className="px-2 py-1.5 text-slate-600 hover:text-red-700 hover:bg-red-50 rounded cursor-pointer inline-flex items-center gap-1 font-semibold"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Hapus</span>
                          </button>
                        </>
                      )}
                    </div>
                  ))
                )}
              </div>

              <form
                onSubmit={handleAddServiceOption}
                className="pt-3 border-t border-slate-200 space-y-2"
              >
                <div className="font-semibold text-slate-800">Tambah Uraian Jasa Baru</div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    required
                    value={newServiceText}
                    onChange={(e) => setNewServiceText(e.target.value)}
                    placeholder="Contoh: Jasa Customs Clearance Import (PPJK)"
                    className="flex-1 border border-slate-300 rounded-lg px-2.5 py-2"
                  />
                  <button
                    type="submit"
                    disabled={savingService}
                    className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* PRINT-ONLY A4 INVOICE */}
      <InvoiceDocumentSheet
        doc={activeDoc}
        settings={settings}
        shipments={shipments}
        planShipments={planShipments}
        variant="print"
        partyLabel={partyLabel}
        printRef={printSheetRef}
        printScale={printScale}
        isPreparingPrint={isPreparingPrint}
        verifyUrl={buildVerifyUrl(activeDoc)}
      />
    </div>
  );
};
