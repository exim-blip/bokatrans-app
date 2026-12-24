// ===========================================================================
// DASHBOARD ACCOUNTING — ringkasan visual dari modul Accounting (14 sheet)
// Sumber data: AccountingConfig (COA, jurnal, kas & bank, master, pajak) +
// invoice operasional. Tidak lagi memakai data accounting legacy.
// ===========================================================================
import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  BookOpen,
  Building2,
  Check,
  ChevronRight,
  CircleDollarSign,
  Coins,
  Factory,
  FileText,
  Layers,
  Percent,
  Receipt,
  Scale,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  TrendingUp,
  UserCog,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type {
  AccountingConfig,
  CrudPermission,
  InvoiceRecord,
  ModulePermission,
  Shipment,
  UserAccount,
} from '../types.ts';
import { ACCOUNTING_SHEET_DEFS, COA_TYPE_LABEL, round2 } from '../utils/accounting.ts';
import { buildAccountingDashboard, type PeriodYear } from '../utils/accountingDashboard.ts';
import { INDONESIAN_MONTHS, formatCurrency, formatDateId } from '../utils/formatters.ts';
import { FULL_CRUD, NO_CRUD, getModuleCrud } from '../utils/permissions.ts';

interface AccountingDashboardViewProps {
  config: AccountingConfig;
  shipments: Shipment[];
  invoices: InvoiceRecord[];
  currentUser: UserAccount;
  users: UserAccount[];
  authToken: string;
  canOpenAccounting: boolean;
  onNavigate: (page: ModulePermission) => void;
  onUsersUpdated: (users: UserAccount[]) => void;
}

interface UserAccessDraft {
  userId: string;
  dashboardPembukuanRead: boolean;
  pembukuan: CrudPermission;
}

type Tone = 'emerald' | 'rose' | 'indigo' | 'teal' | 'amber' | 'sky' | 'violet';

const TONE: Record<Tone, { card: string; icon: string; value: string; accent: string }> = {
  emerald: {
    card: 'from-emerald-500/10 via-white to-white border-emerald-200/80 border-t-emerald-500',
    icon: 'bg-emerald-100 text-emerald-700',
    value: 'text-emerald-950',
    accent: 'text-emerald-700',
  },
  rose: {
    card: 'from-rose-500/10 via-white to-white border-rose-200/80 border-t-rose-500',
    icon: 'bg-rose-100 text-rose-700',
    value: 'text-rose-950',
    accent: 'text-rose-700',
  },
  indigo: {
    card: 'from-indigo-500/10 via-white to-white border-indigo-200/80 border-t-indigo-500',
    icon: 'bg-indigo-100 text-indigo-700',
    value: 'text-indigo-950',
    accent: 'text-indigo-700',
  },
  teal: {
    card: 'from-teal-500/10 via-white to-white border-teal-200/80 border-t-teal-500',
    icon: 'bg-teal-100 text-teal-700',
    value: 'text-teal-950',
    accent: 'text-teal-700',
  },
  amber: {
    card: 'from-amber-500/10 via-white to-white border-amber-200/80 border-t-amber-500',
    icon: 'bg-amber-100 text-amber-700',
    value: 'text-amber-950',
    accent: 'text-amber-700',
  },
  sky: {
    card: 'from-sky-500/10 via-white to-white border-sky-200/80 border-t-sky-500',
    icon: 'bg-sky-100 text-sky-700',
    value: 'text-sky-950',
    accent: 'text-sky-700',
  },
  violet: {
    card: 'from-violet-500/10 via-white to-white border-violet-200/80 border-t-violet-500',
    icon: 'bg-violet-100 text-violet-700',
    value: 'text-violet-950',
    accent: 'text-violet-700',
  },
};

function StatCard({
  label,
  value,
  caption,
  captionValue,
  icon,
  tone,
  valueClassName,
}: {
  label: string;
  value: string;
  caption: string;
  captionValue?: string;
  icon: React.ReactNode;
  tone: Tone;
  valueClassName?: string;
}) {
  const s = TONE[tone];
  return (
    <div
      className={`bg-gradient-to-br ${s.card} border border-t-4 rounded-xl p-5 shadow-sm flex flex-col justify-between`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-600">{label}</span>
        <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${s.icon}`}>
          {icon}
        </div>
      </div>
      <div className="mt-4">
        <div
          className={`font-mono text-2xl xl:text-[26px] font-bold tracking-tight tabular-nums ${
            valueClassName || s.value
          }`}
        >
          {value}
        </div>
        <div className="mt-2 pt-2.5 border-t border-slate-100 text-[11px] text-slate-500 flex items-center justify-between gap-2">
          <span>{caption}</span>
          {captionValue ? (
            <span className={`font-mono font-semibold tabular-nums ${s.accent}`}>{captionValue}</span>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function SectionCard({
  title,
  subtitle,
  icon,
  action,
  children,
}: {
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
      <header className="px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-3 bg-gradient-to-r from-slate-50 to-white">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
            {icon}
          </div>
          <div>
            <h2 className="font-display text-sm font-bold text-slate-900">{title}</h2>
            <p className="text-[11px] text-slate-500">{subtitle}</p>
          </div>
        </div>
        {action}
      </header>
      <div className="p-5">{children}</div>
    </section>
  );
}

function EmptyRow({ text }: { text: string }) {
  return (
    <div className="py-8 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-lg">
      {text}
    </div>
  );
}

function formatSigned(value: number): string {
  const formatted = formatCurrency(Math.abs(value), 'IDR');
  if (value < 0) return `(${formatted})`;
  return formatted;
}

export const AccountingDashboardView: React.FC<AccountingDashboardViewProps> = ({
  config,
  shipments,
  invoices,
  currentUser,
  users,
  authToken,
  canOpenAccounting,
  onNavigate,
  onUsersUpdated,
}) => {
  const isSuperAdmin = currentUser.role === 'super_admin';

  // ---------------------------------------------------------------------
  // Filter periode (tahun / bulan) berbasis tanggal jurnal
  // ---------------------------------------------------------------------
  const availableYears = useMemo(() => {
    const yrs = new Set<number>([new Date().getFullYear()]);
    for (const j of config.journals) {
      const y = Number((j.tanggal || '').slice(0, 4));
      if (!Number.isNaN(y) && y > 2000) yrs.add(y);
    }
    for (const inv of invoices) {
      const y = Number((inv.tanggalInvoice || '').slice(0, 4));
      if (!Number.isNaN(y) && y > 2000) yrs.add(y);
    }
    return Array.from(yrs).sort((a, b) => b - a);
  }, [config.journals, invoices]);

  const [selectedYear, setSelectedYear] = useState<PeriodYear>(availableYears[0] || new Date().getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<string>('ALL');

  const data = useMemo(
    () => buildAccountingDashboard(config, invoices, shipments, selectedYear, selectedMonth),
    [config, invoices, shipments, selectedYear, selectedMonth]
  );

  const { labaRugi, neraca, counts } = data;
  const labaBersih = round2(labaRugi.labaSetelahPajak);
  const marginPct =
    labaRugi.totalPendapatan + labaRugi.totalPendapatanLain > 0
      ? Math.round(
          (labaBersih / (labaRugi.totalPendapatan + labaRugi.totalPendapatanLain)) * 100
        )
      : 0;
  const totalBebanOperasional = round2(labaRugi.totalHpp + labaRugi.totalBiaya + labaRugi.totalBiayaLain);
  const totalPendapatanSemua = round2(labaRugi.totalPendapatan + labaRugi.totalPendapatanLain);
  // Neraca bisa berselisih hanya karena saldo awal COA tidak balance; sisanya
  // berarti ada jurnal yang tidak seimbang.
  const saldoAwalTidakSeimbang = useMemo(() => {
    const debit = config.coa
      .filter((a) => a.saldoNormal === 'DEBIT')
      .reduce((s, a) => s + (Number(a.saldoAwal) || 0), 0);
    const kredit = config.coa
      .filter((a) => a.saldoNormal === 'KREDIT')
      .reduce((s, a) => s + (Number(a.saldoAwal) || 0), 0);
    return round2(debit - kredit);
  }, [config.coa]);
  const neracaSeimbang = Math.abs(neraca.selisih) < 0.5;
  const selisihDariSaldoAwal =
    !neracaSeimbang && Math.abs(neraca.selisih - saldoAwalTidakSeimbang) < 0.5;

  const periodLabel =
    selectedYear === 'ALL'
      ? 'Semua Periode'
      : selectedMonth === 'ALL'
        ? `Tahun ${selectedYear}`
        : `${selectedMonth} ${selectedYear}`;

  const maxMonthly = useMemo(
    () => Math.max(...data.monthly.map((m) => Math.max(m.pendapatan, m.beban)), 1),
    [data.monthly]
  );

  const accountingSheets = useMemo(
    () => ACCOUNTING_SHEET_DEFS.filter((s) => getModuleCrud(currentUser, s.key).read),
    [currentUser]
  );

  const hasSheet = (key: ModulePermission) => accountingSheets.some((s) => s.key === key);

  const sheetTitle = (key: ModulePermission) =>
    ACCOUNTING_SHEET_DEFS.find((s) => s.key === key)?.title ?? '';

  const sheetAction = (key: ModulePermission) =>
    hasSheet(key) ? (
      <button
        type="button"
        onClick={() => onNavigate(key)}
        className="text-[11px] font-semibold text-indigo-700 hover:text-indigo-900 inline-flex items-center gap-1 cursor-pointer"
      >
        <span>{sheetTitle(key)}</span>
        <ChevronRight className="w-3 h-3" />
      </button>
    ) : undefined;

  // ---------------------------------------------------------------------
  // Pengaturan akses user (khusus Super Admin)
  // ---------------------------------------------------------------------
  const [accessModalOpen, setAccessModalOpen] = useState(false);
  const [accessDrafts, setAccessDrafts] = useState<Record<string, UserAccessDraft>>({});
  const [savingAccess, setSavingAccess] = useState(false);
  const [accessError, setAccessError] = useState('');
  const [accessSuccess, setAccessSuccess] = useState('');

  const nonSuperUsers = useMemo(() => users.filter((u) => u.role !== 'super_admin'), [users]);

  const authorizedUserCount = useMemo(
    () =>
      nonSuperUsers.filter(
        (u) => getModuleCrud(u, 'dashboard_pembukuan').read || getModuleCrud(u, 'pembukuan').read
      ).length,
    [nonSuperUsers]
  );

  function openAccessModal() {
    const nextDrafts: Record<string, UserAccessDraft> = {};
    for (const u of nonSuperUsers) {
      nextDrafts[u.id] = {
        userId: u.id,
        dashboardPembukuanRead: getModuleCrud(u, 'dashboard_pembukuan').read,
        pembukuan: { ...getModuleCrud(u, 'pembukuan') },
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
      return { ...prev, [userId]: { ...cur, dashboardPembukuanRead: checked } };
    });
  }

  function updateDraftPembukuan(userId: string, action: keyof CrudPermission) {
    setAccessDrafts((prev) => {
      const cur = prev[userId];
      if (!cur) return prev;
      let nextPem: CrudPermission = { ...cur.pembukuan, [action]: !cur.pembukuan[action] };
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
          [userId]: { userId, dashboardPembukuanRead: false, pembukuan: { ...NO_CRUD } },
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
        [userId]: { userId, dashboardPembukuanRead: true, pembukuan: { ...FULL_CRUD } },
      };
    });
  }

  async function handleSaveAccessSettings() {
    setSavingAccess(true);
    setAccessError('');
    setAccessSuccess('');
    try {
      const res = await fetch('/api/accounting/access', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ updates: Object.values(accessDrafts) }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setAccessError(payload.error || 'Gagal menyimpan pengaturan akses accounting.');
        return;
      }
      onUsersUpdated(payload.users || []);
      setAccessSuccess('Pengaturan akses user untuk Dashboard & Modul Accounting berhasil disimpan.');
      setTimeout(() => setAccessModalOpen(false), 650);
    } catch {
      setAccessError('Gagal terhubung ke server.');
    } finally {
      setSavingAccess(false);
    }
  }

  return (
    <div className="space-y-7">
      {/* ---------------------------------------------------------------- */}
      {/* Header band                                                       */}
      {/* ---------------------------------------------------------------- */}
      <div className="relative isolate overflow-hidden bg-gradient-to-br from-indigo-950 via-violet-900 to-emerald-900 text-white rounded-2xl p-6 lg:p-7 border border-indigo-900/70 shadow-lg flex flex-col xl:flex-row xl:items-center justify-between gap-5">
        <div aria-hidden="true" className="absolute -right-16 -top-24 h-72 w-72 rounded-full bg-violet-400/20 blur-3xl" />
        <div aria-hidden="true" className="absolute right-1/3 -bottom-28 h-56 w-56 rounded-full bg-emerald-400/15 blur-3xl" />
        <div className="relative z-10 space-y-1.5">
          <div className="text-xs font-semibold uppercase tracking-[0.16em] text-violet-200/80 inline-flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5" />
            Ringkasan Modul Accounting — Laba Rugi, Neraca, Kas &amp; Bank, Piutang/Hutang
          </div>
          <h1 className="font-display text-2xl lg:text-3xl font-bold tracking-tight text-white">
            Dashboard Accounting
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-[11px] pt-1.5">
            <span className="rounded-full border border-white/10 bg-white/10 px-2.5 py-1 text-slate-100">
              Periode {periodLabel}
            </span>
            <span className="rounded-full border border-violet-300/20 bg-violet-400/10 px-2.5 py-1 font-mono text-violet-100">
              {data.periodJournals.length} Jurnal
            </span>
            <span className="rounded-full border border-emerald-300/20 bg-emerald-400/10 px-2.5 py-1 font-mono text-emerald-100">
              Kas &amp; Bank {formatCurrency(data.totalKasBank, 'IDR')}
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
            className="bg-slate-900/70 border border-white/15 rounded-lg px-3.5 py-2.5 text-xs font-medium text-slate-100 focus:outline-none focus:ring-2 focus:ring-violet-400 cursor-pointer"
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
            onChange={(e) => setSelectedYear(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))}
            className="bg-slate-900/70 border border-white/15 rounded-lg px-3.5 py-2.5 text-xs font-semibold text-white focus:outline-none focus:ring-2 focus:ring-violet-400 cursor-pointer"
          >
            {availableYears.map((y) => (
              <option key={y} value={y}>
                Tahun {y}
              </option>
            ))}
            <option value="ALL">Semua Tahun</option>
          </select>

          {canOpenAccounting && (
            <button
              type="button"
              onClick={() => onNavigate('acc_coa')}
              className="bg-violet-600 hover:bg-violet-500 text-white px-4 py-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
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

      {/* ---------------------------------------------------------------- */}
      {/* KPI utama                                                         */}
      {/* ---------------------------------------------------------------- */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Total Pendapatan"
          value={formatCurrency(totalPendapatanSemua, 'IDR')}
          caption="Pendapatan jasa"
          captionValue={formatCurrency(labaRugi.totalPendapatan, 'IDR')}
          icon={<TrendingUp className="w-4 h-4" />}
          tone="emerald"
        />
        <StatCard
          label="Total Beban"
          value={formatCurrency(totalBebanOperasional, 'IDR')}
          caption="HPP + Biaya"
          captionValue={formatCurrency(round2(labaRugi.totalHpp + labaRugi.totalBiaya), 'IDR')}
          icon={<TrendingDown className="w-4 h-4" />}
          tone="rose"
        />
        <StatCard
          label="Laba Bersih Setelah Pajak"
          value={formatSigned(labaBersih)}
          caption="Margin bersih"
          captionValue={`${marginPct}%`}
          icon={<Scale className="w-4 h-4" />}
          tone="indigo"
          valueClassName={labaBersih >= 0 ? 'text-emerald-700' : 'text-rose-700'}
        />
        <StatCard
          label="Saldo Kas & Bank"
          value={formatCurrency(data.totalKasBank, 'IDR')}
          caption={`Kas ${formatCurrency(data.totalKas, 'IDR')}`}
          captionValue={`Bank ${formatCurrency(data.totalBank, 'IDR')}`}
          icon={<Wallet className="w-4 h-4" />}
          tone="teal"
        />
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Piutang Usaha"
          value={formatCurrency(data.piutang, 'IDR')}
          caption={`${data.sales.unpaidCount} invoice belum lunas`}
          captionValue={formatCurrency(data.sales.unpaidIdr, 'IDR')}
          icon={<ArrowDownLeft className="w-4 h-4" />}
          tone="sky"
        />
        <StatCard
          label="Hutang Usaha"
          value={formatCurrency(data.hutang, 'IDR')}
          caption={`${data.purchase.unpaidCount} invoice belum lunas`}
          captionValue={formatCurrency(data.purchase.unpaidIdr, 'IDR')}
          icon={<ArrowUpRight className="w-4 h-4" />}
          tone="amber"
        />
        <StatCard
          label="Laba Kotor"
          value={formatCurrency(labaRugi.labaKotor, 'IDR')}
          caption="Setelah HPP"
          captionValue={formatCurrency(labaRugi.totalHpp, 'IDR')}
          icon={<Coins className="w-4 h-4" />}
          tone="emerald"
        />
        <StatCard
          label="Laba Operasional"
          value={formatCurrency(labaRugi.labaOperasional, 'IDR')}
          caption="Estimasi PPh"
          captionValue={formatCurrency(labaRugi.estimasiPph, 'IDR')}
          icon={<CircleDollarSign className="w-4 h-4" />}
          tone="violet"
        />
      </section>

      {/* ---------------------------------------------------------------- */}
      {/* Laba Rugi + Neraca                                                */}
      {/* ---------------------------------------------------------------- */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <SectionCard
          title="Laporan Laba Rugi (Komersial)"
          subtitle={`Akumulasi periode ${periodLabel}`}
          icon={<TrendingUp className="w-4 h-4" />}
          action={sheetAction('acc_laba_rugi')}
        >
          <div className="space-y-2.5 text-xs">
            {[
              { label: 'Pendapatan', value: labaRugi.totalPendapatan, strong: false },
              { label: 'Harga Pokok Penjualan (HPP)', value: labaRugi.totalHpp, strong: false },
              { label: 'Laba Kotor', value: labaRugi.labaKotor, strong: true },
              { label: 'Biaya Operasional', value: labaRugi.totalBiaya, strong: false },
              { label: 'Laba Operasional', value: labaRugi.labaOperasional, strong: true },
              { label: 'Pendapatan Lain-lain', value: labaRugi.totalPendapatanLain, strong: false },
              { label: 'Biaya Lain-lain', value: labaRugi.totalBiayaLain, strong: false },
              { label: 'Laba Sebelum Pajak', value: labaRugi.labaSebelumPajak, strong: true },
              { label: 'Estimasi PPh', value: -labaRugi.estimasiPph, strong: false },
            ].map((row) => (
              <div
                key={row.label}
                className={`flex items-center justify-between gap-3 rounded-lg px-3 py-2 ${
                  row.strong
                    ? 'bg-gradient-to-r from-indigo-50 to-white border border-indigo-100 font-semibold text-slate-900'
                    : 'text-slate-600'
                }`}
              >
                <span>{row.label}</span>
                <span
                  className={`font-mono tabular-nums ${
                    row.value < 0 ? 'text-rose-600' : row.strong ? 'text-indigo-800' : 'text-slate-800'
                  }`}
                >
                  {formatSigned(row.value)}
                </span>
              </div>
            ))}
            <div className="flex items-center justify-between gap-3 rounded-xl px-4 py-3 bg-gradient-to-r from-emerald-600 to-teal-600 text-white font-bold">
              <span className="text-xs">Laba Bersih Setelah Pajak</span>
              <span className="font-mono tabular-nums text-sm">
                {formatCurrency(labaBersih, 'IDR')}
              </span>
            </div>
          </div>
        </SectionCard>

        <SectionCard
          title="Posisi Neraca"
          subtitle={`Aset, kewajiban & ekuitas per ${periodLabel}`}
          icon={<Scale className="w-4 h-4" />}
          action={sheetAction('acc_neraca')}
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl border border-sky-200 bg-gradient-to-br from-sky-50 to-white p-4">
              <div className="text-[11px] font-semibold text-sky-700 uppercase tracking-wide">Total Aset</div>
              <div className="mt-2 font-mono text-lg font-bold text-sky-950 tabular-nums">
                {formatCurrency(neraca.totalAset, 'IDR')}
              </div>
              <div className="mt-2 pt-2 border-t border-sky-100 text-[10px] text-slate-500 space-y-0.5">
                <div className="flex justify-between gap-2">
                  <span>Aset lancar</span>
                  <span className="font-mono tabular-nums">{formatCurrency(neraca.asetLancar.total, 'IDR')}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span>Aset tetap</span>
                  <span className="font-mono tabular-nums">{formatCurrency(neraca.asetTetap.total, 'IDR')}</span>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-amber-200 bg-gradient-to-br from-amber-50 to-white p-4">
              <div className="text-[11px] font-semibold text-amber-700 uppercase tracking-wide">Kewajiban</div>
              <div className="mt-2 font-mono text-lg font-bold text-amber-950 tabular-nums">
                {formatCurrency(neraca.totalKewajiban, 'IDR')}
              </div>
              <div className="mt-2 pt-2 border-t border-amber-100 text-[10px] text-slate-500 flex justify-between gap-2">
                <span>Jumlah akun</span>
                <span className="font-mono tabular-nums">{neraca.kewajiban.lines.length}</span>
              </div>
            </div>

            <div className="rounded-xl border border-violet-200 bg-gradient-to-br from-violet-50 to-white p-4">
              <div className="text-[11px] font-semibold text-violet-700 uppercase tracking-wide">Ekuitas</div>
              <div className="mt-2 font-mono text-lg font-bold text-violet-950 tabular-nums">
                {formatCurrency(neraca.totalEkuitas, 'IDR')}
              </div>
              <div className="mt-2 pt-2 border-t border-violet-100 text-[10px] text-slate-500 flex justify-between gap-2">
                <span>Laba berjalan</span>
                <span className="font-mono tabular-nums">{formatCurrency(neraca.labaBerjalan, 'IDR')}</span>
              </div>
            </div>
          </div>

          <div className="mt-4 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-3 rounded-lg px-3 py-2 bg-slate-50 border border-slate-100">
              <span className="text-slate-600">Total Kewajiban + Ekuitas</span>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {formatCurrency(neraca.totalKewajibanEkuitas, 'IDR')}
              </span>
            </div>
            <div
              className={`flex items-center justify-between gap-3 rounded-lg px-3 py-2 border ${
                neracaSeimbang
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : selisihDariSaldoAwal
                    ? 'bg-amber-50 border-amber-200 text-amber-800'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              <span className="font-semibold inline-flex items-center gap-1.5">
                {neracaSeimbang ? (
                  <>
                    <Check className="w-3.5 h-3.5" /> Neraca seimbang
                  </>
                ) : selisihDariSaldoAwal ? (
                  'Selisih dari saldo awal COA'
                ) : (
                  'Selisih neraca'
                )}
              </span>
              <span className="font-mono font-semibold tabular-nums">
                {formatCurrency(neraca.selisih, 'IDR')}
              </span>
            </div>
          </div>
        </SectionCard>
      </div>

      {/* ---------------------------------------------------------------- */}
      {/* Kas & Bank + Grafik bulanan                                       */}
      {/* ---------------------------------------------------------------- */}
      <div className="grid grid-cols-1 xl:grid-cols-5 gap-5">
        <div className="xl:col-span-2">
          <SectionCard
            title="Posisi Kas & Bank per Akun COA"
            subtitle="Saldo berjalan seluruh jurnal (all-time)"
            icon={<Banknote className="w-4 h-4" />}
            action={sheetAction('acc_kas_bank')}
          >
            <div className="grid grid-cols-2 gap-3 mb-4">
              <div className="rounded-xl border border-emerald-200 bg-gradient-to-br from-emerald-50 to-white p-3.5">
                <div className="text-[11px] font-semibold text-emerald-700">Kas</div>
                <div className="mt-1.5 font-mono text-base font-bold text-emerald-950 tabular-nums">
                  {formatCurrency(data.totalKas, 'IDR')}
                </div>
              </div>
              <div className="rounded-xl border border-sky-200 bg-gradient-to-br from-sky-50 to-white p-3.5">
                <div className="text-[11px] font-semibold text-sky-700">Bank</div>
                <div className="mt-1.5 font-mono text-base font-bold text-sky-950 tabular-nums">
                  {formatCurrency(data.totalBank, 'IDR')}
                </div>
              </div>
            </div>

            {data.kasBank.length === 0 ? (
              <EmptyRow text="Belum ada akun kas & bank aktif pada Master COA." />
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
                {data.kasBank.map((row) => (
                  <div key={row.kode} className="flex items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-slate-50">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 truncate">{row.nama}</div>
                      <div className="font-mono text-[10px] text-slate-500">
                        {row.kode} · {row.jenis}
                      </div>
                    </div>
                    <span
                      className={`font-mono text-xs font-bold tabular-nums shrink-0 ${
                        row.saldo < 0 ? 'text-rose-600' : 'text-slate-900'
                      }`}
                    >
                      {formatCurrency(row.saldo, 'IDR')}
                    </span>
                  </div>
                ))}
                <div className="flex items-center justify-between gap-3 px-3.5 py-3 bg-slate-900 text-white">
                  <span className="text-xs font-semibold">Total Kas &amp; Bank</span>
                  <span className="font-mono text-xs font-bold tabular-nums">
                    {formatCurrency(data.totalKasBank, 'IDR')}
                  </span>
                </div>
              </div>
            )}
          </SectionCard>
        </div>

        <div className="xl:col-span-3">
          <SectionCard
            title="Grafik Pendapatan & Beban Bulanan"
            subtitle={selectedYear === 'ALL' ? 'Seluruh periode' : `Tahun ${selectedYear}`}
            icon={<Layers className="w-4 h-4" />}
          >
            <div className="flex items-center gap-4 mb-4 text-[11px] text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm bg-gradient-to-b from-emerald-400 to-emerald-600" />
                Pendapatan
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm bg-gradient-to-b from-rose-400 to-rose-600" />
                Beban
              </span>
              <span className="ml-auto font-mono text-slate-500">
                Skala maks {formatCurrency(maxMonthly, 'IDR')}
              </span>
            </div>

            <div className="flex items-end justify-between gap-2 h-56 px-1">
              {data.monthly.map((m) => {
                const hPend = Math.round((m.pendapatan / maxMonthly) * 100);
                const hBeban = Math.round((m.beban / maxMonthly) * 100);
                return (
                  <div key={m.month} className="flex-1 flex flex-col items-center gap-1.5 group">
                    <div className="w-full flex items-end justify-center gap-[3px] h-44">
                      <div
                        title={`Pendapatan ${m.month}: ${formatCurrency(m.pendapatan, 'IDR')}`}
                        style={{ height: `${Math.max(hPend, m.pendapatan > 0 ? 3 : 0)}%` }}
                        className="w-1/2 max-w-[14px] rounded-t bg-gradient-to-b from-emerald-400 to-emerald-600 transition-all group-hover:from-emerald-300"
                      />
                      <div
                        title={`Beban ${m.month}: ${formatCurrency(m.beban, 'IDR')}`}
                        style={{ height: `${Math.max(hBeban, m.beban > 0 ? 3 : 0)}%` }}
                        className="w-1/2 max-w-[14px] rounded-t bg-gradient-to-b from-rose-400 to-rose-600 transition-all group-hover:from-rose-300"
                      />
                    </div>
                    <span className="text-[10px] font-medium text-slate-500 group-hover:text-slate-900">
                      {m.month.slice(0, 3)}
                    </span>
                    <span
                      className={`text-[9px] font-mono tabular-nums ${
                        m.laba >= 0 ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {m.count > 0 ? formatCurrency(m.laba, 'IDR').replace('Rp', '').trim() : '-'}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="rounded-lg border border-emerald-100 bg-emerald-50/60 px-3 py-2.5">
                <div className="text-[10px] font-semibold text-emerald-700 uppercase">Pendapatan Setahun</div>
                <div className="font-mono font-bold text-emerald-950 tabular-nums mt-1">
                  {formatCurrency(
                    round2(data.monthly.reduce((s, m) => s + m.pendapatan, 0)),
                    'IDR'
                  )}
                </div>
              </div>
              <div className="rounded-lg border border-rose-100 bg-rose-50/60 px-3 py-2.5">
                <div className="text-[10px] font-semibold text-rose-700 uppercase">Beban Setahun</div>
                <div className="font-mono font-bold text-rose-950 tabular-nums mt-1">
                  {formatCurrency(round2(data.monthly.reduce((s, m) => s + m.beban, 0)), 'IDR')}
                </div>
              </div>
              <div className="rounded-lg border border-indigo-100 bg-indigo-50/60 px-3 py-2.5">
                <div className="text-[10px] font-semibold text-indigo-700 uppercase">Laba Setahun</div>
                <div className="font-mono font-bold text-indigo-950 tabular-nums mt-1">
                  {formatCurrency(round2(data.monthly.reduce((s, m) => s + m.laba, 0)), 'IDR')}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
                <div className="text-[10px] font-semibold text-slate-600 uppercase">Total Jurnal</div>
                <div className="font-mono font-bold text-slate-900 tabular-nums mt-1">
                  {data.monthly.reduce((s, m) => s + m.count, 0)}
                </div>
              </div>
            </div>
          </SectionCard>
        </div>
      </div>

      {/* ---------------------------------------------------------------- */}
      {/* Profitabilitas per order + Jurnal terbaru                          */}
      {/* ---------------------------------------------------------------- */}
      <div className="grid grid-cols-1 xl:grid-cols-5 gap-5">
        <div className="xl:col-span-3">
          <SectionCard
            title="Profitabilitas per No. Order (Job Costing)"
            subtitle={`Pendapatan vs beban order pada ${periodLabel}`}
            icon={<Receipt className="w-4 h-4" />}
            action={sheetAction('acc_rekap_hpp')}
          >
            {data.orderProfitability.length === 0 ? (
              <EmptyRow text="Belum ada jurnal dengan nomor order pada periode ini." />
            ) : (
              <div className="overflow-x-auto -mx-1">
                <table className="w-full text-xs text-left">
                  <thead className="text-[10px] uppercase tracking-wide text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="px-2 py-2.5">No. Order</th>
                      <th className="px-2 py-2.5">Party / Status</th>
                      <th className="px-2 py-2.5 text-right">Pendapatan</th>
                      <th className="px-2 py-2.5 text-right">Beban</th>
                      <th className="px-2 py-2.5 text-right">Laba</th>
                      <th className="px-2 py-2.5 text-right">Margin</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.orderProfitability.map((row) => {
                      const margin = row.pendapatan > 0 ? Math.round((row.laba / row.pendapatan) * 100) : 0;
                      return (
                        <tr key={row.noOrder} className="hover:bg-slate-50">
                          <td className="px-2 py-2.5 font-mono font-semibold text-slate-900 whitespace-nowrap">
                            {row.noOrder}
                          </td>
                          <td className="px-2 py-2.5">
                            <div className="font-medium text-slate-800 truncate max-w-[190px]">{row.party}</div>
                            <div className="text-[10px] text-slate-500">{row.status}</div>
                          </td>
                          <td className="px-2 py-2.5 text-right font-mono tabular-nums text-emerald-700">
                            {formatCurrency(row.pendapatan, 'IDR')}
                          </td>
                          <td className="px-2 py-2.5 text-right font-mono tabular-nums text-rose-600">
                            {formatCurrency(row.beban, 'IDR')}
                          </td>
                          <td
                            className={`px-2 py-2.5 text-right font-mono font-semibold tabular-nums ${
                              row.laba >= 0 ? 'text-emerald-700' : 'text-rose-700'
                            }`}
                          >
                            {formatCurrency(row.laba, 'IDR')}
                          </td>
                          <td className="px-2 py-2.5 text-right">
                            <span
                              className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${
                                margin >= 0
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-rose-50 text-rose-700 border border-rose-200'
                              }`}
                            >
                              {margin}%
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>
        </div>

        <div className="xl:col-span-2">
          <SectionCard
            title="Jurnal Terbaru"
            subtitle={`${data.recentJournals.length} jurnal terakhir pada periode`}
            icon={<BookOpen className="w-4 h-4" />}
            action={sheetAction('acc_jurnal_umum')}
          >
            {data.recentJournals.length === 0 ? (
              <EmptyRow text="Belum ada jurnal pada periode ini." />
            ) : (
              <ul className="space-y-2.5">
                {data.recentJournals.map((j) => {
                  const total = round2(j.lines.reduce((s, l) => s + (Number(l.debit) || 0), 0));
                  const manual = config.journals.some((mj) => mj.id === j.id);
                  return (
                    <li
                      key={j.id}
                      className="rounded-xl border border-slate-200 bg-gradient-to-r from-slate-50 to-white p-3 hover:border-indigo-200 hover:shadow-sm transition"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-mono text-[11px] font-bold text-slate-900">{j.noBukti}</div>
                          <div className="text-[11px] text-slate-600 truncate">{j.uraian || '-'}</div>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-bold uppercase ${
                            manual
                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                              : 'bg-sky-50 text-sky-700 border border-sky-200'
                          }`}
                        >
                          {manual ? 'Manual' : 'Otomatis'}
                        </span>
                      </div>
                      <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-[10px] text-slate-500">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="font-medium">{formatDateId(j.tanggal)}</span>
                          {j.noOrder ? <span className="font-mono">· JO {j.noOrder}</span> : null}
                        </span>
                        <span className="font-mono font-semibold text-slate-800 tabular-nums">
                          {formatCurrency(total, 'IDR')}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </SectionCard>
        </div>
      </div>

      {/* ---------------------------------------------------------------- */}
      {/* Statistik modul + komposisi COA + invoice                         */}
      {/* ---------------------------------------------------------------- */}
      <div className="grid grid-cols-1 xl:grid-cols-5 gap-5">
        <div className="xl:col-span-3">
          <SectionCard
            title="Statistik Modul Accounting"
            subtitle="Jumlah data pada setiap komponen modul accounting"
            icon={<Layers className="w-4 h-4" />}
          >
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {[
                {
                  key: 'acc_coa' as ModulePermission,
                  label: 'Master COA',
                  value: counts.coa,
                  icon: <Layers className="w-4 h-4" />,
                  tone: 'indigo' as Tone,
                },
                {
                  key: 'acc_customer' as ModulePermission,
                  label: 'Master Customer',
                  value: counts.customers,
                  icon: <Users className="w-4 h-4" />,
                  tone: 'emerald' as Tone,
                },
                {
                  key: 'acc_vendor' as ModulePermission,
                  label: 'Master Vendor',
                  value: counts.vendors,
                  icon: <Factory className="w-4 h-4" />,
                  tone: 'amber' as Tone,
                },
                {
                  key: 'acc_jurnal_umum' as ModulePermission,
                  label: 'Jurnal Umum',
                  value: counts.journalsTotal,
                  icon: <BookOpen className="w-4 h-4" />,
                  tone: 'violet' as Tone,
                },
                {
                  key: 'acc_kas_bank' as ModulePermission,
                  label: 'Kas & Bank',
                  value: counts.cashBank,
                  icon: <Banknote className="w-4 h-4" />,
                  tone: 'teal' as Tone,
                },
                {
                  key: 'acc_rekap_hpp' as ModulePermission,
                  label: 'Aturan HPP',
                  value: counts.hppRules,
                  icon: <Receipt className="w-4 h-4" />,
                  tone: 'sky' as Tone,
                },
                {
                  key: 'acc_laporan_pajak' as ModulePermission,
                  label: 'Profil Pajak',
                  value: counts.taxProfiles,
                  icon: <Percent className="w-4 h-4" />,
                  tone: 'rose' as Tone,
                },
                {
                  key: 'acc_neraca_lajur' as ModulePermission,
                  label: 'Jurnal Manual',
                  value: counts.journalsManual,
                  icon: <FileText className="w-4 h-4" />,
                  tone: 'indigo' as Tone,
                },
                {
                  key: 'acc_buku_besar' as ModulePermission,
                  label: 'Jurnal Otomatis',
                  value: counts.journalsAuto,
                  icon: <Sparkles className="w-4 h-4" />,
                  tone: 'emerald' as Tone,
                },
              ].map((item) => {
                const s = TONE[item.tone];
                const accessible = accountingSheets.some((sh) => sh.key === item.key);
                return (
                  <button
                    key={item.label}
                    type="button"
                    disabled={!accessible}
                    onClick={() => accessible && onNavigate(item.key)}
                    title={accessible ? `Buka ${sheetTitle(item.key)}` : 'Tidak ada akses ke modul ini'}
                    className={`text-left rounded-xl border border-t-4 p-3.5 bg-gradient-to-br ${s.card} transition ${
                      accessible
                        ? 'cursor-pointer hover:shadow-md hover:-translate-y-0.5'
                        : 'opacity-55 cursor-not-allowed'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-600">{item.label}</span>
                      <span className={`w-7 h-7 rounded-lg flex items-center justify-center ${s.icon}`}>
                        {item.icon}
                      </span>
                    </div>
                    <div className={`mt-2.5 font-mono text-xl font-bold tabular-nums ${s.value}`}>
                      {item.value}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <div className="text-[11px] font-semibold text-slate-700 mb-2.5">
                Komposisi COA berdasarkan tipe akun
              </div>
              <div className="flex flex-wrap gap-2">
                {Object.entries(
                  config.coa.reduce<Record<string, number>>((acc, c) => {
                    acc[c.tipe] = (acc[c.tipe] || 0) + 1;
                    return acc;
                  }, {})
                )
                  .sort((a, b) => b[1] - a[1])
                  .map(([tipe, jumlah]) => (
                    <span
                      key={tipe}
                      className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[10px] font-medium text-slate-700"
                    >
                      {COA_TYPE_LABEL[tipe as keyof typeof COA_TYPE_LABEL] || tipe}
                      <span className="font-mono font-bold text-indigo-700">{jumlah}</span>
                    </span>
                  ))}
                {config.coa.length === 0 && (
                  <span className="text-[11px] text-slate-500">Master COA masih kosong.</span>
                )}
              </div>
            </div>
          </SectionCard>
        </div>

        <div className="xl:col-span-2">
          <SectionCard
            title="Invoice Operasional"
            subtitle="Tagihan penjualan dan pembelian terkait jurnal otomatis"
            icon={<Building2 className="w-4 h-4" />}
          >
            <div className="space-y-3">
              <div className="rounded-xl border border-emerald-200 bg-gradient-to-br from-emerald-50 to-white p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-emerald-700 uppercase tracking-wide">
                    Sales Invoice
                  </span>
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                    {data.sales.count} dokumen
                  </span>
                </div>
                <div className="mt-2 font-mono text-base font-bold text-emerald-950 tabular-nums">
                  {formatCurrency(data.sales.totalIdr, 'IDR')}
                </div>
                <div className="mt-2 pt-2 border-t border-emerald-100 space-y-1 text-[10px] text-slate-600">
                  <div className="flex justify-between gap-2">
                    <span>Belum lunas</span>
                    <span className="font-mono font-semibold tabular-nums">
                      {formatCurrency(data.sales.unpaidIdr, 'IDR')}
                    </span>
                  </div>
                  {data.sales.totalUsd > 0 && (
                    <div className="flex justify-between gap-2">
                      <span>Nilai USD</span>
                      <span className="font-mono font-semibold tabular-nums">
                        {formatCurrency(data.sales.totalUsd, 'USD')}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-amber-200 bg-gradient-to-br from-amber-50 to-white p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-amber-700 uppercase tracking-wide">
                    Purchase Invoice
                  </span>
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                    {data.purchase.count} dokumen
                  </span>
                </div>
                <div className="mt-2 font-mono text-base font-bold text-amber-950 tabular-nums">
                  {formatCurrency(data.purchase.totalIdr, 'IDR')}
                </div>
                <div className="mt-2 pt-2 border-t border-amber-100 space-y-1 text-[10px] text-slate-600">
                  <div className="flex justify-between gap-2">
                    <span>Belum lunas</span>
                    <span className="font-mono font-semibold tabular-nums">
                      {formatCurrency(data.purchase.unpaidIdr, 'IDR')}
                    </span>
                  </div>
                  {data.purchase.totalUsd > 0 && (
                    <div className="flex justify-between gap-2">
                      <span>Nilai USD</span>
                      <span className="font-mono font-semibold tabular-nums">
                        {formatCurrency(data.purchase.totalUsd, 'USD')}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-900 text-white p-4">
                <div className="text-[11px] font-semibold text-slate-300 uppercase tracking-wide">
                  Total Jurnal Terbentuk
                </div>
                <div className="mt-2 font-mono text-base font-bold tabular-nums">
                  {counts.journalsTotal} jurnal
                </div>
                <div className="mt-2 pt-2 border-t border-white/10 text-[10px] text-slate-400 flex items-center justify-between gap-2">
                  <span>Manual {counts.journalsManual}</span>
                  <span>Otomatis {counts.journalsAuto}</span>
                </div>
              </div>
            </div>
          </SectionCard>
        </div>
      </div>

      {/* ---------------------------------------------------------------- */}
      {/* Modal Pengaturan Akses User (Super Admin)                         */}
      {/* ---------------------------------------------------------------- */}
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
