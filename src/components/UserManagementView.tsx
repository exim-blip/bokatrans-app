import React, { useEffect, useRef, useState } from 'react';
import { Edit3, Plus, RefreshCw, ShieldAlert, Trash2, UserCheck, X } from 'lucide-react';
import type {
  CrudAction,
  ModuleCrudMap,
  ModulePermission,
  UserAccount,
  UserRole,
} from '../types.ts';
import {
  FULL_CRUD,
  NO_CRUD,
  OPERATIONAL_MODULE_DEFS,
  deriveModulePermissions,
  formatCrudShort,
  getModuleCrud,
  sanitizeCrudMap,
} from '../utils/permissions.ts';

interface UserManagementViewProps {
  users: UserAccount[];
  currentUserId: string;
  authToken: string;
  onUsersUpdated: (users: UserAccount[]) => void;
  onRefreshUsers?: () => Promise<void>;
  onSessionExpired?: (message: string) => void;
}

const DEFAULT_USER_PERMS: ModulePermission[] = [
  'dashboard',
  'data_shipment',
  'generator_surat_jalan',
  'list_surat_jalan',
];

export const UserManagementView: React.FC<UserManagementViewProps> = ({
  users,
  currentUserId,
  authToken,
  onUsersUpdated,
  onRefreshUsers,
  onSessionExpired,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [editTargetId, setEditTargetId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('user');
  const [active, setActive] = useState(true);
  const [crudMap, setCrudMap] = useState<ModuleCrudMap>(() =>
    sanitizeCrudMap('user', undefined, DEFAULT_USER_PERMS)
  );
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const modalBoxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!onRefreshUsers) return;
    setRefreshing(true);
    onRefreshUsers().finally(() => setRefreshing(false));
  }, [onRefreshUsers]);

  function openCreate() {
    setEditTargetId(null);
    setName('');
    setUsername('');
    setPassword('');
    setRole('user');
    setActive(true);
    setCrudMap(sanitizeCrudMap('user', undefined, DEFAULT_USER_PERMS));
    setError('');
    setModalOpen(true);
  }

  function openEdit(u: UserAccount) {
    setEditTargetId(u.id);
    setName(u.name);
    setUsername(u.username);
    setPassword('');
    setRole(u.role);
    setActive(u.active);
    setCrudMap(sanitizeCrudMap(u.role, u.crudPermissions, u.permissions));
    setError('');
    setModalOpen(true);
  }

  function handleRoleChange(nextRole: UserRole) {
    setRole(nextRole);
    if (nextRole === 'super_admin') {
      setCrudMap(sanitizeCrudMap('super_admin'));
    } else if (nextRole === 'admin') {
      setCrudMap(sanitizeCrudMap('admin'));
    } else {
      setCrudMap(sanitizeCrudMap('user', undefined, DEFAULT_USER_PERMS));
    }
  }

  function toggleCrudCell(
    modKey: ModulePermission,
    action: CrudAction,
    readOnlyModule?: boolean
  ) {
    setCrudMap((prev) => {
      const current = prev[modKey] || { ...NO_CRUD };
      let next = { ...current, [action]: !current[action] };

      if (readOnlyModule) {
        next = { create: false, read: next.read, update: false, delete: false };
      } else if (action === 'read' && !next.read) {
        // Unchecking Read disables C, U, D as well
        next = { ...NO_CRUD };
      } else if (action !== 'read' && next[action]) {
        // Enabling C, U, or D automatically enables Read
        next.read = true;
      }

      return { ...prev, [modKey]: next };
    });
  }

  function toggleWholeModuleRow(modKey: ModulePermission, readOnlyModule?: boolean) {
    setCrudMap((prev) => {
      const current = prev[modKey] || { ...NO_CRUD };
      const allOn = readOnlyModule
        ? current.read
        : current.create && current.read && current.update && current.delete;
      if (allOn) {
        return { ...prev, [modKey]: { ...NO_CRUD } };
      }
      return {
        ...prev,
        [modKey]: readOnlyModule
          ? { create: false, read: true, update: false, delete: false }
          : { ...FULL_CRUD },
      };
    });
  }

  function applyBulkPreset(preset: 'all' | 'read_only' | 'none') {
    const next: ModuleCrudMap = {};
    for (const m of OPERATIONAL_MODULE_DEFS) {
      if (preset === 'none') {
        next[m.key] = { ...NO_CRUD };
      } else if (preset === 'read_only' || m.readOnlyModule) {
        next[m.key] = { create: false, read: true, update: false, delete: false };
      } else {
        next[m.key] = { ...FULL_CRUD };
      }
    }
    setCrudMap(next);
  }

  async function parseApiJson(res: Response): Promise<Record<string, unknown>> {
    const text = await res.text();
    if (!text) return {};
    try {
      return JSON.parse(text) as Record<string, unknown>;
    } catch {
      return { error: `Server mengembalikan respons tidak valid (HTTP ${res.status}).` };
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    const cleanName = name.trim();
    const cleanUsername = username.trim().toLowerCase();
    const cleanPassword = password.trim();

    if (!cleanName) {
      setError('Nama user wajib diisi.');
      return;
    }
    if (cleanUsername.length < 3) {
      setError('User Login minimal 3 karakter.');
      return;
    }
    if (/\s/.test(cleanUsername)) {
      setError('User Login tidak boleh mengandung spasi.');
      return;
    }
    if (!editTargetId && cleanPassword.length < 6) {
      setError('Password minimal 6 karakter.');
      return;
    }
    if (editTargetId && cleanPassword.length > 0 && cleanPassword.length < 6) {
      setError('Password baru minimal 6 karakter.');
      return;
    }

    setSaving(true);
    try {
      const url = editTargetId ? `/api/users/${editTargetId}` : '/api/users';
      const method = editTargetId ? 'PUT' : 'POST';
      const finalCrud = sanitizeCrudMap(role, crudMap);
      const finalPerms = deriveModulePermissions(finalCrud, role);

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          name: cleanName,
          username: cleanUsername,
          password: cleanPassword || undefined,
          role,
          active,
          permissions: finalPerms,
          crudPermissions: finalCrud,
        }),
      });
      const data = await parseApiJson(res);
      if (res.status === 401) {
        const msg = String(data.error || 'Sesi login telah berakhir. Silakan login kembali.');
        setModalOpen(false);
        onSessionExpired?.(msg);
        return;
      }
      if (!res.ok) {
        setError(String(data.error || `Gagal menyimpan data pengguna (HTTP ${res.status}).`));
        modalBoxRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      onUsersUpdated((data.users as UserAccount[]) || []);
      setModalOpen(false);
    } catch {
      setError('Gagal menghubungi server. Periksa koneksi atau muat ulang halaman.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(u: UserAccount) {
    setError('');
    try {
      const res = await fetch(`/api/users/${u.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = await parseApiJson(res);
      if (res.status === 401) {
        onSessionExpired?.(String(data.error || 'Sesi login telah berakhir. Silakan login kembali.'));
        return;
      }
      if (!res.ok) {
        setError(String(data.error || `Gagal menghapus user (HTTP ${res.status}).`));
        return;
      }
      onUsersUpdated((data.users as UserAccount[]) || []);
    } catch {
      setError('Gagal menghubungi server saat menghapus user.');
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
            Manajemen User Pengguna
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Atur akun Super Admin, Admin, dan User beserta izin Create, Read, Update, dan Delete per
            modul
          </p>
        </div>
        <div className="flex items-center gap-2">
          {onRefreshUsers && (
            <button
              type="button"
              disabled={refreshing}
              onClick={() => {
                setRefreshing(true);
                onRefreshUsers().finally(() => setRefreshing(false));
              }}
              className="border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold px-3 py-2.5 rounded-lg text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>Muat Ulang</span>
            </button>
          )}
          <button
            type="button"
            onClick={openCreate}
            className="bg-blue-700 hover:bg-blue-800 text-white font-semibold px-4 py-2.5 rounded-lg text-xs inline-flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah User Baru</span>
          </button>
        </div>
      </div>

      {error && !modalOpen && (
        <div className="px-4 py-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-xs font-medium flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto max-h-[500px]">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold sticky top-0 z-10">
              <tr>
                <th className="px-4 py-3">Nama User</th>
                <th className="px-4 py-3">User Login</th>
                <th className="px-4 py-3">Role / Level</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Matriks Hak Akses CRUD</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => {
                const summaryParts =
                  u.role === 'super_admin'
                    ? []
                    : OPERATIONAL_MODULE_DEFS.map((m) => {
                        const c = getModuleCrud(u, m.key);
                        const short = formatCrudShort(c, m.readOnlyModule);
                        if (short === '-') return null;
                        return `${m.label.replace(/^[^:]+:\s*/, '')} (${short})`;
                      }).filter(Boolean);

                return (
                  <tr key={u.id} className="hover:bg-slate-50 align-top">
                    <td className="px-4 py-3 font-semibold text-slate-900 whitespace-nowrap">
                      {u.name}
                    </td>
                    <td className="px-4 py-3 font-mono text-blue-700 whitespace-nowrap">
                      {u.username}
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold whitespace-nowrap">
                      {u.role === 'super_admin'
                        ? 'Super Admin'
                        : u.role === 'admin'
                          ? 'Admin'
                          : 'User Staff'}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`font-semibold ${
                          u.active ? 'text-emerald-700' : 'text-red-600'
                        }`}
                      >
                        {u.active ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-600 max-w-lg leading-relaxed">
                      {u.role === 'super_admin'
                        ? 'Akses Penuh Seluruh Modul (C/R/U/D) + Manajemen User + Pengaturan CMS'
                        : summaryParts.length > 0
                          ? summaryParts.join(' · ')
                          : 'Belum ada izin modul diaktifkan'}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => openEdit(u)}
                          className="p-1.5 text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded cursor-pointer"
                          title="Edit User & Matriks CRUD"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        {u.id !== currentUserId && (
                          <button
                            onClick={() => handleDelete(u)}
                            className="p-1.5 text-slate-600 hover:text-red-700 hover:bg-red-50 rounded cursor-pointer"
                            title="Hapus User"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit User Modal with CRUD Matrix */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div
            ref={modalBoxRef}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl max-h-[92vh] overflow-y-auto"
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between sticky top-0 bg-white z-10">
              <div className="flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-blue-700" />
                <h3 className="font-display text-base font-bold text-slate-900">
                  {editTargetId ? 'Edit Pengguna & Hak Akses CRUD' : 'Tambah Pengguna Baru'}
                </h3>
              </div>
              <button onClick={() => setModalOpen(false)} className="text-slate-400 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-5 text-xs">
              {error && (
                <div className="px-3.5 py-2.5 bg-red-50 border border-red-200 text-red-700 rounded-lg font-medium">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Nama User</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Contoh: Budi Santoso"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">User Login</label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Contoh: user1"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {editTargetId ? 'Password Baru (Kosongkan jika tetap)' : 'Password *'}
                  </label>
                  <input
                    type="password"
                    required={!editTargetId}
                    minLength={editTargetId ? 0 : 6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimal 6 karakter"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Level Akses</label>
                  <select
                    value={role}
                    onChange={(e) => handleRoleChange(e.target.value as UserRole)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-semibold"
                  >
                    <option value="user">User (Hak CRUD per Modul Terpilih)</option>
                    <option value="admin">Admin (Operasional Penuh / Custom CRUD)</option>
                    <option value="super_admin">Super Admin (Penuh + CMS + User)</option>
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                />
                <span className="font-semibold text-slate-800">Akun Aktif (Bisa Login)</span>
              </label>

              {/* Matriks CRUD Per Modul (Khusus diatur oleh Super Admin) */}
              {role !== 'super_admin' && (
                <div className="pt-4 border-t border-slate-200 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="font-display text-sm font-bold text-slate-900">
                        Pengaturan Hak Akses CRUD Per Modul
                      </div>
                      <div className="text-slate-500">
                        Tentukan secara rinci apakah akun dapat Create, Read, Update, atau Delete
                        pada tiap modul
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => applyBulkPreset('all')}
                        className="px-2.5 py-1 border border-slate-300 hover:bg-slate-50 rounded font-semibold text-slate-700 cursor-pointer"
                      >
                        Semua CRUD
                      </button>
                      <button
                        type="button"
                        onClick={() => applyBulkPreset('read_only')}
                        className="px-2.5 py-1 border border-slate-300 hover:bg-slate-50 rounded font-semibold text-slate-700 cursor-pointer"
                      >
                        Hanya Read
                      </button>
                      <button
                        type="button"
                        onClick={() => applyBulkPreset('none')}
                        className="px-2.5 py-1 border border-slate-300 hover:bg-slate-50 rounded font-semibold text-slate-700 cursor-pointer"
                      >
                        Reset
                      </button>
                    </div>
                  </div>

                  <div className="border border-slate-200 rounded-lg overflow-hidden">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 font-semibold">
                        <tr>
                          <th className="px-3.5 py-2.5">Modul Sistem</th>
                          <th className="px-3 py-2.5 text-center w-20">Read</th>
                          <th className="px-3 py-2.5 text-center w-20">Create</th>
                          <th className="px-3 py-2.5 text-center w-20">Update</th>
                          <th className="px-3 py-2.5 text-center w-20">Delete</th>
                          <th className="px-3 py-2.5 text-right w-24">Pilih Baris</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {OPERATIONAL_MODULE_DEFS.map((m) => {
                          const c = crudMap[m.key] || NO_CRUD;
                          return (
                            <tr key={m.key} className="hover:bg-slate-50">
                              <td className="px-3.5 py-2.5 font-medium text-slate-800">
                                {m.label}
                              </td>
                              <td className="px-3 py-2.5 text-center">
                                <input
                                  type="checkbox"
                                  aria-label={`${m.label} Read`}
                                  checked={c.read}
                                  onChange={() =>
                                    toggleCrudCell(m.key, 'read', m.readOnlyModule)
                                  }
                                  className="w-4 h-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600 cursor-pointer"
                                />
                              </td>
                              <td className="px-3 py-2.5 text-center">
                                {m.readOnlyModule ? (
                                  <span className="text-slate-300 font-mono">-</span>
                                ) : (
                                  <input
                                    type="checkbox"
                                    aria-label={`${m.label} Create`}
                                    checked={c.create}
                                    onChange={() => toggleCrudCell(m.key, 'create')}
                                    className="w-4 h-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600 cursor-pointer"
                                  />
                                )}
                              </td>
                              <td className="px-3 py-2.5 text-center">
                                {m.readOnlyModule ? (
                                  <span className="text-slate-300 font-mono">-</span>
                                ) : (
                                  <input
                                    type="checkbox"
                                    aria-label={`${m.label} Update`}
                                    checked={c.update}
                                    onChange={() => toggleCrudCell(m.key, 'update')}
                                    className="w-4 h-4 rounded border-slate-300 text-amber-600 focus:ring-amber-600 cursor-pointer"
                                  />
                                )}
                              </td>
                              <td className="px-3 py-2.5 text-center">
                                {m.readOnlyModule ? (
                                  <span className="text-slate-300 font-mono">-</span>
                                ) : (
                                  <input
                                    type="checkbox"
                                    aria-label={`${m.label} Delete`}
                                    checked={c.delete}
                                    onChange={() => toggleCrudCell(m.key, 'delete')}
                                    className="w-4 h-4 rounded border-slate-300 text-rose-600 focus:ring-rose-600 cursor-pointer"
                                  />
                                )}
                              </td>
                              <td className="px-3 py-2.5 text-right">
                                <button
                                  type="button"
                                  onClick={() =>
                                    toggleWholeModuleRow(m.key, m.readOnlyModule)
                                  }
                                  className="text-[11px] font-semibold text-blue-700 hover:underline cursor-pointer"
                                >
                                  Toggle
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {role === 'super_admin' && (
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-600">
                  Akun dengan level <strong>Super Admin</strong> otomatis memiliki izin penuh (Create,
                  Read, Update, Delete) pada seluruh modul operasional, Manajemen User, dan
                  Pengaturan CMS.
                </div>
              )}

              {error && (
                <div className="px-3.5 py-2.5 bg-red-50 border border-red-200 text-red-700 rounded-lg font-medium flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="pt-4 border-t border-slate-200 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-lg font-semibold cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Menyimpan...' : 'Simpan User & Hak Akses'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
