import type {
  AccountingAccount,
  AccountingEntry,
  AccountingEntryType,
  InvoiceDocType,
  InvoiceRecordKind,
  InvoiceRecord,
  PlanProgressLevel,
  PlanShipment,
  Shipment,
} from '../types.ts';

export const INDONESIAN_MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const;

export const ROMAN_MONTHS = [
  'I',
  'II',
  'III',
  'IV',
  'V',
  'VI',
  'VII',
  'VIII',
  'IX',
  'X',
  'XI',
  'XII',
] as const;

export function getMonthNameFromDate(dateStr: string): string {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '';
  return INDONESIAN_MONTHS[d.getMonth()] || '';
}

export function getRomanMonth(dateStr: string): string {
  const d = dateStr ? new Date(dateStr) : new Date();
  const idx = Number.isNaN(d.getTime()) ? new Date().getMonth() : d.getMonth();
  return ROMAN_MONTHS[idx] || 'I';
}

export function getYearFromDate(dateStr: string): number {
  const d = dateStr ? new Date(dateStr) : new Date();
  return Number.isNaN(d.getTime()) ? new Date().getFullYear() : d.getFullYear();
}

export function generateNextOrderNumber(shipments: Shipment[], targetYear?: number): string {
  const year = targetYear || new Date().getFullYear();
  const yy = String(year).slice(-2);
  let maxSeq = 0;
  for (const s of shipments) {
    if (s.noOrder && s.noOrder.startsWith(yy)) {
      const seq = parseInt(s.noOrder.slice(2), 10);
      if (!Number.isNaN(seq) && seq > maxSeq) {
        maxSeq = seq;
      }
    }
  }
  return `${yy}${String(maxSeq + 1).padStart(3, '0')}`;
}

export function formatSuratJalanNumber(
  noOrder: string,
  containerIndex: number,
  totalContainers: number,
  tanggalSurat: string
): string {
  const suffix =
    totalContainers > 1 ? `-${String.fromCharCode(65 + (containerIndex % 26))}` : '';
  const romawi = getRomanMonth(tanggalSurat);
  const tahun = getYearFromDate(tanggalSurat);
  return `SJ/${noOrder}${suffix}/BOKAMT/${romawi}/${tahun}`;
}

export function getPodCode(pod?: string): string {
  const upper = (pod || '').trim().toUpperCase();
  if (!upper) return 'JKT';
  if (
    upper.includes('JKT') ||
    upper.includes('JAKARTA') ||
    upper.includes('PRIOK') ||
    upper.includes('DAMIETTA') ||
    upper.includes('SOE HATTA') ||
    upper.includes('SOEKARNO') ||
    upper.includes('SOETTA') ||
    upper.includes('CGK')
  ) {
    return 'JKT';
  }
  if (
    upper.includes('SBY') ||
    upper.includes('SURABAYA') ||
    upper.includes('PERAK') ||
    upper.includes('SUB')
  ) {
    return 'SBY';
  }
  if (
    upper.includes('SRG') ||
    upper.includes('SEMARANG') ||
    upper.includes('EMAS') ||
    upper.includes('TJ MAS') ||
    upper.includes('TANJUNG MAS')
  ) {
    return 'SRG';
  }
  const lettersOnly = upper.replace(/[^A-Z]/g, '');
  return lettersOnly.slice(0, 3) || 'JKT';
}

export function resolveInvoiceDocType(
  inv: Pick<InvoiceRecord, 'docType' | 'noInvoice'>
): InvoiceDocType {
  if (inv.docType === 'DEBIT_NOTE' || inv.docType === 'INVOICE') {
    return inv.docType;
  }
  return (inv.noInvoice || '').trim().toUpperCase().startsWith('DN-') ? 'DEBIT_NOTE' : 'INVOICE';
}

// Data lama tidak menyimpan recordKind, sehingga dianggap penjualan.
export function resolveInvoiceRecordKind(
  inv: Pick<InvoiceRecord, 'recordKind'>
): InvoiceRecordKind {
  return inv.recordKind === 'PURCHASE' ? 'PURCHASE' : 'SALE';
}

export function getNextInvoiceSeq(
  invoices: InvoiceRecord[],
  docType: InvoiceDocType,
  excludeId?: string,
  recordKind: InvoiceRecordKind = 'SALE'
): string {
  const sameType = invoices.filter((i) => {
    if (excludeId && i.id === excludeId) return false;
    if (resolveInvoiceRecordKind(i) !== recordKind) return false;
    return resolveInvoiceDocType(i) === docType;
  });
  let maxSeq = sameType.length;
  for (const inv of sameType) {
    const match = (inv.noInvoice || '').trim().match(/-(\d+)$/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (!Number.isNaN(n) && n > maxSeq) {
        maxSeq = n;
      }
    }
  }
  return String(maxSeq + 1).padStart(5, '0');
}

export function formatInvoiceDocumentNumber(
  docType: InvoiceDocType,
  pod: string,
  noOrder: string,
  seqStr: string,
  recordKind: InvoiceRecordKind = 'SALE'
): string {
  const cleanOrder = (noOrder || '').trim() || '00000';
  if (recordKind === 'PURCHASE') {
    return docType === 'DEBIT_NOTE'
      ? `DNB-${cleanOrder}-${seqStr}`
      : `PB${getPodCode(pod)}-${cleanOrder}-${seqStr}`;
  }
  if (docType === 'DEBIT_NOTE') {
    return `DN-${cleanOrder}-${seqStr}`;
  }
  return `IN${getPodCode(pod)}-${cleanOrder}-${seqStr}`;
}

export function computePlanProgress(plan: PlanShipment): {
  level: PlanProgressLevel;
  percent: number;
  stepCount: number;
} {
  if (plan.docChecked && plan.pabeanChecked && plan.reqPibChecked && plan.pengirimanChecked) {
    return { level: 'Selesai', percent: 100, stepCount: 4 };
  }
  if (plan.docChecked && plan.pabeanChecked && plan.reqPibChecked) {
    return { level: 'Tinggi', percent: 75, stepCount: 3 };
  }
  if (plan.docChecked && plan.pabeanChecked) {
    return { level: 'Sedang', percent: 50, stepCount: 2 };
  }
  if (plan.docChecked) {
    return { level: 'Rendah', percent: 25, stepCount: 1 };
  }
  return { level: 'Rendah', percent: 0, stepCount: 0 };
}

export function getDaysUntilEta(etaStr: string): number | null {
  if (!etaStr) return null;
  const now = new Date();
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const etaParts = etaStr.split('-').map(Number);
  if (etaParts.length !== 3 || etaParts.some(Number.isNaN)) return null;
  const etaUtc = Date.UTC(etaParts[0], etaParts[1] - 1, etaParts[2]);
  return Math.round((etaUtc - todayUtc) / (1000 * 60 * 60 * 24));
}

export function formatCurrency(amount: number, currency: 'IDR' | 'USD' = 'IDR'): string {
  if (currency === 'USD') {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
    }).format(amount || 0);
  }
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount || 0);
}

export function formatDateId(dateStr: string): string {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function summarizeContainers(shipment: Shipment) {
  const containers = shipment.containers || [];
  const countBySize: Record<string, number> = {};
  let totalKgs = 0;
  let totalCbm = 0;
  let totalPkgs = 0;
  const units = new Set<string>();

  for (const c of containers) {
    countBySize[c.ukuran] = (countBySize[c.ukuran] || 0) + (c.qty || 1);
    totalKgs += Number(c.kgs) || 0;
    totalCbm += Number(c.cbm) || 0;
    totalPkgs += Number(c.pkgsCount) || 0;
    if (c.pkgsUnit) units.add(c.pkgsUnit);
  }

  const partySummary = Object.entries(countBySize)
    .map(([size, count]) => (size === 'LCL' ? 'LCL' : `${count}x${size}`))
    .join(' + ');

  return {
    partySummary: partySummary || '-',
    containerNumbers: containers.map((c) => c.noContainer).filter(Boolean).join(', ') || '-',
    sealNumbers: containers.map((c) => c.noSeal).filter(Boolean).join(', ') || '-',
    pkgsSummary: totalPkgs > 0 ? `${totalPkgs} ${Array.from(units).join('/') || 'PKGS'}` : '-',
    totalKgs,
    totalCbm,
    totalQty: containers.reduce((acc, c) => acc + (Number(c.qty) || 1), 0),
  };
}

export function terbilangIdr(nilai: number): string {
  const n = Math.floor(Math.abs(nilai));
  if (n === 0) return 'Nol Rupiah';
  const huruf = [
    '',
    'Satu',
    'Dua',
    'Tiga',
    'Empat',
    'Lima',
    'Enam',
    'Tujuh',
    'Delapan',
    'Sembilan',
    'Sepuluh',
    'Sebelas',
  ];

  const convert = (x: number): string => {
    if (x < 12) return huruf[x];
    if (x < 20) return `${convert(x - 10)} Belas`;
    if (x < 100) return `${convert(Math.floor(x / 10))} Puluh ${convert(x % 10)}`.trim();
    if (x < 200) return `Seratus ${convert(x - 100)}`.trim();
    if (x < 1000) return `${convert(Math.floor(x / 100))} Ratus ${convert(x % 100)}`.trim();
    if (x < 2000) return `Seribu ${convert(x - 1000)}`.trim();
    if (x < 1000000) return `${convert(Math.floor(x / 1000))} Ribu ${convert(x % 1000)}`.trim();
    if (x < 1000000000)
      return `${convert(Math.floor(x / 1000000))} Juta ${convert(x % 1000000)}`.trim();
    if (x < 1000000000000)
      return `${convert(Math.floor(x / 1000000000))} Miliar ${convert(x % 1000000000)}`.trim();
    return `${convert(Math.floor(x / 1000000000000))} Triliun ${convert(x % 1000000000000)}`.trim();
  };

  return `${convert(n).replace(/\s+/g, ' ').trim()} Rupiah`;
}

export function generateAccountingVoucherNumber(
  entries: AccountingEntry[],
  tipe: AccountingEntryType,
  tanggal: string
): string {
  const prefix = tipe === 'PEMASUKAN' ? 'BKM' : tipe === 'PENGELUARAN' ? 'BKK' : 'BMT';
  const yyyymm = (tanggal || new Date().toISOString().slice(0, 10)).slice(0, 7).replace('-', '');
  const fullPrefix = `${prefix}-${yyyymm}-`;
  let maxSeq = 0;
  for (const e of entries) {
    if (e.noBukti && e.noBukti.startsWith(fullPrefix)) {
      const seq = parseInt(e.noBukti.slice(fullPrefix.length), 10);
      if (!Number.isNaN(seq) && seq > maxSeq) maxSeq = seq;
    }
  }
  return `${fullPrefix}${String(maxSeq + 1).padStart(4, '0')}`;
}

export function computeAccountingAccountBalances(
  accounts: AccountingAccount[],
  entries: AccountingEntry[]
): Record<string, number> {
  const balances: Record<string, number> = {};
  for (const acc of accounts) {
    balances[acc.id] = Number(acc.saldoAwal) || 0;
  }
  for (const entry of entries) {
    if (entry.statusPembayaran !== 'LUNAS') continue;
    const nominal = Number(entry.nominal) || 0;
    if (entry.tipe === 'PEMASUKAN') {
      if (balances[entry.akunId] !== undefined) balances[entry.akunId] += nominal;
    } else if (entry.tipe === 'PENGELUARAN') {
      if (balances[entry.akunId] !== undefined) balances[entry.akunId] -= nominal;
    } else if (entry.tipe === 'MUTASI') {
      if (balances[entry.akunId] !== undefined) balances[entry.akunId] -= nominal;
      if (entry.akunTujuanId && balances[entry.akunTujuanId] !== undefined) {
        balances[entry.akunTujuanId] += nominal;
      }
    }
  }
  return balances;
}
