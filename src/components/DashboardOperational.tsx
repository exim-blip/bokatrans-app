import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Box,
  CheckCircle2,
  Clock,
  FileEdit,
  FileSearch,
  FileText,
  PackageCheck,
  Receipt,
  ShieldCheck,
  Ship,
  Truck,
} from 'lucide-react';
import type {
  ActivityLog,
  InvoiceRecord,
  ModulePermission,
  PlanProgressLevel,
  PlanShipment,
  Shipment,
  ShipmentStatus,
} from '../types.ts';
import {
  INDONESIAN_MONTHS,
  computePlanProgress,
  formatCurrency,
  formatDateId,
  getDaysUntilEta,
  getMonthNameFromDate,
} from '../utils/formatters.ts';

interface DashboardOperationalProps {
  shipments: Shipment[];
  planShipments: PlanShipment[];
  invoices: InvoiceRecord[];
  activityLogs: ActivityLog[];
  onNavigate: (page: ModulePermission, filterStatus?: ShipmentStatus) => void;
}

const TRACKING_CATEGORIES: {
  key: ShipmentStatus;
  label: string;
  subtitle: string;
  barColor: string;
  iconBg: string;
  iconText: string;
  accentText: string;
  Icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    key: 'DRAFT',
    label: 'DRAFT',
    subtitle: 'Persiapan dokumen awal',
    barColor: 'bg-slate-500',
    iconBg: 'bg-slate-100',
    iconText: 'text-slate-700',
    accentText: 'text-slate-700',
    Icon: FileEdit,
  },
  {
    key: 'SPJM',
    label: 'SPJM',
    subtitle: 'Jalur Merah · Pemeriksaan fisik',
    barColor: 'bg-rose-600',
    iconBg: 'bg-rose-50',
    iconText: 'text-rose-700',
    accentText: 'text-rose-700',
    Icon: AlertTriangle,
  },
  {
    key: 'SPJK',
    label: 'SPJK',
    subtitle: 'Jalur Kuning · Penelitian dokumen',
    barColor: 'bg-amber-600',
    iconBg: 'bg-amber-50',
    iconText: 'text-amber-700',
    accentText: 'text-amber-700',
    Icon: FileSearch,
  },
  {
    key: 'SPPB',
    label: 'SPPB',
    subtitle: 'Persetujuan pengeluaran barang',
    barColor: 'bg-emerald-600',
    iconBg: 'bg-emerald-50',
    iconText: 'text-emerald-700',
    accentText: 'text-emerald-700',
    Icon: ShieldCheck,
  },
  {
    key: 'DELIVERY',
    label: 'DELIVERY',
    subtitle: 'Pengiriman ke gudang tujuan',
    barColor: 'bg-blue-700',
    iconBg: 'bg-blue-50',
    iconText: 'text-blue-800',
    accentText: 'text-blue-800',
    Icon: Truck,
  },
];

const PLAN_PROGRESS_CATEGORIES: {
  key: PlanProgressLevel;
  label: string;
  subtitle: string;
  barColor: string;
  iconBg: string;
  iconText: string;
  accentText: string;
  Icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    key: 'Rendah',
    label: 'RENDAH',
    subtitle: 'Tahap Document · 0%–25%',
    barColor: 'bg-amber-500',
    iconBg: 'bg-amber-50',
    iconText: 'text-amber-700',
    accentText: 'text-amber-700',
    Icon: FileText,
  },
  {
    key: 'Sedang',
    label: 'SEDANG',
    subtitle: 'Dokumen Pabean · 50%',
    barColor: 'bg-blue-600',
    iconBg: 'bg-blue-50',
    iconText: 'text-blue-700',
    accentText: 'text-blue-700',
    Icon: FileSearch,
  },
  {
    key: 'Tinggi',
    label: 'TINGGI',
    subtitle: 'Proses Req PIB · 75%',
    barColor: 'bg-indigo-600',
    iconBg: 'bg-indigo-50',
    iconText: 'text-indigo-700',
    accentText: 'text-indigo-700',
    Icon: PackageCheck,
  },
  {
    key: 'Selesai',
    label: 'SELESAI',
    subtitle: 'Pengiriman ke Vendor · 100%',
    barColor: 'bg-emerald-600',
    iconBg: 'bg-emerald-50',
    iconText: 'text-emerald-700',
    accentText: 'text-emerald-700',
    Icon: CheckCircle2,
  },
];

const TRACKING_ACCENTS: Record<string, string> = {
  DRAFT: 'border-t-slate-400',
  SPJM: 'border-t-rose-500',
  SPJK: 'border-t-amber-500',
  SPPB: 'border-t-emerald-500',
  DELIVERY: 'border-t-blue-500',
};

const PLAN_PROGRESS_ACCENTS: Record<string, string> = {
  Rendah: 'border-t-amber-500',
  Sedang: 'border-t-blue-500',
  Tinggi: 'border-t-indigo-500',
  Selesai: 'border-t-emerald-500',
};

export const DashboardOperational: React.FC<DashboardOperationalProps> = ({
  shipments,
  planShipments,
  invoices,
  activityLogs,
  onNavigate,
}) => {
  const availableYears = useMemo(() => {
    const years = new Set<number>([new Date().getFullYear()]);
    shipments.forEach((s) => {
      if (s.tahun) years.add(s.tahun);
    });
    return Array.from(years).sort((a, b) => b - a);
  }, [shipments]);

  const [selectedYear, setSelectedYear] = useState<number>(availableYears[0] || 2026);
  const [selectedMonth, setSelectedMonth] = useState<string>('ALL');

  const shipmentsInYear = useMemo(
    () => shipments.filter((s) => s.tahun === selectedYear),
    [shipments, selectedYear]
  );

  const filteredTrackingShipments = useMemo(() => {
    if (selectedMonth === 'ALL') return shipmentsInYear;
    return shipmentsInYear.filter((s) => {
      const m = s.bulan || getMonthNameFromDate(s.eta || s.acceptDocDate || s.createdAt);
      return m === selectedMonth;
    });
  }, [shipmentsInYear, selectedMonth]);

  const trackingCounts = useMemo(() => {
    const counts: Record<string, number> = {
      DRAFT: 0,
      SPJM: 0,
      SPJK: 0,
      SPPB: 0,
      DELIVERY: 0,
    };
    for (const s of filteredTrackingShipments) {
      if (counts[s.status] !== undefined) counts[s.status] += 1;
    }
    return counts;
  }, [filteredTrackingShipments]);

  const totalTrackingActive = Object.values(trackingCounts).reduce((a, b) => a + b, 0);

  // Monthly breakdown for Shipments & Containers (Jan-Dec)
  const monthlyStats = useMemo(() => {
    return INDONESIAN_MONTHS.map((month) => {
      const inMonth = shipmentsInYear.filter((s) => {
        const m = s.bulan || getMonthNameFromDate(s.eta || s.acceptDocDate || s.createdAt);
        return m === month;
      });
      let c20 = 0;
      let c40 = 0;
      let cLcl = 0;
      let totalBoxes = 0;
      for (const s of inMonth) {
        for (const c of s.containers || []) {
          const qty = Number(c.qty) || 1;
          totalBoxes += qty;
          if (c.ukuran === '20ft') c20 += qty;
          else if (c.ukuran === '40ft') c40 += qty;
          else cLcl += qty;
        }
      }
      return {
        month,
        shipmentCount: inMonth.length,
        c20,
        c40,
        cLcl,
        totalBoxes,
      };
    });
  }, [shipmentsInYear]);

  const totalShipmentsYtd = shipmentsInYear.length;
  const activeMonthsCount = monthlyStats.filter((m) => m.shipmentCount > 0).length || 1;
  const avgShipmentsPerMonth = (totalShipmentsYtd / activeMonthsCount).toFixed(1);
  const peakMonthObj = monthlyStats.reduce(
    (best, cur) => (cur.shipmentCount > best.shipmentCount ? cur : best),
    monthlyStats[0]
  );

  const total20ftYtd = monthlyStats.reduce((sum, m) => sum + m.c20, 0);
  const total40ftYtd = monthlyStats.reduce((sum, m) => sum + m.c40, 0);
  const totalLclYtd = monthlyStats.reduce((sum, m) => sum + m.cLcl, 0);
  const totalContainerYtd = monthlyStats.reduce((sum, m) => sum + m.totalBoxes, 0);

  // Bagian Kedua: Status SELESAI & INVOICE
  const selesaiShipments = useMemo(
    () => shipmentsInYear.filter((s) => s.status === 'SELESAI'),
    [shipmentsInYear]
  );
  const invoiceShipments = useMemo(
    () => shipmentsInYear.filter((s) => s.status === 'INVOICE'),
    [shipmentsInYear]
  );
  const unpaidInvoicesTotal = useMemo(
    () =>
      invoices
        .filter((inv) => inv.status !== 'PAID' && inv.currency === 'IDR')
        .reduce((sum, inv) => sum + (Number(inv.grandTotal) || 0), 0),
    [invoices]
  );

  // Bagian Ketiga Kiri: ETA < 4 Hari & Plan Shipment summary
  const urgentEtaShipments = useMemo(() => {
    return shipments
      .filter((s) => {
        const d = getDaysUntilEta(s.eta);
        return d !== null && d < 4 && s.status !== 'SELESAI';
      })
      .sort((a, b) => a.eta.localeCompare(b.eta));
  }, [shipments]);

  const planProgressCounts = useMemo(() => {
    const counts: Record<PlanProgressLevel, number> = {
      Rendah: 0,
      Sedang: 0,
      Tinggi: 0,
      Selesai: 0,
    };
    for (const p of planShipments) {
      const { level } = computePlanProgress(p);
      counts[level] += 1;
    }
    return counts;
  }, [planShipments]);

  const totalPlanShipments = planShipments.length;

  const planPendingCount = useMemo(
    () => totalPlanShipments - planProgressCounts.Selesai,
    [totalPlanShipments, planProgressCounts.Selesai]
  );

  return (
    <div className="space-y-7">
      {/* Executive Corporate Header Band */}
      <div className="relative isolate overflow-hidden bg-gradient-to-br from-blue-950 via-slate-900 to-indigo-950 text-white rounded-2xl p-6 lg:p-7 border border-blue-900/70 shadow-lg shadow-blue-950/10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div aria-hidden="true" className="absolute -right-10 -top-24 h-72 w-72 rounded-full bg-blue-400/15 blur-3xl" />
        <div aria-hidden="true" className="absolute right-1/3 -bottom-28 h-56 w-56 rounded-full bg-indigo-400/15 blur-3xl" />
        <div className="relative z-10 space-y-1.5">
          <div className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-200/80">
            Ringkasan Kinerja &amp; Operasional Kepabeanan
          </div>
          <h1 className="font-display text-2xl lg:text-3xl font-bold tracking-tight text-white">
            Dashboard Operational
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-[11px] pt-1.5">
            <span className="rounded-full border border-white/10 bg-white/10 px-2.5 py-1 text-slate-100">
              Periode {selectedMonth === 'ALL' ? `Tahun ${selectedYear}` : `${selectedMonth} ${selectedYear}`}
            </span>
            <span className="rounded-full border border-blue-300/20 bg-blue-400/10 px-2.5 py-1 font-mono text-blue-100">
              {totalShipmentsYtd} Shipment
            </span>
            <span className="rounded-full border border-indigo-300/20 bg-indigo-400/10 px-2.5 py-1 font-mono text-indigo-100">
              {totalContainerYtd} Container
            </span>
            <span className="rounded-full border border-amber-300/20 bg-amber-400/10 px-2.5 py-1 font-mono text-amber-100">
              {urgentEtaShipments.length} Prioritas ETA &lt; 4 Hari
            </span>
          </div>
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-2.5 shrink-0">
          <select
            aria-label="Filter Bulan"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="bg-slate-800/90 border border-slate-700 rounded-lg px-3.5 py-2.5 text-xs font-medium text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
          >
            <option value="ALL">Semua Bulan ({selectedYear})</option>
            {INDONESIAN_MONTHS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Tahun"
            value={selectedYear}
            onChange={(e) => setSelectedYear(Number(e.target.value))}
            className="bg-blue-700 border border-blue-600 rounded-lg px-3.5 py-2.5 text-xs font-semibold text-white focus:outline-none focus:ring-2 focus:ring-blue-400 cursor-pointer"
          >
            {availableYears.map((y) => (
              <option key={y} value={y}>
                Tahun {y}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* BAGIAN PERTAMA (A): Tracking Shipment — Tampilan Kartu per Kategori */}
      <section className="space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 tracking-tight">
              Tracking Shipment per Kategori
            </h2>
            <p className="text-xs text-slate-500">
              Pipeline proses kepabeanan &amp; pengiriman aktif ({totalTrackingActive} shipment pada periode terpilih)
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('data_shipment')}
            className="text-xs font-semibold text-blue-800 hover:text-blue-950 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <span>Lihat Semua Database Shipment</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {TRACKING_CATEGORIES.map((cat) => {
            const count = trackingCounts[cat.key] || 0;
            const sharePct =
              totalTrackingActive > 0 ? Math.round((count / totalTrackingActive) * 100) : 0;
            const Icon = cat.Icon;

            return (
              <button
                key={cat.key}
                type="button"
                onClick={() => onNavigate('data_shipment', cat.key)}
                className={`group bg-gradient-to-br from-white via-white to-slate-50 border border-slate-200/90 border-t-4 ${TRACKING_ACCENTS[cat.key]} hover:border-slate-300 rounded-xl p-5 text-left shadow-sm transition-all duration-150 hover:-translate-y-0.5 flex flex-col justify-between cursor-pointer`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className={`w-9 h-9 rounded-lg ${cat.iconBg} ${cat.iconText} flex items-center justify-center shrink-0`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <ArrowUpRight className="w-4 h-4 text-slate-300 group-hover:text-slate-700 transition-colors" />
                  </div>

                  <div className="mt-4">
                    <div className={`font-display text-xs font-bold tracking-wider ${cat.accentText}`}>
                      {cat.label}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                      {cat.subtitle}
                    </div>
                  </div>
                </div>

                <div className="mt-5 pt-3 border-t border-slate-100">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className={`font-mono text-3xl font-bold ${cat.accentText} tabular-nums`}>
                      {count}
                    </span>
                    <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                      {sharePct}%
                    </span>
                  </div>
                  <div className="mt-2.5 w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${cat.barColor}`}
                      style={{ width: `${sharePct}%` }}
                    />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* BAGIAN PERTAMA (A2): Progres Plan Shipment — Tampilan Kartu per Tahap Progres */}
      <section className="space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 tracking-tight">
              Progres Plan Shipment
            </h2>
            <p className="text-xs text-slate-500">
              Distribusi kesiapan dokumen pra-shipment ({totalPlanShipments} total plan · {planPendingCount} dalam antrean)
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('plan_shipment')}
            className="text-xs font-semibold text-blue-800 hover:text-blue-950 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <span>Lihat Semua Plan Shipment</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {PLAN_PROGRESS_CATEGORIES.map((cat) => {
            const count = planProgressCounts[cat.key] || 0;
            const sharePct =
              totalPlanShipments > 0 ? Math.round((count / totalPlanShipments) * 100) : 0;
            const Icon = cat.Icon;

            return (
              <button
                key={cat.key}
                type="button"
                onClick={() => onNavigate('plan_shipment')}
                className={`group bg-gradient-to-br from-white via-white to-slate-50 border border-slate-200/90 border-t-4 ${PLAN_PROGRESS_ACCENTS[cat.key]} hover:border-slate-300 rounded-xl p-5 text-left shadow-sm transition-all duration-150 hover:-translate-y-0.5 flex flex-col justify-between cursor-pointer`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className={`w-9 h-9 rounded-lg ${cat.iconBg} ${cat.iconText} flex items-center justify-center shrink-0`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <ArrowUpRight className="w-4 h-4 text-slate-300 group-hover:text-slate-700 transition-colors" />
                  </div>

                  <div className="mt-4">
                    <div className={`font-display text-xs font-bold tracking-wider ${cat.accentText}`}>
                      {cat.label}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                      {cat.subtitle}
                    </div>
                  </div>
                </div>

                <div className="mt-5 pt-3 border-t border-slate-100">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className={`font-mono text-3xl font-bold ${cat.accentText} tabular-nums`}>
                      {count}
                    </span>
                    <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                      {sharePct}%
                    </span>
                  </div>
                  <div className="mt-2.5 w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${cat.barColor}`}
                      style={{ width: `${sharePct}%` }}
                    />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* BAGIAN PERTAMA (B): 1 Baris Horizontal — TOTAL SHIPMENT (Kiri) & TOTAL CONTAINER (Kanan) */}
      <section className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* KIRI: TOTAL SHIPMENT PER BULAN + KPI */}
        <div className="bg-white border border-slate-200/90 rounded-xl overflow-hidden shadow-sm flex flex-col">
          <div className="px-6 py-5 border-b border-blue-100 bg-gradient-to-r from-blue-50/80 via-white to-white">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">
                  Total Shipment Per Bulan ({selectedYear})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Distribusi volume order pengiriman bulanan
                </p>
              </div>
              <div className="w-9 h-9 rounded-lg bg-blue-100 text-blue-800 flex items-center justify-center shrink-0">
                <Ship className="w-4 h-4" />
              </div>
            </div>

            <div className="mt-5 grid grid-cols-3 divide-x divide-blue-100 pt-4 border-t border-blue-100">
              <div className="pr-3">
                <div className="text-[11px] font-medium text-slate-500">Total Shipment YTD</div>
                <div className="font-mono text-2xl font-bold text-blue-950 tabular-nums mt-0.5">
                  {totalShipmentsYtd}
                </div>
              </div>
              <div className="px-4">
                <div className="text-[11px] font-medium text-slate-500">Rata-rata / Bulan</div>
                <div className="font-mono text-2xl font-bold text-blue-950 tabular-nums mt-0.5">
                  {avgShipmentsPerMonth}
                </div>
              </div>
              <div className="pl-4">
                <div className="text-[11px] font-medium text-slate-500">Puncak Volume</div>
                <div className="font-display text-sm font-bold text-blue-800 mt-1.5 truncate">
                  {peakMonthObj.shipmentCount > 0
                    ? `${peakMonthObj.month} (${peakMonthObj.shipmentCount})`
                    : '-'}
                </div>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto flex-1">
            <table className="w-full text-xs text-left">
              <thead className="bg-blue-50/70 border-b border-blue-100 text-slate-600 font-semibold">
                <tr>
                  <th className="px-5 py-2.5">Bulan</th>
                  <th className="px-5 py-2.5 text-right">Total Shipment</th>
                  <th className="px-5 py-2.5 w-44">Proporsi Bulanan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {monthlyStats.map((row) => {
                  const maxVal = Math.max(...monthlyStats.map((m) => m.shipmentCount), 1);
                  const widthPct = Math.round((row.shipmentCount / maxVal) * 100);
                  return (
                    <tr key={row.month} className="hover:bg-blue-50/40 transition-colors">
                      <td className="px-5 py-2 font-medium text-slate-800">{row.month}</td>
                      <td className="px-5 py-2 text-right font-mono font-semibold text-slate-900 tabular-nums">
                        {row.shipmentCount}
                      </td>
                      <td className="px-5 py-2">
                        <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-blue-400 to-blue-700 rounded-full transition-all"
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* KANAN: TOTAL CONTAINER PER BULAN + KPI */}
        <div className="bg-white border border-slate-200/90 rounded-xl overflow-hidden shadow-sm flex flex-col">
          <div className="px-6 py-5 border-b border-indigo-100 bg-gradient-to-r from-indigo-50/80 via-white to-white">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">
                  Total Container Per Bulan ({selectedYear})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Rincian kapasitas kontainer 20ft, 40ft, dan LCL
                </p>
              </div>
              <div className="w-9 h-9 rounded-lg bg-indigo-100 text-indigo-800 flex items-center justify-center shrink-0">
                <Box className="w-4 h-4" />
              </div>
            </div>

            <div className="mt-5 grid grid-cols-4 divide-x divide-indigo-100 pt-4 border-t border-indigo-100">
              <div className="pr-3">
                <div className="text-[11px] font-medium text-slate-500">Total Box</div>
                <div className="font-mono text-2xl font-bold text-indigo-950 tabular-nums mt-0.5">
                  {totalContainerYtd}
                </div>
              </div>
              <div className="px-3">
                <div className="text-[11px] font-medium text-slate-500">20ft</div>
                <div className="font-mono text-2xl font-bold text-slate-800 tabular-nums mt-0.5">
                  {total20ftYtd}
                </div>
              </div>
              <div className="px-3">
                <div className="text-[11px] font-medium text-slate-500">40ft</div>
                <div className="font-mono text-2xl font-bold text-indigo-800 tabular-nums mt-0.5">
                  {total40ftYtd}
                </div>
              </div>
              <div className="pl-3">
                <div className="text-[11px] font-medium text-slate-500">LCL</div>
                <div className="font-mono text-2xl font-bold text-slate-600 tabular-nums mt-0.5">
                  {totalLclYtd}
                </div>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto flex-1">
            <table className="w-full text-xs text-left">
              <thead className="bg-indigo-50/70 border-b border-indigo-100 text-slate-600 font-semibold">
                <tr>
                  <th className="px-5 py-2.5">Bulan</th>
                  <th className="px-4 py-2.5 text-right">20ft</th>
                  <th className="px-4 py-2.5 text-right">40ft</th>
                  <th className="px-4 py-2.5 text-right">LCL</th>
                  <th className="px-5 py-2.5 text-right">Total Container</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {monthlyStats.map((row) => (
                  <tr key={row.month} className="hover:bg-indigo-50/40 transition-colors">
                    <td className="px-5 py-2 font-medium text-slate-800">{row.month}</td>
                    <td className="px-4 py-2 text-right font-mono text-slate-600 tabular-nums">
                      {row.c20}
                    </td>
                    <td className="px-4 py-2 text-right font-mono text-blue-800 font-medium tabular-nums">
                      {row.c40}
                    </td>
                    <td className="px-4 py-2 text-right font-mono text-slate-600 tabular-nums">
                      {row.cLcl}
                    </td>
                    <td className="px-5 py-2 text-right font-mono font-bold text-slate-900 tabular-nums">
                      {row.totalBoxes}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* BAGIAN KEDUA: Kartu Status SELESAI & INVOICE */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-gradient-to-r from-emerald-50 via-white to-teal-50/60 border border-emerald-200/70 border-l-4 border-l-emerald-500 rounded-xl p-6 shadow-sm flex items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="w-4 h-4" />
              <span>Shipment Selesai ({selectedYear})</span>
            </div>
            <div className="font-mono text-4xl font-bold text-slate-900 tabular-nums pt-1">
              {selesaiShipments.length}
            </div>
            <p className="text-xs text-slate-500">
              Total pekerjaan import yang telah tuntas delivery &amp; penyelesaian administrasi
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('data_shipment', 'SELESAI')}
            className="px-4 py-2.5 text-xs font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Lihat Rincian
          </button>
        </div>

        <div className="bg-gradient-to-br from-amber-950 via-slate-900 to-rose-950 text-white border border-amber-900/70 border-l-4 border-l-amber-400 rounded-xl p-6 shadow-md shadow-amber-950/10 flex items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
              <Receipt className="w-4 h-4" />
              <span>Shipment Status Invoice ({selectedYear})</span>
            </div>
            <div className="font-mono text-4xl font-bold text-white tabular-nums pt-1">
              {invoiceShipments.length}
            </div>
            <p className="text-xs text-slate-300">
              Outstanding tagihan belum lunas:{' '}
              <span className="font-mono font-semibold text-amber-300">
                {formatCurrency(unpaidInvoicesTotal, 'IDR')}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('list_invoice')}
            className="px-4 py-2.5 text-xs font-semibold text-slate-900 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Kelola Invoice
          </button>
        </div>
      </section>

      {/* BAGIAN KETIGA: Kiri = Prioritas Operasional & ETA | Kanan = LOG Pengguna */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* KIRI (5 cols): Persiapan Operasional ETA < 4 Hari & Quick Actions */}
        <div className="xl:col-span-5 bg-white border border-slate-200/90 rounded-xl overflow-hidden shadow-sm flex flex-col">
          <div className="px-6 py-4 border-b border-amber-100 bg-gradient-to-r from-amber-50/80 via-white to-white flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Prioritas Operasional &amp; ETA Kapal
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Kedatangan &lt; 4 hari · {planPendingCount} Plan Shipment dalam antrean
              </p>
            </div>
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </div>
          </div>

          <div className="p-6 space-y-5 flex-1">
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate('plan_shipment')}
                className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg border border-slate-200 hover:border-slate-300 hover:bg-slate-50 text-left text-xs font-semibold text-slate-800 transition-colors cursor-pointer"
              >
                <FileText className="w-4 h-4 text-blue-800 shrink-0" />
                <span>Plan Shipment</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('data_shipment')}
                className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg border border-slate-200 hover:border-slate-300 hover:bg-slate-50 text-left text-xs font-semibold text-slate-800 transition-colors cursor-pointer"
              >
                <PackageCheck className="w-4 h-4 text-blue-800 shrink-0" />
                <span>Input Shipment</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('generator_surat_jalan')}
                className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg border border-slate-200 hover:border-slate-300 hover:bg-slate-50 text-left text-xs font-semibold text-slate-800 transition-colors cursor-pointer"
              >
                <Truck className="w-4 h-4 text-blue-800 shrink-0" />
                <span>Buat Surat Jalan</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('generator_invoice')}
                className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg border border-slate-200 hover:border-slate-300 hover:bg-slate-50 text-left text-xs font-semibold text-slate-800 transition-colors cursor-pointer"
              >
                <Receipt className="w-4 h-4 text-blue-800 shrink-0" />
                <span>Buat Invoice Jasa</span>
              </button>
            </div>

            <div className="pt-3 border-t border-slate-100">
              <div className="text-xs font-semibold text-slate-700 mb-3">
                Daftar Kapal ETA &lt; 4 Hari ({urgentEtaShipments.length})
              </div>
              {urgentEtaShipments.length === 0 ? (
                <div className="text-xs text-slate-500 py-5 text-center border border-dashed border-slate-200 rounded-lg">
                  Tidak ada kapal dengan ETA kurang dari 4 hari.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                  {urgentEtaShipments.map((s) => {
                    const days = getDaysUntilEta(s.eta);
                    return (
                      <div
                        key={s.id}
                        className="px-4 py-3 flex items-center justify-between gap-3 text-xs hover:bg-slate-50/70"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">
                            <span className="font-mono text-blue-800">{s.noOrder}</span> · {s.cnee}
                          </div>
                          <div className="text-slate-500 truncate mt-0.5">
                            {s.vessel} · POD {s.pod} · {s.status}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-mono font-bold text-amber-700">
                            {days !== null && days < 0
                              ? `Lewat ${Math.abs(days)}h`
                              : days === 0
                                ? 'Hari Ini'
                                : `H-${days}`}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500">
                            {formatDateId(s.eta)}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* KANAN (7 cols): LOG Pengguna Perubahan Database */}
        <div className="xl:col-span-7 bg-white border border-slate-200/90 rounded-xl overflow-hidden shadow-sm flex flex-col">
          <div className="px-6 py-4 border-b border-blue-100 bg-gradient-to-r from-blue-50/80 via-white to-white flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Log Aktivitas Pengguna Database
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Audit trail perubahan data lengkap dengan tanggal, waktu, pengguna, dan aksi
              </p>
            </div>
            <span className="font-mono text-xs text-slate-500">
              {activityLogs.length} catatan
            </span>
          </div>

          <div className="overflow-x-auto max-h-96 overflow-y-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-blue-50/70 border-b border-blue-100 text-slate-600 font-semibold sticky top-0">
                <tr>
                  <th className="px-5 py-2.5 whitespace-nowrap">Tanggal &amp; Waktu</th>
                  <th className="px-4 py-2.5 whitespace-nowrap">Pengguna</th>
                  <th className="px-4 py-2.5 whitespace-nowrap">Modul &amp; Aksi</th>
                  <th className="px-5 py-2.5">Aktivitas Perubahan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activityLogs.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-5 py-10 text-center text-slate-500">
                      Belum ada catatan aktivitas.
                    </td>
                  </tr>
                ) : (
                  activityLogs.slice(0, 40).map((log) => (
                    <tr key={log.id} className="hover:bg-blue-50/40 transition-colors">
                      <td className="px-5 py-3 font-mono text-slate-600 whitespace-nowrap">
                        <div>{log.dateStr}</div>
                        <div className="text-slate-400">{log.timeStr}</div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-semibold text-slate-900">{log.userName}</div>
                        <div className="text-slate-500 font-mono text-[11px]">
                          {log.username} · {log.role}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-semibold text-slate-800">{log.module}</div>
                        <div
                          className={`font-mono font-bold text-[11px] ${
                            log.action === 'DELETE'
                              ? 'text-rose-600'
                              : log.action === 'CREATE'
                                ? 'text-emerald-700'
                                : 'text-blue-800'
                          }`}
                        >
                          {log.action}
                        </div>
                      </td>
                      <td className="px-5 py-3 text-slate-700 leading-relaxed">
                        {log.details}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
};
