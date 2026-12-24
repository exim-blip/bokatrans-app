import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Download } from 'lucide-react';
import type { AccountingConfig, InvoiceRecord } from '../../types.ts';
import {
  buildAllJournals,
  buildBukuBesar,
  buildLabaRugi,
  buildLaporanPajak,
  buildNeraca,
  buildNeracaLajur,
  buildRekonsiliasiFiskal,
  buildRekapHpp,
  filterJournals,
  groupRekapHpp,
  sortCoa,
} from '../../utils/accounting.ts';
import {
  AccountingFilterBar,
  AccountingPageHeader,
  CoaSelect,
  EmptyRow,
  FilterField,
  SearchFilter,
  SectionCard,
  SelectFilter,
  StatCard,
  Td,
  Th,
  btnGhost,
  exportCsv,
  formatNumber,
  formatRupiah,
  inputClass,
  selectClass,
  todayIso,
  yearStartIso,
} from './AccountingUi.tsx';

export type ReportSheet =
  | 'acc_buku_besar'
  | 'acc_rekap_hpp'
  | 'acc_neraca_lajur'
  | 'acc_laba_rugi'
  | 'acc_neraca'
  | 'acc_rekonsiliasi_fiskal'
  | 'acc_laporan_pajak';

interface AccountingReportViewProps {
  sheet: ReportSheet;
  config: AccountingConfig;
  invoices: InvoiceRecord[];
}

export const AccountingReportView: React.FC<AccountingReportViewProps> = ({
  sheet,
  config,
  invoices,
}) => {
  const allJournals = useMemo(() => buildAllJournals({ invoices, config }), [invoices, config]);
  const [dari, setDari] = useState(yearStartIso());
  const [sampai, setSampai] = useState(todayIso());

  const journals = useMemo(
    () =>
      filterJournals(allJournals, {
        dari: dari || undefined,
        sampai: sampai || undefined,
      }),
    [allJournals, dari, sampai]
  );

  const periodProps = { dari, sampai, setDari, setSampai };

  switch (sheet) {
    case 'acc_buku_besar':
      return <BukuBesarSheet config={config} journals={journals} {...periodProps} />;
    case 'acc_rekap_hpp':
      return <RekapHppSheet config={config} invoices={invoices} {...periodProps} />;
    case 'acc_neraca_lajur':
      return <NeracaLajurSheet config={config} journals={journals} {...periodProps} />;
    case 'acc_laba_rugi':
      return <LabaRugiSheet config={config} journals={journals} {...periodProps} />;
    case 'acc_neraca':
      return <NeracaSheet config={config} journals={journals} {...periodProps} />;
    case 'acc_rekonsiliasi_fiskal':
      return <RekonsiliasiFiskalSheet config={config} journals={journals} {...periodProps} />;
    case 'acc_laporan_pajak':
      return <LaporanPajakSheet config={config} journals={journals} {...periodProps} />;
    default:
      return null;
  }
};

interface PeriodProps {
  dari: string;
  sampai: string;
  setDari: (v: string) => void;
  setSampai: (v: string) => void;
}

const PeriodFilter: React.FC<PeriodProps> = ({ dari, sampai, setDari, setSampai }) => (
  <>
    <FilterField label="Periode Dari" width="w-40">
      <input type="date" className={inputClass} value={dari} onChange={(e) => setDari(e.target.value)} />
    </FilterField>
    <FilterField label="Periode Sampai" width="w-40">
      <input
        type="date"
        className={inputClass}
        value={sampai}
        onChange={(e) => setSampai(e.target.value)}
      />
    </FilterField>
  </>
);

const periodLabel = (dari: string, sampai: string) =>
  `Periode ${dari || 'awal'} s/d ${sampai || 'akhir'}`;

// ---------------------------------------------------------------------------
// 08. BUKU BESAR
// ---------------------------------------------------------------------------
const BukuBesarSheet: React.FC<{ config: AccountingConfig; journals: import('../../types.ts').JournalEntry[] } & PeriodProps> = ({
  config,
  journals,
  dari,
  sampai,
  setDari,
  setSampai,
}) => {
  const [coaFilter, setCoaFilter] = useState('SEMUA');
  const [search, setSearch] = useState('');
  const [tipeFilter, setTipeFilter] = useState('SEMUA');
  const [onlyMoving, setOnlyMoving] = useState(true);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const coaOptions = useMemo(
    () => sortCoa(config.coa).map((a) => ({ value: a.kode, label: `${a.kode} — ${a.nama}` })),
    [config.coa]
  );

  const accounts = useMemo(
    () =>
      buildBukuBesar(journals, config, {
        dari: dari || undefined,
        sampai: sampai || undefined,
        tipe: tipeFilter as never,
        coaKode: coaFilter === 'SEMUA' ? undefined : coaFilter,
        search: search.trim() || undefined,
      }),
    [journals, config, dari, sampai, tipeFilter, coaFilter, search]
  );

  const visible = useMemo(
    () => (onlyMoving ? accounts.filter((a) => a.rows.length > 0) : accounts),
    [accounts, onlyMoving]
  );

  const totalDebit = useMemo(() => visible.reduce((s, a) => s + a.totalDebit, 0), [visible]);
  const totalKredit = useMemo(() => visible.reduce((s, a) => s + a.totalKredit, 0), [visible]);
  const totalSaldo = useMemo(() => visible.reduce((s, a) => s + a.saldoAkhir, 0), [visible]);

  const allOpen = visible.length > 0 && visible.every((a) => expanded[a.coaKode]);

  function handleExport() {
    const rows: (string | number)[][] = [];
    for (const acc of visible) {
      rows.push([acc.coaKode, acc.coaNama, '', 'SALDO AWAL', '', acc.saldoAwal, '', acc.saldoAwal]);
      for (const r of acc.rows) {
        rows.push([acc.coaKode, acc.coaNama, r.tanggal, r.noBukti, r.uraian, r.debit, r.kredit, r.saldo]);
      }
      rows.push([acc.coaKode, acc.coaNama, '', 'TOTAL', '', acc.totalDebit, acc.totalKredit, acc.saldoAkhir]);
    }
    exportCsv(
      `buku-besar-${dari || 'awal'}-${sampai || 'akhir'}.csv`,
      ['Kode Akun', 'Nama Akun', 'Tanggal', 'No Bukti / Uraian', 'Keterangan', 'Debit', 'Kredit', 'Saldo'],
      rows
    );
  }

  return (
    <div className="space-y-4">
      <AccountingPageHeader
        no="08"
        title="Buku Besar"
        subtitle="Mutasi setiap akun — sumber: jurnal sistem & jurnal manual"
        actions={
          <button type="button" className={btnGhost} onClick={handleExport}>
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
        }
      />

      <AccountingFilterBar onReset={() => { setDari(yearStartIso()); setSampai(todayIso()); setCoaFilter('SEMUA'); setSearch(''); setTipeFilter('SEMUA'); }}>
        <PeriodFilter dari={dari} sampai={sampai} setDari={setDari} setSampai={setSampai} />
        <FilterField label="Akun" width="w-64">
          <CoaSelect value={coaFilter === 'SEMUA' ? '' : coaFilter} onChange={(v) => setCoaFilter(v || 'SEMUA')} options={coaOptions} />
        </FilterField>
        <SelectFilter
          label="Tipe Jurnal"
          value={tipeFilter}
          onChange={setTipeFilter}
          options={[
            { value: 'SEMUA', label: 'Semua Tipe' },
            { value: 'PENJUALAN', label: 'Penjualan' },
            { value: 'PEMBELIAN', label: 'Pembelian' },
            { value: 'KAS_BANK', label: 'Kas & Bank' },
            { value: 'UMUM', label: 'Umum' },
            { value: 'HPP', label: 'HPP' },
            { value: 'PENYESUAIAN', label: 'Penyesuaian' },
          ]}
        />
        <SearchFilter value={search} onChange={setSearch} placeholder="Cari no bukti / uraian…" width="w-56" />
        <FilterField label="Tampilkan" width="w-40">
          <select className={selectClass} value={onlyMoving ? 'MUTASI' : 'SEMUA'} onChange={(e) => setOnlyMoving(e.target.value === 'MUTASI')}>
            <option value="MUTASI">Hanya berisi mutasi</option>
            <option value="SEMUA">Semua akun</option>
          </select>
        </FilterField>
      </AccountingFilterBar>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Jumlah Akun" value={String(visible.length)} />
        <StatCard label="Total Debit" value={formatRupiah(totalDebit)} tone="blue" />
        <StatCard label="Total Kredit" value={formatRupiah(totalKredit)} tone="amber" />
        <StatCard label="Saldo Akhir" value={formatRupiah(totalSaldo)} tone="emerald" />
      </div>

      <SectionCard
        title="Mutasi Akun"
        subtitle={periodLabel(dari, sampai)}
        actions={
          <button type="button" className={btnGhost} onClick={() => setExpanded(allOpen ? {} : Object.fromEntries(visible.map((a) => [a.coaKode, true])))}>
            {allOpen ? 'Tutup Semua' : 'Buka Semua'}
          </button>
        }
      >
        <table className="w-full text-xs">
          <thead className="bg-slate-50 text-slate-600 font-semibold uppercase text-[10px] tracking-wide">
            <tr>
              <Th className="w-10" />
              <Th>Kode / Akun</Th>
              <Th>Kelompok</Th>
              <Th align="right">Saldo Awal</Th>
              <Th align="right">Debit</Th>
              <Th align="right">Kredit</Th>
              <Th align="right">Saldo Akhir</Th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {visible.length === 0 && <EmptyRow colSpan={7} message="Tidak ada akun dengan mutasi pada periode ini." />}
            {visible.map((acc) => {
              const open = Boolean(expanded[acc.coaKode]);
              return (
                <React.Fragment key={acc.coaKode}>
                  <tr
                    className="hover:bg-slate-50 cursor-pointer"
                    onClick={() => setExpanded((p) => ({ ...p, [acc.coaKode]: !open }))}
                  >
                    <Td className="text-slate-400">
                      {open ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                    </Td>
                    <Td className="font-semibold text-slate-800">
                      <span className="font-mono text-[11px] text-slate-500 mr-2">{acc.coaKode}</span>
                      {acc.coaNama}
                    </Td>
                    <Td className="text-slate-500">{acc.saldoNormal}</Td>
                    <Td align="right" className="tabular-nums">{formatNumber(acc.saldoAwal)}</Td>
                    <Td align="right" className="tabular-nums">{formatNumber(acc.totalDebit)}</Td>
                    <Td align="right" className="tabular-nums">{formatNumber(acc.totalKredit)}</Td>
                    <Td align="right" className="tabular-nums font-semibold text-slate-900">{formatNumber(acc.saldoAkhir)}</Td>
                  </tr>
                  {open &&
                    acc.rows.map((r, i) => (
                      <tr key={`${acc.coaKode}-${i}`} className="bg-slate-50/60 text-[11px]">
                        <Td />
                        <Td className="text-slate-500">{r.tanggal}</Td>
                        <Td className="text-slate-500" colSpan={2}>
                          <span className="font-mono text-[10px] mr-1.5">{r.noBukti}</span>
                          {r.uraian}
                        </Td>
                        <Td align="right" className="tabular-nums">{formatNumber(r.debit)}</Td>
                        <Td align="right" className="tabular-nums">{formatNumber(r.kredit)}</Td>
                        <Td align="right" className="tabular-nums">{formatNumber(r.saldo)}</Td>
                      </tr>
                    ))}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </SectionCard>
    </div>
  );
};

// ---------------------------------------------------------------------------
// 09. REKAP HPP
// ---------------------------------------------------------------------------
const RekapHppSheet: React.FC<{
  config: AccountingConfig;
  invoices: InvoiceRecord[];
} & PeriodProps> = ({ config, invoices, dari, sampai, setDari, setSampai }) => {
  const [search, setSearch] = useState('');
  const [vendorFilter, setVendorFilter] = useState('SEMUA');
  const [coaFilter, setCoaFilter] = useState('SEMUA');
  const [orderFilter, setOrderFilter] = useState('SEMUA');
  const [statusFilter, setStatusFilter] = useState('SEMUA');
  const [grouped, setGrouped] = useState(true);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const allRows = useMemo(() => buildRekapHpp(invoices, config), [invoices, config]);

  const vendorOptions = useMemo(
    () => [...new Set(allRows.map((r) => r.vendor).filter(Boolean))].sort(),
    [allRows]
  );
  const orderOptions = useMemo(
    () => [...new Set(allRows.map((r) => r.noOrder).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'id', { numeric: true })),
    [allRows]
  );
  const coaOptions = useMemo(
    () => sortCoa(config.coa).map((a) => ({ value: a.kode, label: `${a.kode} — ${a.nama}` })),
    [config.coa]
  );

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allRows.filter((r) => {
      if (dari && r.tanggal < dari) return false;
      if (sampai && r.tanggal > sampai) return false;
      if (vendorFilter !== 'SEMUA' && r.vendor !== vendorFilter) return false;
      if (coaFilter !== 'SEMUA' && r.coaKode !== coaFilter) return false;
      if (orderFilter !== 'SEMUA' && r.noOrder !== orderFilter) return false;
      if (statusFilter !== 'SEMUA' && r.status !== statusFilter) return false;
      if (!q) return true;
      return [r.noOrder, r.referensi, r.vendor, r.kategori, r.deskripsi, r.coaKode, r.coaNama]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [allRows, dari, sampai, vendorFilter, coaFilter, orderFilter, statusFilter, search]);

  const groups = useMemo(() => groupRekapHpp(rows), [rows]);

  const totalHpp = useMemo(() => rows.reduce((s, r) => s + r.nominal, 0), [rows]);
  const totalPpn = useMemo(() => rows.reduce((s, r) => s + r.ppn, 0), [rows]);
  const total = useMemo(() => rows.reduce((s, r) => s + r.total, 0), [rows]);

  function handleExport() {
    exportCsv(
      `rekap-hpp-${dari || 'awal'}-${sampai || 'akhir'}.csv`,
      ['No JO', 'Tanggal', 'Referensi', 'Vendor', 'Kategori', 'Uraian', 'Kode HPP', 'Nama Akun HPP', 'Nominal', 'PPN', 'Total', 'Status'],
      rows.map((r) => [r.noOrder, r.tanggal, r.referensi, r.vendor, r.kategori, r.deskripsi, r.coaKode, r.coaNama, r.nominal, r.ppn, r.total, r.status])
    );
  }

  const allOpen = groups.length > 0 && groups.every((g) => expanded[g.noOrder]);

  return (
    <div className="space-y-4">
      <AccountingPageHeader
        no="09"
        title="Rekap HPP"
        subtitle="Biaya per nomor JO — dipetakan otomatis dari Purchase Invoice via aturan HPP"
        actions={
          <button type="button" className={btnGhost} onClick={handleExport}>
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
        }
      />

      <AccountingFilterBar
        onReset={() => {
          setDari(yearStartIso());
          setSampai(todayIso());
          setSearch('');
          setVendorFilter('SEMUA');
          setCoaFilter('SEMUA');
          setOrderFilter('SEMUA');
          setStatusFilter('SEMUA');
        }}
      >
        <PeriodFilter dari={dari} sampai={sampai} setDari={setDari} setSampai={setSampai} />
        <SelectFilter
          label="No JO"
          value={orderFilter}
          onChange={setOrderFilter}
          width="w-40"
          options={[{ value: 'SEMUA', label: 'Semua JO' }, ...orderOptions.map((o) => ({ value: o, label: o }))]}
        />
        <SelectFilter
          label="Vendor"
          value={vendorFilter}
          onChange={setVendorFilter}
          width="w-48"
          options={[{ value: 'SEMUA', label: 'Semua Vendor' }, ...vendorOptions.map((o) => ({ value: o, label: o }))]}
        />
        <FilterField label="Akun HPP" width="w-56">
          <CoaSelect value={coaFilter === 'SEMUA' ? '' : coaFilter} onChange={(v) => setCoaFilter(v || 'SEMUA')} options={coaOptions} />
        </FilterField>
        <SelectFilter
          label="Status"
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { value: 'SEMUA', label: 'Semua Status' },
            { value: 'DRAFT', label: 'DRAFT' },
            { value: 'UNPAID', label: 'UNPAID' },
            { value: 'PAID', label: 'PAID' },
          ]}
        />
        <FilterField label="Tampilan" width="w-40">
          <select className={selectClass} value={grouped ? 'GROUP' : 'FLAT'} onChange={(e) => setGrouped(e.target.value === 'GROUP')}>
            <option value="GROUP">Per Nomor JO</option>
            <option value="FLAT">Daftar Rinci</option>
          </select>
        </FilterField>
        <SearchFilter value={search} onChange={setSearch} placeholder="Cari JO / vendor / uraian…" width="w-56" />
      </AccountingFilterBar>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Jumlah JO" value={String(groups.length)} />
        <StatCard label="Total HPP" value={formatRupiah(totalHpp)} tone="amber" />
        <StatCard label="PPN Masukan" value={formatRupiah(totalPpn)} tone="blue" />
        <StatCard label="Total + PPN" value={formatRupiah(total)} tone="rose" />
      </div>

      {grouped ? (
        <SectionCard
          title="HPP per Nomor JO"
          subtitle={periodLabel(dari, sampai)}
          actions={
            <button
              type="button"
              className={btnGhost}
              onClick={() => setExpanded(allOpen ? {} : Object.fromEntries(groups.map((g) => [g.noOrder, true])))}
            >
              {allOpen ? 'Tutup Semua' : 'Buka Semua'}
            </button>
          }
        >
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-600 font-semibold uppercase text-[10px] tracking-wide">
              <tr>
                <Th className="w-10" />
                <Th>No JO</Th>
                <Th align="right">Transaksi</Th>
                <Th align="right">Total HPP</Th>
                <Th align="right">PPN</Th>
                <Th align="right">Total</Th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {groups.length === 0 && <EmptyRow colSpan={6} message="Belum ada biaya HPP pada periode ini." />}
              {groups.map((g) => {
                const open = Boolean(expanded[g.noOrder]);
                return (
                  <React.Fragment key={g.noOrder}>
                    <tr className="hover:bg-slate-50 cursor-pointer" onClick={() => setExpanded((p) => ({ ...p, [g.noOrder]: !open }))}>
                      <Td className="text-slate-400">
                        {open ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                      </Td>
                      <Td className="font-semibold text-slate-800 font-mono text-[11px]">{g.noOrder}</Td>
                      <Td align="right">{g.jumlahTransaksi}</Td>
                      <Td align="right" className="tabular-nums">{formatNumber(g.totalHpp)}</Td>
                      <Td align="right" className="tabular-nums">{formatNumber(g.totalPpn)}</Td>
                      <Td align="right" className="tabular-nums font-semibold">{formatNumber(g.total)}</Td>
                    </tr>
                    {open &&
                      g.rows.map((r) => (
                        <tr key={`${g.noOrder}-${r.invoiceId}-${r.deskripsi}-${r.coaKode}`} className="bg-slate-50/60 text-[11px]">
                          <Td />
                          <Td className="text-slate-500">{r.tanggal}</Td>
                          <Td colSpan={2} className="text-slate-600">
                            <span className="font-mono text-[10px] mr-1.5">{r.referensi}</span>
                            {r.vendor} — {r.deskripsi}
                            <span className="ml-2 text-slate-400">[{r.kategori}]</span>
                          </Td>
                          <Td className="text-slate-500">{r.coaKode} {r.coaNama}</Td>
                          <Td align="right" className="tabular-nums">{formatNumber(r.total)}</Td>
                        </tr>
                      ))}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </SectionCard>
      ) : (
        <SectionCard title="Rincian HPP" subtitle={periodLabel(dari, sampai)}>
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-600 font-semibold uppercase text-[10px] tracking-wide">
              <tr>
                <Th>No JO</Th>
                <Th>Tanggal</Th>
                <Th>Referensi</Th>
                <Th>Vendor</Th>
                <Th>Kategori</Th>
                <Th>Uraian</Th>
                <Th>Akun HPP</Th>
                <Th align="right">Nominal</Th>
                <Th align="right">PPN</Th>
                <Th align="right">Total</Th>
                <Th>Status</Th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.length === 0 && <EmptyRow colSpan={11} message="Belum ada biaya HPP pada periode ini." />}
              {rows.map((r, i) => (
                <tr key={`${r.invoiceId}-${i}`} className="hover:bg-slate-50">
                  <Td className="font-mono text-[11px] font-semibold text-slate-800">{r.noOrder}</Td>
                  <Td className="text-slate-500">{r.tanggal}</Td>
                  <Td className="font-mono text-[11px] text-slate-500">{r.referensi}</Td>
                  <Td className="text-slate-700">{r.vendor}</Td>
                  <Td className="text-slate-500">{r.kategori}</Td>
                  <Td className="text-slate-700">{r.deskripsi}</Td>
                  <Td className="text-slate-500">{r.coaKode} {r.coaNama}</Td>
                  <Td align="right" className="tabular-nums">{formatNumber(r.nominal)}</Td>
                  <Td align="right" className="tabular-nums">{formatNumber(r.ppn)}</Td>
                  <Td align="right" className="tabular-nums font-semibold">{formatNumber(r.total)}</Td>
                  <Td>
                    <StatusPill status={r.status} />
                  </Td>
                </tr>
              ))}
            </tbody>
          </table>
        </SectionCard>
      )}
    </div>
  );
};

const StatusPill: React.FC<{ status: string }> = ({ status }) => {
  const tone =
    status === 'PAID'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : status === 'UNPAID'
        ? 'bg-rose-50 text-rose-700 border-rose-200'
        : 'bg-slate-100 text-slate-600 border-slate-200';
  return (
    <span className={`inline-block px-2 py-0.5 rounded-full border text-[10px] font-semibold ${tone}`}>
      {status || '-'}
    </span>
  );
};

// ---------------------------------------------------------------------------
// 10. NERACA LAJUR
// ---------------------------------------------------------------------------
const NeracaLajurSheet: React.FC<{ config: AccountingConfig; journals: import('../../types.ts').JournalEntry[] } & PeriodProps> = ({
  config,
  journals,
  dari,
  sampai,
  setDari,
  setSampai,
}) => {
  const [search, setSearch] = useState('');
  const [tipeFilter, setTipeFilter] = useState('SEMUA');
  const [onlyMoving, setOnlyMoving] = useState(false);

  const report = useMemo(() => buildNeracaLajur(journals, config), [journals, config]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return report.rows.filter((r) => {
      if (tipeFilter !== 'SEMUA' && r.tipe !== tipeFilter) return false;
      if (onlyMoving && r.mutasiDebit === 0 && r.mutasiKredit === 0 && r.saldoAwalDebit === 0 && r.saldoAwalKredit === 0) return false;
      if (!q) return true;
      return `${r.coaKode} ${r.coaNama}`.toLowerCase().includes(q);
    });
  }, [report.rows, search, tipeFilter, onlyMoving]);

  const totals = useMemo(
    () => ({
      saldoAwalDebit: rows.reduce((s, r) => s + r.saldoAwalDebit, 0),
      saldoAwalKredit: rows.reduce((s, r) => s + r.saldoAwalKredit, 0),
      mutasiDebit: rows.reduce((s, r) => s + r.mutasiDebit, 0),
      mutasiKredit: rows.reduce((s, r) => s + r.mutasiKredit, 0),
      saldoAkhirDebit: rows.reduce((s, r) => s + r.saldoAkhirDebit, 0),
      saldoAkhirKredit: rows.reduce((s, r) => s + r.saldoAkhirKredit, 0),
      labaRugiDebit: rows.reduce((s, r) => s + r.labaRugiDebit, 0),
      labaRugiKredit: rows.reduce((s, r) => s + r.labaRugiKredit, 0),
      neracaDebit: rows.reduce((s, r) => s + r.neracaDebit, 0),
      neracaKredit: rows.reduce((s, r) => s + r.neracaKredit, 0),
    }),
    [rows]
  );

  // Saldo laba/rugi belum masuk ke kolom neraca. Kolom neraca seimbang setelah
  // laba bersih dipindahkan ke ekuitas (jurnal penutup), sehingga:
  //   neracaDebit - neracaKredit == labaRugiKredit - labaRugiDebit
  const labaRugiBersih = totals.labaRugiKredit - totals.labaRugiDebit;
  const selisihNeraca = totals.neracaDebit - totals.neracaKredit - labaRugiBersih;
  const seimbang = Math.abs(selisihNeraca) < 0.01;
  const neracaDebitSetelahPenutup = totals.neracaDebit + Math.max(0, -labaRugiBersih);
  const neracaKreditSetelahPenutup = totals.neracaKredit + Math.max(0, labaRugiBersih);

  function handleExport() {
    exportCsv(
      `neraca-lajur-${dari || 'awal'}-${sampai || 'akhir'}.csv`,
      ['Kode', 'Nama Akun', 'Tipe', 'SA Debit', 'SA Kredit', 'Mutasi Debit', 'Mutasi Kredit', 'SAkhir Debit', 'SAkhir Kredit', 'L/R Debit', 'L/R Kredit', 'Neraca Debit', 'Neraca Kredit'],
      rows.map((r) => [r.coaKode, r.coaNama, r.tipe, r.saldoAwalDebit, r.saldoAwalKredit, r.mutasiDebit, r.mutasiKredit, r.saldoAkhirDebit, r.saldoAkhirKredit, r.labaRugiDebit, r.labaRugiKredit, r.neracaDebit, r.neracaKredit])
    );
  }

  return (
    <div className="space-y-4">
      <AccountingPageHeader
        no="10"
        title="Neraca Lajur"
        subtitle="Kertas kerja akuntansi — saldo awal, mutasi, saldo akhir, laba rugi & neraca"
        actions={
          <button type="button" className={btnGhost} onClick={handleExport}>
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
        }
      />

      <AccountingFilterBar onReset={() => { setDari(yearStartIso()); setSampai(todayIso()); setSearch(''); setTipeFilter('SEMUA'); setOnlyMoving(false); }}>
        <PeriodFilter dari={dari} sampai={sampai} setDari={setDari} setSampai={setSampai} />
        <SelectFilter
          label="Tipe Akun"
          value={tipeFilter}
          onChange={setTipeFilter}
          width="w-52"
          options={[
            { value: 'SEMUA', label: 'Semua Tipe' },
            { value: 'ASET', label: 'ASET' },
            { value: 'KEWAJIBAN', label: 'KEWAJIBAN' },
            { value: 'EKUITAS', label: 'EKUITAS' },
            { value: 'PENDAPATAN', label: 'PENDAPATAN' },
            { value: 'HPP', label: 'HPP' },
            { value: 'BIAYA', label: 'BIAYA' },
            { value: 'PENDAPATAN_LAIN', label: 'PENDAPATAN LAIN' },
            { value: 'BIAYA_LAIN', label: 'BIAYA LAIN' },
          ]}
        />
        <FilterField label="Tampilkan" width="w-40">
          <select className={selectClass} value={onlyMoving ? 'MUTASI' : 'SEMUA'} onChange={(e) => setOnlyMoving(e.target.value === 'MUTASI')}>
            <option value="SEMUA">Semua akun</option>
            <option value="MUTASI">Hanya berisi mutasi</option>
          </select>
        </FilterField>
        <SearchFilter value={search} onChange={setSearch} placeholder="Cari kode / nama akun…" width="w-56" />
      </AccountingFilterBar>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Laba Bersih (komersial)" value={formatRupiah(report.labaBersih)} tone={report.labaBersih >= 0 ? 'emerald' : 'rose'} />
        <StatCard label="Total Neraca Debit" value={formatRupiah(neracaDebitSetelahPenutup)} tone="blue" hint="Setelah jurnal penutup" />
        <StatCard label="Total Neraca Kredit" value={formatRupiah(neracaKreditSetelahPenutup)} tone="amber" hint="Setelah jurnal penutup" />
        <StatCard label="Status Keseimbangan" value={seimbang ? 'SEIMBANG' : 'TIDAK SEIMBANG'} tone={seimbang ? 'emerald' : 'rose'} hint={`Selisih ${formatNumber(selisihNeraca)}`} />
      </div>

      <SectionCard title="Kertas Kerja Neraca Lajur" subtitle={periodLabel(dari, sampai)}>
        <table className="w-full text-[11px]">
          <thead className="bg-slate-50 text-slate-600 font-semibold uppercase text-[10px] tracking-wide">
            <tr>
              <Th rowSpan={2}>Kode</Th>
              <Th rowSpan={2}>Nama Akun</Th>
              <Th align="center" className="border-l border-slate-200" colSpan={2}>Saldo Awal</Th>
              <Th align="center" className="border-l border-slate-200" colSpan={2}>Mutasi</Th>
              <Th align="center" className="border-l border-slate-200" colSpan={2}>Saldo Akhir</Th>
              <Th align="center" className="border-l border-slate-200" colSpan={2}>Laba Rugi</Th>
              <Th align="center" className="border-l border-slate-200" colSpan={2}>Neraca</Th>
            </tr>
            <tr>
              <Th align="right" className="border-l border-slate-200">Debit</Th>
              <Th align="right">Kredit</Th>
              <Th align="right" className="border-l border-slate-200">Debit</Th>
              <Th align="right">Kredit</Th>
              <Th align="right" className="border-l border-slate-200">Debit</Th>
              <Th align="right">Kredit</Th>
              <Th align="right" className="border-l border-slate-200">Debit</Th>
              <Th align="right">Kredit</Th>
              <Th align="right" className="border-l border-slate-200">Debit</Th>
              <Th align="right">Kredit</Th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 && <EmptyRow colSpan={12} message="Belum ada akun untuk ditampilkan." />}
            {rows.map((r) => (
              <tr key={r.coaKode} className="hover:bg-slate-50">
                <Td className="font-mono text-slate-500">{r.coaKode}</Td>
                <Td className="text-slate-800">{r.coaNama}</Td>
                <Td align="right" className="tabular-nums border-l border-slate-100">{r.saldoAwalDebit ? formatNumber(r.saldoAwalDebit) : ''}</Td>
                <Td align="right" className="tabular-nums">{r.saldoAwalKredit ? formatNumber(r.saldoAwalKredit) : ''}</Td>
                <Td align="right" className="tabular-nums border-l border-slate-100">{r.mutasiDebit ? formatNumber(r.mutasiDebit) : ''}</Td>
                <Td align="right" className="tabular-nums">{r.mutasiKredit ? formatNumber(r.mutasiKredit) : ''}</Td>
                <Td align="right" className="tabular-nums border-l border-slate-100">{r.saldoAkhirDebit ? formatNumber(r.saldoAkhirDebit) : ''}</Td>
                <Td align="right" className="tabular-nums">{r.saldoAkhirKredit ? formatNumber(r.saldoAkhirKredit) : ''}</Td>
                <Td align="right" className="tabular-nums border-l border-slate-100">{r.labaRugiDebit ? formatNumber(r.labaRugiDebit) : ''}</Td>
                <Td align="right" className="tabular-nums">{r.labaRugiKredit ? formatNumber(r.labaRugiKredit) : ''}</Td>
                <Td align="right" className="tabular-nums border-l border-slate-100">{r.neracaDebit ? formatNumber(r.neracaDebit) : ''}</Td>
                <Td align="right" className="tabular-nums">{r.neracaKredit ? formatNumber(r.neracaKredit) : ''}</Td>
              </tr>
            ))}
          </tbody>
          <tfoot className="bg-slate-900 text-white font-semibold">
            <tr>
              <Td colSpan={2}>TOTAL</Td>
              <Td align="right" className="tabular-nums border-l border-slate-700">{formatNumber(totals.saldoAwalDebit)}</Td>
              <Td align="right" className="tabular-nums">{formatNumber(totals.saldoAwalKredit)}</Td>
              <Td align="right" className="tabular-nums border-l border-slate-700">{formatNumber(totals.mutasiDebit)}</Td>
              <Td align="right" className="tabular-nums">{formatNumber(totals.mutasiKredit)}</Td>
              <Td align="right" className="tabular-nums border-l border-slate-700">{formatNumber(totals.saldoAkhirDebit)}</Td>
              <Td align="right" className="tabular-nums">{formatNumber(totals.saldoAkhirKredit)}</Td>
              <Td align="right" className="tabular-nums border-l border-slate-700">{formatNumber(totals.labaRugiDebit)}</Td>
              <Td align="right" className="tabular-nums">{formatNumber(totals.labaRugiKredit)}</Td>
              <Td align="right" className="tabular-nums border-l border-slate-700">{formatNumber(totals.neracaDebit)}</Td>
              <Td align="right" className="tabular-nums">{formatNumber(totals.neracaKredit)}</Td>
            </tr>
            <tr className="bg-slate-800 text-slate-100 font-medium">
              <Td colSpan={2} className="text-[11px]">Laba (Rugi) Bersih — jurnal penutup</Td>
              <Td align="right" className="border-l border-slate-700" />
              <Td align="right" />
              <Td align="right" className="border-l border-slate-700" />
              <Td align="right" />
              <Td align="right" className="border-l border-slate-700" />
              <Td align="right" />
              <Td align="right" className="border-l border-slate-700" />
              <Td align="right" />
              <Td align="right" className="tabular-nums border-l border-slate-700">{labaRugiBersih < 0 ? formatNumber(-labaRugiBersih) : ''}</Td>
              <Td align="right" className="tabular-nums">{labaRugiBersih > 0 ? formatNumber(labaRugiBersih) : ''}</Td>
            </tr>
            <tr className="bg-emerald-900 text-white">
              <Td colSpan={2} className="text-[11px] uppercase tracking-wide">Total setelah penutup</Td>
              <Td align="right" className="border-l border-emerald-700" />
              <Td align="right" />
              <Td align="right" className="border-l border-emerald-700" />
              <Td align="right" />
              <Td align="right" className="border-l border-emerald-700" />
              <Td align="right" />
              <Td align="right" className="border-l border-emerald-700" />
              <Td align="right" />
              <Td align="right" className="tabular-nums border-l border-emerald-700">{formatNumber(neracaDebitSetelahPenutup)}</Td>
              <Td align="right" className="tabular-nums">{formatNumber(neracaKreditSetelahPenutup)}</Td>
            </tr>
          </tfoot>
        </table>
      </SectionCard>
    </div>
  );
};

// ---------------------------------------------------------------------------
// 11. LABA RUGI
// ---------------------------------------------------------------------------
const LabaRugiSheet: React.FC<{ config: AccountingConfig; journals: import('../../types.ts').JournalEntry[] } & PeriodProps> = ({
  config,
  journals,
  dari,
  sampai,
  setDari,
  setSampai,
}) => {
  const report = useMemo(() => buildLabaRugi(journals, config), [journals, config]);

  function handleExport() {
    const rows: (string | number)[][] = [];
    const push = (label: string, value: number) => rows.push([label, value]);
    for (const l of report.pendapatan) push(`${l.coaKode} ${l.coaNama}`, l.nominal);
    push('TOTAL PENDAPATAN', report.totalPendapatan);
    for (const l of report.hpp) push(`${l.coaKode} ${l.coaNama}`, l.nominal);
    push('TOTAL HPP', report.totalHpp);
    push('LABA KOTOR', report.labaKotor);
    for (const l of report.biaya) push(`${l.coaKode} ${l.coaNama}`, l.nominal);
    push('TOTAL BIAYA OPERASIONAL', report.totalBiaya);
    push('LABA OPERASIONAL', report.labaOperasional);
    for (const l of report.pendapatanLain) push(`${l.coaKode} ${l.coaNama}`, l.nominal);
    push('TOTAL PENDAPATAN LAIN', report.totalPendapatanLain);
    for (const l of report.biayaLain) push(`${l.coaKode} ${l.coaNama}`, l.nominal);
    push('TOTAL BIAYA LAIN', report.totalBiayaLain);
    push('LABA SEBELUM PAJAK', report.labaSebelumPajak);
    push(`ESTIMASI PPh BADAN (${config.fiscal?.tarifPphBadan ?? 22}%)`, -report.estimasiPph);
    push('LABA SETELAH PAJAK', report.labaSetelahPajak);
    exportCsv(`laba-rugi-${dari || 'awal'}-${sampai || 'akhir'}.csv`, ['Keterangan', 'Nominal'], rows);
  }

  const Section: React.FC<{ title: string; lines: { coaKode: string; coaNama: string; nominal: number }[]; total: number; tone?: string }> = ({
    title,
    lines,
    total,
    tone = 'text-slate-900',
  }) => (
    <div>
      <div className="px-4 py-2 bg-slate-50 border-y border-slate-100 text-[10px] font-bold uppercase tracking-wide text-slate-500">
        {title}
      </div>
      <table className="w-full text-xs">
        <tbody className="divide-y divide-slate-50">
          {lines.length === 0 && (
            <tr>
              <td colSpan={2} className="px-4 py-3 text-slate-400 text-[11px]">
                Tidak ada transaksi.
              </td>
            </tr>
          )}
          {lines.map((l) => (
            <tr key={l.coaKode} className="hover:bg-slate-50">
              <Td className="text-slate-700">
                <span className="font-mono text-[10px] text-slate-400 mr-2">{l.coaKode}</span>
                {l.coaNama}
              </Td>
              <Td align="right" className="tabular-nums">{formatNumber(l.nominal)}</Td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className={`border-t border-slate-200 font-bold ${tone}`}>
            <Td>Total {title}</Td>
            <Td align="right" className="tabular-nums">{formatNumber(total)}</Td>
          </tr>
        </tfoot>
      </table>
    </div>
  );

  const SummaryRow: React.FC<{ label: string; value: number; strong?: boolean; tone?: string }> = ({ label, value, strong, tone }) => (
    <div className={`flex items-center justify-between px-4 py-2.5 border-t border-slate-200 ${strong ? 'bg-slate-50' : ''}`}>
      <span className={`text-xs ${strong ? 'font-bold text-slate-900' : 'font-semibold text-slate-600'}`}>{label}</span>
      <span className={`text-xs tabular-nums font-bold ${tone ?? 'text-slate-900'}`}>{formatNumber(value)}</span>
    </div>
  );

  return (
    <div className="space-y-4">
      <AccountingPageHeader
        no="11"
        title="Laba Rugi"
        subtitle="Laporan komersial — pendapatan, HPP, biaya operasional & hasil usaha"
        actions={
          <button type="button" className={btnGhost} onClick={handleExport}>
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
        }
      />

      <AccountingFilterBar onReset={() => { setDari(yearStartIso()); setSampai(todayIso()); }}>
        <PeriodFilter dari={dari} sampai={sampai} setDari={setDari} setSampai={setSampai} />
      </AccountingFilterBar>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <StatCard label="Pendapatan" value={formatRupiah(report.totalPendapatan)} tone="blue" />
        <StatCard label="HPP" value={formatRupiah(report.totalHpp)} tone="amber" />
        <StatCard label="Laba Kotor" value={formatRupiah(report.labaKotor)} tone={report.labaKotor >= 0 ? 'emerald' : 'rose'} />
        <StatCard label="Laba Operasional" value={formatRupiah(report.labaOperasional)} tone={report.labaOperasional >= 0 ? 'emerald' : 'rose'} />
        <StatCard label="Laba Setelah Pajak" value={formatRupiah(report.labaSetelahPajak)} tone={report.labaSetelahPajak >= 0 ? 'emerald' : 'rose'} />
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100">
          <h2 className="text-sm font-bold text-slate-900">Laporan Laba Rugi</h2>
          <p className="text-[11px] text-slate-500 mt-0.5">{periodLabel(dari, sampai)}</p>
        </div>
        <Section title="Pendapatan" lines={report.pendapatan} total={report.totalPendapatan} tone="text-blue-800" />
        <Section title="Harga Pokok Penjualan" lines={report.hpp} total={report.totalHpp} tone="text-amber-800" />
        <SummaryRow label="LABA KOTOR" value={report.labaKotor} strong />
        <Section title="Biaya Operasional" lines={report.biaya} total={report.totalBiaya} tone="text-rose-800" />
        <SummaryRow label="LABA OPERASIONAL" value={report.labaOperasional} strong />
        <Section title="Pendapatan Lain-lain" lines={report.pendapatanLain} total={report.totalPendapatanLain} tone="text-blue-800" />
        <Section title="Biaya Lain-lain" lines={report.biayaLain} total={report.totalBiayaLain} tone="text-rose-800" />
        <SummaryRow label="LABA SEBELUM PAJAK" value={report.labaSebelumPajak} strong />
        <SummaryRow label={`Estimasi PPh Badan (${config.fiscal?.tarifPphBadan ?? 22}%)`} value={-report.estimasiPph} />
        <SummaryRow
          label="LABA SETELAH PAJAK"
          value={report.labaSetelahPajak}
          strong
          tone={report.labaSetelahPajak >= 0 ? 'text-emerald-700' : 'text-rose-700'}
        />
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// 12. NERACA
// ---------------------------------------------------------------------------
const NeracaSheet: React.FC<{ config: AccountingConfig; journals: import('../../types.ts').JournalEntry[] } & PeriodProps> = ({
  config,
  journals,
  dari,
  sampai,
  setDari,
  setSampai,
}) => {
  const report = useMemo(() => buildNeraca(journals, config), [journals, config]);
  const saldoAwalTidakSeimbang = useMemo(() => {
    const coa = config.coa;
    const debit = coa
      .filter((a) => a.saldoNormal === 'DEBIT')
      .reduce((s, a) => s + (Number(a.saldoAwal) || 0), 0);
    const kredit = coa
      .filter((a) => a.saldoNormal === 'KREDIT')
      .reduce((s, a) => s + (Number(a.saldoAwal) || 0), 0);
    return debit - kredit;
  }, [config.coa]);

  function handleExport() {
    const rows: (string | number)[][] = [];
    const push = (label: string, value: number) => rows.push([label, value]);
    push('ASET LANCAR', report.asetLancar.total);
    for (const l of report.asetLancar.lines) push(`  ${l.coaKode} ${l.coaNama}`, l.nominal);
    push('ASET TETAP', report.asetTetap.total);
    for (const l of report.asetTetap.lines) push(`  ${l.coaKode} ${l.coaNama}`, l.nominal);
    push('TOTAL ASET', report.totalAset);
    push('KEWAJIBAN', report.totalKewajiban);
    for (const l of report.kewajiban.lines) push(`  ${l.coaKode} ${l.coaNama}`, l.nominal);
    push('EKUITAS', report.totalEkuitas);
    for (const l of report.ekuitas.lines) push(`  ${l.coaKode} ${l.coaNama}`, l.nominal);
    push('  Laba Tahun Berjalan', report.labaBerjalan);
    push('TOTAL KEWAJIBAN & EKUITAS', report.totalKewajibanEkuitas);
    exportCsv(`neraca-${sampai || 'akhir'}.csv`, ['Keterangan', 'Nominal'], rows);
  }

  const Block: React.FC<{ title: string; lines: { coaKode: string; coaNama: string; nominal: number }[]; total: number }> = ({ title, lines, total }) => (
    <div>
      <div className="px-4 py-2 bg-slate-50 border-y border-slate-100 text-[10px] font-bold uppercase tracking-wide text-slate-500">
        {title}
      </div>
      <table className="w-full text-xs">
        <tbody className="divide-y divide-slate-50">
          {lines.length === 0 && (
            <tr>
              <td colSpan={2} className="px-4 py-3 text-slate-400 text-[11px]">Tidak ada saldo.</td>
            </tr>
          )}
          {lines.map((l) => (
            <tr key={l.coaKode} className="hover:bg-slate-50">
              <Td className="text-slate-700">
                <span className="font-mono text-[10px] text-slate-400 mr-2">{l.coaKode}</span>
                {l.coaNama}
              </Td>
              <Td align="right" className="tabular-nums">{formatNumber(l.nominal)}</Td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-slate-200 font-bold text-slate-900">
            <Td>Total {title}</Td>
            <Td align="right" className="tabular-nums">{formatNumber(total)}</Td>
          </tr>
        </tfoot>
      </table>
    </div>
  );

  return (
    <div className="space-y-4">
      <AccountingPageHeader
        no="12"
        title="Neraca"
        subtitle="Posisi keuangan — aset, kewajiban dan ekuitas"
        actions={
          <button type="button" className={btnGhost} onClick={handleExport}>
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
        }
      />

      <AccountingFilterBar onReset={() => { setDari(yearStartIso()); setSampai(todayIso()); }}>
        <PeriodFilter dari={dari} sampai={sampai} setDari={setDari} setSampai={setSampai} />
      </AccountingFilterBar>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Total Aset" value={formatRupiah(report.totalAset)} tone="blue" />
        <StatCard label="Total Kewajiban" value={formatRupiah(report.totalKewajiban)} tone="amber" />
        <StatCard label="Total Ekuitas" value={formatRupiah(report.totalEkuitas)} tone="emerald" />
        <StatCard
          label="Selisih (harus 0)"
          value={formatRupiah(report.selisih)}
          tone={Math.abs(report.selisih) < 0.01 ? 'emerald' : 'rose'}
          hint={
            Math.abs(report.selisih) < 0.01
              ? 'Neraca seimbang'
              : Math.abs(report.selisih - saldoAwalTidakSeimbang) < 0.01
                ? 'Neraca seimbang; selisih berasal dari saldo awal COA yang tidak balance'
                : 'Periksa jurnal belum seimbang'
          }
        />
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100">
            <h2 className="text-sm font-bold text-slate-900">ASET</h2>
            <p className="text-[11px] text-slate-500 mt-0.5">Posisi per {sampai || 'akhir periode'}</p>
          </div>
          <Block title="ASET LANCAR" lines={report.asetLancar.lines} total={report.asetLancar.total} />
          <Block title="ASET TETAP" lines={report.asetTetap.lines} total={report.asetTetap.total} />
          <div className="flex items-center justify-between px-4 py-3 border-t-2 border-slate-900 bg-slate-50">
            <span className="text-xs font-bold text-slate-900">TOTAL ASET</span>
            <span className="text-sm font-bold tabular-nums text-slate-900">{formatNumber(report.totalAset)}</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100">
            <h2 className="text-sm font-bold text-slate-900">KEWAJIBAN & EKUITAS</h2>
            <p className="text-[11px] text-slate-500 mt-0.5">Posisi per {sampai || 'akhir periode'}</p>
          </div>
          <Block title="KEWAJIBAN" lines={report.kewajiban.lines} total={report.totalKewajiban} />
          <Block title="EKUITAS" lines={report.ekuitas.lines} total={report.ekuitas.total} />
          <table className="w-full text-xs">
            <tbody>
              <tr className="border-t border-slate-100">
                <Td className="text-slate-700">Laba Tahun Berjalan</Td>
                <Td align="right" className="tabular-nums">{formatNumber(report.labaBerjalan)}</Td>
              </tr>
            </tbody>
            <tfoot>
              <tr className="border-t border-slate-200 font-bold text-slate-900">
                <Td>Total Ekuitas</Td>
                <Td align="right" className="tabular-nums">{formatNumber(report.totalEkuitas)}</Td>
              </tr>
            </tfoot>
          </table>
          <div className="flex items-center justify-between px-4 py-3 border-t-2 border-slate-900 bg-slate-50">
            <span className="text-xs font-bold text-slate-900">TOTAL KEWAJIBAN & EKUITAS</span>
            <span className="text-sm font-bold tabular-nums text-slate-900">{formatNumber(report.totalKewajibanEkuitas)}</span>
          </div>
        </div>
      </div>
    </div>
  );
};




// ---------------------------------------------------------------------------
// 13. REKONSILIASI FISKAL
// ---------------------------------------------------------------------------
const RekonsiliasiFiskalSheet: React.FC<{ config: AccountingConfig; journals: import('../../types.ts').JournalEntry[] } & PeriodProps> = ({
  config,
  journals,
  dari,
  sampai,
  setDari,
  setSampai,
}) => {
  const report = useMemo(() => buildRekonsiliasiFiskal(journals, config), [journals, config]);
  const [jenisFilter, setJenisFilter] = useState('SEMUA');
  const [search, setSearch] = useState('');

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return report.rows.filter((r) => {
      if (jenisFilter !== 'SEMUA' && r.jenis !== jenisFilter) return false;
      if (!q) return true;
      return [r.nama, r.coaKode, r.coaNama, r.keterangan].join(' ').toLowerCase().includes(q);
    });
  }, [report.rows, jenisFilter, search]);

  const totalKoreksi = useMemo(() => rows.reduce((s, r) => s + r.koreksi, 0), [rows]);

  function handleExport() {
    exportCsv(
      `rekonsiliasi-fiskal-${config.fiscal?.tahunPajak ?? ''}.csv`,
      ['Nama Koreksi', 'Jenis', 'Kode Akun', 'Nama Akun', 'Komersial', 'Koreksi', 'Fiskal', 'Keterangan'],
      [
        ...rows.map((r) => [r.nama, r.jenis, r.coaKode, r.coaNama, r.komersial, r.koreksi, r.fiskal, r.keterangan]),
        ['LABA KOMERSIAL', '', '', '', report.labaKomersial, totalKoreksi, report.labaFiskal, ''],
        ['PPh Badan', '', '', '', report.labaFiskal, report.tarifPphBadan, report.pphBadan, ''],
        ['PPh Kurang Bayar', '', '', '', report.kreditPajak, '', report.pphKurangBayar, ''],
      ]
    );
  }

  return (
    <div className="space-y-4">
      <AccountingPageHeader
        no="13"
        title="Rekonsiliasi Fiskal"
        subtitle={`Koreksi fiskal tahun pajak ${config.fiscal?.tahunPajak ?? '-'} — dari laba komersial ke laba fiskal`}
        actions={
          <button type="button" className={btnGhost} onClick={handleExport}>
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
        }
      />

      <AccountingFilterBar
        onReset={() => {
          setDari(yearStartIso());
          setSampai(todayIso());
          setJenisFilter('SEMUA');
          setSearch('');
        }}
      >
        <PeriodFilter dari={dari} sampai={sampai} setDari={setDari} setSampai={setSampai} />
        <SelectFilter
          label="Jenis Koreksi"
          value={jenisFilter}
          onChange={setJenisFilter}
          width="w-48"
          options={[
            { value: 'SEMUA', label: 'Semua Koreksi' },
            { value: 'KOREKSI_POSITIF', label: 'Koreksi Positif' },
            { value: 'KOREKSI_NEGATIF', label: 'Koreksi Negatif' },
          ]}
        />
        <SearchFilter value={search} onChange={setSearch} placeholder="Cari nama koreksi / akun…" width="w-56" />
      </AccountingFilterBar>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Laba Komersial" value={formatRupiah(report.labaKomersial)} tone="blue" />
        <StatCard label="Koreksi Positif" value={formatRupiah(report.totalKoreksiPositif)} tone="amber" />
        <StatCard label="Koreksi Negatif" value={formatRupiah(report.totalKoreksiNegatif)} tone="rose" />
        <StatCard label="Laba Fiskal" value={formatRupiah(report.labaFiskal)} tone="emerald" />
      </div>

      <SectionCard title="Koreksi Fiskal" subtitle="Pemetaan akun & nominal koreksi dapat dikustomisasi di menu Pengaturan Struktur">
        <table className="w-full text-xs">
          <thead className="bg-slate-50 text-slate-600 font-semibold uppercase text-[10px] tracking-wide">
            <tr>
              <Th>Nama Koreksi</Th>
              <Th>Jenis</Th>
              <Th>Akun</Th>
              <Th align="right">Komersial</Th>
              <Th align="right">Koreksi</Th>
              <Th align="right">Fiskal</Th>
              <Th>Keterangan</Th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 && <EmptyRow colSpan={7} message="Belum ada koreksi fiskal terdaftar." />}
            {rows.map((r) => (
              <tr key={r.id} className="hover:bg-slate-50">
                <Td className="font-semibold text-slate-800">{r.nama}</Td>
                <Td>
                  <span
                    className={`inline-block px-2 py-0.5 rounded-full border text-[10px] font-semibold ${
                      r.jenis === 'KOREKSI_POSITIF'
                        ? 'bg-amber-50 text-amber-700 border-amber-200'
                        : 'bg-sky-50 text-sky-700 border-sky-200'
                    }`}
                  >
                    {r.jenis === 'KOREKSI_POSITIF' ? 'POSITIF' : 'NEGATIF'}
                  </span>
                </Td>
                <Td className="text-slate-500">
                  <span className="font-mono text-[10px] mr-1.5">{r.coaKode}</span>
                  {r.coaNama}
                </Td>
                <Td align="right" className="tabular-nums">{formatNumber(r.komersial)}</Td>
                <Td align="right" className="tabular-nums">{formatNumber(r.koreksi)}</Td>
                <Td align="right" className="tabular-nums font-semibold">{formatNumber(r.fiskal)}</Td>
                <Td className="text-slate-500">{r.keterangan}</Td>
              </tr>
            ))}
          </tbody>
          <tfoot className="bg-slate-50 font-bold text-slate-900">
            <tr className="border-t border-slate-200">
              <Td colSpan={3}>TOTAL</Td>
              <Td align="right" className="tabular-nums">{formatNumber(report.labaKomersial)}</Td>
              <Td align="right" className="tabular-nums">{formatNumber(totalKoreksi)}</Td>
              <Td align="right" className="tabular-nums">{formatNumber(report.labaFiskal)}</Td>
              <Td />
            </tr>
          </tfoot>
        </table>
      </SectionCard>

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden lg:col-span-2">
          <div className="px-4 py-3 border-b border-slate-100">
            <h2 className="text-sm font-bold text-slate-900">Perhitungan PPh Badan</h2>
          </div>
          <table className="w-full text-xs">
            <tbody className="divide-y divide-slate-50">
              <tr>
                <Td className="text-slate-700">Laba Komersial (sebelum pajak)</Td>
                <Td align="right" className="tabular-nums">{formatNumber(report.labaKomersial)}</Td>
              </tr>
              <tr>
                <Td className="text-slate-700">Koreksi Fiskal Positif</Td>
                <Td align="right" className="tabular-nums">{formatNumber(report.totalKoreksiPositif)}</Td>
              </tr>
              <tr>
                <Td className="text-slate-700">Koreksi Fiskal Negatif</Td>
                <Td align="right" className="tabular-nums">{formatNumber(report.totalKoreksiNegatif)}</Td>
              </tr>
              <tr className="bg-slate-50 font-bold">
                <Td>Laba Fiskal (Penghasilan Kena Pajak)</Td>
                <Td align="right" className="tabular-nums">{formatNumber(report.labaFiskal)}</Td>
              </tr>
              <tr>
                <Td className="text-slate-700">Tarif PPh Badan</Td>
                <Td align="right" className="tabular-nums">{formatNumber(report.tarifPphBadan, 2)}%</Td>
              </tr>
              <tr className="bg-slate-50 font-bold">
                <Td>PPh Badan Terutang</Td>
                <Td align="right" className="tabular-nums">{formatNumber(report.pphBadan)}</Td>
              </tr>
              <tr>
                <Td className="text-slate-700">Kredit Pajak (PPh 25 dibayar)</Td>
                <Td align="right" className="tabular-nums">{formatNumber(report.kreditPajak)}</Td>
              </tr>
              <tr className="font-bold text-rose-700">
                <Td>PPh Kurang Bayar (PPh 29)</Td>
                <Td align="right" className="tabular-nums">{formatNumber(report.pphKurangBayar)}</Td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100">
            <h2 className="text-sm font-bold text-slate-900">Ringkasan</h2>
          </div>
          <div className="p-4 space-y-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Tahun Pajak</p>
              <p className="text-sm font-bold text-slate-900">{config.fiscal?.tahunPajak ?? '-'}</p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Metode HPP</p>
              <p className="text-sm font-bold text-slate-900">{config.fiscal?.metodeHpp ?? '-'}</p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Tarif PPN</p>
              <p className="text-sm font-bold text-slate-900">{config.fiscal?.ppnTarif ?? 11}%</p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Jumlah Baris Koreksi</p>
              <p className="text-sm font-bold text-slate-900">{rows.length}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// 14. LAPORAN PAJAK
// ---------------------------------------------------------------------------
const LaporanPajakSheet: React.FC<{ config: AccountingConfig; journals: import('../../types.ts').JournalEntry[] } & PeriodProps> = ({
  config,
  journals,
  dari,
  sampai,
  setDari,
  setSampai,
}) => {
  const report = useMemo(() => buildLaporanPajak(journals, config), [journals, config]);
  const [jenisFilter, setJenisFilter] = useState('SEMUA');
  const [search, setSearch] = useState('');

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return report.rows.filter((r) => {
      if (jenisFilter !== 'SEMUA' && r.jenis !== jenisFilter) return false;
      if (!q) return true;
      return [r.kode, r.nama, r.coaKode, r.coaNama].join(' ').toLowerCase().includes(q);
    });
  }, [report.rows, jenisFilter, search]);

  const totalNilai = useMemo(() => rows.reduce((s, r) => s + r.nilai, 0), [rows]);

  function handleExport() {
    exportCsv(
      `laporan-pajak-${dari || 'awal'}-${sampai || 'akhir'}.csv`,
      ['Kode', 'Nama Pajak', 'Jenis', 'Tarif %', 'Akun', 'Dasar Pengenaan', 'Nilai Pajak'],
      rows.map((r) => [r.kode, r.nama, r.jenis, r.tarif, `${r.coaKode} ${r.coaNama}`, r.dasarPengenaan, r.nilai])
    );
  }

  return (
    <div className="space-y-4">
      <AccountingPageHeader
        no="14"
        title="Laporan Pajak"
        subtitle="Perhitungan PPN & PPh — profil pajak dapat dikustomisasi di Pengaturan Struktur"
        actions={
          <button type="button" className={btnGhost} onClick={handleExport}>
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
        }
      />

      <AccountingFilterBar
        onReset={() => {
          setDari(yearStartIso());
          setSampai(todayIso());
          setJenisFilter('SEMUA');
          setSearch('');
        }}
      >
        <PeriodFilter dari={dari} sampai={sampai} setDari={setDari} setSampai={setSampai} />
        <SelectFilter
          label="Jenis Pajak"
          value={jenisFilter}
          onChange={setJenisFilter}
          width="w-56"
          options={[
            { value: 'SEMUA', label: 'Semua Jenis' },
            { value: 'PPN_KELUARAN', label: 'PPN Keluaran' },
            { value: 'PPN_MASUKAN', label: 'PPN Masukan' },
            { value: 'PPH_23_DIPUNGUT', label: 'PPh 23 Dipungut' },
            { value: 'PPH_23_DIPOTONG', label: 'PPh 23 Dipotong' },
            { value: 'PPH_21', label: 'PPh 21' },
            { value: 'PPH_4_2', label: 'PPh 4(2)' },
            { value: 'PPH_25', label: 'PPh 25' },
            { value: 'PPH_29', label: 'PPh 29' },
          ]}
        />
        <SearchFilter value={search} onChange={setSearch} placeholder="Cari kode / nama pajak…" width="w-56" />
      </AccountingFilterBar>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <StatCard label="PPN Keluaran" value={formatRupiah(report.ppnKeluaran)} tone="blue" />
        <StatCard label="PPN Masukan" value={formatRupiah(report.ppnMasukan)} tone="amber" />
        <StatCard label="PPN Kurang Bayar" value={formatRupiah(report.ppnKurangBayar)} tone="rose" />
        <StatCard label="PPh Dipungut" value={formatRupiah(report.pphDipungut)} tone="emerald" />
        <StatCard label="Total Setoran" value={formatRupiah(report.totalSetoran)} tone="rose" />
      </div>

      <SectionCard title="Daftar Perhitungan Pajak" subtitle={periodLabel(dari, sampai)}>
        <table className="w-full text-xs">
          <thead className="bg-slate-50 text-slate-600 font-semibold uppercase text-[10px] tracking-wide">
            <tr>
              <Th>Kode</Th>
              <Th>Nama Pajak</Th>
              <Th>Jenis</Th>
              <Th align="right">Tarif</Th>
              <Th>Akun Pajak</Th>
              <Th align="right">Dasar Pengenaan</Th>
              <Th align="right">Nilai Pajak</Th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 && <EmptyRow colSpan={7} message="Belum ada profil pajak terdaftar." />}
            {rows.map((r) => (
              <tr key={r.kode} className="hover:bg-slate-50">
                <Td className="font-mono text-[11px] font-semibold text-slate-700">{r.kode}</Td>
                <Td className="text-slate-800">{r.nama}</Td>
                <Td>
                  <span className="inline-block px-2 py-0.5 rounded-full border border-slate-200 bg-slate-100 text-slate-600 text-[10px] font-semibold">
                    {r.jenis.replace(/_/g, ' ')}
                  </span>
                </Td>
                <Td align="right" className="tabular-nums">{formatNumber(r.tarif, 2)}%</Td>
                <Td className="text-slate-500">
                  <span className="font-mono text-[10px] mr-1.5">{r.coaKode}</span>
                  {r.coaNama}
                </Td>
                <Td align="right" className="tabular-nums">{formatNumber(r.dasarPengenaan)}</Td>
                <Td align="right" className="tabular-nums font-semibold">{formatNumber(r.nilai)}</Td>
              </tr>
            ))}
          </tbody>
          <tfoot className="bg-slate-50 font-bold text-slate-900">
            <tr className="border-t border-slate-200">
              <Td colSpan={6}>TOTAL NILAI PAJAK</Td>
              <Td align="right" className="tabular-nums">{formatNumber(totalNilai)}</Td>
            </tr>
          </tfoot>
        </table>
      </SectionCard>

      <div className="grid lg:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100">
            <h2 className="text-sm font-bold text-slate-900">Rekap PPN</h2>
            <p className="text-[11px] text-slate-500 mt-0.5">Periode masa pajak</p>
          </div>
          <table className="w-full text-xs">
            <tbody className="divide-y divide-slate-50">
              <tr>
                <Td className="text-slate-700">PPN Keluaran</Td>
                <Td align="right" className="tabular-nums">{formatNumber(report.ppnKeluaran)}</Td>
              </tr>
              <tr>
                <Td className="text-slate-700">PPN Masukan</Td>
                <Td align="right" className="tabular-nums">{formatNumber(report.ppnMasukan)}</Td>
              </tr>
              <tr className="bg-slate-50 font-bold text-rose-700">
                <Td>PPN Kurang / Lebih Bayar</Td>
                <Td align="right" className="tabular-nums">{formatNumber(report.ppnKurangBayar)}</Td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100">
            <h2 className="text-sm font-bold text-slate-900">Rekap PPh</h2>
            <p className="text-[11px] text-slate-500 mt-0.5">Pemotongan & pemungutan</p>
          </div>
          <table className="w-full text-xs">
            <tbody className="divide-y divide-slate-50">
              <tr>
                <Td className="text-slate-700">PPh 23 Dipungut</Td>
                <Td align="right" className="tabular-nums">{formatNumber(report.pphDipungut)}</Td>
              </tr>
              <tr>
                <Td className="text-slate-700">PPh 23 Dipotong</Td>
                <Td align="right" className="tabular-nums">{formatNumber(report.pphDipotong)}</Td>
              </tr>
              <tr>
                <Td className="text-slate-700">PPh 21</Td>
                <Td align="right" className="tabular-nums">{formatNumber(report.pph21)}</Td>
              </tr>
              <tr>
                <Td className="text-slate-700">PPh 4(2)</Td>
                <Td align="right" className="tabular-nums">{formatNumber(report.pph4_2)}</Td>
              </tr>
              <tr>
                <Td className="text-slate-700">PPh 25</Td>
                <Td align="right" className="tabular-nums">{formatNumber(report.pph25)}</Td>
              </tr>
              <tr>
                <Td className="text-slate-700">PPh 29</Td>
                <Td align="right" className="tabular-nums">{formatNumber(report.pph29)}</Td>
              </tr>
              <tr className="bg-slate-50 font-bold">
                <Td>Total Setoran Pajak</Td>
                <Td align="right" className="tabular-nums">{formatNumber(report.totalSetoran)}</Td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
