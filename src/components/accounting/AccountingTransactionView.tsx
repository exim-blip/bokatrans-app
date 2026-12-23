import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, Download, Eye, Plus, Trash2 } from 'lucide-react';
import type {
  AccountingConfig,
  CashBankJenis,
  CashBankTransaction,
  CmsSettings,
  CrudPermission,
  InvoiceRecord,
} from '../../types.ts';
import { resolveInvoiceRecordKind } from '../../utils/formatters.ts';
import {
  buildAllJournals,
  buildSalesJournal,
  buildPurchaseJournal,
  buildCashBankJournal,
  isKasBankCoa,
  nextCashBankNumber,
  sortCoa,
  sumDebit,
  sumKredit,
  isBalanced,
} from '../../utils/accounting.ts';
import { FinanceInvoiceView } from '../FinanceInvoiceView.tsx';
import {
  AccountingFilterBar,
  AccountingModal,
  AccountingPageHeader,
  CoaSelect,
  EmptyRow,
  Field,
  SearchFilter,
  SectionCard,
  SelectFilter,
  StatCard,
  Td,
  Th,
  btnGhost,
  btnPrimary,
  exportCsv,
  formatNumber,
  formatRupiah,
  inputClass,
  labelClass,
  replaceById,
  selectClass,
  todayIso,
} from './AccountingUi.tsx';

type TransactionSheet = 'acc_sales_invoice' | 'acc_purchase_invoice' | 'acc_kas_bank';

interface AccountingTransactionViewProps {
  sheet: TransactionSheet;
  config: AccountingConfig;
  settings: CmsSettings;
  shipments: import('../../types.ts').Shipment[];
  planShipments?: import('../../types.ts').PlanShipment[];
  alamatPenagihan: import('../../types.ts').AlamatPenagihan[];
  alamatGudang?: import('../../types.ts').AlamatGudang[];
  invoices: InvoiceRecord[];
  currentUserName: string;
  generatorCrud: CrudPermission;
  listCrud: CrudPermission;
  crud: CrudPermission;
  onSaveInvoices: (
    nextItems: InvoiceRecord[],
    nextShipments: import('../../types.ts').Shipment[] | undefined,
    action: 'CREATE' | 'UPDATE' | 'DELETE',
    details: string
  ) => Promise<void>;
  onSaveTaxOptions: (nextTaxOptions: import('../../types.ts').InvoiceTaxOptions) => Promise<void>;
  onSaveNoteOptions: (nextNoteOptions: import('../../types.ts').InvoiceNoteOptions) => Promise<void>;
  onSaveServiceOptions: (nextServiceOptions: import('../../types.ts').InvoiceServiceOptions) => Promise<void>;
  onSwitchMode?: (mode: 'generator' | 'list') => void;
  onSaveCashBank: (
    next: CashBankTransaction[],
    action: 'CREATE' | 'UPDATE' | 'DELETE',
    details: string
  ) => Promise<void>;
}

export const AccountingTransactionView: React.FC<AccountingTransactionViewProps> = (props) => {
  const { sheet, config, invoices, crud, onSaveCashBank } = props;
  // Tab Penjualan/Pembelian vs Rekap-nya dikelola lokal di dalam sheet Accounting
  // supaya tombol "+ Buat ... Baru" dan tab Rekap tetap berfungsi di sini.
  const [invoiceMode, setInvoiceMode] = useState<'generator' | 'list'>('list');

  if (sheet === 'acc_sales_invoice' || sheet === 'acc_purchase_invoice') {
    const isSales = sheet === 'acc_sales_invoice';
    const variant = isSales ? 'SALE' : 'PURCHASE';
    return (
      <div className="space-y-4">
        {/* Header halaman sheet Accounting: hanya untuk layar, tidak ikut tercetak
            bersama dokumen invoice di dalam FinanceInvoiceView. */}
        <div className="no-print bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 inline-flex items-center justify-center w-8 h-8 rounded-lg bg-slate-900 text-white font-mono text-[11px] font-bold shrink-0">
              {isSales ? '04' : '05'}
            </span>
            <div>
              <h1 className="font-display text-xl font-bold text-slate-900 tracking-tight">
                {isSales ? 'Sales Invoice' : 'Purchase Invoice'}
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                {isSales
                  ? 'Tagihan pelanggan — sumber otomatis jurnal piutang & pendapatan'
                  : 'Tagihan vendor — sumber otomatis jurnal HPP, PPN masukan & hutang'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <StatCard
              label={isSales ? 'Total Invoice Penjualan' : 'Total Invoice Pembelian'}
              value={String(
                invoices.filter((i) => resolveInvoiceRecordKind(i) === variant).length
              )}
              tone={isSales ? 'blue' : 'amber'}
            />
            <StatCard
              label="Belum Lunas"
              value={String(
                invoices.filter(
                  (i) => resolveInvoiceRecordKind(i) === variant && i.status !== 'PAID'
                ).length
              )}
              tone="rose"
            />
          </div>
        </div>
        <FinanceInvoiceView
          mode={invoiceMode}
          variant={variant}
          settings={props.settings}
          shipments={props.shipments}
          planShipments={props.planShipments}
          alamatPenagihan={props.alamatPenagihan}
          alamatGudang={props.alamatGudang}
          invoices={props.invoices}
          currentUserName={props.currentUserName}
          generatorCrud={props.generatorCrud}
          listCrud={props.listCrud}
          onSaveInvoices={props.onSaveInvoices}
          onSaveTaxOptions={props.onSaveTaxOptions}
          onSaveNoteOptions={props.onSaveNoteOptions}
          onSaveServiceOptions={props.onSaveServiceOptions}
          onSwitchMode={setInvoiceMode}
        />
      </div>
    );
  }

  return <KasBankSheet config={config} crud={crud} onSave={onSaveCashBank} />;
};

// ---------------------------------------------------------------------------
// 06. KAS & BANK
// ---------------------------------------------------------------------------
const KasBankSheet: React.FC<{
  config: AccountingConfig;
  crud: CrudPermission;
  onSave: (
    next: CashBankTransaction[],
    action: 'CREATE' | 'UPDATE' | 'DELETE',
    details: string
  ) => Promise<void>;
}> = ({ config, crud, onSave }) => {
  const [search, setSearch] = useState('');
  const [jenisFilter, setJenisFilter] = useState('SEMUA');
  const [akunFilter, setAkunFilter] = useState('SEMUA');
  const [dari, setDari] = useState('');
  const [sampai, setSampai] = useState('');
  const [editing, setEditing] = useState<CashBankTransaction | null>(null);
  const [detail, setDetail] = useState<CashBankTransaction | null>(null);
  const [busy, setBusy] = useState(false);

  const coaOptions = useMemo(
    () => sortCoa(config.coa).map((a) => ({ value: a.kode, label: `${a.kode} — ${a.nama}` })),
    [config.coa]
  );
  const kasBankOptions = useMemo(
    () =>
      sortCoa(config.coa)
        .filter((a) => a.aktif && (isKasBankCoa(a) || a.tipe === 'ASET'))
        .map((a) => ({ value: a.kode, label: `${a.kode} — ${a.nama}` })),
    [config.coa]
  );

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return config.cashBank
      .filter((t) => {
        if (jenisFilter !== 'SEMUA' && t.jenis !== jenisFilter) return false;
        if (akunFilter !== 'SEMUA' && t.coaKode !== akunFilter) return false;
        if (dari && t.tanggal < dari) return false;
        if (sampai && t.tanggal > sampai) return false;
        if (!q) return true;
        return [t.noBukti, t.pihak, t.uraian, t.noInvoice, t.noOrder, t.referensi, t.metode]
          .join(' ')
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => (a.tanggal === b.tanggal ? a.noBukti.localeCompare(b.noBukti) : b.tanggal.localeCompare(a.tanggal)));
  }, [config.cashBank, search, jenisFilter, akunFilter, dari, sampai]);

  const totals = useMemo(() => {
    let masuk = 0;
    let keluar = 0;
    let transfer = 0;
    for (const t of rows) {
      if (t.jenis === 'PENERIMAAN') masuk += t.nominal;
      else if (t.jenis === 'PENGELUARAN') keluar += t.nominal;
      else transfer += t.nominal;
    }
    return { masuk, keluar, transfer, saldo: masuk - keluar };
  }, [rows]);

  function openCreate(jenis: CashBankJenis) {
    const tanggal = todayIso();
    const defaultKas = config.defaultAccounts.kas;
    const defaultBank = config.defaultAccounts.bank;
    setEditing({
      id: `cb-${Date.now()}`,
      noBukti: nextCashBankNumber(config.cashBank, jenis, tanggal),
      tanggal,
      jenis,
      coaKode: jenis === 'PENERIMAAN' ? defaultKas : defaultKas,
      coaNama: '',
      coaTujuanKode: defaultBank,
      coaTujuanNama: '',
      coaLawanKode:
        jenis === 'PENERIMAAN'
          ? config.defaultAccounts.piutangUsaha
          : config.defaultAccounts.biayaOperasional,
      coaLawanNama: '',
      nominal: 0,
      metode: 'Transfer Bank',
      pihak: '',
      noInvoice: '',
      noOrder: '',
      uraian: '',
      referensi: '',
      catatan: '',
      createdBy: '',
      createdAt: `${tanggal}T00:00:00Z`,
      updatedAt: `${tanggal}T00:00:00Z`,
    });
  }

  async function submit() {
    if (!editing) return;
    const exists = config.cashBank.some((t) => t.id === editing.id);
    if (exists ? !crud.update : !crud.create) return;
    if (!editing.uraian.trim() || editing.nominal <= 0) return;
    setBusy(true);
    try {
      await onSave(
        replaceById(config.cashBank, { ...editing, updatedAt: todayIso() }),
        exists ? 'UPDATE' : 'CREATE',
        `${exists ? 'Mengubah' : 'Menambah'} Kas/Bank ${editing.noBukti}`
      );
      setEditing(null);
    } finally {
      setBusy(false);
    }
  }

  async function remove(trx: CashBankTransaction) {
    if (!crud.delete) return;
    if (!window.confirm(`Hapus transaksi ${trx.noBukti}?`)) return;
    setBusy(true);
    try {
      await onSave(
        config.cashBank.filter((t) => t.id !== trx.id),
        'DELETE',
        `Menghapus Kas/Bank ${trx.noBukti}`
      );
    } finally {
      setBusy(false);
    }
  }

  const autoJournals = useMemo(
    () => buildAllJournals({ invoices: [], config }),
    [config]
  );

  return (
    <div className="space-y-4">
      <AccountingPageHeader
        no="06"
        title="Kas & Bank"
        subtitle="Penerimaan dan pembayaran — otomatis membentuk jurnal kas/bank"
        actions={
          <>
            <button
              type="button"
              className={btnGhost}
              onClick={() =>
                exportCsv(
                  'kas-bank.csv',
                  ['No. Bukti', 'Tanggal', 'Jenis', 'Akun Kas/Bank', 'Akun Lawan', 'Nominal', 'Metode', 'Pihak', 'No. Invoice', 'No. JO', 'Uraian'],
                  rows.map((t) => [
                    t.noBukti,
                    t.tanggal,
                    t.jenis,
                    `${t.coaKode} ${t.coaNama}`,
                    t.jenis === 'TRANSFER' ? t.coaTujuanKode ?? '' : t.coaLawanKode ?? '',
                    t.nominal,
                    t.metode,
                    t.pihak,
                    t.noInvoice ?? '',
                    t.noOrder ?? '',
                    t.uraian,
                  ])
                )
              }
            >
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
            {crud.create && (
              <>
                <button type="button" className={btnPrimary} onClick={() => openCreate('PENERIMAAN')}>
                  <Plus className="w-3.5 h-3.5" /> Penerimaan
                </button>
                <button type="button" className={btnPrimary} onClick={() => openCreate('PENGELUARAN')}>
                  <Plus className="w-3.5 h-3.5" /> Pengeluaran
                </button>
                <button type="button" className={btnGhost} onClick={() => openCreate('TRANSFER')}>
                  <ArrowLeftRight className="w-3.5 h-3.5" /> Transfer
                </button>
              </>
            )}
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Total Penerimaan" value={formatRupiah(totals.masuk)} tone="emerald" />
        <StatCard label="Total Pengeluaran" value={formatRupiah(totals.keluar)} tone="rose" />
        <StatCard label="Total Transfer" value={formatRupiah(totals.transfer)} tone="blue" />
        <StatCard label="Arus Kas Bersih" value={formatRupiah(totals.saldo)} tone="slate" />
      </div>

      <AccountingFilterBar
        onReset={() => {
          setSearch('');
          setJenisFilter('SEMUA');
          setAkunFilter('SEMUA');
          setDari('');
          setSampai('');
        }}
      >
        <SearchFilter value={search} onChange={setSearch} placeholder="No. bukti / pihak / uraian…" />
        <SelectFilter
          label="Jenis"
          value={jenisFilter}
          onChange={setJenisFilter}
          options={[
            { value: 'SEMUA', label: 'Semua Jenis' },
            { value: 'PENERIMAAN', label: 'Penerimaan' },
            { value: 'PENGELUARAN', label: 'Pengeluaran' },
            { value: 'TRANSFER', label: 'Transfer' },
          ]}
        />
        <SelectFilter
          label="Akun Kas/Bank"
          value={akunFilter}
          onChange={setAkunFilter}
          width="w-56"
          options={[{ value: 'SEMUA', label: 'Semua Akun' }, ...kasBankOptions]}
        />
        <div className="w-36">
          <label className={labelClass}>Dari Tanggal</label>
          <input type="date" className={selectClass} value={dari} onChange={(e) => setDari(e.target.value)} />
        </div>
        <div className="w-36">
          <label className={labelClass}>Sampai Tanggal</label>
          <input
            type="date"
            className={selectClass}
            value={sampai}
            onChange={(e) => setSampai(e.target.value)}
          />
        </div>
      </AccountingFilterBar>

      <SectionCard title={`Transaksi (${rows.length})`} subtitle="Termasuk jurnal otomatis yang dibentuk dari setiap transaksi">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
            <tr>
              <Th className="w-32">No. Bukti</Th>
              <Th className="w-24">Tanggal</Th>
              <Th align="center" className="w-28">Jenis</Th>
              <Th>Pihak / Uraian</Th>
              <Th className="w-44">Akun Kas/Bank</Th>
              <Th className="w-44">Akun Lawan</Th>
              <Th align="right" className="w-32">Nominal</Th>
              <Th className="w-24">Metode</Th>
              <Th className="w-24">No. JO</Th>
              <Th align="right" className="w-24">Aksi</Th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 && <EmptyRow colSpan={10} message="Belum ada transaksi kas & bank." />}
            {rows.map((t) => (
              <tr key={t.id} className="hover:bg-slate-50">
                <Td className="font-mono font-semibold text-slate-900">{t.noBukti}</Td>
                <Td className="text-slate-600">{t.tanggal}</Td>
                <Td align="center">
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      t.jenis === 'PENERIMAAN'
                        ? 'bg-emerald-50 text-emerald-700'
                        : t.jenis === 'PENGELUARAN'
                          ? 'bg-rose-50 text-rose-700'
                          : 'bg-blue-50 text-blue-700'
                    }`}
                  >
                    {t.jenis}
                  </span>
                </Td>
                <Td>
                  <span className="font-medium text-slate-800">{t.pihak || '-'}</span>
                  <span className="block text-slate-500">{t.uraian}</span>
                </Td>
                <Td className="font-mono text-slate-600">
                  {t.coaKode} {t.coaNama}
                </Td>
                <Td className="font-mono text-slate-600">
                  {t.jenis === 'TRANSFER'
                    ? `${t.coaTujuanKode ?? '-'} ${t.coaTujuanNama ?? ''}`
                    : `${t.coaLawanKode ?? '-'} ${t.coaLawanNama ?? ''}`}
                </Td>
                <Td align="right" className="tabular-nums font-semibold text-slate-900">
                  {formatNumber(t.nominal, 0)}
                </Td>
                <Td className="text-slate-600">{t.metode}</Td>
                <Td className="font-mono text-slate-600">{t.noOrder || '-'}</Td>
                <Td align="right">
                  <div className="flex items-center justify-end gap-1">
                    <button
                      type="button"
                      className="p-1.5 rounded hover:bg-slate-200 text-slate-600 cursor-pointer"
                      onClick={() => setDetail(t)}
                      title="Lihat jurnal"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                    {crud.update && (
                      <button
                        type="button"
                        className="p-1.5 rounded hover:bg-slate-200 text-slate-600 cursor-pointer"
                        onClick={() => setEditing(t)}
                        title="Ubah"
                      >
                        <Plus className="w-3.5 h-3.5 rotate-45" />
                      </button>
                    )}
                    {crud.delete && (
                      <button
                        type="button"
                        className="p-1.5 rounded hover:bg-rose-100 text-rose-600 cursor-pointer"
                        onClick={() => remove(t)}
                        title="Hapus"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </table>
      </SectionCard>

      {editing && (
        <AccountingModal
          title={
            config.cashBank.some((t) => t.id === editing.id)
              ? `Ubah Transaksi ${editing.noBukti}`
              : `Tambah Transaksi ${editing.jenis}`
          }
          subtitle="Jurnal otomatis dibentuk dari akun kas/bank, akun lawan, dan nominal di bawah"
          onClose={() => setEditing(null)}
          footer={
            <>
              <button type="button" className={btnGhost} onClick={() => setEditing(null)}>
                Batal
              </button>
              <button type="button" className={btnPrimary} onClick={submit} disabled={busy}>
                Simpan
              </button>
            </>
          }
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <Field label="No. Bukti">
              <input
                className={inputClass}
                value={editing.noBukti}
                onChange={(e) => setEditing({ ...editing, noBukti: e.target.value })}
              />
            </Field>
            <Field label="Tanggal">
              <input
                type="date"
                className={inputClass}
                value={editing.tanggal}
                onChange={(e) => setEditing({ ...editing, tanggal: e.target.value })}
              />
            </Field>
            <Field label="Jenis">
              <select
                className={selectClass}
                value={editing.jenis}
                onChange={(e) => setEditing({ ...editing, jenis: e.target.value as CashBankJenis })}
              >
                <option value="PENERIMAAN">Penerimaan</option>
                <option value="PENGELUARAN">Pengeluaran</option>
                <option value="TRANSFER">Transfer</option>
              </select>
            </Field>
            <Field label={editing.jenis === 'TRANSFER' ? 'Dari Akun' : 'Akun Kas / Bank'}>
              <CoaSelect
                value={editing.coaKode}
                onChange={(kode) => setEditing({ ...editing, coaKode: kode })}
                options={kasBankOptions.length ? kasBankOptions : coaOptions}
              />
            </Field>
            {editing.jenis === 'TRANSFER' ? (
              <Field label="Ke Akun">
                <CoaSelect
                  value={editing.coaTujuanKode ?? ''}
                  onChange={(kode) => setEditing({ ...editing, coaTujuanKode: kode })}
                  options={kasBankOptions.length ? kasBankOptions : coaOptions}
                />
              </Field>
            ) : (
              <Field
                label={editing.jenis === 'PENERIMAAN' ? 'Akun Lawan (Kredit)' : 'Akun Lawan (Debit)'}
                hint={
                  editing.jenis === 'PENERIMAAN'
                    ? 'cth. Piutang Usaha, Pendapatan Lain'
                    : 'cth. Biaya Operasional, Hutang Usaha'
                }
              >
                <CoaSelect
                  value={editing.coaLawanKode ?? ''}
                  onChange={(kode) => setEditing({ ...editing, coaLawanKode: kode })}
                  options={coaOptions}
                />
              </Field>
            )}
            <Field label="Nominal (Rp)">
              <input
                type="number"
                className={inputClass}
                value={editing.nominal}
                onChange={(e) => setEditing({ ...editing, nominal: Number(e.target.value) })}
              />
            </Field>
            <Field label="Metode">
              <select
                className={selectClass}
                value={editing.metode}
                onChange={(e) =>
                  setEditing({ ...editing, metode: e.target.value as CashBankTransaction['metode'] })
                }
              >
                <option value="Transfer Bank">Transfer Bank</option>
                <option value="Tunai / Kas">Tunai / Kas</option>
                <option value="Giro / Cek">Giro / Cek</option>
                <option value="Virtual Account">Virtual Account</option>
                <option value="Lainnya">Lainnya</option>
              </select>
            </Field>
            <Field label="Pihak">
              <input
                className={inputClass}
                value={editing.pihak}
                onChange={(e) => setEditing({ ...editing, pihak: e.target.value })}
              />
            </Field>
            <Field label="No. JO / Order">
              <input
                className={inputClass}
                value={editing.noOrder ?? ''}
                onChange={(e) => setEditing({ ...editing, noOrder: e.target.value })}
              />
            </Field>
            <Field label="No. Invoice">
              <input
                className={inputClass}
                value={editing.noInvoice ?? ''}
                onChange={(e) => setEditing({ ...editing, noInvoice: e.target.value })}
              />
            </Field>
            <Field label="Referensi">
              <input
                className={inputClass}
                value={editing.referensi ?? ''}
                onChange={(e) => setEditing({ ...editing, referensi: e.target.value })}
              />
            </Field>
            <Field label="Uraian" className="sm:col-span-3">
              <input
                className={inputClass}
                value={editing.uraian}
                onChange={(e) => setEditing({ ...editing, uraian: e.target.value })}
              />
            </Field>
          </div>
        </AccountingModal>
      )}

      {detail && (
        <AccountingModal
          title={`Jurnal Otomatis — ${detail.noBukti}`}
          subtitle={detail.uraian}
          onClose={() => setDetail(null)}
          size="lg"
          footer={
            <button type="button" className={btnGhost} onClick={() => setDetail(null)}>
              Tutup
            </button>
          }
        >
          {(() => {
            const journal = buildCashBankJournal(detail, {
              coa: config.coa,
              defaultAccounts: config.defaultAccounts,
              journals: config.journals,
            });
            const debit = sumDebit(journal.lines);
            const kredit = sumKredit(journal.lines);
            return (
              <div className="space-y-3">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-600 font-semibold">
                    <tr>
                      <Th className="w-24">Kode</Th>
                      <Th>Nama Akun</Th>
                      <Th align="right" className="w-32">Debit</Th>
                      <Th align="right" className="w-32">Kredit</Th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {journal.lines.map((l) => (
                      <tr key={l.id}>
                        <Td className="font-mono">{l.coaKode}</Td>
                        <Td>{l.coaNama}</Td>
                        <Td align="right" className="tabular-nums">{formatNumber(l.debit, 0)}</Td>
                        <Td align="right" className="tabular-nums">{formatNumber(l.kredit, 0)}</Td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-slate-50 font-bold text-slate-900">
                    <tr>
                      <Td colSpan={2}>TOTAL</Td>
                      <Td align="right" className="tabular-nums">{formatNumber(debit, 0)}</Td>
                      <Td align="right" className="tabular-nums">{formatNumber(kredit, 0)}</Td>
                    </tr>
                  </tfoot>
                </table>
                <p className={`text-xs font-semibold ${isBalanced(journal.lines) ? 'text-emerald-700' : 'text-rose-700'}`}>
                  {isBalanced(journal.lines) ? '✓ Jurnal seimbang (balanced)' : '✗ Jurnal tidak seimbang'}
                </p>
              </div>
            );
          })()}
        </AccountingModal>
      )}

      <p className="text-[11px] text-slate-400">
        {autoJournals.length} jurnal otomatis aktif dari Kas &amp; Bank (belum termasuk invoice).
      </p>
    </div>
  );
};

export function buildInvoiceJournalPreview(
  invoice: InvoiceRecord,
  config: AccountingConfig
) {
  const ctx = { coa: config.coa, defaultAccounts: config.defaultAccounts, journals: config.journals };
  return resolveInvoiceRecordKind(invoice) === 'SALE'
    ? buildSalesJournal(invoice, ctx)
    : buildPurchaseJournal(invoice, ctx);
}
