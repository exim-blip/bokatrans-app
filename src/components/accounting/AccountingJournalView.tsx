import React, { useMemo, useState } from 'react';
import { Download, Eye, Plus, Trash2 } from 'lucide-react';
import type {
  AccountingConfig,
  CrudPermission,
  InvoiceRecord,
  JournalEntry,
  JournalEntryType,
  JournalLine,
} from '../../types.ts';
import {
  buildAllJournals,
  filterJournals,
  isBalanced,
  makeLine,
  nextJournalNumber,
  sortCoa,
  sumDebit,
  sumKredit,
} from '../../utils/accounting.ts';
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

interface AccountingJournalViewProps {
  config: AccountingConfig;
  invoices: InvoiceRecord[];
  crud: CrudPermission;
  onSaveJournals: (
    next: JournalEntry[],
    action: 'CREATE' | 'UPDATE' | 'DELETE',
    details: string
  ) => Promise<void>;
}

// ---------------------------------------------------------------------------
// 07. JURNAL UMUM
// ---------------------------------------------------------------------------
export const AccountingJournalView: React.FC<AccountingJournalViewProps> = ({
  config,
  invoices,
  crud,
  onSaveJournals,
}) => {
  const allJournals = useMemo(() => buildAllJournals({ invoices, config }), [invoices, config]);
  const autoIds = useMemo(() => new Set(config.journals.map((j) => j.id)), [config.journals]);

  const [search, setSearch] = useState('');
  const [tipeFilter, setTipeFilter] = useState('SEMUA');
  const [coaFilter, setCoaFilter] = useState('SEMUA');
  const [dari, setDari] = useState('');
  const [sampai, setSampai] = useState('');
  const [editing, setEditing] = useState<JournalEntry | null>(null);
  const [detail, setDetail] = useState<JournalEntry | null>(null);
  const [busy, setBusy] = useState(false);

  const coaOptions = useMemo(
    () => sortCoa(config.coa).map((a) => ({ value: a.kode, label: `${a.kode} — ${a.nama}` })),
    [config.coa]
  );

  const rows = useMemo(
    () =>
      filterJournals(allJournals, {
        search,
        tipe: tipeFilter as JournalEntryType | 'SEMUA',
        coaKode: coaFilter === 'SEMUA' ? undefined : coaFilter,
        dari: dari || undefined,
        sampai: sampai || undefined,
      }),
    [allJournals, search, tipeFilter, coaFilter, dari, sampai]
  );

  const totals = useMemo(
    () => ({
      debit: rows.reduce((s, j) => s + sumDebit(j.lines), 0),
      kredit: rows.reduce((s, j) => s + sumKredit(j.lines), 0),
      unbalanced: rows.filter((j) => !isBalanced(j.lines)).length,
    }),
    [rows]
  );

  function openCreate() {
    const tanggal = todayIso();
    setEditing({
      id: `jm-${Date.now()}`,
      noBukti: nextJournalNumber(config.journals, tanggal),
      tanggal,
      tipe: 'UMUM',
      referensi: '',
      noOrder: '',
      uraian: '',
      lines: [
        makeLine(config.coa, config.defaultAccounts.kas, 0, 0, ''),
        makeLine(config.coa, config.defaultAccounts.piutangUsaha, 0, 0, ''),
      ],
      createdBy: '',
      createdAt: `${tanggal}T00:00:00Z`,
      updatedAt: `${tanggal}T00:00:00Z`,
    });
  }

  function updateLine(index: number, patch: Partial<JournalLine>) {
    if (!editing) return;
    const lines = editing.lines.map((l, i) => {
      if (i !== index) return l;
      const next = { ...l, ...patch };
      if (patch.coaKode !== undefined) {
        next.coaNama = config.coa.find((a) => a.kode === patch.coaKode)?.nama ?? patch.coaKode;
      }
      return next;
    });
    setEditing({ ...editing, lines });
  }

  async function submit() {
    if (!editing) return;
    const exists = config.journals.some((j) => j.id === editing.id);
    if (exists ? !crud.update : !crud.create) return;
    const cleanLines = editing.lines.filter((l) => (Number(l.debit) || 0) !== 0 || (Number(l.kredit) || 0) !== 0);
    if (!editing.uraian.trim() || cleanLines.length < 2) return;
    if (!isBalanced(cleanLines)) {
      window.alert('Jurnal belum seimbang: total debit harus sama dengan total kredit.');
      return;
    }
    setBusy(true);
    try {
      await onSaveJournals(
        replaceById(config.journals, { ...editing, lines: cleanLines, updatedAt: todayIso() }),
        exists ? 'UPDATE' : 'CREATE',
        `${exists ? 'Mengubah' : 'Menambah'} Jurnal Umum ${editing.noBukti}`
      );
      setEditing(null);
    } finally {
      setBusy(false);
    }
  }

  async function remove(journal: JournalEntry) {
    if (!crud.delete) return;
    if (!window.confirm(`Hapus jurnal ${journal.noBukti}?`)) return;
    setBusy(true);
    try {
      await onSaveJournals(
        config.journals.filter((j) => j.id !== journal.id),
        'DELETE',
        `Menghapus Jurnal ${journal.noBukti}`
      );
    } finally {
      setBusy(false);
    }
  }

  const draftDebit = editing ? sumDebit(editing.lines) : 0;
  const draftKredit = editing ? sumKredit(editing.lines) : 0;
  const draftBalanced = editing ? isBalanced(editing.lines) : true;

  return (
    <div className="space-y-4">
      <AccountingPageHeader
        no="07"
        title="Jurnal Umum"
        subtitle="Pencatatan transaksi — jurnal otomatis dari invoice & kas/bank digabung dengan jurnal manual"
        actions={
          <>
            <button
              type="button"
              className={btnGhost}
              onClick={() =>
                exportCsv(
                  'jurnal-umum.csv',
                  ['No. Bukti', 'Tanggal', 'Tipe', 'Referensi', 'No. JO', 'Uraian', 'Kode Akun', 'Nama Akun', 'Debit', 'Kredit', 'Keterangan Baris'],
                  rows.flatMap((j) =>
                    j.lines.map((l) => [
                      j.noBukti,
                      j.tanggal,
                      j.tipe,
                      j.referensi ?? '',
                      j.noOrder ?? '',
                      j.uraian,
                      l.coaKode,
                      l.coaNama,
                      l.debit,
                      l.kredit,
                      l.keterangan ?? '',
                    ])
                  )
                )
              }
            >
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
            {crud.create && (
              <button type="button" className={btnPrimary} onClick={openCreate}>
                <Plus className="w-3.5 h-3.5" /> Jurnal Manual
              </button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Jumlah Jurnal" value={String(rows.length)} tone="blue" />
        <StatCard label="Total Debit" value={formatRupiah(totals.debit)} tone="emerald" />
        <StatCard label="Total Kredit" value={formatRupiah(totals.kredit)} tone="amber" />
        <StatCard
          label="Jurnal Tidak Seimbang"
          value={String(totals.unbalanced)}
          tone={totals.unbalanced ? 'rose' : 'slate'}
        />
      </div>

      <AccountingFilterBar
        onReset={() => {
          setSearch('');
          setTipeFilter('SEMUA');
          setCoaFilter('SEMUA');
          setDari('');
          setSampai('');
        }}
      >
        <SearchFilter value={search} onChange={setSearch} placeholder="No. bukti / uraian / akun…" />
        <SelectFilter
          label="Tipe Jurnal"
          value={tipeFilter}
          onChange={setTipeFilter}
          options={[
            { value: 'SEMUA', label: 'Semua Tipe' },
            { value: 'UMUM', label: 'Umum' },
            { value: 'PENJUALAN', label: 'Penjualan' },
            { value: 'PEMBELIAN', label: 'Pembelian' },
            { value: 'KAS_BANK', label: 'Kas & Bank' },
            { value: 'HPP', label: 'HPP' },
            { value: 'PENYESUAIAN', label: 'Penyesuaian' },
          ]}
        />
        <SelectFilter
          label="Akun"
          value={coaFilter}
          onChange={setCoaFilter}
          width="w-56"
          options={[{ value: 'SEMUA', label: 'Semua Akun' }, ...coaOptions]}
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

      <SectionCard title={`Daftar Jurnal (${rows.length})`} subtitle="Baris dengan tanda Sistem berasal dari invoice/kas-bank dan tidak dapat diubah langsung">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
            <tr>
              <Th className="w-36">No. Bukti</Th>
              <Th className="w-24">Tanggal</Th>
              <Th align="center" className="w-28">Tipe</Th>
              <Th>Uraian</Th>
              <Th className="w-28">Referensi</Th>
              <Th className="w-24">No. JO</Th>
              <Th align="right" className="w-32">Debit</Th>
              <Th align="right" className="w-32">Kredit</Th>
              <Th align="center" className="w-20">Sumber</Th>
              <Th align="right" className="w-24">Aksi</Th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 && <EmptyRow colSpan={10} message="Belum ada jurnal pada rentang filter ini." />}
            {rows.map((j) => {
              const manual = autoIds.has(j.id);
              return (
                <tr key={j.id} className="hover:bg-slate-50">
                  <Td className="font-mono font-semibold text-slate-900">{j.noBukti}</Td>
                  <Td className="text-slate-600">{j.tanggal}</Td>
                  <Td align="center">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700">
                      {j.tipe}
                    </span>
                  </Td>
                  <Td className="text-slate-800">{j.uraian}</Td>
                  <Td className="font-mono text-slate-500">{j.referensi || '-'}</Td>
                  <Td className="font-mono text-slate-500">{j.noOrder || '-'}</Td>
                  <Td align="right" className="tabular-nums text-slate-700">{formatNumber(sumDebit(j.lines), 0)}</Td>
                  <Td align="right" className="tabular-nums text-slate-700">{formatNumber(sumKredit(j.lines), 0)}</Td>
                  <Td align="center">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        manual ? 'bg-blue-50 text-blue-700' : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {manual ? 'MANUAL' : 'SISTEM'}
                    </span>
                  </Td>
                  <Td align="right">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        className="p-1.5 rounded hover:bg-slate-200 text-slate-600 cursor-pointer"
                        onClick={() => setDetail(j)}
                        title="Lihat detail"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      {crud.update && manual && (
                        <button
                          type="button"
                          className="p-1.5 rounded hover:bg-slate-200 text-slate-600 cursor-pointer"
                          onClick={() => setEditing(j)}
                          title="Ubah"
                        >
                          <Plus className="w-3.5 h-3.5 rotate-45" />
                        </button>
                      )}
                      {crud.delete && manual && (
                        <button
                          type="button"
                          className="p-1.5 rounded hover:bg-rose-100 text-rose-600 cursor-pointer"
                          onClick={() => remove(j)}
                          title="Hapus"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </Td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </SectionCard>

      {detail && (
        <AccountingModal
          title={`Detail Jurnal — ${detail.noBukti}`}
          subtitle={`${detail.tipe} · ${detail.tanggal} · ${detail.uraian}`}
          onClose={() => setDetail(null)}
          size="lg"
          footer={
            <button type="button" className={btnGhost} onClick={() => setDetail(null)}>
              Tutup
            </button>
          }
        >
          <JournalLinesTable lines={detail.lines} />
        </AccountingModal>
      )}

      {editing && (
        <AccountingModal
          title={config.journals.some((j) => j.id === editing.id) ? 'Ubah Jurnal Manual' : 'Jurnal Manual Baru'}
          subtitle="Total debit harus sama dengan total kredit sebelum dapat disimpan"
          onClose={() => setEditing(null)}
          size="xl"
          footer={
            <>
              <button type="button" className={btnGhost} onClick={() => setEditing(null)}>
                Batal
              </button>
              <button type="button" className={btnPrimary} onClick={submit} disabled={busy || !draftBalanced}>
                Simpan Jurnal
              </button>
            </>
          }
        >
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3.5">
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
            <Field label="Tipe">
              <select
                className={selectClass}
                value={editing.tipe}
                onChange={(e) => setEditing({ ...editing, tipe: e.target.value as JournalEntryType })}
              >
                <option value="UMUM">Umum</option>
                <option value="PENYESUAIAN">Penyesuaian</option>
                <option value="HPP">HPP</option>
                <option value="KAS_BANK">Kas &amp; Bank</option>
              </select>
            </Field>
            <Field label="No. JO / Order">
              <input
                className={inputClass}
                value={editing.noOrder ?? ''}
                onChange={(e) => setEditing({ ...editing, noOrder: e.target.value })}
              />
            </Field>
            <Field label="Uraian" className="sm:col-span-3">
              <input
                className={inputClass}
                value={editing.uraian}
                onChange={(e) => setEditing({ ...editing, uraian: e.target.value })}
              />
            </Field>
            <Field label="Referensi">
              <input
                className={inputClass}
                value={editing.referensi ?? ''}
                onChange={(e) => setEditing({ ...editing, referensi: e.target.value })}
              />
            </Field>
          </div>

          <div className="mt-4 border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-600 font-semibold">
                <tr>
                  <Th className="w-56">Kode Akun</Th>
                  <Th>Keterangan Baris</Th>
                  <Th align="right" className="w-32">Debit</Th>
                  <Th align="right" className="w-32">Kredit</Th>
                  <Th align="center" className="w-14"></Th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {editing.lines.map((l, i) => (
                  <tr key={l.id}>
                    <Td>
                      <CoaSelect
                        value={l.coaKode}
                        onChange={(kode) => updateLine(i, { coaKode: kode })}
                        options={coaOptions}
                        className={selectClass}
                      />
                    </Td>
                    <Td>
                      <input
                        className={inputClass}
                        value={l.keterangan ?? ''}
                        onChange={(e) => updateLine(i, { keterangan: e.target.value })}
                      />
                    </Td>
                    <Td align="right">
                      <input
                        type="number"
                        className={`${inputClass} text-right`}
                        value={l.debit}
                        onChange={(e) => updateLine(i, { debit: Number(e.target.value) })}
                      />
                    </Td>
                    <Td align="right">
                      <input
                        type="number"
                        className={`${inputClass} text-right`}
                        value={l.kredit}
                        onChange={(e) => updateLine(i, { kredit: Number(e.target.value) })}
                      />
                    </Td>
                    <Td align="center">
                      <button
                        type="button"
                        className="p-1 rounded hover:bg-rose-100 text-rose-600 cursor-pointer"
                        onClick={() =>
                          setEditing({ ...editing, lines: editing.lines.filter((_, idx) => idx !== i) })
                        }
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </Td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-slate-50 font-bold text-slate-900">
                <tr>
                  <Td colSpan={2}>TOTAL</Td>
                  <Td align="right" className="tabular-nums">{formatNumber(draftDebit, 0)}</Td>
                  <Td align="right" className="tabular-nums">{formatNumber(draftKredit, 0)}</Td>
                  <Td />
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="mt-3 flex items-center justify-between">
            <button
              type="button"
              className={btnGhost}
              onClick={() =>
                setEditing({
                  ...editing,
                  lines: [
                    ...editing.lines,
                    makeLine(config.coa, config.defaultAccounts.kas, 0, 0, ''),
                  ],
                })
              }
            >
              <Plus className="w-3.5 h-3.5" /> Tambah Baris
            </button>
            <p className={`text-xs font-semibold ${draftBalanced ? 'text-emerald-700' : 'text-rose-700'}`}>
              {draftBalanced
                ? '✓ Debit dan kredit seimbang'
                : `✗ Selisih ${formatRupiah(Math.abs(draftDebit - draftKredit))}`}
            </p>
          </div>
        </AccountingModal>
      )}
    </div>
  );
};

export const JournalLinesTable: React.FC<{ lines: JournalLine[] }> = ({ lines }) => {
  const debit = sumDebit(lines);
  const kredit = sumKredit(lines);
  return (
    <div className="space-y-3">
      <table className="w-full text-xs">
        <thead className="bg-slate-50 text-slate-600 font-semibold">
          <tr>
            <Th className="w-24">Kode</Th>
            <Th>Nama Akun</Th>
            <Th>Keterangan</Th>
            <Th align="right" className="w-32">Debit</Th>
            <Th align="right" className="w-32">Kredit</Th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {lines.map((l) => (
            <tr key={l.id}>
              <Td className="font-mono">{l.coaKode}</Td>
              <Td>{l.coaNama}</Td>
              <Td className="text-slate-500">{l.keterangan || '-'}</Td>
              <Td align="right" className="tabular-nums">{formatNumber(l.debit, 0)}</Td>
              <Td align="right" className="tabular-nums">{formatNumber(l.kredit, 0)}</Td>
            </tr>
          ))}
        </tbody>
        <tfoot className="bg-slate-50 font-bold text-slate-900">
          <tr>
            <Td colSpan={3}>TOTAL</Td>
            <Td align="right" className="tabular-nums">{formatNumber(debit, 0)}</Td>
            <Td align="right" className="tabular-nums">{formatNumber(kredit, 0)}</Td>
          </tr>
        </tfoot>
      </table>
      <p className={`text-xs font-semibold ${isBalanced(lines) ? 'text-emerald-700' : 'text-rose-700'}`}>
        {isBalanced(lines) ? '✓ Jurnal seimbang' : '✗ Jurnal tidak seimbang'}
      </p>
    </div>
  );
};
