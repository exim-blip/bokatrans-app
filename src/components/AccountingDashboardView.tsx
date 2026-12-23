import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowRightLeft,
  ArrowUpRight,
  BookOpen,
  Building2,
  Check,
  Landmark,
  Receipt,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  UserCog,
  Wallet,
  X,
} from 'lucide-react';
import type {
  AccountingAccount,
  AccountingEntry,
  CrudPermission,
  InvoiceRecord,
  ModulePermission,
  Shipment,
  UserAccount,
} from '../types.ts';
import {
  INDONESIAN_MONTHS,
  computeAccountingAccountBalances,
  formatCurrency,
  formatDateId,
  getMonthNameFromDate,
  resolveInvoiceRecordKind,
} from '../utils/formatters.ts';
import { FULL_CRUD, NO_CRUD, getModuleCrud } from '../utils/permissions.ts';

interface AccountingDashboardViewProps {
  accounts: AccountingAccount[];
  entries: AccountingEntry[];
  shipments: Shipment[];
  invoices: InvoiceRecord[];
  currentUser: UserAccount;
  users: UserAccount[];
  authToken: string;
  canOpenPembukuan: boolean;
  onNavigate: (page: ModulePermission) => void;
  onUsersUpdated: (users: UserAccount[]) => void;
}

interface UserAccessDraft {
  userId: string;
  dashboardPembukuanRead: boolean;
  pembukuan: CrudPermission;
}

export const AccountingDashboardView: React.FC<AccountingDashboardViewProps> = ({
  accounts,
  entries,
  shipments,
  invoices,
  currentUser,
  users,
  authToken,
  canOpenPembukuan,
  onNavigate,
  onUsersUpdated,
}) => {
  const availableYears = useMemo(() => {
    const yrs = new Set<number>([new Date().getFullYear()]);
    entries.forEach((e) => {
      const y = Number((e.tanggal || '').slice(0, 4));
      if (!Number.isNaN(y) && y > 2000) yrs.add(y);
    });
    return Array.from(yrs).sort((a, b) => b - a);
  }, [entries]);

  const [selectedYear, setSelectedYear] = useState<number | 'ALL'>(availableYears[0] || 2026);
  const [selectedMonth, setSelectedMonth] = useState<string>('ALL');

  // Super Admin Access Settings Modal state
  const [accessModalOpen, setAccessModalOpen] = useState(false);
  const [accessDrafts, setAccessDrafts] = useState<Record<string, UserAccessDraft>>({});
  const [savingAccess, setSavingAccess] = useState(false);
  const [accessError, setAccessError] = useState('');
  const [accessSuccess, setAccessSuccess] = useState('');

  const isSuperAdmin = currentUser.role === 'super_admin';

  const nonSuperUsers = useMemo(
    () => users.filter((u) => u.role !== 'super_admin'),
    [users]
  );

  const authorizedUserCount = useMemo(() => {
    return nonSuperUsers.filter(
      (u) => getModuleCrud(u, 'dashboard_pembukuan').read || getModuleCrud(u, 'pembukuan').read
    ).length;
  }, [nonSuperUsers]);

  function openAccessModal() {
    const nextDrafts: Record<string, UserAccessDraft> = {};
    for (const u of nonSuperUsers) {
      const dashRead = getModuleCrud(u, 'dashboard_pembukuan').read;
      const pem = getModuleCrud(u, 'pembukuan');
      nextDrafts[u.id] = {
        userId: u.id,
        dashboardPembukuanRead: dashRead,
        pembukuan: { ...pem },
      };
    }
    setAccessDrafts(nextDrafts);
    setAccessError('');
    setAccessSuccess('');
    setAccessModalOpen(true);
  }

  function updateDraftDashboard(userId: string, checked: boolean) {
    setAccessDrafts((prev) => {
      const cur = prev[userId];
      if (!cur) return prev;
      return {
        ...prev,
        [userId]: {
          ...cur,
          dashboardPembukuanRead: checked,
        },
      };
    });
  }

  function updateDraftPembukuan(userId: string, action: keyof CrudPermission) {
    setAccessDrafts((prev) => {
      const cur = prev[userId];
      if (!cur) return prev;
      let nextPem: CrudPermission = {
        ...cur.pembukuan,
        [action]: !cur.pembukuan[action],
      };
      if (action === 'read' && !nextPem.read) {
        nextPem = { ...NO_CRUD };
      } else if (action !== 'read' && nextPem[action]) {
        nextPem.read = true;
      }
      return {
        ...prev,
        [userId]: {
          ...cur,
          dashboardPembukuanRead: nextPem.read ? true : cur.dashboardPembukuanRead,
          pembukuan: nextPem,
        },
      };
    });
  }

  function applyUserAccessPreset(userId: string, preset: 'full' | 'read' | 'none') {
    setAccessDrafts((prev) => {
      const cur = prev[userId];
      if (!cur) return prev;
      if (preset === 'none') {
        return {
          ...prev,
          [userId]: {
            userId,
            dashboardPembukuanRead: false,
            pembukuan: { ...NO_CRUD },
          },
        };
      }
      if (preset === 'read') {
        return {
          ...prev,
          [userId]: {
            userId,
            dashboardPembukuanRead: true,
            pembukuan: { create: false, read: true, update: false, delete: false },
          },
        };
      }
      return {
        ...prev,
        [userId]: {
          userId,
          dashboardPembukuanRead: true,
          pembukuan: { ...FULL_CRUD },
        },
      };
    });
  }

  async function handleSaveAccessSettings() {
    setSavingAccess(true);
    setAccessError('');
    setAccessSuccess('');
    try {
      const updates = Object.values(accessDrafts);
      const res = await fetch('/api/accounting/access', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ updates }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAccessError(data.error || 'Gagal menyimpan pengaturan akses accounting.');
        return;
      }
      onUsersUpdated(data.users || []);
      setAccessSuccess('Pengaturan akses user untuk Dashboard & Modul Accounting berhasil disimpan.');
      setTimeout(() => {
        setAccessModalOpen(false);
      }, 650);
    } catch {
      setAccessError('Gagal terhubung ke server.');
    } finally {
      setSavingAccess(false);
    }
  }

  // Filter entries for selected Year & Month
  const entriesInYear = useMemo(() => {
    if (selectedYear === 'ALL') return entries;
    return entries.filter((e) => Number((e.tanggal || '').slice(0, 4)) === selectedYear);
  }, [entries, selectedYear]);

  const filteredEntries = useMemo(() => {
    if (selectedMonth === 'ALL') return entriesInYear;
    return entriesInYear.filter((e) => getMonthNameFromDate(e.tanggal) === selectedMonth);
  }, [entriesInYear, selectedMonth]);

  // Financial KPIs for period
  const kpis = useMemo(() => {
    let pemasukanTotal = 0;
    let pemasukanLunas = 0;
    let pemasukanPiutang = 0;
    let pengeluaranTotal = 0;
    let pengeluaranLunas = 0;
    let pengeluaranHutang = 0;
    let mutasiCount = 0;

    for (const e of filteredEntries) {
      const nom = Number(e.nominal) || 0;
      if (e.tipe === 'PEMASUKAN') {
        pemasukanTotal += nom;
        if (e.statusPembayaran === 'PIUTANG') pemasukanPiutang += nom;
        else pemasukanLunas += nom;
      } else if (e.tipe === 'PENGELUARAN') {
        pengeluaranTotal += nom;
        if (e.statusPembayaran === 'HUTANG') pengeluaranHutang += nom;
        else pengeluaranLunas += nom;
      } else if (e.tipe === 'MUTASI') {
        mutasiCount += 1;
      }
    }

    const labaBersih = pemasukanTotal - pengeluaranTotal;
    const marginPct = pemasukanTotal > 0 ? Math.round((labaBersih / pemasukanTotal) * 100) : 0;

    return {
      pemasukanTotal,
      pemasukanLunas,
      pemasukanPiutang,
      pengeluaranTotal,
      pengeluaranLunas,
      pengeluaranHutang,
      labaBersih,
      marginPct,
      mutasiCount,
    };
  }, [filteredEntries]);

  // Live Account Balances (always all-time running balance per Cash/Bank account)
  const accountBalances = useMemo(
    () => computeAccountingAccountBalances(accounts, entries),
    [accounts, entries]
  );

  const totalSaldoKasBank = useMemo(() => {
    return accounts
      .filter((a) => a.aktif)
      .reduce((sum, a) => sum + (accountBalances[a.id] ?? a.saldoAwal ?? 0), 0);
  }, [accounts, accountBalances]);

  const totalSaldoKas = useMemo(() => {
    return accounts
      .filter((a) => a.aktif && a.tipe === 'KAS')
      .reduce((sum, a) => sum + (accountBalances[a.id] ?? a.saldoAwal ?? 0), 0);
  }, [accounts, accountBalances]);

  const totalSaldoBank = useMemo(() => {
    return accounts
      .filter((a) => a.aktif && a.tipe === 'BANK')
      .reduce((sum, a) => sum + (accountBalances[a.id] ?? a.saldoAwal ?? 0), 0);
  }, [accounts, accountBalances]);

  // Open Receivables (Unpaid Invoices IDR + Ledger PIUTANG) & Open Payables (Ledger HUTANG)
  const openReceivables = useMemo(() => {
    const salesInvoices = invoices.filter((i) => resolveInvoiceRecordKind(i) === 'SALE');
    const unpaidInvoicesIdr = salesInvoices.filter(
      (i) => i.status !== 'PAID' && i.currency === 'IDR'
    );
    const unpaidInvoicesUsd = salesInvoices.filter(
      (i) => i.status !== 'PAID' && i.currency === 'USD'
    );
    const ledgerPiutang = entries.filter(
      (e) => e.tipe === 'PEMASUKAN' && e.statusPembayaran === 'PIUTANG'
    );
    const invTotalIdr = unpaidInvoicesIdr.reduce((s, i) => s + (Number(i.grandTotal) || 0), 0);
    const invTotalUsd = unpaidInvoicesUsd.reduce((s, i) => s + (Number(i.grandTotal) || 0), 0);
    const ledgerTotal = ledgerPiutang.reduce((s, e) => s + (Number(e.nominal) || 0), 0);
    return {
      invoiceCount: unpaidInvoicesIdr.length + unpaidInvoicesUsd.length,
      ledgerCount: ledgerPiutang.length,
      totalIdr: invTotalIdr + ledgerTotal,
      totalUsd: invTotalUsd,
    };
  }, [invoices, entries]);

  const openPayables = useMemo(() => {
    const hutangList = entries.filter(
      (e) => e.tipe === 'PENGELUARAN' && e.statusPembayaran === 'HUTANG'
    );
    return {
      count: hutangList.length,
      total: hutangList.reduce((s, e) => s + (Number(e.nominal) || 0), 0),
    };
  }, [entries]);

  // Monthly P&L breakdown (Jan–Dec)
  const monthlyBreakdown = useMemo(() => {
    return INDONESIAN_MONTHS.map((month) => {
      const inMonth = entriesInYear.filter((e) => getMonthNameFromDate(e.tanggal) === month);
      let pemasukan = 0;
      let pengeluaran = 0;
      for (const e of inMonth) {
        if (e.tipe === 'PEMASUKAN') pemasukan += Number(e.nominal) || 0;
        else if (e.tipe === 'PENGELUARAN') pengeluaran += Number(e.nominal) || 0;
      }
      return {
        month,
        pemasukan,
        pengeluaran,
        laba: pemasukan - pengeluaran,
        count: inMonth.length,
      };
    });
  }, [entriesInYear]);

  const maxMonthlyVolume = useMemo(() => {
    return Math.max(
      ...monthlyBreakdown.map((m) => Math.max(m.pemasukan, m.pengeluaran)),
      1
    );
  }, [monthlyBreakdown]);

  // Job Costing / Profitability per Order (No. Order)
  const orderProfitability = useMemo(() => {
    const map = new Map<
      string,
      { noOrder: string; cnee: string; status: string; pemasukan: number; pengeluaran: number }
    >();
    const shipmentByOrder = new Map(shipments.map((s) => [s.noOrder, s]));

    for (const e of filteredEntries) {
      if (!e.noOrder || e.tipe === 'MUTASI') continue;
      const ship = shipmentByOrder.get(e.noOrder);
      const cur = map.get(e.noOrder) || {
        noOrder: e.noOrder,
        cnee: ship?.cnee || e.pihakTerkait || '-',
        status: ship?.status || '-',
        pemasukan: 0,
        pengeluaran: 0,
      };
      if (e.tipe === 'PEMASUKAN') cur.pemasukan += Number(e.nominal) || 0;
      if (e.tipe === 'PENGELUARAN') cur.pengeluaran += Number(e.nominal) || 0;
      map.set(e.noOrder, cur);
    }

    return Array.from(map.values()).sort((a, b) => b.noOrder.localeCompare(a.noOrder));
  }, [filteredEntries, shipments]);

  const recentEntries = useMemo(() => {
    return [...filteredEntries]
      .sort((a, b) => (b.tanggal || '').localeCompare(a.tanggal || '') || b.createdAt.localeCompare(a.createdAt))
      .slice(0, 8);
  }, [filteredEntries]);

  const periodLabel =
    selectedYear === 'ALL'
      ? 'Semua Periode'
      : selectedMonth === 'ALL'
        ? `Tahun ${selectedYear}`
        : `${selectedMonth} ${selectedYear}`;

  return (
    <div className="space-y-7">
      {/* Executive Accounting Header Band */}
      <div className="relative isolate overflow-hidden bg-gradient-to-br from-emerald-950 via-teal-900 to-blue-950 text-white rounded-2xl p-6 lg:p-7 border border-emerald-900/70 shadow-lg shadow-emerald-950/10 flex flex-col xl:flex-row xl:items-center justify-between gap-5">
        <div aria-hidden="true" className="absolute -right-12 -top-24 h-72 w-72 rounded-full bg-emerald-400/15 blur-3xl" />
        <div aria-hidden="true" className="absolute right-1/3 -bottom-28 h-56 w-56 rounded-full bg-blue-400/10 blur-3xl" />
        <div className="relative z-10 space-y-1.5">
          <div className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-200/80">
            Ringkasan Keuangan, Kas &amp; Bank, Piutang, dan Laba Rugi Operasional
          </div>
          <h1 className="font-display text-2xl lg:text-3xl font-bold tracking-tight text-white">
            Dashboard Accounting
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-[11px] pt-1.5">
            <span className="rounded-full border border-white/10 bg-white/10 px-2.5 py-1 text-slate-100">
              Periode {periodLabel}
            </span>
            <span className="rounded-full border border-teal-300/20 bg-teal-400/10 px-2.5 py-1 font-mono text-teal-100">
              {filteredEntries.length} Transaksi
            </span>
            <span className="rounded-full border border-emerald-300/20 bg-emerald-400/10 px-2.5 py-1 font-mono text-emerald-100">
              Saldo {formatCurrency(totalSaldoKasBank, 'IDR')}
            </span>
            {isSuperAdmin && (
              <span className="rounded-full border border-blue-300/20 bg-blue-400/10 px-2.5 py-1 font-medium text-blue-100">
                Akses Accounting: {authorizedUserCount} user terpilih + Super Admin
              </span>
            )}
          </div>
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-2.5 shrink-0">
          <select
            aria-label="Filter Bulan Accounting"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="bg-slate-800/90 border border-slate-700 rounded-lg px-3.5 py-2.5 text-xs font-medium text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
          >
            <option value="ALL">Semua Bulan</option>
            {INDONESIAN_MONTHS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Tahun Accounting"
            value={selectedYear}
            onChange={(e) =>
              setSelectedYear(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))
            }
            className="bg-slate-800/90 border border-slate-700 rounded-lg px-3.5 py-2.5 text-xs font-semibold text-white focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
          >
            {availableYears.map((y) => (
              <option key={y} value={y}>
                Tahun {y}
              </option>
            ))}
            <option value="ALL">Semua Tahun</option>
          </select>

          {canOpenPembukuan && (
            <button
              type="button"
              onClick={() => onNavigate('pembukuan')}
              className="bg-blue-700 hover:bg-blue-600 text-white px-4 py-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Buka Modul Accounting</span>
            </button>
          )}

          {isSuperAdmin && (
            <button
              type="button"
              onClick={openAccessModal}
              className="bg-amber-400 hover:bg-amber-300 text-slate-950 px-4 py-2.5 rounded-lg text-xs font-bold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <UserCog className="w-4 h-4" />
              <span>Pengaturan Akses User</span>
            </button>
          )}
        </div>
      </div>

      {/* Primary Financial KPI Row */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Total Pemasukan */}
        <div className="bg-gradient-to-br from-emerald-50 via-white to-white border border-emerald-200/70 border-t-4 border-t-emerald-500 rounded-xl p-5 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600">Total Pemasukan</span>
            <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <div className="font-mono text-3xl font-bold tracking-tight text-emerald-950 tabular-nums">
              {formatCurrency(kpis.pemasukanTotal, 'IDR')}
            </div>
            <div className="mt-2 pt-2.5 border-t border-slate-100 text-[11px] text-slate-500 flex items-center justify-between gap-2">
              <span>Kas masuk lunas</span>
              <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                {formatCurrency(kpis.pemasukanLunas, 'IDR')}
              </span>
            </div>
          </div>
        </div>

        {/* Total Pengeluaran */}
        <div className="bg-gradient-to-br from-rose-50 via-white to-white border border-rose-200/70 border-t-4 border-t-rose-500 rounded-xl p-5 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600">Total Pengeluaran</span>
            <div className="w-9 h-9 rounded-lg bg-rose-50 text-rose-700 flex items-center justify-center shrink-0">
              <TrendingDown className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <div className="font-mono text-3xl font-bold tracking-tight text-rose-950 tabular-nums">
              {formatCurrency(kpis.pengeluaranTotal, 'IDR')}
            </div>
            <div className="mt-2 pt-2.5 border-t border-slate-100 text-[11px] text-slate-500 flex items-center justify-between gap-2">
              <span>Kas keluar lunas</span>
              <span className="font-mono font-semibold text-rose-700 tabular-nums">
                {formatCurrency(kpis.pengeluaranLunas, 'IDR')}
              </span>
            </div>
          </div>
        </div>

        {/* Laba / Rugi Bersih */}
        <div
          style={{ borderTopColor: kpis.labaBersih >= 0 ? '#10b981' : '#f43f5e' }}
          className="bg-gradient-to-br from-blue-50 via-white to-white border border-blue-200/70 border-t-4 rounded-xl p-5 shadow-sm flex flex-col justify-between"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600">Laba / Rugi Bersih</span>
            <div
              className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                kpis.labaBersih >= 0
                  ? 'bg-blue-50 text-blue-800'
                  : 'bg-rose-50 text-rose-700'
              }`}
            >
              <Landmark className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <div
              className={`font-mono text-3xl font-bold tracking-tight tabular-nums ${
                kpis.labaBersih >= 0 ? 'text-emerald-700' : 'text-rose-700'
              }`}
            >
              {formatCurrency(kpis.labaBersih, 'IDR')}
            </div>
            <div className="mt-2 pt-2.5 border-t border-slate-100 text-[11px] text-slate-500 flex items-center justify-between gap-2">
              <span>Margin operasional</span>
              <span className="font-mono font-semibold text-slate-800 tabular-nums">
                {kpis.marginPct}%
              </span>
            </div>
          </div>
        </div>

        {/* Saldo Kas & Bank */}
        <div className="bg-gradient-to-br from-slate-950 via-teal-950 to-emerald-950 text-white border border-teal-900/70 border-t-4 border-t-amber-400 rounded-xl p-5 shadow-md shadow-teal-950/10 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-300">Saldo Kas &amp; Bank</span>
            <div className="w-9 h-9 rounded-lg bg-slate-800 text-amber-300 flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <div className="font-mono text-3xl font-bold tracking-tight text-white tabular-nums">
              {formatCurrency(totalSaldoKasBank, 'IDR')}
            </div>
            <div className="mt-2 pt-2.5 border-t border-slate-800 text-[11px] text-slate-400 flex items-center justify-between gap-2">
              <span>Kas {formatCurrency(totalSaldoKas, 'IDR')}</span>
              <span aria-hidden="true">·</span>
              <span className="text-slate-300 font-mono">
                Bank {formatCurrency(totalSaldoBank, 'IDR')}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Piutang Usaha & Hutang Operasional */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-gradient-to-r from-blue-50 via-white to-indigo-50/60 border border-blue-200/70 border-l-4 border-l-blue-500 rounded-xl p-6 shadow-sm flex items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold text-blue-800">
              <Receipt className="w-4 h-4 shrink-0" />
              <span>Piutang Usaha &amp; Invoice Belum Lunas</span>
            </div>
            <div className="font-mono text-3xl font-bold text-slate-900 tabular-nums pt-1">
              {formatCurrency(openReceivables.totalIdr, 'IDR')}
            </div>
            <p className="text-xs text-slate-500">
              {openReceivables.invoiceCount} Invoice/DN unpaid · {openReceivables.ledgerCount} piutang
              manual
              {openReceivables.totalUsd > 0 && (
                <span className="font-mono text-slate-700 font-semibold">
                  {' '}
                  · + {formatCurrency(openReceivables.totalUsd, 'USD')}
                </span>
              )}
            </p>
          </div>
          {canOpenPembukuan && (
            <button
              type="button"
              onClick={() => onNavigate('pembukuan')}
              className="px-4 py-2.5 text-xs font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Kelola Piutang
            </button>
          )}
        </div>

        <div className="bg-gradient-to-r from-amber-50 via-white to-orange-50/60 border border-amber-200/70 border-l-4 border-l-amber-500 rounded-xl p-6 shadow-sm flex items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-700">
              <Building2 className="w-4 h-4 shrink-0" />
              <span>Hutang Vendor &amp; Kewajiban Berjalan</span>
            </div>
            <div className="font-mono text-3xl font-bold text-slate-900 tabular-nums pt-1">
              {formatCurrency(openPayables.total, 'IDR')}
            </div>
            <p className="text-xs text-slate-500">
              {openPayables.count} tagihan vendor/operasional belum lunas
            </p>
          </div>
          {canOpenPembukuan && (
            <button
              type="button"
              onClick={() => onNavigate('pembukuan')}
              className="px-4 py-2.5 text-xs font-semibold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Catat Pelunasan
            </button>
          )}
        </div>
      </section>

      {/* Saldo Per Akun Kas/Bank & Ringkasan Laba Rugi Bulanan */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Saldo Akun Kas & Bank */}
        <div className="xl:col-span-5 bg-white border border-slate-200/90 rounded-xl overflow-hidden shadow-sm flex flex-col">
          <div className="px-6 py-4 border-b border-emerald-100 bg-gradient-to-r from-emerald-50/80 via-white to-white flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Posisi Saldo Akun Kas &amp; Bank
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Saldo berjalan aktual berdasarkan seluruh mutasi kas lunas
              </p>
            </div>
            {canOpenPembukuan && (
              <button
                type="button"
                onClick={() => onNavigate('pembukuan')}
                className="text-xs font-semibold text-blue-800 hover:underline inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <span>Detail</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="divide-y divide-slate-100 flex-1">
            {accounts.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Belum ada akun Kas atau Bank terdaftar.
              </div>
            ) : (
              accounts.map((acc) => {
                const liveBal = accountBalances[acc.id] ?? acc.saldoAwal ?? 0;
                return (
                  <div
                    key={acc.id}
                    className={`px-6 py-4 flex items-center justify-between gap-4 hover:bg-slate-50/70 border-l-2 ${
                      acc.tipe === 'KAS' ? 'border-l-emerald-400' : 'border-l-blue-500'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-mono font-bold text-slate-500">{acc.kodeAkun}</span>
                        <span aria-hidden="true" className="text-slate-300">·</span>
                        <span className="font-semibold text-slate-900 truncate">{acc.namaAkun}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-1 font-mono">
                        {acc.tipe}
                        {acc.nomorRekening && acc.nomorRekening !== '-' ? ` · Rek ${acc.nomorRekening}` : ''}
                        {!acc.aktif ? ' · Nonaktif' : ''}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div
                        className={`font-mono text-sm font-bold tabular-nums ${
                          liveBal >= 0 ? 'text-slate-900' : 'text-rose-700'
                        }`}
                      >
                        {formatCurrency(liveBal, 'IDR')}
                      </div>
                      <div className="text-[11px] text-slate-400 font-mono tabular-nums mt-0.5">
                        Awal {formatCurrency(acc.saldoAwal, 'IDR')}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Laba Rugi Bulanan */}
        <div className="xl:col-span-7 bg-white border border-slate-200/90 rounded-xl overflow-hidden shadow-sm flex flex-col">
          <div className="px-6 py-4 border-b border-teal-100 bg-gradient-to-r from-teal-50/80 via-white to-white flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Rekap Arus Kas &amp; Laba Rugi Bulanan (
                {selectedYear === 'ALL' ? 'Semua Tahun' : selectedYear})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Perbandingan pemasukan, pengeluaran, dan laba/rugi bersih tiap bulan
              </p>
            </div>
            <div className="hidden sm:flex items-center gap-3 text-[10px] font-medium text-slate-500 shrink-0">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                Masuk
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-rose-500" />
                Keluar
              </span>
            </div>
          </div>

          <div className="overflow-x-auto flex-1">
            <table className="w-full text-xs text-left">
              <thead className="bg-teal-50/60 border-b border-teal-100 text-slate-600 font-semibold">
                <tr>
                  <th className="px-5 py-2.5">Bulan</th>
                  <th className="px-4 py-2.5 text-right">Pemasukan</th>
                  <th className="px-4 py-2.5 text-right">Pengeluaran</th>
                  <th className="px-4 py-2.5 text-right">Laba / Rugi</th>
                  <th className="px-5 py-2.5 w-32">Rasio Arus</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {monthlyBreakdown.map((row) => {
                  const inPct = Math.round((row.pemasukan / maxMonthlyVolume) * 100);
                  const outPct = Math.round((row.pengeluaran / maxMonthlyVolume) * 100);
                  return (
                    <tr key={row.month} className="hover:bg-teal-50/40 transition-colors">
                      <td className="px-5 py-2 font-medium text-slate-800">{row.month}</td>
                      <td className="px-4 py-2 text-right font-mono text-emerald-700 tabular-nums">
                        {formatCurrency(row.pemasukan, 'IDR')}
                      </td>
                      <td className="px-4 py-2 text-right font-mono text-rose-700 tabular-nums">
                        {formatCurrency(row.pengeluaran, 'IDR')}
                      </td>
                      <td
                        className={`px-4 py-2 text-right font-mono font-bold tabular-nums ${
                          row.laba > 0
                            ? 'text-emerald-700'
                            : row.laba < 0
                              ? 'text-rose-700'
                              : 'text-slate-400'
                        }`}
                      >
                        {formatCurrency(row.laba, 'IDR')}
                      </td>
                      <td className="px-5 py-2">
                        <div className="space-y-1">
                          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-emerald-400 to-emerald-600 rounded-full"
                              style={{ width: `${inPct}%` }}
                            />
                          </div>
                          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-rose-400 to-rose-600 rounded-full"
                              style={{ width: `${outPct}%` }}
                            />
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Profitabilitas Per Shipment & Transaksi Terbaru */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Job Costing per No. Order */}
        <div className="xl:col-span-6 bg-white border border-slate-200/90 rounded-xl overflow-hidden shadow-sm flex flex-col">
          <div className="px-6 py-4 border-b border-violet-100 bg-gradient-to-r from-violet-50/80 via-white to-white flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Profitabilitas per Order Shipment
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Rekap pemasukan vs biaya operasional per No. Order ({orderProfitability.length} order)
              </p>
            </div>
          </div>

          <div className="overflow-x-auto max-h-80 overflow-y-auto flex-1">
            <table className="w-full text-xs text-left">
              <thead className="bg-violet-50/70 border-b border-violet-100 text-slate-600 font-semibold sticky top-0">
                <tr>
                  <th className="px-5 py-2.5">Order &amp; Importir</th>
                  <th className="px-4 py-2.5 text-right">Pemasukan</th>
                  <th className="px-4 py-2.5 text-right">Biaya</th>
                  <th className="px-5 py-2.5 text-right">Margin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orderProfitability.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-5 py-8 text-center text-slate-500">
                      Belum ada transaksi accounting yang tertaut ke No. Order pada periode ini.
                    </td>
                  </tr>
                ) : (
                  orderProfitability.map((row) => {
                    const net = row.pemasukan - row.pengeluaran;
                    return (
                      <tr key={row.noOrder} className="hover:bg-slate-50/80">
                        <td className="px-5 py-3">
                          <div className="font-mono font-bold text-blue-800">{row.noOrder}</div>
                          <div className="text-slate-600 truncate max-w-[180px]">{row.cnee}</div>
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-emerald-700 tabular-nums whitespace-nowrap">
                          {formatCurrency(row.pemasukan, 'IDR')}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-rose-700 tabular-nums whitespace-nowrap">
                          {formatCurrency(row.pengeluaran, 'IDR')}
                        </td>
                        <td
                          className={`px-5 py-3 text-right font-mono font-bold tabular-nums whitespace-nowrap ${
                            net >= 0 ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {formatCurrency(net, 'IDR')}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Transaksi Accounting Terbaru */}
        <div className="xl:col-span-6 bg-white border border-slate-200/90 rounded-xl overflow-hidden shadow-sm flex flex-col">
          <div className="px-6 py-4 border-b border-blue-100 bg-gradient-to-r from-blue-50/80 via-white to-white flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Transaksi Buku Kas &amp; Jurnal Terbaru
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Entri terbaru pada periode {periodLabel}
              </p>
            </div>
            {canOpenPembukuan && (
              <button
                type="button"
                onClick={() => onNavigate('pembukuan')}
                className="text-xs font-semibold text-blue-800 hover:underline inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <span>Semua Transaksi</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto flex-1">
            {recentEntries.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Belum ada transaksi tercatat pada periode ini.
              </div>
            ) : (
              recentEntries.map((ent) => {
                const isIn = ent.tipe === 'PEMASUKAN';
                const isMutasi = ent.tipe === 'MUTASI';
                return (
                  <div
                    key={ent.id}
                    className="px-6 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50/70"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                          isIn
                            ? 'bg-emerald-50 text-emerald-700'
                            : isMutasi
                              ? 'bg-blue-50 text-blue-700'
                              : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {isIn ? (
                          <ArrowDownLeft className="w-4 h-4" />
                        ) : isMutasi ? (
                          <ArrowRightLeft className="w-4 h-4" />
                        ) : (
                          <ArrowUpRight className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 truncate">
                          {ent.uraian}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-slate-600">{ent.noBukti}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatDateId(ent.tanggal)}</span>
                          <span aria-hidden="true">·</span>
                          <span>{ent.akunNama}</span>
                          {ent.noOrder && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono text-blue-800">Order {ent.noOrder}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div
                        className={`font-mono text-xs font-bold tabular-nums ${
                          isIn
                            ? 'text-emerald-700'
                            : isMutasi
                              ? 'text-blue-800'
                              : 'text-rose-700'
                        }`}
                      >
                        {isIn ? '+' : isMutasi ? '⇄ ' : '-'}
                        {formatCurrency(ent.nominal, 'IDR')}
                      </div>
                      <div
                        className={`text-[10px] font-semibold mt-0.5 ${
                          ent.statusPembayaran === 'LUNAS'
                            ? 'text-slate-400'
                            : ent.statusPembayaran === 'PIUTANG'
                              ? 'text-blue-700'
                              : 'text-amber-700'
                        }`}
                      >
                        {ent.statusPembayaran}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </section>

      {/* Modal Pengaturan Akses User Khusus Accounting (Hanya Super Admin) */}
      {isSuperAdmin && accessModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-5 h-5 text-blue-800" />
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900">
                    Pengaturan Akses User — Dashboard &amp; Modul Accounting
                  </h3>
                  <p className="text-xs text-slate-500">
                    Pilih user tertentu yang diizinkan mengakses Dashboard Accounting maupun mencatat,
                    mengubah, atau menghapus data accounting.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAccessModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="Tutup Pengaturan Akses"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 text-xs flex-1">
              {accessError && (
                <div className="px-4 py-2.5 bg-red-50 border border-red-200 text-red-700 rounded-lg font-medium">
                  {accessError}
                </div>
              )}
              {accessSuccess && (
                <div className="px-4 py-2.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg font-medium flex items-center gap-2">
                  <Check className="w-4 h-4 shrink-0" />
                  <span>{accessSuccess}</span>
                </div>
              )}

              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-600">
                Akun <strong>Super Admin</strong> selalu memiliki akses penuh. Akun Admin &amp; User
                lainnya tidak memiliki akses Accounting kecuali diaktifkan di bawah ini.
              </div>

              {nonSuperUsers.length === 0 ? (
                <div className="p-8 text-center text-slate-500 border border-dashed border-slate-200 rounded-lg">
                  Belum ada akun Admin atau User lain yang terdaftar di Manajemen User.
                </div>
              ) : (
                <div className="border border-slate-200 rounded-lg overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 font-semibold">
                      <tr>
                        <th className="px-4 py-3">User &amp; Role</th>
                        <th className="px-3 py-3 text-center">Dashboard Accounting (Read)</th>
                        <th className="px-3 py-3 text-center">Accounting Read</th>
                        <th className="px-3 py-3 text-center">Create</th>
                        <th className="px-3 py-3 text-center">Update</th>
                        <th className="px-3 py-3 text-center">Delete</th>
                        <th className="px-4 py-3 text-right">Preset Cepat</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {nonSuperUsers.map((u) => {
                        const draft = accessDrafts[u.id] || {
                          userId: u.id,
                          dashboardPembukuanRead: false,
                          pembukuan: { ...NO_CRUD },
                        };
                        return (
                          <tr key={u.id} className="hover:bg-slate-50/80">
                            <td className="px-4 py-3 whitespace-nowrap">
                              <div className="font-semibold text-slate-900">{u.name}</div>
                              <div className="font-mono text-[11px] text-slate-500">
                                {u.username} · {u.role === 'admin' ? 'Admin' : 'User'}
                                {!u.active ? ' · Nonaktif' : ''}
                              </div>
                            </td>
                            <td className="px-3 py-3 text-center">
                              <input
                                type="checkbox"
                                aria-label={`Dashboard Accounting ${u.name}`}
                                checked={draft.dashboardPembukuanRead}
                                onChange={(e) => updateDraftDashboard(u.id, e.target.checked)}
                                className="w-4 h-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600 cursor-pointer"
                              />
                            </td>
                            <td className="px-3 py-3 text-center">
                              <input
                                type="checkbox"
                                aria-label={`Accounting Read ${u.name}`}
                                checked={draft.pembukuan.read}
                                onChange={() => updateDraftPembukuan(u.id, 'read')}
                                className="w-4 h-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600 cursor-pointer"
                              />
                            </td>
                            <td className="px-3 py-3 text-center">
                              <input
                                type="checkbox"
                                aria-label={`Accounting Create ${u.name}`}
                                checked={draft.pembukuan.create}
                                onChange={() => updateDraftPembukuan(u.id, 'create')}
                                className="w-4 h-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600 cursor-pointer"
                              />
                            </td>
                            <td className="px-3 py-3 text-center">
                              <input
                                type="checkbox"
                                aria-label={`Accounting Update ${u.name}`}
                                checked={draft.pembukuan.update}
                                onChange={() => updateDraftPembukuan(u.id, 'update')}
                                className="w-4 h-4 rounded border-slate-300 text-amber-600 focus:ring-amber-600 cursor-pointer"
                              />
                            </td>
                            <td className="px-3 py-3 text-center">
                              <input
                                type="checkbox"
                                aria-label={`Accounting Delete ${u.name}`}
                                checked={draft.pembukuan.delete}
                                onChange={() => updateDraftPembukuan(u.id, 'delete')}
                                className="w-4 h-4 rounded border-slate-300 text-rose-600 focus:ring-rose-600 cursor-pointer"
                              />
                            </td>
                            <td className="px-4 py-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => applyUserAccessPreset(u.id, 'full')}
                                  className="px-2 py-1 rounded border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold cursor-pointer"
                                >
                                  Penuh
                                </button>
                                <button
                                  type="button"
                                  onClick={() => applyUserAccessPreset(u.id, 'read')}
                                  className="px-2 py-1 rounded border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-800 font-semibold cursor-pointer"
                                >
                                  Lihat Saja
                                </button>
                                <button
                                  type="button"
                                  onClick={() => applyUserAccessPreset(u.id, 'none')}
                                  className="px-2 py-1 rounded border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 font-semibold cursor-pointer"
                                >
                                  Tutup
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-end gap-3 bg-white">
              <button
                type="button"
                onClick={() => setAccessModalOpen(false)}
                className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={savingAccess}
                onClick={handleSaveAccessSettings}
                className="px-5 py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {savingAccess ? 'Menyimpan...' : 'Simpan Pengaturan Akses'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
