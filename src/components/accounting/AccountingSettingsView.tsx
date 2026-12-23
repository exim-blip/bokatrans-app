import React, { useMemo, useState } from 'react';
import { Download, Pencil, Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import type {
  AccountingConfig,
  AccountingDefaultAccounts,
  AccountingFiscalConfig,
  CoaAccount,
  FiscalAdjustment,
  HppMappingRule,
  TaxProfile,
} from '../../types.ts';
import { sortCoa } from '../../utils/accounting.ts';
import { createDefaultAccountingConfig } from '../../utils/accountingDefaults.ts';
import {
  AccountingModal,
  AccountingPageHeader,
  CoaSelect,
  EmptyRow,
  Field,
  SectionCard,
  Td,
  Th,
  btnDanger,
  btnGhost,
  btnPrimary,
  exportCsv,
  formatNumber,
  inputClass,
  replaceById,
  selectClass,
  todayIso,
} from './AccountingUi.tsx';

interface AccountingSettingsViewProps {
  config: AccountingConfig;
  crud: import('../../types.ts').CrudPermission;
  onSave: (patch: Partial<AccountingConfig>, details: string) => Promise<void>;
}

type Tab = 'HPP' | 'PAJAK' | 'FISKAL' | 'AKUN' | 'UMUM';

const TABS: { key: Tab; label: string; hint: string }[] = [
  { key: 'HPP', label: 'Pemetaan HPP', hint: 'Aturan pemetaan biaya ke akun HPP' },
  { key: 'PAJAK', label: 'Profil Pajak', hint: 'Tarif & akun PPN / PPh' },
  { key: 'FISKAL', label: 'Koreksi Fiskal', hint: 'Penyesuaian komersial → fiskal' },
  { key: 'AKUN', label: 'Akun Default', hint: 'Akun kontrol untuk jurnal otomatis' },
  { key: 'UMUM', label: 'Konfigurasi Umum', hint: 'Tahun pajak, tarif & metode HPP' },
];

const HPP_FIELDS: { value: HppMappingRule['matchField']; label: string }[] = [
  { value: 'kategori', label: 'Kategori Item' },
  { value: 'deskripsi', label: 'Uraian / Deskripsi' },
  { value: 'coaKode', label: 'Kode Akun' },
  { value: 'vendor', label: 'Vendor' },
  { value: 'noOrder', label: 'Nomor JO' },
];

const HPP_OPERATORS: { value: HppMappingRule['matchOperator']; label: string }[] = [
  { value: 'MENGANDUNG', label: 'Mengandung' },
  { value: 'SAMA_DENGAN', label: 'Sama Dengan' },
  { value: 'DIAWALI', label: 'Diawali' },
];

const TAX_JENIS: { value: TaxProfile['jenis']; label: string }[] = [
  { value: 'PPN_KELUARAN', label: 'PPN Keluaran' },
  { value: 'PPN_MASUKAN', label: 'PPN Masukan' },
  { value: 'PPH_23_DIPUNGUT', label: 'PPh 23 Dipungut' },
  { value: 'PPH_23_DIPOTONG', label: 'PPh 23 Dipotong' },
  { value: 'PPH_21', label: 'PPh 21' },
  { value: 'PPH_4_2', label: 'PPh 4(2)' },
  { value: 'PPH_25', label: 'PPh 25' },
  { value: 'PPH_29', label: 'PPh 29' },
];

const DEFAULT_ACCOUNT_FIELDS: { key: keyof AccountingDefaultAccounts; label: string }[] = [
  { key: 'piutangUsaha', label: 'Piutang Usaha' },
  { key: 'hutangUsaha', label: 'Hutang Usaha' },
  { key: 'ppnKeluaran', label: 'PPN Keluaran' },
  { key: 'ppnMasukan', label: 'PPN Masukan' },
  { key: 'pph23Dipungut', label: 'PPh 23 Dipungut' },
  { key: 'pendapatanJasa', label: 'Pendapatan Jasa' },
  { key: 'hppJasa', label: 'HPP Jasa' },
  { key: 'kas', label: 'Kas' },
  { key: 'bank', label: 'Bank' },
  { key: 'labaDitahan', label: 'Laba Ditahan' },
  { key: 'modal', label: 'Modal' },
  { key: 'biayaOperasional', label: 'Biaya Operasional' },
];

export const AccountingSettingsView: React.FC<AccountingSettingsViewProps> = ({
  config,
  crud,
  onSave,
}) => {
  const [tab, setTab] = useState<Tab>('HPP');
  const [busy, setBusy] = useState(false);

  const coaOptions = useMemo(
    () => sortCoa(config.coa).map((a) => ({ value: a.kode, label: `${a.kode} — ${a.nama}` })),
    [config.coa]
  );

  async function save(patch: Partial<AccountingConfig>, details: string) {
    setBusy(true);
    try {
      await onSave(patch, details);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <AccountingPageHeader
        no="15"
        title="Pengaturan Struktur"
        subtitle="Seluruh struktur akuntansi dapat dikustomisasi — pemetaan HPP, profil pajak, koreksi fiskal, akun default & konfigurasi umum"
        actions={
          <button
            type="button"
            className={btnGhost}
            disabled={busy || !crud.update}
            onClick={() => {
              if (!window.confirm('Kembalikan seluruh struktur akuntansi ke pengaturan default? Tindakan ini akan menghapus kustomisasi Anda.')) return;
              const def = createDefaultAccountingConfig();
              void save(
                {
                  hppRules: def.hppRules,
                  taxProfiles: def.taxProfiles,
                  fiscalAdjustments: def.fiscalAdjustments,
                  defaultAccounts: def.defaultAccounts,
                  fiscal: def.fiscal,
                },
                'Mengembalikan struktur akuntansi ke default'
              );
            }}
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset ke Default
          </button>
        }
      />

      <div className="bg-white border border-slate-200 rounded-xl p-1.5 flex flex-wrap gap-1">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
              tab === t.key ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'HPP' && (
        <HppRulesPanel
          config={config}
          crud={crud}
          coaOptions={coaOptions}
          busy={busy}
          onSave={(next, action, details) => save({ hppRules: next }, details)}
        />
      )}
      {tab === 'PAJAK' && (
        <TaxProfilesPanel
          config={config}
          crud={crud}
          coaOptions={coaOptions}
          busy={busy}
          onSave={(next, action, details) => save({ taxProfiles: next }, details)}
        />
      )}
      {tab === 'FISKAL' && (
        <FiscalAdjustmentsPanel
          config={config}
          crud={crud}
          coaOptions={coaOptions}
          busy={busy}
          onSave={(next, action, details) => save({ fiscalAdjustments: next }, details)}
        />
      )}
      {tab === 'AKUN' && (
        <DefaultAccountsPanel
          config={config}
          crud={crud}
          coaOptions={coaOptions}
          busy={busy}
          onSave={(next) => save({ defaultAccounts: next }, 'Mengubah akun default akuntansi')}
        />
      )}
      {tab === 'UMUM' && (
        <FiscalConfigPanel
          config={config}
          crud={crud}
          busy={busy}
          onSave={(next) => save({ fiscal: next }, 'Mengubah konfigurasi umum akuntansi')}
        />
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Pemetaan HPP
// ---------------------------------------------------------------------------
const HppRulesPanel: React.FC<{
  config: AccountingConfig;
  crud: import('../../types.ts').CrudPermission;
  coaOptions: { value: string; label: string }[];
  busy: boolean;
  onSave: (next: HppMappingRule[], action: 'CREATE' | 'UPDATE' | 'DELETE', details: string) => Promise<void>;
}> = ({ config, crud, coaOptions, busy, onSave }) => {
  const [editing, setEditing] = useState<HppMappingRule | null>(null);
  const [search, setSearch] = useState('');

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...config.hppRules]
      .sort((a, b) => a.prioritas - b.prioritas)
      .filter((r) => !q || `${r.nama} ${r.matchValue} ${r.coaKode} ${r.coaNama}`.toLowerCase().includes(q));
  }, [config.hppRules, search]);

  function openCreate() {
    const maxPrioritas = config.hppRules.reduce((m, r) => Math.max(m, r.prioritas), 0);
    setEditing({
      id: `hpp-${Date.now()}`,
      nama: '',
      aktif: true,
      matchField: 'kategori',
      matchOperator: 'MENGANDUNG',
      matchValue: '',
      coaKode: config.defaultAccounts.hppJasa,
      coaNama: '',
      prioritas: maxPrioritas + 1,
      updatedAt: todayIso(),
    });
  }

  return (
    <>
      <SectionCard
        title="Aturan Pemetaan HPP"
        subtitle="Aturan dievaluasi berurutan berdasarkan prioritas; aturan pertama yang cocok menentukan akun HPP. Bila tidak ada yang cocok, biaya masuk ke akun HPP default."
        actions={
          <>
            <button
              type="button"
              className={btnGhost}
              onClick={() =>
                exportCsv(
                  'pemetaan-hpp.csv',
                  ['Prioritas', 'Nama', 'Aktif', 'Field', 'Operator', 'Nilai', 'Kode HPP', 'Nama Akun HPP'],
                  rows.map((r) => [r.prioritas, r.nama, r.aktif ? 'AKTIF' : 'NONAKTIF', r.matchField, r.matchOperator, r.matchValue, r.coaKode, r.coaNama])
                )
              }
            >
              <Download className="w-3.5 h-3.5" /> Export
            </button>
            <button type="button" className={btnPrimary} disabled={!crud.create} onClick={openCreate}>
              <Plus className="w-3.5 h-3.5" /> Tambah Aturan
            </button>
          </>
        }
      >
        <div className="px-4 py-2.5 border-b border-slate-100">
          <input
            className={`${inputClass} max-w-xs`}
            placeholder="Cari aturan HPP…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <table className="w-full text-xs">
          <thead className="bg-slate-50 text-slate-600 font-semibold uppercase text-[10px] tracking-wide">
            <tr>
              <Th align="right">Prioritas</Th>
              <Th>Nama Aturan</Th>
              <Th>Kondisi</Th>
              <Th>Akun HPP</Th>
              <Th align="center">Status</Th>
              <Th align="right">Aksi</Th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 && <EmptyRow colSpan={6} message="Belum ada aturan pemetaan HPP." />}
            {rows.map((r) => (
              <tr key={r.id} className="hover:bg-slate-50">
                <Td align="right" className="tabular-nums text-slate-500">{r.prioritas}</Td>
                <Td className="font-semibold text-slate-800">{r.nama}</Td>
                <Td className="text-slate-600">
                  <span className="font-mono text-[10px] bg-slate-100 px-1.5 py-0.5 rounded mr-1.5">
                    {r.matchField}
                  </span>
                  {HPP_OPERATORS.find((o) => o.value === r.matchOperator)?.label} “{r.matchValue}”
                </Td>
                <Td className="text-slate-600">
                  <span className="font-mono text-[10px] mr-1.5">{r.coaKode}</span>
                  {r.coaNama}
                </Td>
                <Td align="center">
                  <span
                    className={`inline-block px-2 py-0.5 rounded-full border text-[10px] font-semibold ${
                      r.aktif ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-500 border-slate-200'
                    }`}
                  >
                    {r.aktif ? 'AKTIF' : 'NONAKTIF'}
                  </span>
                </Td>
                <Td align="right">
                  <div className="inline-flex gap-1.5">
                    <button
                      type="button"
                      className="p-1.5 rounded border border-slate-300 hover:bg-slate-100 cursor-pointer disabled:opacity-40"
                      disabled={!crud.update}
                      onClick={() => setEditing(r)}
                      title="Ubah"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      className="p-1.5 rounded border border-rose-300 text-rose-600 hover:bg-rose-50 cursor-pointer disabled:opacity-40"
                      disabled={!crud.delete}
                      title="Hapus"
                      onClick={() => {
                        if (!window.confirm(`Hapus aturan "${r.nama}"?`)) return;
                        void onSave(
                          config.hppRules.filter((x) => x.id !== r.id),
                          'DELETE',
                          `Menghapus aturan HPP ${r.nama}`
                        );
                      }}
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </table>
      </SectionCard>

      {editing && (
        <AccountingModal
          title="Aturan Pemetaan HPP"
          subtitle="Tentukan kondisi pencocokan dan akun HPP tujuan"
          onClose={() => setEditing(null)}
          footer={
            <>
              <button type="button" className={btnGhost} onClick={() => setEditing(null)}>
                Batal
              </button>
              <button
                type="button"
                className={btnPrimary}
                disabled={busy || !editing.nama.trim() || !editing.matchValue.trim()}
                onClick={async () => {
                  const coa = config.coa.find((a) => a.kode === editing.coaKode);
                  const next = {
                    ...editing,
                    coaNama: coa?.nama ?? editing.coaNama,
                    updatedAt: todayIso(),
                  };
                  const exists = config.hppRules.some((x) => x.id === next.id);
                  await onSave(
                    replaceById(config.hppRules, next),
                    exists ? 'UPDATE' : 'CREATE',
                    `${exists ? 'Mengubah' : 'Menambah'} aturan HPP ${next.nama}`
                  );
                  setEditing(null);
                }}
              >
                <Save className="w-3.5 h-3.5" /> Simpan
              </button>
            </>
          }
        >
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Nama Aturan">
              <input className={inputClass} value={editing.nama} onChange={(e) => setEditing({ ...editing, nama: e.target.value })} />
            </Field>
            <Field label="Prioritas" hint="Angka kecil dievaluasi lebih dulu">
              <input
                type="number"
                className={inputClass}
                value={editing.prioritas}
                onChange={(e) => setEditing({ ...editing, prioritas: Number(e.target.value) })}
              />
            </Field>
            <Field label="Field Pencocokan">
              <select
                className={selectClass}
                value={editing.matchField}
                onChange={(e) => setEditing({ ...editing, matchField: e.target.value as HppMappingRule['matchField'] })}
              >
                {HPP_FIELDS.map((f) => (
                  <option key={f.value} value={f.value}>{f.label}</option>
                ))}
              </select>
            </Field>
            <Field label="Operator">
              <select
                className={selectClass}
                value={editing.matchOperator}
                onChange={(e) => setEditing({ ...editing, matchOperator: e.target.value as HppMappingRule['matchOperator'] })}
              >
                {HPP_OPERATORS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </Field>
            <Field label="Nilai Pencocokan">
              <input className={inputClass} value={editing.matchValue} onChange={(e) => setEditing({ ...editing, matchValue: e.target.value })} />
            </Field>
            <Field label="Akun HPP Tujuan">
              <CoaSelect value={editing.coaKode} onChange={(v) => setEditing({ ...editing, coaKode: v })} options={coaOptions} />
            </Field>
            <Field label="Status" className="sm:col-span-2">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editing.aktif}
                  onChange={(e) => setEditing({ ...editing, aktif: e.target.checked })}
                />
                Aktifkan aturan ini
              </label>
            </Field>
          </div>
        </AccountingModal>
      )}
    </>
  );
};

// ---------------------------------------------------------------------------
// Profil Pajak
// ---------------------------------------------------------------------------
const TaxProfilesPanel: React.FC<{
  config: AccountingConfig;
  crud: import('../../types.ts').CrudPermission;
  coaOptions: { value: string; label: string }[];
  busy: boolean;
  onSave: (next: TaxProfile[], action: 'CREATE' | 'UPDATE' | 'DELETE', details: string) => Promise<void>;
}> = ({ config, crud, coaOptions, busy, onSave }) => {
  const [editing, setEditing] = useState<TaxProfile | null>(null);
  const [search, setSearch] = useState('');
  const [jenisFilter, setJenisFilter] = useState('');

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return config.taxProfiles
      .filter((t) => !jenisFilter || t.jenis === jenisFilter)
      .filter(
        (t) =>
          !q ||
          `${t.kode} ${t.nama} ${t.coaKode} ${t.coaNama} ${t.deskripsi ?? ''}`.toLowerCase().includes(q)
      )
      .sort((a, b) => a.kode.localeCompare(b.kode, 'id', { numeric: true }));
  }, [config.taxProfiles, search, jenisFilter]);

  function openCreate() {
    setEditing({
      id: `tax-${Date.now()}`,
      kode: '',
      nama: '',
      jenis: 'PPN_KELUARAN',
      tarif: 0,
      coaKode: config.defaultAccounts.ppnKeluaran,
      coaNama: '',
      deskripsi: '',
      aktif: true,
      updatedAt: todayIso(),
    });
  }

  return (
    <>
      <SectionCard
        title="Profil Pajak"
        subtitle="Tarif dan akun buku besar untuk setiap jenis pajak. Digunakan oleh Laporan Pajak dan Rekonsiliasi Fiskal."
        actions={
          <>
            <button
              type="button"
              className={btnGhost}
              onClick={() =>
                exportCsv(
                  'profil-pajak.csv',
                  ['Kode', 'Nama', 'Jenis', 'Tarif (%)', 'Kode Akun', 'Nama Akun', 'Status'],
                  rows.map((t) => [
                    t.kode,
                    t.nama,
                    TAX_JENIS.find((j) => j.value === t.jenis)?.label ?? t.jenis,
                    t.tarif,
                    t.coaKode,
                    t.coaNama,
                    t.aktif ? 'AKTIF' : 'NONAKTIF',
                  ])
                )
              }
            >
              <Download className="w-3.5 h-3.5" /> Export
            </button>
            <button type="button" className={btnPrimary} disabled={!crud.create} onClick={openCreate}>
              <Plus className="w-3.5 h-3.5" /> Tambah Profil
            </button>
          </>
        }
      >
        <div className="px-4 py-2.5 border-b border-slate-100 flex flex-wrap gap-2.5 items-end">
          <Field label="Jenis Pajak" className="w-48">
            <select className={selectClass} value={jenisFilter} onChange={(e) => setJenisFilter(e.target.value)}>
              <option value="">Semua Jenis</option>
              {TAX_JENIS.map((j) => (
                <option key={j.value} value={j.value}>
                  {j.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Pencarian" className="w-64">
            <input
              className={inputClass}
              placeholder="Cari kode / nama profil pajak…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </Field>
        </div>
        <table className="w-full text-xs">
          <thead className="bg-slate-50 text-slate-600 font-semibold uppercase text-[10px] tracking-wide">
            <tr>
              <Th>Kode</Th>
              <Th>Nama Profil</Th>
              <Th>Jenis Pajak</Th>
              <Th align="right">Tarif</Th>
              <Th>Akun Buku Besar</Th>
              <Th align="center">Status</Th>
              <Th align="right">Aksi</Th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 && <EmptyRow colSpan={7} message="Belum ada profil pajak." />}
            {rows.map((t) => (
              <tr key={t.id} className="hover:bg-slate-50">
                <Td className="font-mono text-[11px] text-slate-500">{t.kode}</Td>
                <Td className="font-semibold text-slate-800">{t.nama}</Td>
                <Td className="text-slate-600">
                  {TAX_JENIS.find((j) => j.value === t.jenis)?.label ?? t.jenis}
                </Td>
                <Td align="right" className="tabular-nums text-slate-700">
                  {formatNumber(t.tarif, 2)}%
                </Td>
                <Td className="text-slate-600">
                  <span className="font-mono text-[10px] mr-1.5">{t.coaKode}</span>
                  {t.coaNama}
                </Td>
                <Td align="center">
                  <span
                    className={`inline-block px-2 py-0.5 rounded-full border text-[10px] font-semibold ${
                      t.aktif
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-slate-100 text-slate-500 border-slate-200'
                    }`}
                  >
                    {t.aktif ? 'AKTIF' : 'NONAKTIF'}
                  </span>
                </Td>
                <Td align="right">
                  <div className="inline-flex gap-1.5">
                    <button
                      type="button"
                      className="p-1.5 rounded border border-slate-300 hover:bg-slate-100 cursor-pointer disabled:opacity-40"
                      disabled={!crud.update}
                      onClick={() => setEditing(t)}
                      title="Ubah"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      className="p-1.5 rounded border border-rose-300 text-rose-600 hover:bg-rose-50 cursor-pointer disabled:opacity-40"
                      disabled={!crud.delete}
                      title="Hapus"
                      onClick={() => {
                        if (!window.confirm(`Hapus profil pajak "${t.nama}"?`)) return;
                        void onSave(
                          config.taxProfiles.filter((x) => x.id !== t.id),
                          'DELETE',
                          `Menghapus profil pajak ${t.nama}`
                        );
                      }}
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </table>
      </SectionCard>

      {editing && (
        <AccountingModal
          title="Profil Pajak"
          subtitle="Tentukan jenis, tarif dan akun buku besar pajak"
          onClose={() => setEditing(null)}
          footer={
            <>
              <button type="button" className={btnGhost} onClick={() => setEditing(null)}>
                Batal
              </button>
              <button
                type="button"
                className={btnPrimary}
                disabled={busy || !editing.nama.trim()}
                onClick={async () => {
                  const coa = config.coa.find((a) => a.kode === editing.coaKode);
                  const next = { ...editing, coaNama: coa?.nama ?? editing.coaNama, updatedAt: todayIso() };
                  const exists = config.taxProfiles.some((x) => x.id === next.id);
                  await onSave(
                    replaceById(config.taxProfiles, next),
                    exists ? 'UPDATE' : 'CREATE',
                    `${exists ? 'Mengubah' : 'Menambah'} profil pajak ${next.nama}`
                  );
                  setEditing(null);
                }}
              >
                <Save className="w-3.5 h-3.5" /> Simpan
              </button>
            </>
          }
        >
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Kode Profil">
              <input className={inputClass} value={editing.kode} onChange={(e) => setEditing({ ...editing, kode: e.target.value })} />
            </Field>
            <Field label="Nama Profil">
              <input className={inputClass} value={editing.nama} onChange={(e) => setEditing({ ...editing, nama: e.target.value })} />
            </Field>
            <Field label="Jenis Pajak">
              <select
                className={selectClass}
                value={editing.jenis}
                onChange={(e) => setEditing({ ...editing, jenis: e.target.value as TaxProfile['jenis'] })}
              >
                {TAX_JENIS.map((j) => (
                  <option key={j.value} value={j.value}>{j.label}</option>
                ))}
              </select>
            </Field>
            <Field label="Tarif (%)">
              <input
                type="number"
                step="0.01"
                className={inputClass}
                value={editing.tarif}
                onChange={(e) => setEditing({ ...editing, tarif: Number(e.target.value) })}
              />
            </Field>
            <Field label="Akun Buku Besar" className="sm:col-span-2">
              <CoaSelect value={editing.coaKode} onChange={(v) => setEditing({ ...editing, coaKode: v })} options={coaOptions} />
            </Field>
            <Field label="Deskripsi" className="sm:col-span-2">
              <input
                className={inputClass}
                value={editing.deskripsi ?? ''}
                onChange={(e) => setEditing({ ...editing, deskripsi: e.target.value })}
              />
            </Field>
            <Field label="Status" className="sm:col-span-2">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input type="checkbox" checked={editing.aktif} onChange={(e) => setEditing({ ...editing, aktif: e.target.checked })} />
                Aktifkan profil pajak ini
              </label>
            </Field>
          </div>
        </AccountingModal>
      )}
    </>
  );
};

// ---------------------------------------------------------------------------
// Koreksi Fiskal
// ---------------------------------------------------------------------------
const FISCAL_JENIS: { value: FiscalAdjustment['jenis']; label: string }[] = [
  { value: 'KOREKSI_POSITIF', label: 'Koreksi Positif (+)' },
  { value: 'KOREKSI_NEGATIF', label: 'Koreksi Negatif (−)' },
];

const FiscalAdjustmentsPanel: React.FC<{
  config: AccountingConfig;
  crud: import('../../types.ts').CrudPermission;
  coaOptions: { value: string; label: string }[];
  busy: boolean;
  onSave: (next: FiscalAdjustment[], action: 'CREATE' | 'UPDATE' | 'DELETE', details: string) => Promise<void>;
}> = ({ config, crud, coaOptions, busy, onSave }) => {
  const [editing, setEditing] = useState<FiscalAdjustment | null>(null);
  const [search, setSearch] = useState('');
  const [jenisFilter, setJenisFilter] = useState('');

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return config.fiscalAdjustments
      .filter((r) => !jenisFilter || r.jenis === jenisFilter)
      .filter((r) => !q || `${r.nama} ${r.coaKode} ${r.coaNama} ${r.keterangan}`.toLowerCase().includes(q));
  }, [config.fiscalAdjustments, search, jenisFilter]);

  const totalPositif = rows
    .filter((r) => r.jenis === 'KOREKSI_POSITIF')
    .reduce((s, r) => s + (Number(r.nominal) || 0), 0);
  const totalNegatif = rows
    .filter((r) => r.jenis === 'KOREKSI_NEGATIF')
    .reduce((s, r) => s + (Number(r.nominal) || 0), 0);

  function openCreate() {
    setEditing({
      id: `fiskal-${Date.now()}`,
      nama: '',
      jenis: 'KOREKSI_POSITIF',
      coaKode: config.defaultAccounts.biayaOperasional,
      coaNama: '',
      nominal: 0,
      keterangan: '',
      updatedAt: todayIso(),
    });
  }

  return (
    <>
      <SectionCard
        title="Koreksi Fiskal"
        subtitle="Penyesuaian dari laba komersial menjadi laba fiskal. Koreksi positif menambah penghasilan kena pajak, koreksi negatif menguranginya."
        actions={
          <>
            <button
              type="button"
              className={btnGhost}
              onClick={() =>
                exportCsv(
                  'koreksi-fiskal.csv',
                  ['Nama Koreksi', 'Jenis', 'Kode Akun', 'Nama Akun', 'Nominal', 'Keterangan'],
                  rows.map((r) => [
                    r.nama,
                    FISCAL_JENIS.find((j) => j.value === r.jenis)?.label ?? r.jenis,
                    r.coaKode,
                    r.coaNama,
                    r.nominal,
                    r.keterangan,
                  ])
                )
              }
            >
              <Download className="w-3.5 h-3.5" /> Export
            </button>
            <button type="button" className={btnPrimary} disabled={!crud.create} onClick={openCreate}>
              <Plus className="w-3.5 h-3.5" /> Tambah Koreksi
            </button>
          </>
        }
      >
        <div className="px-4 py-2.5 border-b border-slate-100 flex flex-wrap gap-2.5 items-end">
          <Field label="Jenis Koreksi" className="w-48">
            <select className={selectClass} value={jenisFilter} onChange={(e) => setJenisFilter(e.target.value)}>
              <option value="">Semua Jenis</option>
              {FISCAL_JENIS.map((j) => (
                <option key={j.value} value={j.value}>{j.label}</option>
              ))}
            </select>
          </Field>
          <Field label="Pencarian" className="w-64">
            <input
              className={inputClass}
              placeholder="Cari nama / akun / keterangan…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </Field>
          <div className="ml-auto flex gap-2">
            <span className="px-3 py-2 rounded-lg border border-emerald-200 bg-emerald-50 text-[11px] font-semibold text-emerald-800 tabular-nums">
              Positif: Rp {formatNumber(totalPositif, 0)}
            </span>
            <span className="px-3 py-2 rounded-lg border border-rose-200 bg-rose-50 text-[11px] font-semibold text-rose-800 tabular-nums">
              Negatif: Rp {formatNumber(totalNegatif, 0)}
            </span>
          </div>
        </div>
        <table className="w-full text-xs">
          <thead className="bg-slate-50 text-slate-600 font-semibold uppercase text-[10px] tracking-wide">
            <tr>
              <Th>Nama Koreksi</Th>
              <Th>Jenis</Th>
              <Th>Akun Terkait</Th>
              <Th align="right">Nominal</Th>
              <Th>Keterangan</Th>
              <Th align="right">Aksi</Th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 && <EmptyRow colSpan={6} message="Belum ada koreksi fiskal." />}
            {rows.map((r) => (
              <tr key={r.id} className="hover:bg-slate-50">
                <Td className="font-semibold text-slate-800">{r.nama}</Td>
                <Td>
                  <span
                    className={`inline-block px-2 py-0.5 rounded-full border text-[10px] font-semibold ${
                      r.jenis === 'KOREKSI_POSITIF'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-rose-50 text-rose-700 border-rose-200'
                    }`}
                  >
                    {r.jenis === 'KOREKSI_POSITIF' ? 'POSITIF' : 'NEGATIF'}
                  </span>
                </Td>
                <Td className="text-slate-600">
                  <span className="font-mono text-[10px] mr-1.5">{r.coaKode}</span>
                  {r.coaNama}
                </Td>
                <Td align="right" className="tabular-nums text-slate-700">
                  {formatNumber(r.nominal, 0)}
                </Td>
                <Td className="text-slate-500">{r.keterangan}</Td>
                <Td align="right">
                  <div className="inline-flex gap-1.5">
                    <button
                      type="button"
                      className="p-1.5 rounded border border-slate-300 hover:bg-slate-100 cursor-pointer disabled:opacity-40"
                      disabled={!crud.update}
                      onClick={() => setEditing(r)}
                      title="Ubah"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      className="p-1.5 rounded border border-rose-300 text-rose-600 hover:bg-rose-50 cursor-pointer disabled:opacity-40"
                      disabled={!crud.delete}
                      title="Hapus"
                      onClick={() => {
                        if (!window.confirm(`Hapus koreksi fiskal "${r.nama}"?`)) return;
                        void onSave(
                          config.fiscalAdjustments.filter((x) => x.id !== r.id),
                          'DELETE',
                          `Menghapus koreksi fiskal ${r.nama}`
                        );
                      }}
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </table>
      </SectionCard>

      {editing && (
        <AccountingModal
          title="Koreksi Fiskal"
          subtitle="Tentukan jenis koreksi, akun terkait dan nominal penyesuaian"
          onClose={() => setEditing(null)}
          footer={
            <>
              <button type="button" className={btnGhost} onClick={() => setEditing(null)}>
                Batal
              </button>
              <button
                type="button"
                className={btnPrimary}
                disabled={busy || !editing.nama.trim()}
                onClick={async () => {
                  const coa = config.coa.find((a) => a.kode === editing.coaKode);
                  const next = { ...editing, coaNama: coa?.nama ?? editing.coaNama, updatedAt: todayIso() };
                  const exists = config.fiscalAdjustments.some((x) => x.id === next.id);
                  await onSave(
                    replaceById(config.fiscalAdjustments, next),
                    exists ? 'UPDATE' : 'CREATE',
                    `${exists ? 'Mengubah' : 'Menambah'} koreksi fiskal ${next.nama}`
                  );
                  setEditing(null);
                }}
              >
                <Save className="w-3.5 h-3.5" /> Simpan
              </button>
            </>
          }
        >
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Nama Koreksi">
              <input className={inputClass} value={editing.nama} onChange={(e) => setEditing({ ...editing, nama: e.target.value })} />
            </Field>
            <Field label="Jenis Koreksi">
              <select
                className={selectClass}
                value={editing.jenis}
                onChange={(e) => setEditing({ ...editing, jenis: e.target.value as FiscalAdjustment['jenis'] })}
              >
                {FISCAL_JENIS.map((j) => (
                  <option key={j.value} value={j.value}>{j.label}</option>
                ))}
              </select>
            </Field>
            <Field label="Akun Terkait">
              <CoaSelect value={editing.coaKode} onChange={(v) => setEditing({ ...editing, coaKode: v })} options={coaOptions} />
            </Field>
            <Field label="Nominal (Rp)">
              <input
                type="number"
                className={inputClass}
                value={editing.nominal}
                onChange={(e) => setEditing({ ...editing, nominal: Number(e.target.value) })}
              />
            </Field>
            <Field label="Keterangan" className="sm:col-span-2">
              <textarea
                className={`${inputClass} h-20 resize-y`}
                value={editing.keterangan}
                onChange={(e) => setEditing({ ...editing, keterangan: e.target.value })}
              />
            </Field>
          </div>
        </AccountingModal>
      )}
    </>
  );
};

// ---------------------------------------------------------------------------
// Akun Default
// ---------------------------------------------------------------------------
const DefaultAccountsPanel: React.FC<{
  config: AccountingConfig;
  crud: import('../../types.ts').CrudPermission;
  coaOptions: { value: string; label: string }[];
  busy: boolean;
  onSave: (next: AccountingDefaultAccounts) => Promise<void>;
}> = ({ config, crud, coaOptions, busy, onSave }) => {
  const [draft, setDraft] = useState<AccountingDefaultAccounts>(config.defaultAccounts);

  React.useEffect(() => {
    setDraft(config.defaultAccounts);
  }, [config.defaultAccounts]);

  const dirty = DEFAULT_ACCOUNT_FIELDS.some((f) => draft[f.key] !== config.defaultAccounts[f.key]);
  const editable = crud.update;

  return (
    <SectionCard
      title="Akun Default"
      subtitle="Akun kontrol yang dipakai jurnal otomatis. Mengubahnya akan mengalihkan posting jurnal baru ke akun yang dipilih."
      actions={
        <>
          <button
            type="button"
            className={btnGhost}
            disabled={!dirty || busy}
            onClick={() => setDraft(config.defaultAccounts)}
          >
            <RotateCcw className="w-3.5 h-3.5" /> Batalkan Perubahan
          </button>
          <button
            type="button"
            className={btnPrimary}
            disabled={!dirty || busy || !editable}
            onClick={() => void onSave(draft)}
          >
            <Save className="w-3.5 h-3.5" /> Simpan Akun Default
          </button>
        </>
      }
    >
      <div className="p-4 grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {DEFAULT_ACCOUNT_FIELDS.map((f) => (
          <Field key={f.key} label={f.label}>
            <CoaSelect
              value={draft[f.key]}
              onChange={(v) => setDraft({ ...draft, [f.key]: v })}
              options={coaOptions}
            />
          </Field>
        ))}
      </div>
    </SectionCard>
  );
};

// ---------------------------------------------------------------------------
// Konfigurasi Umum
// ---------------------------------------------------------------------------
const METODE_HPP: { value: string; label: string }[] = [
  { value: 'FULL_COSTING', label: 'Full Costing' },
  { value: 'VARIABLE_COSTING', label: 'Variable Costing' },
  { value: 'ACTIVITY_BASED', label: 'Activity Based Costing' },
];

const FiscalConfigPanel: React.FC<{
  config: AccountingConfig;
  crud: import('../../types.ts').CrudPermission;
  busy: boolean;
  onSave: (next: AccountingFiscalConfig) => Promise<void>;
}> = ({ config, crud, busy, onSave }) => {
  const [draft, setDraft] = useState<AccountingFiscalConfig>(config.fiscal);

  React.useEffect(() => {
    setDraft(config.fiscal);
  }, [config.fiscal]);

  const dirty =
    draft.tahunPajak !== config.fiscal.tahunPajak ||
    draft.tarifPphBadan !== config.fiscal.tarifPphBadan ||
    draft.ppnTarif !== config.fiscal.ppnTarif ||
    draft.metodeHpp !== config.fiscal.metodeHpp;

  return (
    <SectionCard
      title="Konfigurasi Umum"
      subtitle="Periode pajak berjalan, tarif pajak badan, tarif PPN dan metode perhitungan HPP."
      actions={
        <>
          <button
            type="button"
            className={btnGhost}
            disabled={!dirty || busy}
            onClick={() => setDraft(config.fiscal)}
          >
            <RotateCcw className="w-3.5 h-3.5" /> Batalkan Perubahan
          </button>
          <button
            type="button"
            className={btnPrimary}
            disabled={!dirty || busy || !crud.update}
            onClick={() => void onSave(draft)}
          >
            <Save className="w-3.5 h-3.5" /> Simpan Konfigurasi
          </button>
        </>
      }
    >
      <div className="p-4 grid sm:grid-cols-2 gap-3">
        <Field label="Tahun Pajak" hint="Periode pajak yang dipakai Laporan Pajak & Rekonsiliasi Fiskal">
          <input
            type="number"
            className={inputClass}
            value={draft.tahunPajak}
            onChange={(e) => setDraft({ ...draft, tahunPajak: Number(e.target.value) })}
          />
        </Field>
        <Field label="Metode HPP" hint="Dasar perhitungan biaya per nomor JO">
          <select
            className={selectClass}
            value={draft.metodeHpp}
            onChange={(e) => setDraft({ ...draft, metodeHpp: e.target.value })}
          >
            {METODE_HPP.map((m) => (
              <option key={m.value} value={m.value}>{m.label}</option>
            ))}
          </select>
        </Field>
        <Field label="Tarif PPh Badan (%)" hint="Tarif efektif PPh badan untuk perhitungan PPh 29">
          <input
            type="number"
            step="0.01"
            className={inputClass}
            value={draft.tarifPphBadan}
            onChange={(e) => setDraft({ ...draft, tarifPphBadan: Number(e.target.value) })}
          />
        </Field>
        <Field label="Tarif PPN (%)" hint="Tarif PPN default untuk PPN keluaran & masukan">
          <input
            type="number"
            step="0.01"
            className={inputClass}
            value={draft.ppnTarif}
            onChange={(e) => setDraft({ ...draft, ppnTarif: Number(e.target.value) })}
          />
        </Field>
      </div>
    </SectionCard>
  );
};
