import React, { useState } from 'react';
import { Edit3, Plus, Trash2, X } from 'lucide-react';
import type { AlamatGudang, AlamatPenagihan, CrudPermission } from '../types.ts';

interface AlamatGudangViewProps {
  items: AlamatGudang[];
  crud: CrudPermission;
  onSave: (
    next: AlamatGudang[],
    action: 'CREATE' | 'UPDATE' | 'DELETE',
    details: string
  ) => Promise<void>;
}

export const AlamatGudangView: React.FC<AlamatGudangViewProps> = ({ items, crud, onSave }) => {
  const [editing, setEditing] = useState<AlamatGudang | null>(null);

  function openCreate() {
    if (!crud.create) return;
    const maxUrut = items.reduce((m, x) => Math.max(m, x.noUrut), 0);
    setEditing({
      id: `wh-${Date.now()}`,
      noUrut: maxUrut + 1,
      namaGudang: '',
      alamatLengkap: '',
      pic: '',
      noTlp: '',
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    const exists = items.some((x) => x.id === editing.id);
    if (exists ? !crud.update : !crud.create) return;
    const next = exists
      ? items.map((x) => (x.id === editing.id ? editing : x))
      : [...items, editing];
    await onSave(
      next,
      exists ? 'UPDATE' : 'CREATE',
      `${exists ? 'Mengubah' : 'Menambah'} Alamat Gudang ${editing.namaGudang}`
    );
    setEditing(null);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
            Alamat Gudang
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Daftar tujuan bongkar gudang lengkap dengan PIC &amp; No. Telepon untuk Surat Jalan
          </p>
        </div>
        {crud.create && (
          <button
            onClick={openCreate}
            className="bg-blue-700 hover:bg-blue-800 text-white font-semibold px-4 py-2.5 rounded-lg text-xs inline-flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Alamat Gudang</span>
          </button>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
              <tr>
                <th className="px-4 py-3 w-14 text-center">No.</th>
                <th className="px-4 py-3">Nama Gudang</th>
                <th className="px-4 py-3">Alamat Lengkap</th>
                <th className="px-4 py-3">PIC</th>
                <th className="px-4 py-3 whitespace-nowrap">No. TLP</th>
                {(crud.update || crud.delete) && <th className="px-4 py-3 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((g) => (
                <tr key={g.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 text-center font-mono font-semibold">{g.noUrut}</td>
                  <td className="px-4 py-3 font-semibold text-slate-900">{g.namaGudang}</td>
                  <td className="px-4 py-3 text-slate-600 max-w-md">{g.alamatLengkap}</td>
                  <td className="px-4 py-3 font-medium text-slate-800">{g.pic}</td>
                  <td className="px-4 py-3 font-mono text-slate-700 whitespace-nowrap">
                    {g.noTlp}
                  </td>
                  {(crud.update || crud.delete) && (
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {crud.update && (
                          <button
                            onClick={() => setEditing({ ...g })}
                            className="p-1.5 text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {crud.delete && (
                          <button
                            onClick={() =>
                              onSave(
                                items.filter((x) => x.id !== g.id),
                                'DELETE',
                                `Menghapus Alamat Gudang ${g.namaGudang}`
                              )
                            }
                            className="p-1.5 text-slate-600 hover:text-red-700 hover:bg-red-50 rounded cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900">
                Form Alamat Gudang
              </h3>
              <button onClick={() => setEditing(null)} className="text-slate-400 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">No. Urut</label>
                <input
                  type="number"
                  required
                  value={editing.noUrut}
                  onChange={(e) => setEditing({ ...editing, noUrut: Number(e.target.value) })}
                  className="w-24 border border-slate-300 rounded-lg px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nama Gudang</label>
                <input
                  type="text"
                  required
                  value={editing.namaGudang}
                  onChange={(e) => setEditing({ ...editing, namaGudang: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Alamat Lengkap</label>
                <textarea
                  rows={3}
                  required
                  value={editing.alamatLengkap}
                  onChange={(e) => setEditing({ ...editing, alamatLengkap: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">PIC</label>
                  <input
                    type="text"
                    required
                    value={editing.pic}
                    onChange={(e) => setEditing({ ...editing, pic: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">No. TLP</label>
                  <input
                    type="text"
                    required
                    value={editing.noTlp}
                    onChange={(e) => setEditing({ ...editing, noTlp: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
              </div>
              <div className="pt-3 flex justify-end gap-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-700 text-white rounded-lg font-semibold cursor-pointer"
                >
                  Simpan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

interface AlamatPenagihanViewProps {
  items: AlamatPenagihan[];
  crud: CrudPermission;
  onSave: (
    next: AlamatPenagihan[],
    action: 'CREATE' | 'UPDATE' | 'DELETE',
    details: string
  ) => Promise<void>;
}

export const AlamatPenagihanView: React.FC<AlamatPenagihanViewProps> = ({
  items,
  crud,
  onSave,
}) => {
  const [editing, setEditing] = useState<AlamatPenagihan | null>(null);

  function openCreate() {
    if (!crud.create) return;
    const maxUrut = items.reduce((m, x) => Math.max(m, x.noUrut), 0);
    setEditing({
      id: `bill-${Date.now()}`,
      noUrut: maxUrut + 1,
      cnee: '',
      npwp: '',
      alamatCnee: '',
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    const exists = items.some((x) => x.id === editing.id);
    if (exists ? !crud.update : !crud.create) return;
    const next = exists
      ? items.map((x) => (x.id === editing.id ? editing : x))
      : [...items, editing];
    await onSave(
      next,
      exists ? 'UPDATE' : 'CREATE',
      `${exists ? 'Mengubah' : 'Menambah'} Alamat Penagihan ${editing.cnee}`
    );
    setEditing(null);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
            Alamat Penagihan
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Master CNEE, NPWP, dan Alamat Penagihan yang terintegrasi ke modul Finance Invoice
          </p>
        </div>
        {crud.create && (
          <button
            onClick={openCreate}
            className="bg-blue-700 hover:bg-blue-800 text-white font-semibold px-4 py-2.5 rounded-lg text-xs inline-flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Alamat Penagihan</span>
          </button>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
              <tr>
                <th className="px-4 py-3 w-16 text-center">No. Urut</th>
                <th className="px-4 py-3">CNEE (Perusahaan)</th>
                <th className="px-4 py-3 whitespace-nowrap">NPWP</th>
                <th className="px-4 py-3">Alamat CNEE</th>
                {(crud.update || crud.delete) && <th className="px-4 py-3 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((b) => (
                <tr key={b.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 text-center font-mono font-semibold">{b.noUrut}</td>
                  <td className="px-4 py-3 font-semibold text-slate-900">{b.cnee}</td>
                  <td className="px-4 py-3 font-mono text-slate-700 whitespace-nowrap">{b.npwp}</td>
                  <td className="px-4 py-3 text-slate-600 max-w-lg">{b.alamatCnee}</td>
                  {(crud.update || crud.delete) && (
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {crud.update && (
                          <button
                            onClick={() => setEditing({ ...b })}
                            className="p-1.5 text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {crud.delete && (
                          <button
                            onClick={() =>
                              onSave(
                                items.filter((x) => x.id !== b.id),
                                'DELETE',
                                `Menghapus Alamat Penagihan ${b.cnee}`
                              )
                            }
                            className="p-1.5 text-slate-600 hover:text-red-700 hover:bg-red-50 rounded cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900">
                Form Alamat Penagihan
              </h3>
              <button onClick={() => setEditing(null)} className="text-slate-400 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">No. Urut</label>
                <input
                  type="number"
                  required
                  value={editing.noUrut}
                  onChange={(e) => setEditing({ ...editing, noUrut: Number(e.target.value) })}
                  className="w-24 border border-slate-300 rounded-lg px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">CNEE (Perusahaan)</label>
                <input
                  type="text"
                  required
                  value={editing.cnee}
                  onChange={(e) => setEditing({ ...editing, cnee: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">NPWP</label>
                <input
                  type="text"
                  required
                  value={editing.npwp}
                  onChange={(e) => setEditing({ ...editing, npwp: e.target.value })}
                  placeholder="01.432.891.2-054.000"
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Alamat CNEE</label>
                <textarea
                  rows={3}
                  required
                  value={editing.alamatCnee}
                  onChange={(e) => setEditing({ ...editing, alamatCnee: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>
              <div className="pt-3 flex justify-end gap-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-700 text-white rounded-lg font-semibold cursor-pointer"
                >
                  Simpan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
