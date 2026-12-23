import React, { useMemo, useState } from 'react';
import { Download, Pencil, Plus, Trash2 } from 'lucide-react';
import type { AccountingConfig, AccountingParty, CoaAccount, CoaAccountType, CrudPermission } from '../../types.ts';
import { COA_TYPE_LABEL, COA_TYPE_ORDER, DEFAULT_NORMAL_BALANCE } from '../../utils/accountingDefaults.ts';
import { sortCoa } from '../../utils/accounting.ts';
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
  Td,
  Th,
  btnDanger,
  btnGhost,
  btnPrimary,
  exportCsv,
  formatNumber,
  inputClass,
  labelClass,
  replaceById,
  selectClass,
  todayIso,
} from './AccountingUi.tsx';

type MasterSheet = 'acc_coa' | 'acc_customer' | 'acc_vendor';

interface AccountingMasterViewProps {
  sheet: MasterSheet;
  config: AccountingConfig;
  crud: CrudPermission;
  onSaveCoa: (next: CoaAccount[], action: 'CREATE' | 'UPDATE' | 'DELETE', details: string) => Promise<void>;
  onSaveParty: (
    kind: 'CUSTOMER' | 'VENDOR',
    next: AccountingParty[],
    action: 'CREATE' | 'UPDATE' | 'DELETE',
    details: string
  ) => Promise<void>;
}

const COA_TYPE_OPTIONS: { value: string; label: string }[] = COA_TYPE_ORDER.map((t) => ({
  value: t,
  label: `${t} — ${COA_TYPE_LABEL[t]}`,
}));

export const AccountingMasterView: React.FC<AccountingMasterViewProps> = ({
  sheet,
  config,
  crud,
  onSaveCoa,
  onSaveParty,
}) => {
  if (sheet === 'acc_coa') {
    return <MasterCoaSheet config={config} crud={crud} onSave={onSaveCoa} />;
  }
  return (
    <MasterPartySheet
      config={config}
      crud={crud}
      kind={sheet === 'acc_customer' ? 'CUSTOMER' : 'VENDOR'}
      onSave={onSaveParty}
    />
  );
};

// ---------------------------------------------------------------------------
// 01. MASTER COA
// ---------------------------------------------------------------------------
const MasterCoaSheet: React.FC<{
  config: AccountingConfig;
  crud: CrudPermission;
  onSave: (next: CoaAccount[], action: 'CREATE' | 'UPDATE' | 'DELETE', details: string) => Promise<void>;
}> = ({ config, crud, onSave }) => {
  const [search, setSearch] = useState('');
  const [tipeFilter, setTipeFilter] = useState('SEMUA');
  const [statusFilter, setStatusFilter] = useState('SEMUA');
  const [editing, setEditing] = useState<CoaAccount | null>(null);
  const [busy, setBusy] = useState(false);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sortCoa(config.coa).filter((a) => {
      if (tipeFilter !== 'SEMUA' && a.tipe !== tipeFilter) return false;
      if (statusFilter === 'AKTIF' && !a.aktif) return false;
      if (statusFilter === 'NONAKTIF' && a.aktif) return false;
      if (!q) return true;
      return [a.kode, a.nama, a.kelompok, COA_TYPE_LABEL[a.tipe]].join(' ').toLowerCase().includes(q);
    });
  }, [config.coa, search, tipeFilter, statusFilter]);

  const totalSaldoAwal = useMemo(
    () => rows.reduce((s, a) => s + (Number(a.saldoAwal) || 0), 0),
    [rows]
  );

  function openCreate() {
    const maxKode = config.coa.reduce((m, a) => Math.max(m, Number(a.kode) || 0), 0);
    setEditing({
      id: `coa-${Date.now()}`,
      kode: String(maxKode + 1),
      nama: '',
      tipe: 'BIAYA',
      kelompok: '',
      saldoNormal: 'DEBIT',
      saldoAwal: 0,
      kasBank: false,
      aktif: true,
      catatan: '',
      updatedAt: todayIso(),
    });
  }

  async function submit() {
    if (!editing) return;
    const exists = config.coa.some((a) => a.id === editing.id);
    if (exists ? !crud.update : !crud.create) return;
    if (!editing.kode.trim() || !editing.nama.trim()) return;
    setBusy(true);
    try {
      await onSave(
        replaceById(config.coa, { ...editing, updatedAt: todayIso() }),
        exists ? 'UPDATE' : 'CREATE',
        `${exists ? 'Mengubah' : 'Menambah'} COA ${editing.kode} ${editing.nama}`
      );
      setEditing(null);
    } finally {
      setBusy(false);
    }
  }

  async function remove(acc: CoaAccount) {
    if (!crud.delete) return;
    if (!window.confirm(`Hapus akun ${acc.kode} ${acc.nama}?`)) return;
    setBusy(true);
    try {
      await onSave(
        config.coa.filter((a) => a.id !== acc.id),
        'DELETE',
        `Menghapus COA ${acc.kode} ${acc.nama}`
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <AccountingPageHeader
        no="01"
        title="Master COA"
        subtitle="Daftar kode akun (Chart of Accounts) — struktur bebas dikustom"
        actions={
          <>
            <button
              type="button"
              className={btnGhost}
              onClick={() =>
                exportCsv(
                  'master-coa.csv',
                  ['Kode', 'Nama Akun', 'Tipe', 'Kelompok', 'Saldo Normal', 'Saldo Awal', 'Kas/Bank', 'Aktif'],
                  rows.map((a) => [
                    a.kode,
                    a.nama,
                    COA_TYPE_LABEL[a.tipe],
                    a.kelompok,
                    a.saldoNormal,
                    a.saldoAwal ?? 0,
                    a.kasBank ? 'YA' : 'TIDAK',
                    a.aktif ? 'AKTIF' : 'NONAKTIF',
                  ])
                )
              }
            >
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
            {crud.create && (
              <button type="button" className={btnPrimary} onClick={openCreate}>
                <Plus className="w-3.5 h-3.5" /> Tambah Akun
              </button>
            )}
          </>
        }
      />

      <AccountingFilterBar
        onReset={() => {
          setSearch('');
          setTipeFilter('SEMUA');
          setStatusFilter('SEMUA');
        }}
      >
        <SearchFilter value={search} onChange={setSearch} placeholder="Kode / nama akun…" />
        <SelectFilter
          label="Tipe Akun"
          value={tipeFilter}
          onChange={setTipeFilter}
          width="w-56"
          options={[{ value: 'SEMUA', label: 'Semua Tipe' }, ...COA_TYPE_OPTIONS]}
        />
        <SelectFilter
          label="Status"
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { value: 'SEMUA', label: 'Semua Status' },
            { value: 'AKTIF', label: 'Aktif' },
            { value: 'NONAKTIF', label: 'Non-aktif' },
          ]}
        />
        <div className="w-40">
          <label className={labelClass}>Total Saldo Awal</label>
          <div className="px-3 py-2 text-xs font-bold text-slate-900 tabular-nums bg-slate-50 rounded-lg border border-slate-200">
            {formatNumber(totalSaldoAwal, 0)}
          </div>
        </div>
      </AccountingFilterBar>

      <SectionCard title={`Daftar Akun (${rows.length})`} subtitle="Klik ikon pensil untuk mengubah struktur akun">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
            <tr>
              <Th className="w-24">Kode</Th>
              <Th>Nama Akun</Th>
              <Th className="w-40">Tipe</Th>
              <Th className="w-48">Kelompok</Th>
              <Th align="center" className="w-24">Saldo Normal</Th>
              <Th align="right" className="w-32">Saldo Awal</Th>
              <Th align="center" className="w-20">Kas/Bank</Th>
              <Th align="center" className="w-20">Status</Th>
              {(crud.update || crud.delete) && <Th align="right" className="w-20">Aksi</Th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 && <EmptyRow colSpan={9} message="Tidak ada akun yang cocok dengan filter." />}
            {rows.map((a) => (
              <tr key={a.id} className="hover:bg-slate-50">
                <Td className="font-mono font-semibold text-slate-900">{a.kode}</Td>
                <Td className="font-medium text-slate-800">{a.nama}</Td>
                <Td className="text-slate-600">{COA_TYPE_LABEL[a.tipe]}</Td>
                <Td className="text-slate-500">{a.kelompok || '-'}</Td>
                <Td align="center">
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      a.saldoNormal === 'DEBIT'
                        ? 'bg-blue-50 text-blue-700'
                        : 'bg-emerald-50 text-emerald-700'
                    }`}
                  >
                    {a.saldoNormal}
                  </span>
                </Td>
                <Td align="right" className="tabular-nums text-slate-700">
                  {formatNumber(a.saldoAwal ?? 0, 0)}
                </Td>
                <Td align="center" className="text-slate-500">
                  {a.kasBank ? '✓' : '-'}
                </Td>
                <Td align="center">
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      a.aktif ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {a.aktif ? 'AKTIF' : 'NON'}
                  </span>
                </Td>
                {(crud.update || crud.delete) && (
                  <Td align="right">
                    <div className="flex items-center justify-end gap-1">
                      {crud.update && (
                        <button
                          type="button"
                          className="p-1.5 rounded hover:bg-slate-200 text-slate-600 cursor-pointer"
                          onClick={() => setEditing(a)}
                          title="Ubah"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {crud.delete && (
                        <button
                          type="button"
                          className="p-1.5 rounded hover:bg-rose-100 text-rose-600 cursor-pointer"
                          onClick={() => remove(a)}
                          title="Hapus"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </Td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </SectionCard>

      {editing && (
        <AccountingModal
          title={config.coa.some((a) => a.id === editing.id) ? 'Ubah Akun COA' : 'Tambah Akun COA'}
          subtitle="Kode, nama, tipe, dan kelompok akun dapat dikustom bebas"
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Field label="Kode Akun">
              <input
                className={inputClass}
                value={editing.kode}
                onChange={(e) => setEditing({ ...editing, kode: e.target.value })}
              />
            </Field>
            <Field label="Nama Akun">
              <input
                className={inputClass}
                value={editing.nama}
                onChange={(e) => setEditing({ ...editing, nama: e.target.value })}
              />
            </Field>
            <Field label="Tipe Akun">
              <select
                className={selectClass}
                value={editing.tipe}
                onChange={(e) => {
                  const tipe = e.target.value as CoaAccountType;
                  setEditing({ ...editing, tipe, saldoNormal: DEFAULT_NORMAL_BALANCE[tipe] });
                }}
              >
                {COA_TYPE_ORDER.map((t) => (
                  <option key={t} value={t}>
                    {t} — {COA_TYPE_LABEL[t]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Kelompok / Sub-klasifikasi">
              <input
                className={inputClass}
                value={editing.kelompok}
                placeholder="cth. Aset Lancar / Biaya Operasional"
                onChange={(e) => setEditing({ ...editing, kelompok: e.target.value })}
              />
            </Field>
            <Field label="Saldo Normal">
              <select
                className={selectClass}
                value={editing.saldoNormal}
                onChange={(e) =>
                  setEditing({ ...editing, saldoNormal: e.target.value as CoaAccount['saldoNormal'] })
                }
              >
                <option value="DEBIT">DEBIT</option>
                <option value="KREDIT">KREDIT</option>
              </select>
            </Field>
            <Field label="Saldo Awal (Rp)">
              <input
                type="number"
                className={inputClass}
                value={editing.saldoAwal ?? 0}
                onChange={(e) => setEditing({ ...editing, saldoAwal: Number(e.target.value) })}
              />
            </Field>
            <Field label="Akun Kas / Bank">
              <label className="flex items-center gap-2 text-xs text-slate-700 mt-2">
                <input
                  type="checkbox"
                  checked={Boolean(editing.kasBank)}
                  onChange={(e) => setEditing({ ...editing, kasBank: e.target.checked })}
                />
                Tandai sebagai akun kas/bank
              </label>
            </Field>
            <Field label="Status">
              <label className="flex items-center gap-2 text-xs text-slate-700 mt-2">
                <input
                  type="checkbox"
                  checked={editing.aktif}
                  onChange={(e) => setEditing({ ...editing, aktif: e.target.checked })}
                />
                Aktif
              </label>
            </Field>
            <Field label="Catatan" className="sm:col-span-2">
              <input
                className={inputClass}
                value={editing.catatan ?? ''}
                onChange={(e) => setEditing({ ...editing, catatan: e.target.value })}
              />
            </Field>
          </div>
        </AccountingModal>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// 02/03. MASTER CUSTOMER & MASTER VENDOR
// ---------------------------------------------------------------------------
const MasterPartySheet: React.FC<{
  config: AccountingConfig;
  crud: CrudPermission;
  kind: 'CUSTOMER' | 'VENDOR';
  onSave: (
    kind: 'CUSTOMER' | 'VENDOR',
    next: AccountingParty[],
    action: 'CREATE' | 'UPDATE' | 'DELETE',
    details: string
  ) => Promise<void>;
}> = ({ config, crud, kind, onSave }) => {
  const isCustomer = kind === 'CUSTOMER';
  const list = isCustomer ? config.customers : config.vendors;
  const coaOptions = useMemo(
    () => sortCoa(config.coa).map((a) => ({ value: a.kode, label: `${a.kode} — ${a.nama}` })),
    [config.coa]
  );
  const defaultAkun = isCustomer ? config.defaultAccounts.piutangUsaha : config.defaultAccounts.hutangUsaha;

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('SEMUA');
  const [kotaFilter, setKotaFilter] = useState('SEMUA');
  const [editing, setEditing] = useState<AccountingParty | null>(null);
  const [busy, setBusy] = useState(false);

  const kotaOptions = useMemo(() => {
    const set = new Set(list.map((p) => (p.kota ?? '').trim()).filter(Boolean));
    return [...set].sort((a, b) => a.localeCompare(b, 'id'));
  }, [list]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return list
      .filter((p) => {
        if (statusFilter === 'AKTIF' && !p.aktif) return false;
        if (statusFilter === 'NONAKTIF' && p.aktif) return false;
        if (kotaFilter !== 'SEMUA' && (p.kota ?? '') !== kotaFilter) return false;
        if (!q) return true;
        return [p.kode, p.nama, p.npwp, p.alamat, p.kota, p.kontak, p.telepon, p.email]
          .join(' ')
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
  }, [list, search, statusFilter, kotaFilter]);

  const totalSaldoAwal = useMemo(() => rows.reduce((s, p) => s + (Number(p.saldoAwal) || 0), 0), [rows]);

  function openCreate() {
    let max = 0;
    for (const p of list) {
      const m = p.kode.match(/(\d+)$/);
      if (m) max = Math.max(max, Number(m[1]));
    }
    setEditing({
      id: `pty-${kind.toLowerCase()}-${Date.now()}`,
      kode: `${isCustomer ? 'CUS' : 'VEN'}-${String(max + 1).padStart(3, '0')}`,
      nama: '',
      npwp: '',
      alamat: '',
      kota: '',
      kontak: '',
      telepon: '',
      email: '',
      terminHari: isCustomer ? 30 : 14,
      akunKode: defaultAkun,
      saldoAwal: 0,
      aktif: true,
      catatan: '',
      updatedAt: todayIso(),
    });
  }

  async function submit() {
    if (!editing) return;
    const exists = list.some((p) => p.id === editing.id);
    if (exists ? !crud.update : !crud.create) return;
    if (!editing.nama.trim()) return;
    setBusy(true);
    try {
      await onSave(
        kind,
        replaceById(list, { ...editing, updatedAt: todayIso() }),
        exists ? 'UPDATE' : 'CREATE',
        `${exists ? 'Mengubah' : 'Menambah'} ${isCustomer ? 'Customer' : 'Vendor'} ${editing.nama}`
      );
      setEditing(null);
    } finally {
      setBusy(false);
    }
  }

  async function remove(party: AccountingParty) {
    if (!crud.delete) return;
    if (!window.confirm(`Hapus ${isCustomer ? 'customer' : 'vendor'} ${party.nama}?`)) return;
    setBusy(true);
    try {
      await onSave(
        kind,
        list.filter((p) => p.id !== party.id),
        'DELETE',
        `Menghapus ${isCustomer ? 'Customer' : 'Vendor'} ${party.nama}`
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <AccountingPageHeader
        no={isCustomer ? '02' : '03'}
        title={isCustomer ? 'Master Customer' : 'Master Vendor'}
        subtitle={
          isCustomer
            ? 'Data pelanggan — dipakai untuk Sales Invoice, piutang, dan rekap penjualan'
            : 'Data pemasok — dipakai untuk Purchase Invoice, hutang, dan rekap HPP'
        }
        actions={
          <>
            <button
              type="button"
              className={btnGhost}
              onClick={() =>
                exportCsv(
                  `master-${isCustomer ? 'customer' : 'vendor'}.csv`,
                  ['Kode', 'Nama', 'NPWP', 'Alamat', 'Kota', 'Kontak', 'Telepon', 'Email', 'Termin (hari)', 'Akun', 'Saldo Awal', 'Status'],
                  rows.map((p) => [
                    p.kode,
                    p.nama,
                    p.npwp,
                    p.alamat,
                    p.kota ?? '',
                    p.kontak ?? '',
                    p.telepon ?? '',
                    p.email ?? '',
                    p.terminHari,
                    p.akunKode ?? '',
                    p.saldoAwal ?? 0,
                    p.aktif ? 'AKTIF' : 'NONAKTIF',
                  ])
                )
              }
            >
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
            {crud.create && (
              <button type="button" className={btnPrimary} onClick={openCreate}>
                <Plus className="w-3.5 h-3.5" /> Tambah {isCustomer ? 'Customer' : 'Vendor'}
              </button>
            )}
          </>
        }
      />

      <AccountingFilterBar
        onReset={() => {
          setSearch('');
          setStatusFilter('SEMUA');
          setKotaFilter('SEMUA');
        }}
      >
        <SearchFilter
          value={search}
          onChange={setSearch}
          placeholder={`Nama / NPWP / ${isCustomer ? 'customer' : 'vendor'}…`}
        />
        <SelectFilter
          label="Kota"
          value={kotaFilter}
          onChange={setKotaFilter}
          width="w-44"
          options={[
            { value: 'SEMUA', label: 'Semua Kota' },
            ...kotaOptions.map((k) => ({ value: k, label: k })),
          ]}
        />
        <SelectFilter
          label="Status"
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { value: 'SEMUA', label: 'Semua Status' },
            { value: 'AKTIF', label: 'Aktif' },
            { value: 'NONAKTIF', label: 'Non-aktif' },
          ]}
        />
        <div className="w-44">
          <label className={labelClass}>Total Saldo Awal</label>
          <div className="px-3 py-2 text-xs font-bold text-slate-900 tabular-nums bg-slate-50 rounded-lg border border-slate-200">
            {formatNumber(totalSaldoAwal, 0)}
          </div>
        </div>
      </AccountingFilterBar>

      <SectionCard
        title={`Daftar ${isCustomer ? 'Customer' : 'Vendor'} (${rows.length})`}
        subtitle="Akun kontrol menentukan akun piutang/hutang yang dipakai saat posting jurnal"
      >
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
            <tr>
              <Th className="w-24">Kode</Th>
              <Th>Nama</Th>
              <Th className="w-40">NPWP</Th>
              <Th>Alamat</Th>
              <Th className="w-28">Kota</Th>
              <Th className="w-32">Kontak</Th>
              <Th align="center" className="w-20">Termin</Th>
              <Th className="w-40">Akun Kontrol</Th>
              <Th align="right" className="w-28">Saldo Awal</Th>
              <Th align="center" className="w-20">Status</Th>
              {(crud.update || crud.delete) && <Th align="right" className="w-20">Aksi</Th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 && <EmptyRow colSpan={11} message="Tidak ada data yang cocok dengan filter." />}
            {rows.map((p) => (
              <tr key={p.id} className="hover:bg-slate-50">
                <Td className="font-mono font-semibold text-slate-900">{p.kode}</Td>
                <Td className="font-medium text-slate-800">{p.nama}</Td>
                <Td className="font-mono text-slate-600">{p.npwp || '-'}</Td>
                <Td className="text-slate-600 max-w-xs truncate" >{p.alamat || '-'}</Td>
                <Td className="text-slate-600">{p.kota || '-'}</Td>
                <Td className="text-slate-600">
                  {p.kontak || '-'}
                  {p.telepon ? <span className="block font-mono text-slate-400">{p.telepon}</span> : null}
                </Td>
                <Td align="center" className="text-slate-600">
                  {p.terminHari} hr
                </Td>
                <Td className="font-mono text-slate-600">{p.akunKode || '-'}</Td>
                <Td align="right" className="tabular-nums text-slate-700">
                  {formatNumber(p.saldoAwal ?? 0, 0)}
                </Td>
                <Td align="center">
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      p.aktif ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {p.aktif ? 'AKTIF' : 'NON'}
                  </span>
                </Td>
                {(crud.update || crud.delete) && (
                  <Td align="right">
                    <div className="flex items-center justify-end gap-1">
                      {crud.update && (
                        <button
                          type="button"
                          className="p-1.5 rounded hover:bg-slate-200 text-slate-600 cursor-pointer"
                          onClick={() => setEditing(p)}
                          title="Ubah"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {crud.delete && (
                        <button
                          type="button"
                          className="p-1.5 rounded hover:bg-rose-100 text-rose-600 cursor-pointer"
                          onClick={() => remove(p)}
                          title="Hapus"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </Td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </SectionCard>

      {editing && (
        <AccountingModal
          title={`${list.some((p) => p.id === editing.id) ? 'Ubah' : 'Tambah'} ${
            isCustomer ? 'Customer' : 'Vendor'
          }`}
          subtitle="Seluruh kolom dapat dikustom sesuai kebutuhan perusahaan"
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Field label="Kode">
              <input
                className={inputClass}
                value={editing.kode}
                onChange={(e) => setEditing({ ...editing, kode: e.target.value })}
              />
            </Field>
            <Field label="Nama">
              <input
                className={inputClass}
                value={editing.nama}
                onChange={(e) => setEditing({ ...editing, nama: e.target.value })}
              />
            </Field>
            <Field label="NPWP">
              <input
                className={inputClass}
                value={editing.npwp}
                onChange={(e) => setEditing({ ...editing, npwp: e.target.value })}
              />
            </Field>
            <Field label="Kota">
              <input
                className={inputClass}
                value={editing.kota ?? ''}
                onChange={(e) => setEditing({ ...editing, kota: e.target.value })}
              />
            </Field>
            <Field label="Alamat" className="sm:col-span-2">
              <textarea
                className={`${inputClass} h-20`}
                value={editing.alamat}
                onChange={(e) => setEditing({ ...editing, alamat: e.target.value })}
              />
            </Field>
            <Field label="Kontak (PIC)">
              <input
                className={inputClass}
                value={editing.kontak ?? ''}
                onChange={(e) => setEditing({ ...editing, kontak: e.target.value })}
              />
            </Field>
            <Field label="Telepon">
              <input
                className={inputClass}
                value={editing.telepon ?? ''}
                onChange={(e) => setEditing({ ...editing, telepon: e.target.value })}
              />
            </Field>
            <Field label="Email">
              <input
                className={inputClass}
                value={editing.email ?? ''}
                onChange={(e) => setEditing({ ...editing, email: e.target.value })}
              />
            </Field>
            <Field label="Termin Pembayaran (hari)">
              <input
                type="number"
                className={inputClass}
                value={editing.terminHari}
                onChange={(e) => setEditing({ ...editing, terminHari: Number(e.target.value) })}
              />
            </Field>
            <Field label="Akun Kontrol">
              <CoaSelect
                value={editing.akunKode ?? ''}
                onChange={(kode) => setEditing({ ...editing, akunKode: kode })}
                options={coaOptions}
              />
            </Field>
            <Field label="Saldo Awal (Rp)">
              <input
                type="number"
                className={inputClass}
                value={editing.saldoAwal ?? 0}
                onChange={(e) => setEditing({ ...editing, saldoAwal: Number(e.target.value) })}
              />
            </Field>
            <Field label="Status">
              <label className="flex items-center gap-2 text-xs text-slate-700 mt-2">
                <input
                  type="checkbox"
                  checked={editing.aktif}
                  onChange={(e) => setEditing({ ...editing, aktif: e.target.checked })}
                />
                Aktif
              </label>
            </Field>
            <Field label="Catatan" className="sm:col-span-2">
              <input
                className={inputClass}
                value={editing.catatan ?? ''}
                onChange={(e) => setEditing({ ...editing, catatan: e.target.value })}
              />
            </Field>
          </div>
          <div className="mt-4 flex items-center justify-between">
            <p className="text-[11px] text-slate-400">
              Data ini menjadi sumber otomatis untuk Bill To / Vendor beserta NPWP pada form invoice.
            </p>
            {crud.delete && list.some((p) => p.id === editing.id) && (
              <button
                type="button"
                className={btnDanger}
                onClick={() => {
                  const target = editing;
                  setEditing(null);
                  void remove(target);
                }}
              >
                <Trash2 className="w-3.5 h-3.5" /> Hapus
              </button>
            )}
          </div>
        </AccountingModal>
      )}
    </div>
  );
};
