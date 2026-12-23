import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowRightLeft,
  ArrowUpRight,
  CheckCircle2,
  Download,
  Edit3,
  Landmark,
  Plus,
  Printer,
  Search,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import type {
  AccountingAccount,
  AccountingAccountType,
  AccountingEntry,
  AccountingEntryType,
  AccountingPaymentMethod,
  AccountingPaymentStatus,
  ActivityLog,
  CrudPermission,
  InvoiceRecord,
  Shipment,
} from '../types.ts';
import {
  INDONESIAN_MONTHS,
  computeAccountingAccountBalances,
  formatCurrency,
  formatDateId,
  generateAccountingVoucherNumber,
  getMonthNameFromDate,
  resolveInvoiceRecordKind,
} from '../utils/formatters.ts';

interface PembukuanViewProps {
  accounts: AccountingAccount[];
  entries: AccountingEntry[];
  shipments: Shipment[];
  invoices: InvoiceRecord[];
  currentUserName: string;
  crud: CrudPermission;
  canUpdateInvoice: boolean;
  onSaveAccounting: (
    nextEntries: AccountingEntry[],
    nextAccounts: AccountingAccount[] | undefined,
    nextInvoices: InvoiceRecord[] | undefined,
    action: ActivityLog['action'],
    details: string
  ) => Promise<void>;
}

const PEMASUKAN_CATEGORIES = [
  'Pendapatan Jasa Import / PPJK',
  'Pendapatan Trucking & Handling',
  'Pelunasan Invoice / Piutang',
  'Uang Muka / DP Customer',
  'Reimbursement Pelayaran / Port',
  'Pendapatan Lain-Lain',
];

const PENGELUARAN_CATEGORIES = [
  'Biaya Trucking & Armada',
  'Biaya Pelayaran, DO & Port Charges',
  'Biaya Kepabeanan / Bea Masuk & Pajak',
  'Biaya Operasional Lapangan / Handling',
  'Gaji & Tunjangan Karyawan',
  'Biaya Sewa, Listrik & Kantor',
  'Pajak & Administrasi Bank',
  'Pembayaran Hutang Vendor',
  'Pengeluaran Lain-Lain',
];

const MUTASI_CATEGORIES = [
  'Transfer Antar Kas / Bank',
  'Setor Tunai ke Bank',
  'Tarik Tunai / Pengisian Kas Kecil',
];

const PAYMENT_METHODS: AccountingPaymentMethod[] = [
  'Transfer Bank',
  'Tunai / Kas',
  'Virtual Account',
  'Giro / Cek',
  'Lainnya',
];

export const PembukuanView: React.FC<PembukuanViewProps> = ({
  accounts,
  entries,
  shipments,
  invoices,
  currentUserName,
  crud,
  canUpdateInvoice,
  onSaveAccounting,
}) => {
  const [activeTab, setActiveTab] = useState<'jurnal' | 'piutang_hutang' | 'laporan' | 'akun'>('jurnal');

  // Filter state for Jurnal
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTipe, setFilterTipe] = useState<'ALL' | AccountingEntryType>('ALL');
  const [filterAkun, setFilterAkun] = useState<string>('ALL');
  const [filterStatus, setFilterStatus] = useState<'ALL' | AccountingPaymentStatus>('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Period filter for Laporan Laba Rugi
  const availableYears = useMemo(() => {
    const yrs = new Set<number>([new Date().getFullYear()]);
    entries.forEach((e) => {
      const y = Number((e.tanggal || '').slice(0, 4));
      if (!Number.isNaN(y) && y > 2000) yrs.add(y);
    });
    return Array.from(yrs).sort((a, b) => b - a);
  }, [entries]);
  const [reportYear, setReportYear] = useState<number | 'ALL'>(availableYears[0] || 2026);
  const [reportMonth, setReportMonth] = useState<string>('ALL');

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Entry Modal state
  const [entryModalOpen, setEntryModalOpen] = useState(false);
  const [editEntryId, setEditEntryId] = useState<string | null>(null);
  const [markInvoicePaidOnSave, setMarkInvoicePaidOnSave] = useState(false);
  const [form, setForm] = useState<{
    noBukti: string;
    tanggal: string;
    tipe: AccountingEntryType;
    kategori: string;
    akunId: string;
    akunTujuanId: string;
    nominal: number;
    statusPembayaran: AccountingPaymentStatus;
    tanggalJatuhTempo: string;
    tanggalLunas: string;
    shipmentId: string;
    noOrder: string;
    invoiceId: string;
    noInvoice: string;
    pihakTerkait: string;
    metodePembayaran: AccountingPaymentMethod;
    referensi: string;
    uraian: string;
    catatan: string;
  }>(() => ({
    noBukti: '',
    tanggal: new Date().toISOString().slice(0, 10),
    tipe: 'PEMASUKAN',
    kategori: PEMASUKAN_CATEGORIES[0],
    akunId: accounts[0]?.id || '',
    akunTujuanId: accounts[1]?.id || '',
    nominal: 0,
    statusPembayaran: 'LUNAS',
    tanggalJatuhTempo: '',
    tanggalLunas: new Date().toISOString().slice(0, 10),
    shipmentId: '',
    noOrder: '',
    invoiceId: '',
    noInvoice: '',
    pihakTerkait: '',
    metodePembayaran: 'Transfer Bank',
    referensi: '',
    uraian: '',
    catatan: '',
  }));

  // Account Modal state
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [editAccountId, setEditAccountId] = useState<string | null>(null);
  const [accForm, setAccForm] = useState<{
    kodeAkun: string;
    namaAkun: string;
    tipe: AccountingAccountType;
    nomorRekening: string;
    saldoAwal: number;
    aktif: boolean;
    catatan: string;
  }>({
    kodeAkun: '',
    namaAkun: '',
    tipe: 'BANK',
    nomorRekening: '',
    saldoAwal: 0,
    aktif: true,
    catatan: '',
  });

  const accountBalances = useMemo(
    () => computeAccountingAccountBalances(accounts, entries),
    [accounts, entries]
  );

  const totalSaldoAllAccounts = useMemo(
    () =>
      accounts
        .filter((a) => a.aktif)
        .reduce((sum, a) => sum + (accountBalances[a.id] ?? a.saldoAwal ?? 0), 0),
    [accounts, accountBalances]
  );

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...entries]
      .filter((e) => {
        if (filterTipe !== 'ALL' && e.tipe !== filterTipe) return false;
        if (
          filterAkun !== 'ALL' &&
          e.akunId !== filterAkun &&
          e.akunTujuanId !== filterAkun
        ) {
          return false;
        }
        if (filterStatus !== 'ALL' && e.statusPembayaran !== filterStatus) return false;
        if (dateFrom && e.tanggal < dateFrom) return false;
        if (dateTo && e.tanggal > dateTo) return false;
        if (q) {
          const hay = [
            e.noBukti,
            e.kategori,
            e.uraian,
            e.pihakTerkait,
            e.noOrder || '',
            e.noInvoice || '',
            e.referensi || '',
            e.akunNama,
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (b.tanggal || '').localeCompare(a.tanggal || '') || b.createdAt.localeCompare(a.createdAt));
  }, [entries, searchQuery, filterTipe, filterAkun, filterStatus, dateFrom, dateTo]);

  const filteredTotals = useMemo(() => {
    let pemasukan = 0;
    let pengeluaran = 0;
    let mutasi = 0;
    for (const e of filteredEntries) {
      const nom = Number(e.nominal) || 0;
      if (e.tipe === 'PEMASUKAN') pemasukan += nom;
      else if (e.tipe === 'PENGELUARAN') pengeluaran += nom;
      else mutasi += nom;
    }
    return { pemasukan, pengeluaran, mutasi, net: pemasukan - pengeluaran };
  }, [filteredEntries]);

  // Receivables & Payables
  const unpaidInvoices = useMemo(
    () =>
      invoices.filter(
        (inv) => resolveInvoiceRecordKind(inv) === 'SALE' && inv.status !== 'PAID'
      ),
    [invoices]
  );

  const openPiutangEntries = useMemo(
    () =>
      entries.filter((e) => e.tipe === 'PEMASUKAN' && e.statusPembayaran === 'PIUTANG'),
    [entries]
  );

  const openHutangEntries = useMemo(
    () =>
      entries.filter((e) => e.tipe === 'PENGELUARAN' && e.statusPembayaran === 'HUTANG'),
    [entries]
  );

  // Report Entries & Categorized P&L
  const reportEntries = useMemo(() => {
    return entries.filter((e) => {
      if (reportYear !== 'ALL' && Number((e.tanggal || '').slice(0, 4)) !== reportYear) {
        return false;
      }
      if (reportMonth !== 'ALL' && getMonthNameFromDate(e.tanggal) !== reportMonth) {
        return false;
      }
      return true;
    });
  }, [entries, reportYear, reportMonth]);

  const profitLossReport = useMemo(() => {
    const incomeMap = new Map<string, number>();
    const expenseMap = new Map<string, number>();
    let totalIncome = 0;
    let totalExpense = 0;

    for (const e of reportEntries) {
      const nom = Number(e.nominal) || 0;
      if (e.tipe === 'PEMASUKAN') {
        totalIncome += nom;
        incomeMap.set(e.kategori, (incomeMap.get(e.kategori) || 0) + nom);
      } else if (e.tipe === 'PENGELUARAN') {
        totalExpense += nom;
        expenseMap.set(e.kategori, (expenseMap.get(e.kategori) || 0) + nom);
      }
    }

    const incomeRows = Array.from(incomeMap.entries())
      .map(([kategori, total]) => ({ kategori, total }))
      .sort((a, b) => b.total - a.total);
    const expenseRows = Array.from(expenseMap.entries())
      .map(([kategori, total]) => ({ kategori, total }))
      .sort((a, b) => b.total - a.total);

    return {
      incomeRows,
      expenseRows,
      totalIncome,
      totalExpense,
      netProfit: totalIncome - totalExpense,
    };
  }, [reportEntries]);

  const cashFlowByAccount = useMemo(() => {
    return accounts.map((acc) => {
      let cashIn = 0;
      let cashOut = 0;
      for (const e of reportEntries) {
        if (e.statusPembayaran !== 'LUNAS') continue;
        const nom = Number(e.nominal) || 0;
        if (e.tipe === 'PEMASUKAN' && e.akunId === acc.id) cashIn += nom;
        else if (e.tipe === 'PENGELUARAN' && e.akunId === acc.id) cashOut += nom;
        else if (e.tipe === 'MUTASI') {
          if (e.akunId === acc.id) cashOut += nom;
          if (e.akunTujuanId === acc.id) cashIn += nom;
        }
      }
      return {
        account: acc,
        cashIn,
        cashOut,
        netPeriod: cashIn - cashOut,
        endingBalance: accountBalances[acc.id] ?? acc.saldoAwal ?? 0,
      };
    });
  }, [accounts, reportEntries, accountBalances]);

  function getCategoryOptions(tipe: AccountingEntryType): string[] {
    if (tipe === 'PEMASUKAN') return PEMASUKAN_CATEGORIES;
    if (tipe === 'PENGELUARAN') return PENGELUARAN_CATEGORIES;
    return MUTASI_CATEGORIES;
  }

  function openNewEntryModal(presetTipe: AccountingEntryType = 'PEMASUKAN') {
    const today = new Date().toISOString().slice(0, 10);
    const firstAcc = accounts.find((a) => a.aktif) || accounts[0];
    const secondAcc =
      accounts.find((a) => a.aktif && a.id !== firstAcc?.id) || accounts[1] || firstAcc;
    setEditEntryId(null);
    setMarkInvoicePaidOnSave(false);
    setErrorMsg('');
    setForm({
      noBukti: generateAccountingVoucherNumber(entries, presetTipe, today),
      tanggal: today,
      tipe: presetTipe,
      kategori: getCategoryOptions(presetTipe)[0],
      akunId: firstAcc?.id || '',
      akunTujuanId: secondAcc?.id || '',
      nominal: 0,
      statusPembayaran: 'LUNAS',
      tanggalJatuhTempo: '',
      tanggalLunas: today,
      shipmentId: '',
      noOrder: '',
      invoiceId: '',
      noInvoice: '',
      pihakTerkait: '',
      metodePembayaran: firstAcc?.tipe === 'KAS' ? 'Tunai / Kas' : 'Transfer Bank',
      referensi: '',
      uraian: '',
      catatan: '',
    });
    setEntryModalOpen(true);
  }

  function openSettleInvoiceModal(inv: InvoiceRecord) {
    const today = new Date().toISOString().slice(0, 10);
    const bankAcc =
      accounts.find((a) => a.aktif && a.tipe === 'BANK') || accounts.find((a) => a.aktif) || accounts[0];
    setEditEntryId(null);
    setMarkInvoicePaidOnSave(canUpdateInvoice);
    setErrorMsg('');
    setForm({
      noBukti: generateAccountingVoucherNumber(entries, 'PEMASUKAN', today),
      tanggal: today,
      tipe: 'PEMASUKAN',
      kategori: 'Pelunasan Invoice / Piutang',
      akunId: bankAcc?.id || '',
      akunTujuanId: '',
      nominal: inv.currency === 'IDR' ? Math.round(Number(inv.grandTotal) || 0) : 0,
      statusPembayaran: 'LUNAS',
      tanggalJatuhTempo: inv.jatuhTempo || '',
      tanggalLunas: today,
      shipmentId: inv.shipmentId || '',
      noOrder: inv.noOrder || '',
      invoiceId: inv.id,
      noInvoice: inv.noInvoice,
      pihakTerkait: inv.cnee || '',
      metodePembayaran: 'Transfer Bank',
      referensi: inv.noInvoice,
      uraian: `Pelunasan ${inv.noInvoice}${inv.noOrder ? ` (Order ${inv.noOrder})` : ''} - ${inv.cnee}`,
      catatan:
        inv.currency === 'USD'
          ? `Invoice dalam USD (${formatCurrency(inv.grandTotal, 'USD')}). Masukkan nominal konversi IDR yang diterima.`
          : '',
    });
    setEntryModalOpen(true);
  }

  function openEditEntryModal(ent: AccountingEntry) {
    setEditEntryId(ent.id);
    setMarkInvoicePaidOnSave(false);
    setErrorMsg('');
    setForm({
      noBukti: ent.noBukti,
      tanggal: ent.tanggal,
      tipe: ent.tipe,
      kategori: ent.kategori,
      akunId: ent.akunId,
      akunTujuanId: ent.akunTujuanId || '',
      nominal: ent.nominal,
      statusPembayaran: ent.statusPembayaran,
      tanggalJatuhTempo: ent.tanggalJatuhTempo || '',
      tanggalLunas: ent.tanggalLunas || '',
      shipmentId: ent.shipmentId || '',
      noOrder: ent.noOrder || '',
      invoiceId: ent.invoiceId || '',
      noInvoice: ent.noInvoice || '',
      pihakTerkait: ent.pihakTerkait,
      metodePembayaran: ent.metodePembayaran,
      referensi: ent.referensi || '',
      uraian: ent.uraian,
      catatan: ent.catatan || '',
    });
    setEntryModalOpen(true);
  }

  function handleFormTypeChange(nextTipe: AccountingEntryType) {
    setForm((prev) => ({
      ...prev,
      tipe: nextTipe,
      noBukti: editEntryId
        ? prev.noBukti
        : generateAccountingVoucherNumber(entries, nextTipe, prev.tanggal),
      kategori: getCategoryOptions(nextTipe)[0],
      statusPembayaran: nextTipe === 'MUTASI' ? 'LUNAS' : prev.statusPembayaran === 'PIUTANG' && nextTipe === 'PENGELUARAN' ? 'HUTANG' : prev.statusPembayaran === 'HUTANG' && nextTipe === 'PEMASUKAN' ? 'PIUTANG' : prev.statusPembayaran,
    }));
  }

  function handleSelectShipment(shipmentId: string) {
    const shp = shipments.find((s) => s.id === shipmentId);
    setForm((prev) => ({
      ...prev,
      shipmentId: shp ? shp.id : '',
      noOrder: shp ? shp.noOrder : '',
      pihakTerkait: !prev.pihakTerkait && shp ? shp.cnee : prev.pihakTerkait,
    }));
  }

  function handleSelectInvoice(invoiceId: string) {
    const inv = invoices.find((i) => i.id === invoiceId);
    setForm((prev) => ({
      ...prev,
      invoiceId: inv ? inv.id : '',
      noInvoice: inv ? inv.noInvoice : '',
      shipmentId: inv?.shipmentId || prev.shipmentId,
      noOrder: inv?.noOrder || prev.noOrder,
      pihakTerkait: inv?.cnee || prev.pihakTerkait,
      nominal:
        inv && prev.tipe === 'PEMASUKAN' && inv.currency === 'IDR' && (!prev.nominal || prev.nominal === 0)
          ? Math.round(Number(inv.grandTotal) || 0)
          : prev.nominal,
      uraian:
        inv && !prev.uraian
          ? `Pelunasan ${inv.noInvoice}${inv.noOrder ? ` (Order ${inv.noOrder})` : ''}`
          : prev.uraian,
    }));
  }

  async function handleSaveEntry(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');

    const sourceAcc = accounts.find((a) => a.id === form.akunId);
    if (!sourceAcc) {
      setErrorMsg('Pilih akun Kas atau Bank terlebih dahulu.');
      return;
    }
    if (form.tipe === 'MUTASI') {
      if (!form.akunTujuanId || form.akunTujuanId === form.akunId) {
        setErrorMsg('Akun tujuan mutasi harus dipilih dan berbeda dari akun asal.');
        return;
      }
    }
    const nominalVal = Number(form.nominal);
    if (!Number.isFinite(nominalVal) || nominalVal <= 0) {
      setErrorMsg('Nominal transaksi harus lebih besar dari 0.');
      return;
    }
    if (!form.uraian.trim()) {
      setErrorMsg('Uraian / keterangan transaksi wajib diisi.');
      return;
    }

    const destAcc =
      form.tipe === 'MUTASI' ? accounts.find((a) => a.id === form.akunTujuanId) : undefined;
    const nowIso = new Date().toISOString();
    const existing = editEntryId ? entries.find((item) => item.id === editEntryId) : undefined;

    const record: AccountingEntry = {
      id: existing?.id || `acc-ent-${crypto.randomUUID()}`,
      noBukti:
        form.noBukti.trim() ||
        generateAccountingVoucherNumber(entries, form.tipe, form.tanggal),
      tanggal: form.tanggal,
      tipe: form.tipe,
      kategori: form.kategori.trim() || getCategoryOptions(form.tipe)[0],
      akunId: sourceAcc.id,
      akunNama: sourceAcc.namaAkun,
      akunTujuanId: destAcc?.id,
      akunTujuanNama: destAcc?.namaAkun,
      nominal: Math.round(nominalVal),
      statusPembayaran: form.tipe === 'MUTASI' ? 'LUNAS' : form.statusPembayaran,
      tanggalJatuhTempo:
        form.statusPembayaran === 'LUNAS' ? '' : form.tanggalJatuhTempo || '',
      tanggalLunas:
        form.tipe === 'MUTASI' || form.statusPembayaran === 'LUNAS'
          ? form.tanggalLunas || form.tanggal
          : '',
      shipmentId: form.shipmentId || undefined,
      noOrder: form.noOrder || undefined,
      invoiceId: form.invoiceId || undefined,
      noInvoice: form.noInvoice || undefined,
      pihakTerkait: form.pihakTerkait.trim() || '-',
      metodePembayaran: form.metodePembayaran,
      referensi: form.referensi.trim() || undefined,
      uraian: form.uraian.trim(),
      catatan: form.catatan.trim() || undefined,
      createdBy: existing?.createdBy || currentUserName,
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso,
    };

    const nextEntries = existing
      ? entries.map((item) => (item.id === existing.id ? record : item))
      : [record, ...entries];

    let nextInvoices: InvoiceRecord[] | undefined;
    if (
      markInvoicePaidOnSave &&
      canUpdateInvoice &&
      record.invoiceId &&
      record.statusPembayaran === 'LUNAS'
    ) {
      nextInvoices = invoices.map((inv) =>
        inv.id === record.invoiceId ? { ...inv, status: 'PAID' } : inv
      );
    }

    setSaving(true);
    try {
      await onSaveAccounting(
        nextEntries,
        undefined,
        nextInvoices,
        existing ? 'UPDATE' : 'CREATE',
        `${existing ? 'Memperbarui' : 'Mencatat'} ${record.tipe} ${record.noBukti} (${formatCurrency(record.nominal, 'IDR')})`
      );
      setEntryModalOpen(false);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function handleMarkSettled(ent: AccountingEntry) {
    if (!crud.update) return;
    const today = new Date().toISOString().slice(0, 10);
    const nextEntries = entries.map((item) =>
      item.id === ent.id
        ? {
            ...item,
            statusPembayaran: 'LUNAS' as const,
            tanggalLunas: today,
            updatedAt: new Date().toISOString(),
          }
        : item
    );
    setSaving(true);
    setErrorMsg('');
    try {
      await onSaveAccounting(
        nextEntries,
        undefined,
        undefined,
        'UPDATE',
        `Menandai LUNAS transaksi ${ent.noBukti} (${formatCurrency(ent.nominal, 'IDR')})`
      );
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteEntry(ent: AccountingEntry) {
    if (!crud.delete) return;
    const nextEntries = entries.filter((item) => item.id !== ent.id);
    setSaving(true);
    setErrorMsg('');
    try {
      await onSaveAccounting(
        nextEntries,
        undefined,
        undefined,
        'DELETE',
        `Menghapus transaksi accounting ${ent.noBukti} (${ent.uraian})`
      );
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  // Account CRUD
  function openNewAccountModal() {
    setEditAccountId(null);
    setErrorMsg('');
    setAccForm({
      kodeAkun: `11${String(accounts.length + 1).padStart(2, '0')}`,
      namaAkun: '',
      tipe: 'BANK',
      nomorRekening: '',
      saldoAwal: 0,
      aktif: true,
      catatan: '',
    });
    setAccountModalOpen(true);
  }

  function openEditAccountModal(acc: AccountingAccount) {
    setEditAccountId(acc.id);
    setErrorMsg('');
    setAccForm({
      kodeAkun: acc.kodeAkun,
      namaAkun: acc.namaAkun,
      tipe: acc.tipe,
      nomorRekening: acc.nomorRekening || '',
      saldoAwal: acc.saldoAwal,
      aktif: acc.aktif,
      catatan: acc.catatan || '',
    });
    setAccountModalOpen(true);
  }

  async function handleSaveAccount(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    if (!accForm.namaAkun.trim() || !accForm.kodeAkun.trim()) {
      setErrorMsg('Kode akun dan nama akun wajib diisi.');
      return;
    }
    const existing = editAccountId ? accounts.find((a) => a.id === editAccountId) : undefined;
    const nextAccount: AccountingAccount = {
      id: existing?.id || `acc-${crypto.randomUUID()}`,
      kodeAkun: accForm.kodeAkun.trim(),
      namaAkun: accForm.namaAkun.trim(),
      tipe: accForm.tipe,
      nomorRekening: accForm.nomorRekening.trim() || '-',
      saldoAwal: Number(accForm.saldoAwal) || 0,
      mataUang: 'IDR',
      aktif: accForm.aktif,
      catatan: accForm.catatan.trim() || undefined,
      updatedAt: new Date().toISOString(),
    };
    const nextAccounts = existing
      ? accounts.map((a) => (a.id === existing.id ? nextAccount : a))
      : [...accounts, nextAccount];

    setSaving(true);
    try {
      await onSaveAccounting(
        entries,
        nextAccounts,
        undefined,
        existing ? 'UPDATE' : 'CREATE',
        `${existing ? 'Memperbarui' : 'Menambah'} akun Kas/Bank ${nextAccount.kodeAkun} - ${nextAccount.namaAkun}`
      );
      setAccountModalOpen(false);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteAccount(acc: AccountingAccount) {
    if (!crud.delete) return;
    const used = entries.some((e) => e.akunId === acc.id || e.akunTujuanId === acc.id);
    if (used) {
      setErrorMsg(
        `Akun "${acc.namaAkun}" masih digunakan pada riwayat transaksi. Nonaktifkan akun saja jika tidak dipakai lagi.`
      );
      return;
    }
    const nextAccounts = accounts.filter((a) => a.id !== acc.id);
    setSaving(true);
    setErrorMsg('');
    try {
      await onSaveAccounting(
        entries,
        nextAccounts,
        undefined,
        'DELETE',
        `Menghapus akun Kas/Bank ${acc.kodeAkun} - ${acc.namaAkun}`
      );
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  function handleExportCsv() {
    const header = [
      'No. Bukti',
      'Tanggal',
      'Tipe',
      'Kategori',
      'Akun Asal',
      'Akun Tujuan',
      'Status Pembayaran',
      'Nominal (IDR)',
      'No. Order',
      'No. Invoice',
      'Pihak Terkait',
      'Metode',
      'Referensi',
      'Uraian',
      'Catatan',
    ];
    const escapeCell = (val: string | number | undefined) => {
      const s = String(val ?? '').replace(/"/g, '""');
      return `"${s}"`;
    };
    const rows = filteredEntries.map((e) => [
      e.noBukti,
      e.tanggal,
      e.tipe,
      e.kategori,
      e.akunNama,
      e.akunTujuanNama || '',
      e.statusPembayaran,
      e.nominal,
      e.noOrder || '',
      e.noInvoice || '',
      e.pihakTerkait,
      e.metodePembayaran,
      e.referensi || '',
      e.uraian,
      e.catatan || '',
    ]);
    const csv = [header, ...rows].map((r) => r.map(escapeCell).join(',')).join('\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `accounting-bokatrans-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="no-print flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
            Modul Accounting &amp; Buku Besar
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Pencatatan kas &amp; bank, jurnal pemasukan/pengeluaran, buku piutang &amp; hutang, serta
            laporan laba rugi
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3.5 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Ekspor CSV</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3.5 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Cetak</span>
          </button>
          {crud.create && (
            <button
              type="button"
              onClick={() => openNewEntryModal('PEMASUKAN')}
              className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Catat Transaksi</span>
            </button>
          )}
        </div>
      </div>

      {errorMsg && !entryModalOpen && !accountModalOpen && (
        <div className="no-print px-4 py-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-xs font-medium flex items-center justify-between gap-3">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg('')}
            className="font-semibold hover:underline cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Segmented Navigation Tabs */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/75 rounded-lg">
          <button
            type="button"
            onClick={() => setActiveTab('jurnal')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
              activeTab === 'jurnal'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Jurnal Kas &amp; Bank ({entries.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('piutang_hutang')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
              activeTab === 'piutang_hutang'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Piutang &amp; Hutang ({unpaidInvoices.length + openPiutangEntries.length + openHutangEntries.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('laporan')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
              activeTab === 'laporan'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Laporan Laba Rugi &amp; Arus Kas
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('akun')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
              activeTab === 'akun'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Master Akun Kas &amp; Bank ({accounts.length})
          </button>
        </div>

        <div className="text-xs text-slate-600 flex items-center gap-2">
          <Wallet className="w-4 h-4 text-slate-400" />
          <span>Saldo Aktif Gabungan:</span>
          <span className="font-mono font-bold text-slate-900 tabular-nums">
            {formatCurrency(totalSaldoAllAccounts, 'IDR')}
          </span>
        </div>
      </div>

      {/* TAB 1: JURNAL KAS & BANK */}
      {activeTab === 'jurnal' && (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="no-print bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs">
            <div className="lg:col-span-2 relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari No. Bukti, uraian, pihak, No. Order..."
                className="w-full border border-slate-300 rounded-lg pl-8 pr-3 py-2"
              />
            </div>

            <select
              aria-label="Filter Tipe Transaksi"
              value={filterTipe}
              onChange={(e) => setFilterTipe(e.target.value as 'ALL' | AccountingEntryType)}
              className="border border-slate-300 rounded-lg px-3 py-2"
            >
              <option value="ALL">Semua Tipe</option>
              <option value="PEMASUKAN">Pemasukan</option>
              <option value="PENGELUARAN">Pengeluaran</option>
              <option value="MUTASI">Mutasi Kas/Bank</option>
            </select>

            <select
              aria-label="Filter Akun Kas/Bank"
              value={filterAkun}
              onChange={(e) => setFilterAkun(e.target.value)}
              className="border border-slate-300 rounded-lg px-3 py-2"
            >
              <option value="ALL">Semua Akun Kas &amp; Bank</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.kodeAkun} · {a.namaAkun}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter Status Pembayaran"
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as 'ALL' | AccountingPaymentStatus)}
              className="border border-slate-300 rounded-lg px-3 py-2"
            >
              <option value="ALL">Semua Status</option>
              <option value="LUNAS">Lunas</option>
              <option value="PIUTANG">Piutang</option>
              <option value="HUTANG">Hutang</option>
            </select>

            <div className="flex items-center gap-1.5">
              <input
                type="date"
                aria-label="Dari Tanggal"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-2 py-2 font-mono text-[11px]"
              />
              <input
                type="date"
                aria-label="Sampai Tanggal"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-2 py-2 font-mono text-[11px]"
              />
            </div>
          </div>

          {/* Summary Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
              <div className="text-slate-500">Pemasukan (Hasil Filter)</div>
              <div className="font-mono text-base font-bold text-emerald-700 tabular-nums mt-0.5">
                {formatCurrency(filteredTotals.pemasukan, 'IDR')}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
              <div className="text-slate-500">Pengeluaran (Hasil Filter)</div>
              <div className="font-mono text-base font-bold text-rose-700 tabular-nums mt-0.5">
                {formatCurrency(filteredTotals.pengeluaran, 'IDR')}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
              <div className="text-slate-500">Selisih Bersih</div>
              <div
                className={`font-mono text-base font-bold tabular-nums mt-0.5 ${
                  filteredTotals.net >= 0 ? 'text-blue-800' : 'text-rose-700'
                }`}
              >
                {formatCurrency(filteredTotals.net, 'IDR')}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
              <div className="text-slate-500">Mutasi Antar Rekening</div>
              <div className="font-mono text-base font-bold text-slate-800 tabular-nums mt-0.5">
                {formatCurrency(filteredTotals.mutasi, 'IDR')}
              </div>
            </div>
          </div>

          {/* Ledger Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden print-a4-sheet">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <tr>
                    <th className="px-4 py-3 whitespace-nowrap">Tanggal &amp; No. Bukti</th>
                    <th className="px-4 py-3 whitespace-nowrap">Tipe &amp; Kategori</th>
                    <th className="px-4 py-3 whitespace-nowrap">Akun Kas / Bank</th>
                    <th className="px-4 py-3">Pihak Terkait &amp; Uraian</th>
                    <th className="px-4 py-3 whitespace-nowrap">Order / Ref</th>
                    <th className="px-4 py-3 whitespace-nowrap">Status</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">Nominal</th>
                    <th className="no-print px-4 py-3 text-right whitespace-nowrap">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredEntries.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                        Belum ada transaksi yang sesuai filter.
                      </td>
                    </tr>
                  ) : (
                    filteredEntries.map((ent) => {
                      const isIn = ent.tipe === 'PEMASUKAN';
                      const isMut = ent.tipe === 'MUTASI';
                      return (
                        <tr key={ent.id} className="hover:bg-slate-50/80 align-top">
                          <td className="px-4 py-3 whitespace-nowrap">
                            <div className="font-mono font-semibold text-slate-900">
                              {ent.noBukti}
                            </div>
                            <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                              {formatDateId(ent.tanggal)}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div
                              className={`font-semibold flex items-center gap-1 ${
                                isIn
                                  ? 'text-emerald-700'
                                  : isMut
                                    ? 'text-blue-700'
                                    : 'text-rose-700'
                              }`}
                            >
                              {isIn ? (
                                <ArrowDownLeft className="w-3.5 h-3.5 shrink-0" />
                              ) : isMut ? (
                                <ArrowRightLeft className="w-3.5 h-3.5 shrink-0" />
                              ) : (
                                <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                              )}
                              <span>{ent.tipe}</span>
                            </div>
                            <div className="text-[11px] text-slate-600 mt-0.5">{ent.kategori}</div>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <div className="font-medium text-slate-800">{ent.akunNama}</div>
                            {isMut && ent.akunTujuanNama && (
                              <div className="text-[11px] text-blue-700 mt-0.5">
                                → {ent.akunTujuanNama}
                              </div>
                            )}
                            <div className="text-[11px] text-slate-400 mt-0.5">
                              {ent.metodePembayaran}
                            </div>
                          </td>
                          <td className="px-4 py-3 max-w-xs">
                            <div className="font-semibold text-slate-900">{ent.pihakTerkait}</div>
                            <div className="text-slate-600 mt-0.5 leading-relaxed">
                              {ent.uraian}
                            </div>
                            {ent.referensi && (
                              <div className="font-mono text-[11px] text-slate-400 mt-0.5">
                                Ref: {ent.referensi}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap font-mono text-[11px]">
                            {ent.noOrder ? (
                              <div className="font-semibold text-blue-800">
                                Order {ent.noOrder}
                              </div>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                            {ent.noInvoice && (
                              <div className="text-slate-600 mt-0.5">{ent.noInvoice}</div>
                            )}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <div
                              className={`font-semibold ${
                                ent.statusPembayaran === 'LUNAS'
                                  ? 'text-emerald-700'
                                  : ent.statusPembayaran === 'PIUTANG'
                                    ? 'text-blue-700'
                                    : 'text-amber-700'
                              }`}
                            >
                              {ent.statusPembayaran}
                            </div>
                            {ent.statusPembayaran !== 'LUNAS' && ent.tanggalJatuhTempo && (
                              <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                                JT: {formatDateId(ent.tanggalJatuhTempo)}
                              </div>
                            )}
                          </td>
                          <td
                            className={`px-4 py-3 text-right font-mono font-bold tabular-nums whitespace-nowrap ${
                              isIn
                                ? 'text-emerald-700'
                                : isMut
                                  ? 'text-blue-800'
                                  : 'text-rose-700'
                            }`}
                          >
                            {isIn ? '+' : isMut ? '⇄ ' : '-'}
                            {formatCurrency(ent.nominal, 'IDR')}
                          </td>
                          <td className="no-print px-4 py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              {crud.update && ent.statusPembayaran !== 'LUNAS' && (
                                <button
                                  type="button"
                                  disabled={saving}
                                  onClick={() => handleMarkSettled(ent)}
                                  className="px-2 py-1 rounded text-[11px] font-semibold bg-emerald-50 text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                                  title="Tandai Lunas"
                                >
                                  Lunas
                                </button>
                              )}
                              {crud.update && (
                                <button
                                  type="button"
                                  onClick={() => openEditEntryModal(ent)}
                                  className="p-1.5 text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded cursor-pointer"
                                  title="Edit Transaksi"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {crud.delete && (
                                <button
                                  type="button"
                                  disabled={saving}
                                  onClick={() => handleDeleteEntry(ent)}
                                  className="p-1.5 text-slate-600 hover:text-rose-700 hover:bg-rose-50 rounded cursor-pointer"
                                  title="Hapus Transaksi"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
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

      {/* TAB 2: PIUTANG & HUTANG */}
      {activeTab === 'piutang_hutang' && (
        <div className="space-y-6">
          {/* Open Invoice & Debit Note Receivables */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">
                  Piutang Invoice &amp; Debit Note Belum Lunas ({unpaidInvoices.length})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Catat pelunasan tagihan customer langsung ke Buku Kas &amp; Bank
                </p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <tr>
                    <th className="px-5 py-2.5">No. Invoice / DN</th>
                    <th className="px-4 py-2.5">Tanggal &amp; Jatuh Tempo</th>
                    <th className="px-4 py-2.5">No. Order</th>
                    <th className="px-4 py-2.5">Importir / Ditagihkan</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5 text-right">Total Tagihan</th>
                    <th className="px-5 py-2.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {unpaidInvoices.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-5 py-8 text-center text-slate-500">
                        Seluruh Invoice &amp; Debit Note sudah berstatus PAID.
                      </td>
                    </tr>
                  ) : (
                    unpaidInvoices.map((inv) => (
                      <tr key={inv.id} className="hover:bg-slate-50/80">
                        <td className="px-5 py-3 font-mono font-bold text-blue-800 whitespace-nowrap">
                          {inv.noInvoice}
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-600 whitespace-nowrap">
                          <div>{formatDateId(inv.tanggalInvoice)}</div>
                          <div className="text-[11px] text-amber-700">
                            JT: {formatDateId(inv.jatuhTempo)}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono font-semibold text-slate-800 whitespace-nowrap">
                          {inv.noOrder || '-'}
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-900">{inv.cnee}</td>
                        <td className="px-4 py-3 font-semibold text-amber-700 whitespace-nowrap">
                          {inv.status}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-slate-900 tabular-nums whitespace-nowrap">
                          {formatCurrency(inv.grandTotal, inv.currency)}
                        </td>
                        <td className="px-5 py-3 text-right whitespace-nowrap">
                          {crud.create && (
                            <button
                              type="button"
                              onClick={() => openSettleInvoiceModal(inv)}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Catat Pelunasan</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Open Manual Receivables & Vendor Payables */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            {/* Piutang Manual */}
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    Piutang Manual Accounting ({openPiutangEntries.length})
                  </h3>
                  <p className="text-xs text-slate-500">
                    Entri pemasukan dengan status masih PIUTANG
                  </p>
                </div>
              </div>
              <div className="divide-y divide-slate-100">
                {openPiutangEntries.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    Tidak ada piutang manual yang menggantung.
                  </div>
                ) : (
                  openPiutangEntries.map((ent) => (
                    <div
                      key={ent.id}
                      className="px-5 py-3.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate">
                          {ent.pihakTerkait} · {ent.uraian}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                          {ent.noBukti} · {formatDateId(ent.tanggal)}
                          {ent.tanggalJatuhTempo ? ` · JT ${formatDateId(ent.tanggalJatuhTempo)}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-mono font-bold text-blue-800 tabular-nums">
                          {formatCurrency(ent.nominal, 'IDR')}
                        </span>
                        {crud.update && (
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => handleMarkSettled(ent)}
                            className="px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-800 font-semibold cursor-pointer"
                          >
                            Tandai Lunas
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Hutang Operasional / Vendor */}
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    Hutang Vendor &amp; Biaya Terutang ({openHutangEntries.length})
                  </h3>
                  <p className="text-xs text-slate-500">
                    Tagihan vendor / pelayaran yang belum dibayarkan
                  </p>
                </div>
              </div>
              <div className="divide-y divide-slate-100">
                {openHutangEntries.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    Tidak ada hutang vendor yang belum lunas.
                  </div>
                ) : (
                  openHutangEntries.map((ent) => (
                    <div
                      key={ent.id}
                      className="px-5 py-3.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate">
                          {ent.pihakTerkait} · {ent.uraian}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                          {ent.noBukti} · Akun {ent.akunNama}
                          {ent.tanggalJatuhTempo ? ` · JT ${formatDateId(ent.tanggalJatuhTempo)}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-mono font-bold text-rose-700 tabular-nums">
                          {formatCurrency(ent.nominal, 'IDR')}
                        </span>
                        {crud.update && (
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => handleMarkSettled(ent)}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold cursor-pointer"
                          >
                            Bayar / Lunas
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: LAPORAN LABA RUGI & ARUS KAS */}
      {activeTab === 'laporan' && (
        <div className="space-y-6 print-a4-sheet">
          <div className="no-print bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs font-semibold text-slate-700">
              Periode Laporan Laba Rugi &amp; Arus Kas
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                aria-label="Bulan Laporan"
                value={reportMonth}
                onChange={(e) => setReportMonth(e.target.value)}
                className="border border-slate-300 rounded-lg px-3 py-1.5"
              >
                <option value="ALL">Semua Bulan</option>
                {INDONESIAN_MONTHS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
              <select
                aria-label="Tahun Laporan"
                value={reportYear}
                onChange={(e) =>
                  setReportYear(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))
                }
                className="border border-slate-300 rounded-lg px-3 py-1.5 font-semibold"
              >
                {availableYears.map((y) => (
                  <option key={y} value={y}>
                    Tahun {y}
                  </option>
                ))}
                <option value="ALL">Semua Tahun</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            {/* Statement of Profit & Loss */}
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 bg-slate-50">
                <h2 className="font-display text-base font-bold text-slate-900">
                  Laporan Laba Rugi (Profit &amp; Loss)
                </h2>
                <p className="text-xs text-slate-500">
                  Periode{' '}
                  {reportYear === 'ALL'
                    ? 'Semua Periode'
                    : reportMonth === 'ALL'
                      ? `Tahun ${reportYear}`
                      : `${reportMonth} ${reportYear}`}
                </p>
              </div>

              <div className="p-6 space-y-5 text-xs">
                {/* Pendapatan */}
                <div>
                  <div className="font-bold text-emerald-800 pb-2 border-b border-slate-200 uppercase tracking-wider text-[11px]">
                    Pendapatan / Pemasukan
                  </div>
                  <div className="divide-y divide-slate-100 mt-1">
                    {profitLossReport.incomeRows.length === 0 ? (
                      <div className="py-3 text-slate-400">Belum ada pendapatan tercatat.</div>
                    ) : (
                      profitLossReport.incomeRows.map((r) => (
                        <div key={r.kategori} className="py-2 flex items-center justify-between gap-3">
                          <span className="text-slate-700">{r.kategori}</span>
                          <span className="font-mono font-semibold text-slate-900 tabular-nums">
                            {formatCurrency(r.total, 'IDR')}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                  <div className="pt-2.5 mt-1 border-t border-slate-200 flex items-center justify-between font-bold text-emerald-800">
                    <span>Total Pendapatan</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(profitLossReport.totalIncome, 'IDR')}
                    </span>
                  </div>
                </div>

                {/* Biaya / Pengeluaran */}
                <div>
                  <div className="font-bold text-rose-800 pb-2 border-b border-slate-200 uppercase tracking-wider text-[11px]">
                    Beban &amp; Biaya Operasional
                  </div>
                  <div className="divide-y divide-slate-100 mt-1">
                    {profitLossReport.expenseRows.length === 0 ? (
                      <div className="py-3 text-slate-400">Belum ada biaya tercatat.</div>
                    ) : (
                      profitLossReport.expenseRows.map((r) => (
                        <div key={r.kategori} className="py-2 flex items-center justify-between gap-3">
                          <span className="text-slate-700">{r.kategori}</span>
                          <span className="font-mono font-semibold text-slate-900 tabular-nums">
                            {formatCurrency(r.total, 'IDR')}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                  <div className="pt-2.5 mt-1 border-t border-slate-200 flex items-center justify-between font-bold text-rose-800">
                    <span>Total Pengeluaran</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(profitLossReport.totalExpense, 'IDR')}
                    </span>
                  </div>
                </div>

                {/* Laba Rugi Bersih */}
                <div className="p-4 rounded-xl bg-slate-900 text-white flex items-center justify-between">
                  <span className="font-display font-bold text-sm">
                    LABA / (RUGI) BERSIH PERIODE INI
                  </span>
                  <span
                    className={`font-mono text-lg font-bold tabular-nums ${
                      profitLossReport.netProfit >= 0 ? 'text-emerald-300' : 'text-rose-300'
                    }`}
                  >
                    {formatCurrency(profitLossReport.netProfit, 'IDR')}
                  </span>
                </div>
              </div>
            </div>

            {/* Cash Flow per Account */}
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
              <div className="px-6 py-4 border-b border-slate-200 bg-slate-50">
                <h2 className="font-display text-base font-bold text-slate-900">
                  Rekap Arus Kas per Akun Kas &amp; Bank
                </h2>
                <p className="text-xs text-slate-500">
                  Arus kas masuk/keluar lunas periode terpilih dan saldo akhir berjalan
                </p>
              </div>
              <div className="overflow-x-auto flex-1">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50/70 border-b border-slate-200 text-slate-600 font-semibold">
                    <tr>
                      <th className="px-5 py-2.5">Akun</th>
                      <th className="px-4 py-2.5 text-right">Kas Masuk</th>
                      <th className="px-4 py-2.5 text-right">Kas Keluar</th>
                      <th className="px-5 py-2.5 text-right">Saldo Akhir</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {cashFlowByAccount.map((row) => (
                      <tr key={row.account.id} className="hover:bg-slate-50/80">
                        <td className="px-5 py-3">
                          <div className="font-semibold text-slate-900">
                            {row.account.namaAkun}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500">
                            {row.account.kodeAkun} · {row.account.tipe}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-emerald-700 tabular-nums">
                          {formatCurrency(row.cashIn, 'IDR')}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-rose-700 tabular-nums">
                          {formatCurrency(row.cashOut, 'IDR')}
                        </td>
                        <td className="px-5 py-3 text-right font-mono font-bold text-slate-900 tabular-nums">
                          {formatCurrency(row.endingBalance, 'IDR')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: MASTER AKUN KAS & BANK */}
      {activeTab === 'akun' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="text-xs text-slate-500">
              Kelola daftar rekening Bank dan Kas Tunai beserta saldo awal accounting
            </div>
            {crud.create && (
              <button
                type="button"
                onClick={openNewAccountModal}
                className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Akun Kas / Bank</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {accounts.map((acc) => {
              const liveBalance = accountBalances[acc.id] ?? acc.saldoAwal ?? 0;
              return (
                <div
                  key={acc.id}
                  className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                            acc.tipe === 'KAS'
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-blue-50 text-blue-800'
                          }`}
                        >
                          {acc.tipe === 'KAS' ? (
                            <Wallet className="w-4 h-4" />
                          ) : (
                            <Landmark className="w-4 h-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="font-mono text-[11px] font-bold text-slate-500">
                            {acc.kodeAkun} · {acc.tipe}
                            {!acc.aktif ? ' · NONAKTIF' : ''}
                          </div>
                          <h3 className="font-display text-sm font-bold text-slate-900 truncate">
                            {acc.namaAkun}
                          </h3>
                        </div>
                      </div>

                      <div className="inline-flex items-center gap-1 shrink-0">
                        {crud.update && (
                          <button
                            type="button"
                            onClick={() => openEditAccountModal(acc)}
                            className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded cursor-pointer"
                            title="Edit Akun"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {crud.delete && (
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => handleDeleteAccount(acc)}
                            className="p-1.5 text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded cursor-pointer"
                            title="Hapus Akun"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-100 space-y-1 text-xs">
                      <div className="flex items-center justify-between text-slate-500">
                        <span>No. Rekening</span>
                        <span className="font-mono text-slate-800">
                          {acc.nomorRekening || '-'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-slate-500">
                        <span>Saldo Awal</span>
                        <span className="font-mono text-slate-700 tabular-nums">
                          {formatCurrency(acc.saldoAwal, 'IDR')}
                        </span>
                      </div>
                      <div className="flex items-center justify-between pt-1">
                        <span className="font-semibold text-slate-700">Saldo Akhir Berjalan</span>
                        <span
                          className={`font-mono text-base font-bold tabular-nums ${
                            liveBalance >= 0 ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {formatCurrency(liveBalance, 'IDR')}
                        </span>
                      </div>
                    </div>
                  </div>
                  {acc.catatan && (
                    <div className="mt-3 pt-2.5 border-t border-slate-100 text-[11px] text-slate-500">
                      {acc.catatan}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* MODAL: CREATE / EDIT ACCOUNTING ENTRY */}
      {entryModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl max-h-[92vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between sticky top-0 bg-white z-10">
              <h3 className="font-display text-base font-bold text-slate-900">
                {editEntryId ? 'Edit Transaksi Accounting' : 'Catat Transaksi Accounting Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setEntryModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEntry} className="p-6 space-y-4 text-xs">
              {errorMsg && (
                <div className="px-3.5 py-2.5 bg-red-50 border border-red-200 text-red-700 rounded-lg font-medium">
                  {errorMsg}
                </div>
              )}

              {/* Tipe Transaksi Segmented Selector */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">
                  Jenis Transaksi
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['PEMASUKAN', 'PENGELUARAN', 'MUTASI'] as AccountingEntryType[]).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => handleFormTypeChange(t)}
                      className={`py-2 px-3 rounded-lg border font-semibold cursor-pointer transition-colors ${
                        form.tipe === t
                          ? t === 'PEMASUKAN'
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : t === 'PENGELUARAN'
                              ? 'bg-rose-600 border-rose-600 text-white'
                              : 'bg-blue-700 border-blue-700 text-white'
                          : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {t === 'PEMASUKAN'
                        ? 'Pemasukan (Kas Masuk)'
                        : t === 'PENGELUARAN'
                          ? 'Pengeluaran (Biaya)'
                          : 'Mutasi Antar Kas/Bank'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tanggal *</label>
                  <input
                    type="date"
                    required
                    value={form.tanggal}
                    onChange={(e) => setForm((p) => ({ ...p, tanggal: e.target.value }))}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">No. Bukti *</label>
                  <input
                    type="text"
                    required
                    value={form.noBukti}
                    onChange={(e) => setForm((p) => ({ ...p, noBukti: e.target.value }))}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Nominal (IDR) *</label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={form.nominal || ''}
                    onChange={(e) => setForm((p) => ({ ...p, nominal: Number(e.target.value) }))}
                    placeholder="Contoh: 3500000"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {form.tipe === 'MUTASI' ? 'Dari Akun Asal *' : 'Akun Kas / Bank *'}
                  </label>
                  <select
                    required
                    value={form.akunId}
                    onChange={(e) => setForm((p) => ({ ...p, akunId: e.target.value }))}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                  >
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.kodeAkun} · {a.namaAkun} ({a.tipe})
                      </option>
                    ))}
                  </select>
                </div>

                {form.tipe === 'MUTASI' ? (
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Ke Akun Tujuan *
                    </label>
                    <select
                      required
                      value={form.akunTujuanId}
                      onChange={(e) => setForm((p) => ({ ...p, akunTujuanId: e.target.value }))}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2"
                    >
                      <option value="">-- Pilih Akun Tujuan --</option>
                      {accounts
                        .filter((a) => a.id !== form.akunId)
                        .map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.kodeAkun} · {a.namaAkun} ({a.tipe})
                          </option>
                        ))}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Kategori Pos Accounting *
                    </label>
                    <select
                      value={
                        getCategoryOptions(form.tipe).includes(form.kategori)
                          ? form.kategori
                          : '__CUSTOM__'
                      }
                      onChange={(e) => {
                        if (e.target.value !== '__CUSTOM__') {
                          setForm((p) => ({ ...p, kategori: e.target.value }));
                        }
                      }}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2"
                    >
                      {getCategoryOptions(form.tipe).map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                      {!getCategoryOptions(form.tipe).includes(form.kategori) && (
                        <option value="__CUSTOM__">{form.kategori}</option>
                      )}
                    </select>
                  </div>
                )}
              </div>

              {form.tipe !== 'MUTASI' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Status Pembayaran
                    </label>
                    <select
                      value={form.statusPembayaran}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          statusPembayaran: e.target.value as AccountingPaymentStatus,
                        }))
                      }
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 font-semibold"
                    >
                      <option value="LUNAS">LUNAS (Mempengaruhi Saldo Kas/Bank)</option>
                      {form.tipe === 'PEMASUKAN' && (
                        <option value="PIUTANG">PIUTANG (Belum Dibayar Customer)</option>
                      )}
                      {form.tipe === 'PENGELUARAN' && (
                        <option value="HUTANG">HUTANG (Belum Dibayar ke Vendor)</option>
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {form.statusPembayaran === 'LUNAS' ? 'Tanggal Lunas' : 'Tanggal Jatuh Tempo'}
                    </label>
                    <input
                      type="date"
                      value={
                        form.statusPembayaran === 'LUNAS'
                          ? form.tanggalLunas
                          : form.tanggalJatuhTempo
                      }
                      onChange={(e) =>
                        setForm((p) =>
                          p.statusPembayaran === 'LUNAS'
                            ? { ...p, tanggalLunas: e.target.value }
                            : { ...p, tanggalJatuhTempo: e.target.value }
                        )
                      }
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Metode Pembayaran
                    </label>
                    <select
                      value={form.metodePembayaran}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          metodePembayaran: e.target.value as AccountingPaymentMethod,
                        }))
                      }
                      className="w-full border border-slate-300 rounded-lg px-3 py-2"
                    >
                      {PAYMENT_METHODS.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {/* Link to Shipment & Invoice */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
                <div className="font-semibold text-slate-700">
                  Tautan Job Shipment &amp; Invoice (Opsional — untuk Job Costing per Order)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-600 mb-1">No. Order Shipment</label>
                    <select
                      value={form.shipmentId}
                      onChange={(e) => handleSelectShipment(e.target.value)}
                      className="w-full border border-slate-300 bg-white rounded-lg px-3 py-2"
                    >
                      <option value="">-- Tidak Tertaut ke Shipment --</option>
                      {shipments.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.noOrder} · {s.cnee} ({s.status})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-600 mb-1">No. Invoice / Debit Note</label>
                    <select
                      value={form.invoiceId}
                      onChange={(e) => handleSelectInvoice(e.target.value)}
                      className="w-full border border-slate-300 bg-white rounded-lg px-3 py-2"
                    >
                      <option value="">-- Tidak Tertaut ke Invoice --</option>
                      {invoices
                        .filter((inv) => resolveInvoiceRecordKind(inv) === 'SALE')
                        .map((inv) => (
                          <option key={inv.id} value={inv.id}>
                            {inv.noInvoice} · {inv.cnee} ({inv.status})
                          </option>
                        ))}
                    </select>
                  </div>
                </div>

                {form.invoiceId &&
                  form.tipe === 'PEMASUKAN' &&
                  form.statusPembayaran === 'LUNAS' &&
                  canUpdateInvoice && (
                    <label className="flex items-center gap-2 cursor-pointer text-emerald-800 font-semibold pt-1">
                      <input
                        type="checkbox"
                        checked={markInvoicePaidOnSave}
                        onChange={(e) => setMarkInvoicePaidOnSave(e.target.checked)}
                      />
                      <span>
                        Sekaligus ubah status Invoice {form.noInvoice} menjadi PAID
                      </span>
                    </label>
                  )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Pihak Terkait (Customer / Vendor / Penerima)
                  </label>
                  <input
                    type="text"
                    value={form.pihakTerkait}
                    onChange={(e) => setForm((p) => ({ ...p, pihakTerkait: e.target.value }))}
                    placeholder="Nama perusahaan / penerima"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    No. Referensi Transfer / Kwitansi
                  </label>
                  <input
                    type="text"
                    value={form.referensi}
                    onChange={(e) => setForm((p) => ({ ...p, referensi: e.target.value }))}
                    placeholder="Contoh: TRF-202612-001"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Uraian Transaksi *
                </label>
                <input
                  type="text"
                  required
                  value={form.uraian}
                  onChange={(e) => setForm((p) => ({ ...p, uraian: e.target.value }))}
                  placeholder="Contoh: Pembayaran trucking trailer 40ft Pelabuhan Priok - Cikarang"
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Catatan Tambahan</label>
                <textarea
                  rows={2}
                  value={form.catatan}
                  onChange={(e) => setForm((p) => ({ ...p, catatan: e.target.value }))}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>

              <div className="pt-4 border-t border-slate-200 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setEntryModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-lg font-semibold cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Transaksi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CREATE / EDIT CASH & BANK ACCOUNT */}
      {accountModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900">
                {editAccountId ? 'Edit Akun Kas / Bank' : 'Tambah Akun Kas / Bank'}
              </h3>
              <button
                type="button"
                onClick={() => setAccountModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveAccount} className="p-6 space-y-4 text-xs">
              {errorMsg && (
                <div className="px-3.5 py-2.5 bg-red-50 border border-red-200 text-red-700 rounded-lg font-medium">
                  {errorMsg}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Kode Akun *</label>
                  <input
                    type="text"
                    required
                    value={accForm.kodeAkun}
                    onChange={(e) => setAccForm((p) => ({ ...p, kodeAkun: e.target.value }))}
                    placeholder="1104"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tipe Akun *</label>
                  <select
                    value={accForm.tipe}
                    onChange={(e) =>
                      setAccForm((p) => ({ ...p, tipe: e.target.value as AccountingAccountType }))
                    }
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-semibold"
                  >
                    <option value="BANK">BANK (Rekening Giro/Tabungan)</option>
                    <option value="KAS">KAS (Tunai / Petty Cash)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nama Akun *</label>
                <input
                  type="text"
                  required
                  value={accForm.namaAkun}
                  onChange={(e) => setAccForm((p) => ({ ...p, namaAkun: e.target.value }))}
                  placeholder="Contoh: Bank BNI Giro Operasional"
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Nomor Rekening</label>
                  <input
                    type="text"
                    value={accForm.nomorRekening}
                    onChange={(e) => setAccForm((p) => ({ ...p, nomorRekening: e.target.value }))}
                    placeholder="Opsional"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Saldo Awal (IDR) *
                  </label>
                  <input
                    type="number"
                    required
                    value={accForm.saldoAwal}
                    onChange={(e) =>
                      setAccForm((p) => ({ ...p, saldoAwal: Number(e.target.value) }))
                    }
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Catatan</label>
                <input
                  type="text"
                  value={accForm.catatan}
                  onChange={(e) => setAccForm((p) => ({ ...p, catatan: e.target.value }))}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={accForm.aktif}
                  onChange={(e) => setAccForm((p) => ({ ...p, aktif: e.target.checked }))}
                />
                <span className="font-semibold text-slate-800">Akun Aktif Digunakan</span>
              </label>

              <div className="pt-4 border-t border-slate-200 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setAccountModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Akun'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
