import React, { useEffect, useMemo, useState } from 'react';
import { Check, Edit3, Plus, Search, Trash2, X } from 'lucide-react';
import type { CrudPermission, PlanPod, PlanProgressLevel, PlanShipment } from '../types.ts';
import { computePlanProgress, formatDateId } from '../utils/formatters.ts';

interface PlanShipmentViewProps {
  planShipments: PlanShipment[];
  podOptions?: string[];
  userId?: string;
  crud: CrudPermission;
  onSavePlanShipments: (
    nextItems: PlanShipment[],
    action: 'CREATE' | 'UPDATE' | 'DELETE',
    details: string
  ) => Promise<void>;
}

const ALL_LEVELS: PlanProgressLevel[] = ['Rendah', 'Sedang', 'Tinggi', 'Selesai'];

const LEVEL_STYLES: Record<
  PlanProgressLevel,
  { bar: string; text: string; bg: string }
> = {
  Rendah: { bar: 'bg-amber-500', text: 'text-amber-700', bg: 'bg-amber-50' },
  Sedang: { bar: 'bg-blue-600', text: 'text-blue-700', bg: 'bg-blue-50' },
  Tinggi: { bar: 'bg-indigo-600', text: 'text-indigo-700', bg: 'bg-indigo-50' },
  Selesai: { bar: 'bg-emerald-600', text: 'text-emerald-700', bg: 'bg-emerald-50' },
};

const DEFAULT_VISIBLE_LEVELS: Record<PlanProgressLevel, boolean> = {
  Rendah: true,
  Sedang: true,
  Tinggi: true,
  Selesai: true,
};

function getPlanLevelsStorageKey(userId?: string): string {
  return userId ? `bokatrans:plan-visible-levels:${userId}` : 'bokatrans:plan-visible-levels';
}

function loadSavedVisibleLevels(userId?: string): Record<PlanProgressLevel, boolean> {
  try {
    const raw = window.localStorage.getItem(getPlanLevelsStorageKey(userId));
    if (!raw) return { ...DEFAULT_VISIBLE_LEVELS };
    const parsed = JSON.parse(raw) as Partial<Record<PlanProgressLevel, unknown>>;
    return {
      Rendah: typeof parsed.Rendah === 'boolean' ? parsed.Rendah : true,
      Sedang: typeof parsed.Sedang === 'boolean' ? parsed.Sedang : true,
      Tinggi: typeof parsed.Tinggi === 'boolean' ? parsed.Tinggi : true,
      Selesai: typeof parsed.Selesai === 'boolean' ? parsed.Selesai : true,
    };
  } catch {
    return { ...DEFAULT_VISIBLE_LEVELS };
  }
}

export const PlanShipmentView: React.FC<PlanShipmentViewProps> = ({
  planShipments,
  podOptions,
  userId,
  crud,
  onSavePlanShipments,
}) => {
  const [search, setSearch] = useState('');
  const [podFilter, setPodFilter] = useState<'ALL' | PlanPod>('ALL');

  const configuredPods = useMemo(() => {
    const raw = podOptions ?? ['JAKARTA', 'SEMARANG', 'SURABAYA'];
    const seen = new Set<string>();
    const list: string[] = [];
    raw.forEach((p) => {
      const clean = p.trim().toUpperCase();
      if (clean && !seen.has(clean)) {
        seen.add(clean);
        list.push(clean);
      }
    });
    return list;
  }, [podOptions]);

  const filterPods = useMemo(() => {
    const seen = new Set<string>(configuredPods);
    const list = [...configuredPods];
    planShipments.forEach((p) => {
      const clean = (p.pod || '').trim().toUpperCase();
      if (clean && !seen.has(clean)) {
        seen.add(clean);
        list.push(clean);
      }
    });
    return list;
  }, [configuredPods, planShipments]);

  // Filter to choose which of the 4 progress levels are shown (persisted across logout)
  const [visibleLevels, setVisibleLevels] = useState<Record<PlanProgressLevel, boolean>>(() =>
    loadSavedVisibleLevels(userId)
  );

  useEffect(() => {
    setVisibleLevels(loadSavedVisibleLevels(userId));
  }, [userId]);

  const [editingItem, setEditingItem] = useState<PlanShipment | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const allLevelsVisible = ALL_LEVELS.every((lvl) => visibleLevels[lvl]);

  const toggleLevel = (lvl: PlanProgressLevel) => {
    setVisibleLevels((prev) => {
      const next = { ...prev, [lvl]: !prev[lvl] };
      try {
        window.localStorage.setItem(getPlanLevelsStorageKey(userId), JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  };

  const showAllLevels = () => {
    const next = { ...DEFAULT_VISIBLE_LEVELS };
    setVisibleLevels(next);
    try {
      window.localStorage.setItem(getPlanLevelsStorageKey(userId), JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  };

  const filteredPlans = useMemo(() => {
    const q = search.trim().toLowerCase();
    return planShipments
      .filter((p) => {
        const prog = computePlanProgress(p);
        if (!visibleLevels[prog.level]) return false;
        if (podFilter !== 'ALL' && p.pod !== podFilter) return false;
        if (!q) return true;
        return (
          p.noInvoice.toLowerCase().includes(q) ||
          p.namaImportir.toLowerCase().includes(q) ||
          p.noBl.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.noUrut - b.noUrut);
  }, [planShipments, visibleLevels, podFilter, search]);

  function openCreateModal() {
    if (!crud.create) return;
    const maxUrut = planShipments.reduce((m, p) => Math.max(m, p.noUrut), 0);
    const today = new Date().toISOString().slice(0, 10);
    setEditingItem({
      id: `plan-${Date.now()}`,
      noUrut: maxUrut + 1,
      tglEmailDiterima: today,
      namaImportir: '',
      noInvoice: '',
      tglInvoice: today,
      party: '1x40ft',
      noBl: '',
      tglBl: '',
      pod: configuredPods[0] || '',
      eta: '',
      docChecked: false,
      docDate: '',
      pabeanChecked: false,
      pabeanDate: '',
      reqPibChecked: false,
      reqPibDate: '',
      pengirimanChecked: false,
      pengirimanDate: '',
      createdAt: new Date().toISOString(),
    });
    setIsModalOpen(true);
  }

  function openEditModal(item: PlanShipment) {
    if (!crud.update) return;
    setEditingItem({ ...item });
    setIsModalOpen(true);
  }

  async function handleQuickToggleStep(
    item: PlanShipment,
    field: 'doc' | 'pabean' | 'reqPib' | 'pengiriman'
  ) {
    if (!crud.update) return;
    const today = new Date().toISOString().slice(0, 10);
    const updated: PlanShipment = { ...item };
    if (field === 'doc') {
      updated.docChecked = !item.docChecked;
      updated.docDate = updated.docChecked ? item.docDate || today : '';
    } else if (field === 'pabean') {
      updated.pabeanChecked = !item.pabeanChecked;
      updated.pabeanDate = updated.pabeanChecked ? item.pabeanDate || today : '';
    } else if (field === 'reqPib') {
      updated.reqPibChecked = !item.reqPibChecked;
      updated.reqPibDate = updated.reqPibChecked ? item.reqPibDate || today : '';
    } else if (field === 'pengiriman') {
      updated.pengirimanChecked = !item.pengirimanChecked;
      updated.pengirimanDate = updated.pengirimanChecked ? item.pengirimanDate || today : '';
    }

    const next = planShipments.map((p) => (p.id === item.id ? updated : p));
    await onSavePlanShipments(
      next,
      'UPDATE',
      `Update checklist ${field.toUpperCase()} pada Plan Shipment ${item.noInvoice}`
    );
  }

  async function handleSaveModal(e: React.FormEvent) {
    e.preventDefault();
    if (!editingItem) return;
    const exists = planShipments.some((p) => p.id === editingItem.id);
    if (exists ? !crud.update : !crud.create) return;
    // Ensure No. Invoice uniqueness as primary ID reference
    const duplicateInv = planShipments.some(
      (p) =>
        p.id !== editingItem.id &&
        p.noInvoice.trim().toLowerCase() === editingItem.noInvoice.trim().toLowerCase()
    );
    if (duplicateInv) {
      alert('No. Invoice sudah terdaftar di Plan Shipment. Gunakan No. Invoice yang unik.');
      return;
    }

    const next = exists
      ? planShipments.map((p) => (p.id === editingItem.id ? editingItem : p))
      : [...planShipments, editingItem];

    await onSavePlanShipments(
      next,
      exists ? 'UPDATE' : 'CREATE',
      `${exists ? 'Mengubah' : 'Menambah'} Plan Shipment ${editingItem.noInvoice} (${editingItem.namaImportir})`
    );
    setIsModalOpen(false);
    setEditingItem(null);
  }

  async function handleDelete(item: PlanShipment) {
    if (!crud.delete) return;
    const next = planShipments.filter((p) => p.id !== item.id);
    await onSavePlanShipments(
      next,
      'DELETE',
      `Menghapus Plan Shipment ${item.noInvoice} (${item.namaImportir})`
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
            Plan Shipment
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Daftar pra-shipment dengan No. Invoice sebagai ID acuan dropdown pada Data Shipment
          </p>
        </div>

        {crud.create && (
          <button
            onClick={openCreateModal}
            className="bg-blue-700 hover:bg-blue-800 text-white font-semibold px-4 py-2.5 rounded-lg text-xs inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Plan Shipment</span>
          </button>
        )}
      </div>

      {/* Filter Bar: Search, POD, & 4-Stage Progress Filter */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari No. Invoice, Importir, No. BL..."
              className="pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-xs w-64 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <select
            aria-label="Filter POD"
            value={podFilter}
            onChange={(e) => setPodFilter(e.target.value as 'ALL' | PlanPod)}
            className="border border-slate-300 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="ALL">Semua POD</option>
            {filterPods.map((pod) => (
              <option key={pod} value={pod}>
                {pod}
              </option>
            ))}
          </select>
        </div>

        {/* 4-Level Progress Filter Checkboxes */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-600 mr-1">
            Tampilkan Progres:
          </span>
          {ALL_LEVELS.map((lvl) => {
            const active = visibleLevels[lvl];
            const style = LEVEL_STYLES[lvl];
            return (
              <button
                key={lvl}
                type="button"
                onClick={() => toggleLevel(lvl)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  active
                    ? `${style.bg} ${style.text} border-current`
                    : 'bg-slate-50 text-slate-400 border-slate-200'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-xs ${active ? style.bar : 'bg-slate-300'}`}
                />
                <span>{lvl}</span>
              </button>
            );
          })}
          {!allLevelsVisible && (
            <button
              type="button"
              onClick={showAllLevels}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors cursor-pointer whitespace-nowrap"
            >
              Tampilkan Semua
            </button>
          )}
        </div>
      </div>

      {/* Main Plan Shipment Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-auto max-h-[70vh]">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold sticky top-0 z-10">
              <tr>
                <th className="px-3 py-3 text-center">No.</th>
                <th className="px-3 py-3 whitespace-nowrap">Tgl Email</th>
                <th className="px-3 py-3 min-w-[170px]">Nama Importir</th>
                <th className="px-3 py-3 whitespace-nowrap">No. Invoice (ID)</th>
                <th className="px-3 py-3 whitespace-nowrap">Tgl. Inv</th>
                <th className="px-3 py-3">Party</th>
                <th className="px-3 py-3 whitespace-nowrap">No. BL &amp; Tgl</th>
                <th className="px-3 py-3">POD</th>
                <th className="px-3 py-3 whitespace-nowrap">ETA</th>
                <th className="px-3 py-3 text-center">Document</th>
                <th className="px-3 py-3 text-center">Pabean</th>
                <th className="px-3 py-3 text-center">Req PIB</th>
                <th className="px-3 py-3 text-center">Pengiriman</th>
                <th className="px-3 py-3 min-w-[150px]">Progres Status</th>
                {(crud.update || crud.delete) && <th className="px-3 py-3 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredPlans.length === 0 ? (
                <tr>
                  <td
                    colSpan={crud.update || crud.delete ? 15 : 14}
                    className="px-4 py-10 text-center text-slate-500"
                  >
                    Tidak ada Plan Shipment yang sesuai filter saat ini.
                  </td>
                </tr>
              ) : (
                filteredPlans.map((item, idx) => {
                  const prog = computePlanProgress(item);
                  const st = LEVEL_STYLES[prog.level];
                  const displayNo = allLevelsVisible ? item.noUrut : idx + 1;
                  return (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="px-3 py-3 text-center font-mono font-semibold text-slate-700 tabular-nums">
                        {displayNo}
                      </td>
                      <td className="px-3 py-3 font-mono text-slate-600 whitespace-nowrap">
                        {formatDateId(item.tglEmailDiterima)}
                      </td>
                      <td className="px-3 py-3 font-semibold text-slate-900">
                        {item.namaImportir}
                      </td>
                      <td className="px-3 py-3 font-mono font-semibold text-blue-700 whitespace-nowrap">
                        {item.noInvoice}
                      </td>
                      <td className="px-3 py-3 font-mono text-slate-600 whitespace-nowrap">
                        {formatDateId(item.tglInvoice)}
                      </td>
                      <td className="px-3 py-3 font-mono text-slate-800 whitespace-nowrap">
                        {item.party}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <div className="font-mono text-slate-800">{item.noBl || '-'}</div>
                        <div className="font-mono text-slate-400">{formatDateId(item.tglBl)}</div>
                      </td>
                      <td className="px-3 py-3 font-semibold text-slate-800">{item.pod}</td>
                      <td className="px-3 py-3 font-mono text-slate-800 whitespace-nowrap">
                        {formatDateId(item.eta)}
                      </td>

                      {/* 4 Checklist Steps with Dates */}
                      {(
                        [
                          { key: 'doc', checked: item.docChecked, date: item.docDate },
                          { key: 'pabean', checked: item.pabeanChecked, date: item.pabeanDate },
                          { key: 'reqPib', checked: item.reqPibChecked, date: item.reqPibDate },
                          {
                            key: 'pengiriman',
                            checked: item.pengirimanChecked,
                            date: item.pengirimanDate,
                          },
                        ] as const
                      ).map((step) => (
                        <td key={step.key} className="px-2 py-3 text-center">
                          <button
                            type="button"
                            disabled={!crud.update}
                            onClick={() => handleQuickToggleStep(item, step.key)}
                            title={
                              crud.update
                                ? 'Klik untuk centang / batal'
                                : 'Hanya baca (izin Update tidak aktif)'
                            }
                            className={`w-6 h-6 rounded border mx-auto flex items-center justify-center transition-colors ${
                              crud.update ? 'cursor-pointer' : 'cursor-default opacity-75'
                            } ${
                              step.checked
                                ? 'bg-blue-700 border-blue-700 text-white'
                                : 'bg-white border-slate-300 text-transparent hover:border-blue-500'
                            }`}
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <div className="font-mono text-[10px] text-slate-500 mt-1 whitespace-nowrap">
                            {step.date ? formatDateId(step.date) : '-'}
                          </div>
                        </td>
                      ))}

                      {/* Progres Status Bar */}
                      <td className="px-3 py-3">
                        <div className="flex items-center justify-between text-[11px] font-semibold mb-1">
                          <span className={st.text}>{prog.level}</span>
                          <span className="font-mono text-slate-500">{prog.percent}%</span>
                        </div>
                        <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${st.bar}`}
                            style={{ width: `${prog.percent}%` }}
                          />
                        </div>
                      </td>

                      {(crud.update || crud.delete) && (
                        <td className="px-3 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {crud.update && (
                              <button
                                type="button"
                                onClick={() => openEditModal(item)}
                                className="p-1.5 text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded cursor-pointer"
                                title="Edit Plan Shipment"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {crud.delete && (
                              <button
                                type="button"
                                onClick={() => handleDelete(item)}
                                className="p-1.5 text-slate-600 hover:text-red-700 hover:bg-red-50 rounded cursor-pointer"
                                title="Hapus Plan Shipment"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Modal */}
      {isModalOpen && editingItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between sticky top-0 bg-white">
              <h3 className="font-display text-base font-bold text-slate-900">
                {planShipments.some((p) => p.id === editingItem.id)
                  ? `Edit Plan Shipment — ${editingItem.noInvoice}`
                  : 'Tambah Plan Shipment Baru'}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveModal} className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">No. Urut</label>
                  <input
                    type="number"
                    required
                    value={editingItem.noUrut}
                    onChange={(e) =>
                      setEditingItem({ ...editingItem, noUrut: Number(e.target.value) })
                    }
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Tgl Email Diterima
                  </label>
                  <input
                    type="date"
                    required
                    value={editingItem.tglEmailDiterima}
                    onChange={(e) =>
                      setEditingItem({ ...editingItem, tglEmailDiterima: e.target.value })
                    }
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">POD</label>
                  {configuredPods.length > 0 || editingItem.pod ? (
                    <select
                      value={editingItem.pod}
                      onChange={(e) =>
                        setEditingItem({ ...editingItem, pod: e.target.value as PlanPod })
                      }
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 font-semibold"
                    >
                      {!editingItem.pod && <option value="">-- Pilih POD --</option>}
                      {Array.from(
                        new Set(
                          [...configuredPods, editingItem.pod.trim().toUpperCase()].filter(Boolean)
                        )
                      ).map((pod) => (
                        <option key={pod} value={pod}>
                          {pod}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={editingItem.pod}
                      onChange={(e) =>
                        setEditingItem({ ...editingItem, pod: e.target.value.toUpperCase() })
                      }
                      placeholder="Masukkan POD"
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 font-semibold"
                    />
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Nama Importir
                  </label>
                  <input
                    type="text"
                    required
                    value={editingItem.namaImportir}
                    onChange={(e) =>
                      setEditingItem({ ...editingItem, namaImportir: e.target.value })
                    }
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    No. Invoice (Unique ID)
                  </label>
                  <input
                    type="text"
                    required
                    value={editingItem.noInvoice}
                    onChange={(e) =>
                      setEditingItem({ ...editingItem, noInvoice: e.target.value })
                    }
                    placeholder="Contoh: INV-SH-2026/901"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tgl. Invoice</label>
                  <input
                    type="date"
                    value={editingItem.tglInvoice}
                    onChange={(e) =>
                      setEditingItem({ ...editingItem, tglInvoice: e.target.value })
                    }
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Party</label>
                  <input
                    type="text"
                    value={editingItem.party}
                    onChange={(e) => setEditingItem({ ...editingItem, party: e.target.value })}
                    placeholder="2x40ft / 1x20ft / LCL"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">No. BL</label>
                  <input
                    type="text"
                    value={editingItem.noBl}
                    onChange={(e) => setEditingItem({ ...editingItem, noBl: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tgl. BL</label>
                  <input
                    type="date"
                    value={editingItem.tglBl}
                    onChange={(e) => setEditingItem({ ...editingItem, tglBl: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">ETA Kapal</label>
                  <input
                    type="date"
                    value={editingItem.eta}
                    onChange={(e) => setEditingItem({ ...editingItem, eta: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
              </div>

              {/* 4 Tahap Checklist */}
              <div className="pt-3 border-t border-slate-200">
                <div className="font-semibold text-slate-800 mb-2">
                  Checklist Progres Tim (Menentukan Indikator Progres Status)
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="p-3 border border-slate-200 rounded-lg space-y-2">
                    <label className="flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editingItem.docChecked}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            docChecked: e.target.checked,
                            docDate: e.target.checked
                              ? editingItem.docDate || new Date().toISOString().slice(0, 10)
                              : '',
                          })
                        }
                      />
                      <span>1. Document (Dicek oleh Tim — Rendah)</span>
                    </label>
                    <input
                      type="date"
                      value={editingItem.docDate}
                      onChange={(e) => setEditingItem({ ...editingItem, docDate: e.target.value })}
                      className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-mono"
                    />
                  </div>

                  <div className="p-3 border border-slate-200 rounded-lg space-y-2">
                    <label className="flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editingItem.pabeanChecked}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            pabeanChecked: e.target.checked,
                            pabeanDate: e.target.checked
                              ? editingItem.pabeanDate || new Date().toISOString().slice(0, 10)
                              : '',
                          })
                        }
                      />
                      <span>2. Pabean (Dokumen dibuat — Sedang)</span>
                    </label>
                    <input
                      type="date"
                      value={editingItem.pabeanDate}
                      onChange={(e) =>
                        setEditingItem({ ...editingItem, pabeanDate: e.target.value })
                      }
                      className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-mono"
                    />
                  </div>

                  <div className="p-3 border border-slate-200 rounded-lg space-y-2">
                    <label className="flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editingItem.reqPibChecked}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            reqPibChecked: e.target.checked,
                            reqPibDate: e.target.checked
                              ? editingItem.reqPibDate || new Date().toISOString().slice(0, 10)
                              : '',
                          })
                        }
                      />
                      <span>3. Req PIB (Input di Data Shipment — Tinggi)</span>
                    </label>
                    <input
                      type="date"
                      value={editingItem.reqPibDate}
                      onChange={(e) =>
                        setEditingItem({ ...editingItem, reqPibDate: e.target.value })
                      }
                      className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-mono"
                    />
                  </div>

                  <div className="p-3 border border-slate-200 rounded-lg space-y-2">
                    <label className="flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editingItem.pengirimanChecked}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            pengirimanChecked: e.target.checked,
                            pengirimanDate: e.target.checked
                              ? editingItem.pengirimanDate || new Date().toISOString().slice(0, 10)
                              : '',
                          })
                        }
                      />
                      <span>4. Pengiriman (Dikirim ke Vendor — Selesai)</span>
                    </label>
                    <input
                      type="date"
                      value={editingItem.pengirimanDate}
                      onChange={(e) =>
                        setEditingItem({ ...editingItem, pengirimanDate: e.target.value })
                      }
                      className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-mono"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-4 flex items-center justify-end gap-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-lg font-semibold cursor-pointer"
                >
                  Simpan Plan Shipment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
