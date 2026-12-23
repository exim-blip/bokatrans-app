import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  Box,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileEdit,
  FileSearch,
  FileText,
  PackageCheck,
  PieChart,
  Receipt,
  ShieldCheck,
  Ship,
  Table2,
  Truck,
  X,
} from 'lucide-react';
import type {
  ActivityLog,
  InvoiceRecord,
  KepabeananPib,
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
  resolveInvoiceRecordKind,
} from '../utils/formatters.ts';

interface DashboardOperationalProps {
  shipments: Shipment[];
  planShipments: PlanShipment[];
  invoices: InvoiceRecord[];
  activityLogs: ActivityLog[];
  kepabeanan: KepabeananPib[];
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

const NHI_RESPON_KEY = 'NHI';

const NHI_CATEGORY: {
  label: string;
  subtitle: string;
  barColor: string;
  iconBg: string;
  iconText: string;
  accentText: string;
  accent: string;
  Icon: React.ComponentType<{ className?: string }>;
} = {
  label: 'NHI',
  subtitle: 'Nota Hasil Intelejen · Respon awal',
  barColor: 'bg-violet-600',
  iconBg: 'bg-violet-50',
  iconText: 'text-violet-700',
  accentText: 'text-violet-700',
  accent: 'border-t-violet-500',
  Icon: ClipboardList,
};

interface TrackingDetailRow {
  noOrder: string;
  noAju: string;
  pod: string;
  tglRespon: string;
}

interface TrackingDetailState {
  title: string;
  subtitle: string;
  accentText: string;
  rows: TrackingDetailRow[];
}

function normalizeRespon(value?: string): string {
  return (value || '').trim().toUpperCase();
}

export const DashboardOperational: React.FC<DashboardOperationalProps> = ({
  shipments,
  planShipments,
  invoices,
  activityLogs,
  kepabeanan,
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
  const [trackingDetail, setTrackingDetail] = useState<TrackingDetailState | null>(null);
  const [showShipmentChart, setShowShipmentChart] = useState(true);
  const [showContainerChart, setShowContainerChart] = useState(true);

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

  const podByOrder = useMemo(() => {
    const map: Record<string, string> = {};
    for (const s of shipments) {
      if (s.noOrder && !map[s.noOrder]) map[s.noOrder] = s.pod || '';
    }
    return map;
  }, [shipments]);

  const kepabeananInPeriod = useMemo(() => {
    return kepabeanan.filter((k) => {
      const linked = k.shipmentId ? shipments.find((s) => s.id === k.shipmentId) : undefined;
      const year = linked?.tahun ?? Number((k.tglResponPib || k.tglPib || '').slice(0, 4));
      if (year !== selectedYear) return false;
      if (selectedMonth === 'ALL') return true;
      const month =
        linked?.bulan ||
        getMonthNameFromDate(k.tglResponPib || k.tglPib || k.tglNhi || linked?.eta || '');
      return month === selectedMonth;
    });
  }, [kepabeanan, shipments, selectedYear, selectedMonth]);

  const nhiRows = useMemo<TrackingDetailRow[]>(() => {
    return kepabeananInPeriod
      .filter((k) => normalizeRespon(k.respon) === NHI_RESPON_KEY)
      .map((k) => ({
        noOrder: k.noOrder || '-',
        noAju: k.noAju || '-',
        pod: podByOrder[k.noOrder] || '-',
        tglRespon: k.tglResponPib || k.tglNhi || '',
      }))
      .sort((a, b) => a.noOrder.localeCompare(b.noOrder));
  }, [kepabeananInPeriod, podByOrder]);

  const responRows = useMemo<TrackingDetailRow[]>(() => {
    return kepabeananInPeriod
      .map((k) => ({
        noOrder: k.noOrder || '-',
        noAju: k.noAju || '-',
        pod: podByOrder[k.noOrder] || '-',
        tglRespon: k.tglResponPib || k.tglNhi || '',
      }))
      .sort((a, b) => a.noOrder.localeCompare(b.noOrder));
  }, [kepabeananInPeriod, podByOrder]);

  const periodLabel =
    selectedMonth === 'ALL' ? `Tahun ${selectedYear}` : `${selectedMonth} ${selectedYear}`;

  const toDetailRows = (list: Shipment[]): TrackingDetailRow[] =>
    list
      .map((s) => {
        const pib = kepabeanan.find((k) => k.shipmentId === s.id);
        return {
          noOrder: s.noOrder || '-',
          noAju: s.noAju || pib?.noAju || '-',
          pod: s.pod || '-',
          tglRespon: pib?.tglResponPib || pib?.tglNhi || '',
        };
      })
      .sort((a, b) => a.noOrder.localeCompare(b.noOrder));

  function openTrackingDetail(kind: ShipmentStatus | 'nhi') {
    if (kind === 'nhi') {
      setTrackingDetail({
        title: 'Shipment Respon NHI',
        subtitle: `${nhiRows.length} shipment · ${periodLabel}`,
        accentText: NHI_CATEGORY.accentText,
        rows: nhiRows,
      });
      return;
    }

    const category = TRACKING_CATEGORIES.find((cat) => cat.key === kind);
    const matched = filteredTrackingShipments.filter((s) => s.status === kind);
    setTrackingDetail({
      title: `Shipment ${category?.label || kind}`,
      subtitle: `${matched.length} shipment · ${periodLabel}`,
      accentText: category?.accentText || 'text-blue-800',
      rows: toDetailRows(matched),
    });
  }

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

  // Data grafik: donut shipment per bulan & batang container per bulan
  const SHIPMENT_PIE_COLORS = [
    '#1d4ed8',
    '#2563eb',
    '#3b82f6',
    '#60a5fa',
    '#0ea5e9',
    '#0284c7',
    '#0369a1',
    '#0d9488',
    '#0f766e',
    '#4f46e5',
    '#4338ca',
    '#3730a3',
  ];

  const shipmentPieSlices = useMemo(() => {
    const total = monthlyStats.reduce((sum, m) => sum + m.shipmentCount, 0);
    let cumulative = 0;
    return monthlyStats
      .map((m, index) => ({ ...m, color: SHIPMENT_PIE_COLORS[index % SHIPMENT_PIE_COLORS.length] }))
      .filter((m) => m.shipmentCount > 0)
      .map((m) => {
        const pct = total > 0 ? (m.shipmentCount / total) * 100 : 0;
        const slice = { ...m, pct, offset: cumulative };
        cumulative += pct;
        return slice;
      });
  }, [monthlyStats]);

  const shipmentPieTotal = monthlyStats.reduce((sum, m) => sum + m.shipmentCount, 0);
  const containerBarMax = Math.max(...monthlyStats.map((m) => m.totalBoxes), 1);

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
        .filter(
          (inv) =>
            resolveInvoiceRecordKind(inv) === 'SALE' &&
            inv.status !== 'PAID' &&
            inv.currency === 'IDR'
        )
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

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          {TRACKING_CATEGORIES.map((cat) => {
            const count = trackingCounts[cat.key] || 0;
            const sharePct =
              totalTrackingActive > 0 ? Math.round((count / totalTrackingActive) * 100) : 0;
            const Icon = cat.Icon;

            return (
              <button
                key={cat.key}
                type="button"
                onClick={() => openTrackingDetail(cat.key)}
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

          {(() => {
            const count = nhiRows.length;
            const sharePct =
              totalTrackingActive > 0 ? Math.round((count / totalTrackingActive) * 100) : 0;
            const Icon = NHI_CATEGORY.Icon;
            return (
              <button
                type="button"
                onClick={() => openTrackingDetail('nhi')}
                title="Lihat daftar shipment respon NHI"
                className={`group bg-gradient-to-br from-white via-white to-violet-50/60 border border-slate-200/90 border-t-4 ${NHI_CATEGORY.accent} hover:border-slate-300 rounded-xl p-5 text-left shadow-sm transition-all duration-150 hover:-translate-y-0.5 flex flex-col justify-between cursor-pointer`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className={`w-9 h-9 rounded-lg ${NHI_CATEGORY.iconBg} ${NHI_CATEGORY.iconText} flex items-center justify-center shrink-0`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <ArrowUpRight className="w-4 h-4 text-slate-300 group-hover:text-violet-700 transition-colors" />
                  </div>

                  <div className="mt-4">
                    <div
                      className={`font-display text-xs font-bold tracking-wider ${NHI_CATEGORY.accentText}`}
                    >
                      {NHI_CATEGORY.label}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                      {NHI_CATEGORY.subtitle}
                    </div>
                  </div>
                </div>

                <div className="mt-5 pt-3 border-t border-slate-100">
                  <div className="flex items-baseline justify-between gap-2">
                    <span
                      className={`font-mono text-3xl font-bold ${NHI_CATEGORY.accentText} tabular-nums`}
                    >
                      {count}
                    </span>
                    <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                      {sharePct}%
                    </span>
                  </div>
                  <div className="mt-2.5 w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${NHI_CATEGORY.barColor}`}
                      style={{ width: `${sharePct}%` }}
                    />
                  </div>
                  <div className="mt-2 text-[10px] font-semibold text-violet-700">
                    Klik untuk lihat daftar
                  </div>
                </div>
              </button>
            );
          })()}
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

            <div className="mt-4 inline-flex rounded-lg border border-blue-200 bg-white p-0.5">
              <button
                type="button"
                onClick={() => setShowShipmentChart(true)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                  showShipmentChart ? 'bg-blue-700 text-white' : 'text-slate-600 hover:bg-blue-50'
                }`}
              >
                <PieChart className="w-3.5 h-3.5" />
                <span>Diagram</span>
              </button>
              <button
                type="button"
                onClick={() => setShowShipmentChart(false)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                  showShipmentChart ? 'text-slate-600 hover:bg-blue-50' : 'bg-blue-700 text-white'
                }`}
              >
                <Table2 className="w-3.5 h-3.5" />
                <span>Tabel</span>
              </button>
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
            {showShipmentChart ? (
              <div className="p-5 space-y-5">
                <div className="flex flex-col sm:flex-row items-center gap-6">
                  <div className="relative shrink-0">
                    <svg
                      viewBox="0 0 42 42"
                      className="w-44 h-44 -rotate-90"
                      role="img"
                      aria-label="Grafik lingkaran total shipment per bulan"
                    >
                      <circle cx="21" cy="21" r="15.9155" fill="transparent" stroke="#e2e8f0" strokeWidth="6" />
                      {shipmentPieSlices.map((slice) => (
                        <circle
                          key={slice.month}
                          cx="21"
                          cy="21"
                          r="15.9155"
                          fill="transparent"
                          stroke={slice.color}
                          strokeWidth="6"
                          strokeDasharray={`${slice.pct} ${100 - slice.pct}`}
                          strokeDashoffset={-slice.offset}
                        />
                      ))}
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                      <span className="font-mono text-2xl font-bold text-blue-950 tabular-nums">
                        {shipmentPieTotal}
                      </span>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        Shipment
                      </span>
                    </div>
                  </div>

                  <div className="w-full grid grid-cols-2 gap-x-4 gap-y-2">
                    {shipmentPieSlices.length === 0 ? (
                      <div className="col-span-2 text-xs text-slate-500 py-6 text-center">
                        Belum ada data shipment pada periode ini.
                      </div>
                    ) : (
                      shipmentPieSlices.map((slice) => (
                        <div key={slice.month} className="flex items-center gap-2 text-xs">
                          <span
                            className="w-2.5 h-2.5 rounded-sm shrink-0"
                            style={{ backgroundColor: slice.color }}
                          />
                          <span className="text-slate-700 flex-1 truncate">{slice.month}</span>
                          <span className="font-mono font-semibold text-slate-900 tabular-nums">
                            {slice.shipmentCount}
                          </span>
                          <span className="font-mono text-[10px] text-slate-500 tabular-nums w-10 text-right">
                            {slice.pct.toFixed(1)}%
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            ) : (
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
            )}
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

            <div className="mt-4 inline-flex rounded-lg border border-indigo-200 bg-white p-0.5">
              <button
                type="button"
                onClick={() => setShowContainerChart(true)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                  showContainerChart ? 'bg-indigo-700 text-white' : 'text-slate-600 hover:bg-indigo-50'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>Diagram</span>
              </button>
              <button
                type="button"
                onClick={() => setShowContainerChart(false)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                  showContainerChart ? 'text-slate-600 hover:bg-indigo-50' : 'bg-indigo-700 text-white'
                }`}
              >
                <Table2 className="w-3.5 h-3.5" />
                <span>Tabel</span>
              </button>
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
            {showContainerChart ? (
              <div className="p-5 space-y-3">
                <div className="flex flex-wrap items-center gap-4 text-[11px] font-medium text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: '#4f46e5' }} />
                    <span>20ft</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: '#1d4ed8' }} />
                    <span>40ft</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: '#94a3b8' }} />
                    <span>LCL</span>
                  </span>
                </div>

                {totalContainerYtd === 0 ? (
                  <div className="text-xs text-slate-500 py-16 text-center">
                    Belum ada data container pada periode ini.
                  </div>
                ) : (
                  <div className="flex items-end justify-between gap-1.5 h-52 border-b border-slate-200 pb-1">
                    {monthlyStats.map((row) => {
                      const totalH = (row.totalBoxes / containerBarMax) * 100;
                      const seg = (val: number) =>
                        row.totalBoxes > 0 ? (val / row.totalBoxes) * totalH : 0;
                      return (
                        <div
                          key={row.month}
                          className="relative flex-1 h-full flex items-end justify-center group"
                          title={`${row.month}: ${row.totalBoxes} container (20ft ${row.c20} · 40ft ${row.c40} · LCL ${row.cLcl})`}
                        >
                          <span className="absolute top-0 left-0 right-0 text-center font-mono text-[10px] font-semibold text-slate-600 tabular-nums opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                            {row.totalBoxes}
                          </span>
                          <div
                            className="w-full max-w-8 flex flex-col justify-end rounded-t-sm overflow-hidden"
                            style={{ height: `${Math.max(totalH, row.totalBoxes > 0 ? 2 : 0)}%` }}
                          >
                            <div
                              className="w-full"
                              style={{ height: `${seg(row.cLcl)}%`, backgroundColor: '#94a3b8' }}
                            />
                            <div
                              className="w-full"
                              style={{ height: `${seg(row.c40)}%`, backgroundColor: '#1d4ed8' }}
                            />
                            <div
                              className="w-full"
                              style={{ height: `${seg(row.c20)}%`, backgroundColor: '#4f46e5' }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="flex items-start justify-between gap-1.5">
                  {monthlyStats.map((row) => (
                    <div
                      key={row.month}
                      className="flex-1 text-center text-[10px] font-medium text-slate-500 truncate"
                    >
                      {row.month.slice(0, 3)}
                    </div>
                  ))}
                </div>
              </div>
            ) : (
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
            )}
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
            onClick={() => onNavigate('rekap_penjualan')}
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
                onClick={() => onNavigate('penjualan')}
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

      {trackingDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
            onClick={() => setTrackingDetail(null)}
          />
          <div className="relative w-full max-w-3xl max-h-[85vh] bg-white rounded-xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 bg-gradient-to-r from-slate-50 via-white to-white flex items-start justify-between gap-4">
              <div>
                <h3 className={`font-display text-base font-bold ${trackingDetail.accentText}`}>
                  {trackingDetail.title}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">{trackingDetail.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setTrackingDetail(null)}
                aria-label="Tutup"
                className="w-8 h-8 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-auto flex-1">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold sticky top-0">
                  <tr>
                    <th className="px-5 py-3">NO ORDER</th>
                    <th className="px-4 py-3">NO AJU</th>
                    <th className="px-4 py-3">POD</th>
                    <th className="px-5 py-3">TGL RESPON</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {trackingDetail.rows.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-5 py-10 text-center text-slate-500">
                        Belum ada data shipment pada periode ini.
                      </td>
                    </tr>
                  ) : (
                    trackingDetail.rows.map((row, index) => (
                      <tr
                        key={`${row.noOrder}-${index}`}
                        className="hover:bg-blue-50/40 transition-colors"
                      >
                        <td className="px-5 py-2.5 font-mono font-semibold text-slate-900 whitespace-nowrap">
                          {row.noOrder}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-slate-700">{row.noAju}</td>
                        <td className="px-4 py-2.5 text-slate-700">{row.pod}</td>
                        <td className="px-5 py-2.5 font-mono text-slate-700 whitespace-nowrap">
                          {row.tglRespon ? formatDateId(row.tglRespon) : '-'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="px-6 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
              <span className="text-[11px] text-slate-500">
                {trackingDetail.rows.length} baris data
              </span>
              <button
                type="button"
                onClick={() => setTrackingDetail(null)}
                className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
