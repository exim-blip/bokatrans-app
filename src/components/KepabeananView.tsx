import React, { useEffect, useMemo, useState } from 'react';
import { Edit3, Filter, Plus, RotateCcw, Search, SlidersHorizontal, Sparkles, Trash2, X } from 'lucide-react';
import type { CrudPermission, KepabeananPib, Shipment } from '../types.ts';
import { formatDateId } from '../utils/formatters.ts';
import {
  createEmptyDataShipmentFilters,
  describeActiveDataShipmentFilters,
  hasActiveDataShipmentFilters,
  loadSavedDataShipmentFilters,
  matchesDataShipmentColumnAndSearchFilters,
  saveDataShipmentFilters,
} from '../utils/shipmentFilters.ts';
import type { PersistedDataShipmentFilters } from '../utils/shipmentFilters.ts';
import { NO_RESPON_LABEL, buildAutoPibRows, isAutoPibRow } from '../utils/kepabeanan.ts';

interface KepabeananViewProps {
  kepabeanan: KepabeananPib[];
  shipments: Shipment[];
  userId?: string;
  workTypeOptions?: string[];
  responOptions?: string[];
  crud: CrudPermission;
  onSaveKepabeanan: (
    nextItems: KepabeananPib[],
    nextShipments: Shipment[] | undefined,
    action: 'CREATE' | 'UPDATE' | 'DELETE',
    details: string
  ) => Promise<void>;
  onSaveResponOptions: (nextOptions: string[]) => Promise<void>;
}

const RESPON_OPTIONS = ['SPJH', 'SPJM', 'SPJK', 'SPPB', 'NPD/DNP', 'SPTNP'];

export const KepabeananView: React.FC<KepabeananViewProps> = ({
  kepabeanan,
  shipments,
  userId,
  workTypeOptions,
  responOptions,
  crud,
  onSaveKepabeanan,
  onSaveResponOptions,
}) => {
  const defaultYear = useMemo(
    () =>
      shipments.reduce(
        (max, s) => Math.max(max, s.tahun || 0),
        new Date().getFullYear()
      ),
    [shipments]
  );
  const [shipmentFilters, setShipmentFilters] = useState<PersistedDataShipmentFilters>(() =>
    loadSavedDataShipmentFilters(userId, defaultYear)
  );

  useEffect(() => {
    setShipmentFilters(loadSavedDataShipmentFilters(userId, defaultYear));
  }, [userId, defaultYear]);

  const hasSyncedShipmentFilter = useMemo(
    () => hasActiveDataShipmentFilters(shipmentFilters),
    [shipmentFilters]
  );
  const syncedFilterSummary = useMemo(
    () => describeActiveDataShipmentFilters(shipmentFilters),
    [shipmentFilters]
  );

  const [search, setSearch] = useState('');
  const [responFilter, setResponFilter] = useState('ALL');
  const [showResponModal, setShowResponModal] = useState(false);
  const [newRespon, setNewRespon] = useState('');
  const [editingResponIndex, setEditingResponIndex] = useState<number | null>(null);
  const [editingResponValue, setEditingResponValue] = useState('');
  const [responError, setResponError] = useState<string | null>(null);
  const [savingRespon, setSavingRespon] = useState(false);
  const [editing, setEditing] = useState<KepabeananPib | null>(null);
  const [syncToShipment, setSyncToShipment] = useState(true);

  const activeResponOptions = useMemo(
    () => (responOptions?.length ? responOptions : RESPON_OPTIONS),
    [responOptions]
  );

  // Pastikan "Belum Ada Respon" dan nilai Respon yang sedang dipilih selalu tersedia di dropdown.
  const responOptionsWithCurrent = useMemo(() => {
    const base = activeResponOptions.includes(NO_RESPON_LABEL)
      ? activeResponOptions
      : [NO_RESPON_LABEL, ...activeResponOptions];
    const current = editing?.respon;
    return current && !base.includes(current) ? [...base, current] : base;
  }, [activeResponOptions, editing?.respon]);

  const responFilterOptions = useMemo(
    () =>
      Array.from(
        new Set([
          ...activeResponOptions,
          NO_RESPON_LABEL,
          ...kepabeanan.map((k) => k.respon).filter(Boolean),
        ])
      ),
    [activeResponOptions, kepabeanan]
  );

  // Baris turunan dari Data Shipment (mengikuti No. Order) yang belum memiliki record PIB.
  const autoPibRows = useMemo(
    () => buildAutoPibRows(shipments, kepabeanan),
    [shipments, kepabeanan]
  );

  const baseRows = useMemo(
    () => [...kepabeanan, ...autoPibRows],
    [kepabeanan, autoPibRows]
  );

  async function saveResponOptionsList(nextOptions: string[]) {
    setSavingRespon(true);
    setResponError(null);
    try {
      await onSaveResponOptions(nextOptions);
    } catch (err) {
      setResponError((err as Error).message || 'Gagal menyimpan daftar Respon.');
      throw err;
    } finally {
      setSavingRespon(false);
    }
  }

  async function handleAddResponOption(e: React.FormEvent) {
    e.preventDefault();
    const value = newRespon.trim().toUpperCase();
    if (!value) return;
    if (activeResponOptions.some((o) => o.toLowerCase() === value.toLowerCase())) {
      setResponError(`"${value}" sudah ada di daftar Respon.`);
      return;
    }
    try {
      await saveResponOptionsList([...activeResponOptions, value]);
    } catch {
      return;
    }
    setNewRespon('');
  }

  async function handleSaveEditedResponOption(index: number) {
    const value = editingResponValue.trim().toUpperCase();
    if (!value) {
      setResponError('Nama pilihan Respon tidak boleh kosong.');
      return;
    }
    if (
      activeResponOptions.some(
        (o, i) => i !== index && o.toLowerCase() === value.toLowerCase()
      )
    ) {
      setResponError(`"${value}" sudah ada di daftar Respon.`);
      return;
    }
    const previous = activeResponOptions[index];
    const nextList = activeResponOptions.filter((_, i) => i !== index);
    nextList.splice(index, 0, value);
    try {
      await saveResponOptionsList(nextList);
    } catch {
      return;
    }
    if (responFilter === previous) setResponFilter(value);
    setEditingResponIndex(null);
    setEditingResponValue('');
  }

  async function handleDeleteResponOption(index: number) {
    if (activeResponOptions.length <= 1) {
      setResponError('Daftar Respon harus memiliki minimal satu pilihan.');
      return;
    }
    const previous = activeResponOptions[index];
    try {
      await saveResponOptionsList(activeResponOptions.filter((_, i) => i !== index));
    } catch {
      return;
    }
    if (responFilter === previous) setResponFilter('ALL');
  }

  const filtered = useMemo(() => {
    const shipmentById = new Map<string, Shipment>();
    const shipmentByOrder = new Map<string, Shipment>();
    if (hasSyncedShipmentFilter) {
      for (const s of shipments) {
        shipmentById.set(s.id, s);
        if (s.noOrder) {
          shipmentByOrder.set(s.noOrder.trim().toLowerCase(), s);
        }
      }
    }

    const q = search.trim().toLowerCase();
    const syncedSearch = shipmentFilters.search.trim().toLowerCase();

    return baseRows.filter((k) => {
      if (hasSyncedShipmentFilter) {
        const linkedShipment =
          (k.shipmentId ? shipmentById.get(k.shipmentId) : undefined) ||
          (k.noOrder ? shipmentByOrder.get(k.noOrder.trim().toLowerCase()) : undefined);

        if (linkedShipment) {
          if (
            !matchesDataShipmentColumnAndSearchFilters(
              linkedShipment,
              shipmentFilters,
              workTypeOptions
            )
          ) {
            return false;
          }
        } else if (syncedSearch) {
          const matchesStandalone =
            k.noOrder.toLowerCase().includes(syncedSearch) ||
            k.cnee.toLowerCase().includes(syncedSearch) ||
            k.noAju.toLowerCase().includes(syncedSearch) ||
            k.nopenPib.toLowerCase().includes(syncedSearch);
          if (!matchesStandalone) return false;
        }
      }

      if (responFilter !== 'ALL' && k.respon !== responFilter) return false;
      if (!q) return true;
      return (
        k.noOrder.toLowerCase().includes(q) ||
        k.cnee.toLowerCase().includes(q) ||
        k.noAju.toLowerCase().includes(q) ||
        k.nopenPib.toLowerCase().includes(q)
      );
    });
  }, [
    baseRows,
    shipments,
    hasSyncedShipmentFilter,
    shipmentFilters,
    workTypeOptions,
    search,
    responFilter,
  ]);

  const handleResetSyncedShipmentFilters = () => {
    const empty = createEmptyDataShipmentFilters(shipmentFilters.yearFilter);
    saveDataShipmentFilters(userId, empty);
    setShipmentFilters(empty);
  };

  function openCreate() {
    if (!crud.create) return;
    setEditing({
      id: `pib-${Date.now()}`,
      shipmentId: '',
      noOrder: '',
      cnee: '',
      noAju: '',
      respon: NO_RESPON_LABEL,
      tglNhi: '',
      nopenPib: '',
      tglPib: '',
      tglResponPib: '',
      tglPemeriksaan: '',
      tglNpdDnp: '',
      tglSubmitNpdDnp: '',
      tglSptnp: '',
      tglSppb: '',
      updatedAt: new Date().toISOString(),
    });
    setSyncToShipment(true);
  }

  function handleSelectShipment(shipmentId: string) {
    if (!editing) return;
    if (!shipmentId) {
      setEditing({
        ...editing,
        shipmentId: '',
        noOrder: '',
        cnee: '',
        noAju: '',
        respon: editing.respon || NO_RESPON_LABEL,
      });
      return;
    }
    const s = shipments.find((x) => x.id === shipmentId);
    if (!s) return;
    setEditing({
      ...editing,
      shipmentId: s.id,
      noOrder: s.noOrder,
      cnee: s.cnee,
      noAju: s.noAju,
    });
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    const exists = kepabeanan.some((k) => k.id === editing.id);
    if (exists ? !crud.update : !crud.create) return;
    const updatedRow: KepabeananPib = {
      ...editing,
      respon: editing.respon.trim() || NO_RESPON_LABEL,
      updatedAt: new Date().toISOString(),
    };
    const nextItems = exists
      ? kepabeanan.map((k) => (k.id === editing.id ? updatedRow : k))
      : [updatedRow, ...kepabeanan];

    let nextShipments: Shipment[] | undefined;
    if (syncToShipment && editing.shipmentId) {
      nextShipments = shipments.map((s) => {
        if (s.id !== editing.shipmentId) return s;
        let nextStatus = s.status;
        if (editing.respon === 'SPJM' || editing.respon === 'SPJK' || editing.respon === 'SPPB') {
          if (s.status !== 'DELIVERY' && s.status !== 'INVOICE' && s.status !== 'SELESAI') {
            nextStatus = editing.respon;
          }
        }
        return {
          ...s,
          noAju: editing.noAju || s.noAju,
          status: nextStatus,
          updatedAt: new Date().toISOString(),
        };
      });
    }

    await onSaveKepabeanan(
      nextItems,
      nextShipments,
      exists ? 'UPDATE' : 'CREATE',
      `${exists ? 'Update' : 'Tambah'} Data Kepabeanan (PIB) No. Order ${editing.noOrder} (${updatedRow.respon})`
    );
    setEditing(null);
  }

  async function handleDelete(item: KepabeananPib) {
    if (!crud.delete) return;
    const nextItems = kepabeanan.filter((k) => k.id !== item.id);
    await onSaveKepabeanan(
      nextItems,
      undefined,
      'DELETE',
      `Menghapus Data Kepabeanan PIB No. Order ${item.noOrder}`
    );
  }

  function handleResetRow(item: KepabeananPib) {
    if (!crud.update) return;
    setEditing({
      ...item,
      noAju: '',
      respon: NO_RESPON_LABEL,
      tglNhi: '',
      nopenPib: '',
      tglPib: '',
      tglResponPib: '',
      tglPemeriksaan: '',
      tglNpdDnp: '',
      tglSubmitNpdDnp: '',
      tglSptnp: '',
      tglSppb: '',
    });
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
            Data Kepabeanan (PIB)
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Tabel relasional khusus proses Bea Cukai mulai dari Respon PIB hingga tanggal SPPB
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(crud.create || crud.update) && (
            <button
              type="button"
              onClick={() => {
                setResponError(null);
                setShowResponModal(true);
              }}
              className="border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold px-4 py-2.5 rounded-lg text-xs inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span>Kelola Daftar Respon</span>
            </button>
          )}

          {crud.create && (
            <button
              onClick={openCreate}
              className="bg-blue-700 hover:bg-blue-800 text-white font-semibold px-4 py-2.5 rounded-lg text-xs inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Record Kepabeanan</span>
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari No. Order, CNEE, No. AJU, Nopen..."
            className="pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-xs w-72 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {['ALL', ...responFilterOptions].map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => setResponFilter(opt)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                responFilter === opt
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {opt === 'ALL' ? 'Semua Respon' : opt}
            </button>
          ))}
        </div>
      </div>

      {hasSyncedShipmentFilter && (
        <div className="bg-blue-50/70 border border-blue-200 rounded-xl px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-blue-900">
          <div className="flex items-center gap-2 min-w-0">
            <Filter className="w-3.5 h-3.5 text-blue-700 shrink-0" />
            <span className="truncate">
              Mengikuti filter aktif Data Shipment ({syncedFilterSummary}) · Menampilkan{' '}
              <span className="font-mono font-bold tabular-nums">{filtered.length}</span> dari{' '}
              <span className="font-mono font-semibold tabular-nums">{kepabeanan.length}</span> data
            </span>
          </div>
          <button
            type="button"
            onClick={handleResetSyncedShipmentFilters}
            className="px-3 py-1.5 border border-blue-200 bg-white hover:bg-blue-50 rounded-lg text-xs font-semibold text-blue-700 inline-flex items-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Tampilkan Semua</span>
          </button>
        </div>
      )}

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-auto max-h-[70vh]">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold sticky top-0 z-10">
              <tr>
                {(crud.update || crud.delete) && <th className="px-3 py-3 text-left">Aksi</th>}
                <th className="px-3 py-3 whitespace-nowrap">No. Order</th>
                <th className="px-3 py-3 min-w-[160px]">CNEE / Importir</th>
                <th className="px-3 py-3 whitespace-nowrap">No. AJU</th>
                <th className="px-3 py-3">Respon</th>
                <th className="px-3 py-3 whitespace-nowrap">NHI</th>
                <th className="px-3 py-3 whitespace-nowrap">Nopen PIB</th>
                <th className="px-3 py-3 whitespace-nowrap">Tgl PIB</th>
                <th className="px-3 py-3 whitespace-nowrap">SPJM/K/H</th>
                <th className="px-3 py-3 whitespace-nowrap">Pemeriksaan</th>
                <th className="px-3 py-3 whitespace-nowrap">NPD/DNP</th>
                <th className="px-3 py-3 whitespace-nowrap">Submit NPD</th>
                <th className="px-3 py-3 whitespace-nowrap">SPTNP</th>
                <th className="px-3 py-3 whitespace-nowrap">Tgl SPPB</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={crud.update || crud.delete ? 14 : 13}
                    className="px-4 py-10 text-center text-slate-500"
                  >
                    Belum ada data kepabeanan yang cocok.
                  </td>
                </tr>
              ) : (
                filtered.map((k) => {
                  const isAuto = isAutoPibRow(k);
                  return (
                    <tr
                      key={k.id}
                      className={isAuto ? 'bg-amber-50/50 hover:bg-amber-50' : 'hover:bg-slate-50'}
                    >
                      {(crud.update || crud.delete) && (
                        <td className="px-3 py-3 whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {crud.update && (
                              <button
                                type="button"
                                onClick={() => setEditing({ ...k })}
                                className="p-1.5 text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded cursor-pointer"
                                title={isAuto ? 'Isi Data PIB' : 'Edit Data PIB'}
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {!isAuto && crud.update && (
                              <button
                                type="button"
                                onClick={() => handleResetRow(k)}
                                className="p-1.5 text-slate-600 hover:text-amber-700 hover:bg-amber-50 rounded cursor-pointer"
                                title="Reset ke Belum Ada Respon"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {!isAuto && crud.delete && (
                              <button
                                type="button"
                                onClick={() => handleDelete(k)}
                                className="p-1.5 text-slate-600 hover:text-red-700 hover:bg-red-50 rounded cursor-pointer"
                                title="Hapus Data PIB"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                      <td className="px-3 py-3 font-mono font-bold text-blue-700">
                        <span className="inline-flex items-center gap-1.5">
                          {k.noOrder}
                          {isAuto && (
                            <Sparkles
                              className="w-3.5 h-3.5 text-amber-600 shrink-0"
                              aria-label="Terisi otomatis dari Data Shipment"
                            />
                          )}
                        </span>
                      </td>
                      <td className="px-3 py-3 font-semibold text-slate-900">{k.cnee}</td>
                      <td className="px-3 py-3 font-mono text-slate-700 whitespace-nowrap">
                        {k.noAju || '-'}
                      </td>
                      <td className="px-3 py-3 font-mono font-bold">
                        <span
                          className={
                            k.respon === 'SPPB'
                              ? 'text-emerald-700'
                              : k.respon === 'SPJM' || k.respon === 'SPTNP'
                                ? 'text-red-600'
                                : k.respon === NO_RESPON_LABEL || !k.respon
                                  ? 'text-slate-400'
                                  : 'text-amber-700'
                          }
                        >
                          {k.respon || NO_RESPON_LABEL}
                        </span>
                      </td>
                    <td className="px-3 py-3 font-mono text-slate-600 whitespace-nowrap">
                      {formatDateId(k.tglNhi || '')}
                    </td>
                    <td className="px-3 py-3 font-mono text-slate-800">{k.nopenPib || '-'}</td>
                    <td className="px-3 py-3 font-mono text-slate-600 whitespace-nowrap">
                      {formatDateId(k.tglPib)}
                    </td>
                    <td className="px-3 py-3 font-mono text-slate-600 whitespace-nowrap">
                      {formatDateId(k.tglResponPib)}
                    </td>
                    <td className="px-3 py-3 font-mono text-slate-600 whitespace-nowrap">
                      {formatDateId(k.tglPemeriksaan)}
                    </td>
                    <td className="px-3 py-3 font-mono text-slate-600 whitespace-nowrap">
                      {formatDateId(k.tglNpdDnp)}
                    </td>
                    <td className="px-3 py-3 font-mono text-slate-600 whitespace-nowrap">
                      {formatDateId(k.tglSubmitNpdDnp)}
                    </td>
                    <td className="px-3 py-3 font-mono text-slate-600 whitespace-nowrap">
                      {formatDateId(k.tglSptnp)}
                    </td>
                    <td className="px-3 py-3 font-mono font-semibold text-emerald-700 whitespace-nowrap">
                      {formatDateId(k.tglSppb)}
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Edit / Create */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between sticky top-0 bg-white">
              {editing && isAutoPibRow(editing) ? (
                <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold uppercase tracking-wide">
                  <Sparkles className="w-3 h-3" />
                  <span>Otomatis dari No. Order {editing.noOrder}</span>
                </span>
              ) : null}
              <h3 className="font-display text-base font-bold text-slate-900">
                Form Data Kepabeanan (PIB)
              </h3>
              <button
                onClick={() => setEditing(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Tautkan ke Shipment (No. Order)
                  </label>
                  <select
                    value={editing.shipmentId}
                    onChange={(e) => handleSelectShipment(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                  >
                    <option value="">-- Pilih Data Shipment --</option>
                    {shipments.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.noOrder} — {s.cnee} ({s.noInv})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">No. Order</label>
                  <input
                    type="text"
                    required
                    value={editing.noOrder}
                    onChange={(e) => setEditing({ ...editing, noOrder: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">CNEE / Importir</label>
                  <input
                    type="text"
                    required
                    value={editing.cnee}
                    onChange={(e) => setEditing({ ...editing, cnee: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">No. AJU PIB</label>
                  <input
                    type="text"
                    value={editing.noAju}
                    onChange={(e) => setEditing({ ...editing, noAju: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">RESPON PIB</label>
                  <select
                    value={editing.respon}
                    onChange={(e) => setEditing({ ...editing, respon: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-semibold"
                  >
                    {responOptionsWithCurrent.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Pilihan awal <span className="font-semibold">{NO_RESPON_LABEL}</span> terisi
                    otomatis untuk baris yang mengikuti No. Order shipment.
                  </p>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">NHI (Tanggal)</label>
                  <input
                    type="date"
                    value={editing.tglNhi || ''}
                    onChange={(e) => setEditing({ ...editing, tglNhi: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">NOPEN PIB</label>
                  <input
                    type="text"
                    value={editing.nopenPib}
                    onChange={(e) => setEditing({ ...editing, nopenPib: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    PIB (Tgl Pendaftaran)
                  </label>
                  <input
                    type="date"
                    value={editing.tglPib}
                    onChange={(e) => setEditing({ ...editing, tglPib: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    SPJM/K/H (Tgl Respon PIB)
                  </label>
                  <input
                    type="date"
                    value={editing.tglResponPib}
                    onChange={(e) => setEditing({ ...editing, tglResponPib: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">PEMERIKSAAN</label>
                  <input
                    type="date"
                    value={editing.tglPemeriksaan}
                    onChange={(e) => setEditing({ ...editing, tglPemeriksaan: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    NPD/DNP (Tgl Respon)
                  </label>
                  <input
                    type="date"
                    value={editing.tglNpdDnp}
                    onChange={(e) => setEditing({ ...editing, tglNpdDnp: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    SUBMIT NPD/DNP
                  </label>
                  <input
                    type="date"
                    value={editing.tglSubmitNpdDnp}
                    onChange={(e) => setEditing({ ...editing, tglSubmitNpdDnp: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">SPTNP</label>
                  <input
                    type="date"
                    value={editing.tglSptnp}
                    onChange={(e) => setEditing({ ...editing, tglSptnp: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">SPPB (Tanggal)</label>
                  <input
                    type="date"
                    value={editing.tglSppb}
                    onChange={(e) => setEditing({ ...editing, tglSppb: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 pt-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={syncToShipment}
                  onChange={(e) => setSyncToShipment(e.target.checked)}
                />
                <span className="text-slate-700">
                  Sinkronkan otomatis No. AJU &amp; Status (SPJM/SPJK/SPPB) ke tabel Data Shipment
                </span>
              </label>

              <div className="pt-4 border-t border-slate-200 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-semibold text-slate-700 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-lg font-semibold cursor-pointer"
                >
                  Simpan Data Kepabeanan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL KELOLA DAFTAR RESPON PIB */}
      {showResponModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4">
          <div className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  Kelola Daftar Respon PIB
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Tambah, ubah, atau hapus pilihan pada dropdown Respon. Data kepabeanan yang sudah
                  tersimpan tidak ikut berubah.
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup pengelolaan daftar Respon"
                onClick={() => {
                  setShowResponModal(false);
                  setEditingResponIndex(null);
                  setResponError(null);
                }}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleAddResponOption} className="flex gap-2 border-b border-slate-100 p-4">
              <input
                type="text"
                value={newRespon}
                onChange={(e) => {
                  setNewRespon(e.target.value);
                  setResponError(null);
                }}
                maxLength={50}
                aria-label="Respon baru"
                placeholder="Masukkan Respon baru"
                className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs uppercase focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button
                type="submit"
                disabled={savingRespon || !newRespon.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                Tambah
              </button>
            </form>

            {responError && (
              <div
                role="alert"
                className="mx-4 mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
              >
                {responError}
              </div>
            )}

            <div className="overflow-y-auto p-4">
              <div className="mb-2 text-[11px] font-semibold text-slate-500">
                DAFTAR AKTIF ({activeResponOptions.length})
              </div>
              <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                {activeResponOptions.map((option, index) => (
                  <div
                    key={`${option}-${index}`}
                    className="flex items-center justify-between gap-3 px-3 py-2.5"
                  >
                    {editingResponIndex === index ? (
                      <>
                        <input
                          autoFocus
                          type="text"
                          value={editingResponValue}
                          onChange={(e) => {
                            setEditingResponValue(e.target.value);
                            setResponError(null);
                          }}
                          maxLength={50}
                          aria-label={`Ubah pilihan ${option}`}
                          className="min-w-0 flex-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs uppercase focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                        <button
                          type="button"
                          disabled={savingRespon}
                          onClick={() => void handleSaveEditedResponOption(index)}
                          className="text-xs font-semibold text-blue-700 hover:text-blue-900 disabled:opacity-50"
                        >
                          Simpan
                        </button>
                        <button
                          type="button"
                          disabled={savingRespon}
                          onClick={() => {
                            setEditingResponIndex(null);
                            setEditingResponValue('');
                            setResponError(null);
                          }}
                          className="text-xs font-semibold text-slate-500 hover:text-slate-700 disabled:opacity-50"
                        >
                          Batal
                        </button>
                      </>
                    ) : (
                      <>
                        <span className="font-mono text-xs font-semibold text-slate-800">
                          {option}
                        </span>
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            disabled={savingRespon}
                            onClick={() => {
                              setEditingResponIndex(index);
                              setEditingResponValue(option);
                              setResponError(null);
                            }}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-900 disabled:opacity-50"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            Ubah
                          </button>
                          <button
                            type="button"
                            disabled={savingRespon || activeResponOptions.length <= 1}
                            onClick={() => {
                              if (
                                window.confirm(
                                  `Hapus pilihan "${option}"? Nilai pada data yang sudah tersimpan tidak berubah.`
                                )
                              ) {
                                void handleDeleteResponOption(index);
                              }
                            }}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:text-rose-800 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Hapus
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end border-t border-slate-200 p-4">
              <button
                type="button"
                onClick={() => setShowResponModal(false)}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Selesai
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
