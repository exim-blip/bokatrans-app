import React from 'react';
import { Search, X } from 'lucide-react';

// ===========================================================================
// Shared building blocks for the 14-sheet accounting module.
// ===========================================================================

export const inputClass =
  'w-full px-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 bg-white';

export const selectClass =
  'w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 cursor-pointer';

export const labelClass = 'block text-[11px] font-semibold text-slate-600 mb-1';

export const btnPrimary =
  'bg-blue-700 hover:bg-blue-800 text-white font-semibold px-3.5 py-2 rounded-lg text-xs inline-flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';

export const btnGhost =
  'border border-slate-300 hover:bg-slate-100 text-slate-700 font-semibold px-3.5 py-2 rounded-lg text-xs inline-flex items-center gap-2 cursor-pointer disabled:opacity-50';

export const btnDanger =
  'border border-rose-300 text-rose-700 hover:bg-rose-50 font-semibold px-3.5 py-2 rounded-lg text-xs inline-flex items-center gap-2 cursor-pointer disabled:opacity-50';

export const cellInput =
  'w-full px-2 py-1.5 rounded border border-slate-300 text-xs text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500';

export function formatNumber(value: number | undefined, digits = 2): string {
  const n = Number(value) || 0;
  return n.toLocaleString('id-ID', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function formatRupiah(value: number | undefined): string {
  const n = Number(value) || 0;
  return `Rp ${formatNumber(n, 0)}`;
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function monthStartIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

export function yearStartIso(): string {
  return `${new Date().getFullYear()}-01-01`;
}

export function exportCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const escape = (v: string | number) => {
    const s = String(v ?? '');
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [headers, ...rows].map((r) => r.map(escape).join(';')).join('\r\n');
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const AccountingPageHeader: React.FC<{
  no: string;
  title: string;
  subtitle: string;
  actions?: React.ReactNode;
}> = ({ no, title, subtitle, actions }) => (
  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
    <div className="flex items-start gap-3">
      <span className="mt-0.5 inline-flex items-center justify-center w-8 h-8 rounded-lg bg-slate-900 text-white font-mono text-[11px] font-bold shrink-0">
        {no}
      </span>
      <div>
        <h1 className="font-display text-xl font-bold text-slate-900 tracking-tight">{title}</h1>
        <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
      </div>
    </div>
    {actions && <div className="flex items-center gap-2 flex-wrap">{actions}</div>}
  </div>
);

export const AccountingFilterBar: React.FC<{
  children: React.ReactNode;
  onReset?: () => void;
}> = ({ children, onReset }) => (
  <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-3 flex flex-wrap items-end gap-3">
    {children}
    {onReset && (
      <button type="button" onClick={onReset} className={`${btnGhost} ml-auto`}>
        <X className="w-3.5 h-3.5" />
        Reset Filter
      </button>
    )}
  </div>
);

export const FilterField: React.FC<{ label: string; children: React.ReactNode; width?: string }> = ({
  label,
  children,
  width = 'w-40',
}) => (
  <div className={width}>
    <label className={labelClass}>{label}</label>
    {children}
  </div>
);

export const SelectFilter: React.FC<{
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  width?: string;
}> = ({ label, value, onChange, options, width }) => (
  <FilterField label={label} width={width}>
    <select className={selectClass} value={value} onChange={(e) => onChange(e.target.value)}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  </FilterField>
);

export const SearchFilter: React.FC<{
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  width?: string;
}> = ({ value, onChange, placeholder = 'Cari…', width = 'w-64' }) => (
  <div className={width}>
    <label className={labelClass}>Pencarian</label>
    <div className="relative">
      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
      <input
        type="text"
        className={`${inputClass} pl-8`}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  </div>
);

export const SectionCard: React.FC<{
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  tone?: 'slate' | 'blue' | 'emerald' | 'amber' | 'rose';
}> = ({ title, subtitle, actions, children, tone = 'slate' }) => {
  const toneClass: Record<string, string> = {
    slate: 'border-slate-200',
    blue: 'border-blue-200',
    emerald: 'border-emerald-200',
    amber: 'border-amber-200',
    rose: 'border-rose-200',
  };
  return (
    <div className={`bg-white border ${toneClass[tone]} rounded-xl overflow-hidden`}>
      <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900">{title}</h2>
          {subtitle && <p className="text-[11px] text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
        {actions && <div className="flex items-center gap-2">{actions}</div>}
      </div>
      <div className="overflow-auto max-h-[70vh]" data-scroll-table>{children}</div>
    </div>
  );
};

export const Th: React.FC<{
  children?: React.ReactNode;
  align?: 'left' | 'right' | 'center';
  className?: string;
  colSpan?: number;
  rowSpan?: number;
}> = ({ children, align = 'left', className = '', colSpan, rowSpan }) => (
  <th
    colSpan={colSpan}
    rowSpan={rowSpan}
    className={`px-3 py-2.5 whitespace-nowrap ${
      align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : 'text-left'
    } ${className}`}
  >
    {children}
  </th>
);

export const Td: React.FC<{
  children?: React.ReactNode;
  align?: 'left' | 'right' | 'center';
  className?: string;
  colSpan?: number;
}> = ({ children, align = 'left', className = '', colSpan }) => (
  <td
    colSpan={colSpan}
    className={`px-3 py-2 ${
      align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : 'text-left'
    } ${className}`}
  >
    {children}
  </td>
);

export const EmptyRow: React.FC<{ colSpan: number; message?: string }> = ({
  colSpan,
  message = 'Belum ada data.',
}) => (
  <tr>
    <td colSpan={colSpan} className="px-4 py-8 text-center text-xs text-slate-400">
      {message}
    </td>
  </tr>
);

export const AccountingModal: React.FC<{
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  size?: 'md' | 'lg' | 'xl';
}> = ({ title, subtitle, onClose, children, footer, size = 'lg' }) => {
  const width = size === 'xl' ? 'max-w-5xl' : size === 'lg' ? 'max-w-3xl' : 'max-w-xl';
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-start justify-center p-4 overflow-y-auto no-print">
      <div className={`bg-white rounded-xl shadow-2xl w-full ${width} my-8`}>
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-start justify-between gap-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">{title}</h3>
            {subtitle && <p className="text-[11px] text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="px-5 py-4">{children}</div>
        {footer && (
          <div className="px-5 py-3.5 border-t border-slate-200 flex items-center justify-end gap-2">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};

export const Field: React.FC<{
  label: string;
  children: React.ReactNode;
  hint?: string;
  className?: string;
}> = ({ label, children, hint, className = '' }) => (
  <div className={className}>
    <label className={labelClass}>{label}</label>
    {children}
    {hint && <p className="text-[10px] text-slate-400 mt-1">{hint}</p>}
  </div>
);

export const StatCard: React.FC<{
  label: string;
  value: string;
  hint?: string;
  tone?: 'slate' | 'blue' | 'emerald' | 'rose' | 'amber';
}> = ({ label, value, hint, tone = 'slate' }) => {
  const toneClass: Record<string, string> = {
    slate: 'border-slate-200 text-slate-900',
    blue: 'border-blue-200 text-blue-800',
    emerald: 'border-emerald-200 text-emerald-800',
    rose: 'border-rose-200 text-rose-800',
    amber: 'border-amber-200 text-amber-800',
  };
  return (
    <div className={`bg-white border ${toneClass[tone]} rounded-xl px-4 py-3`}>
      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="text-base font-bold mt-1 tabular-nums">{value}</p>
      {hint && <p className="text-[10px] text-slate-400 mt-0.5">{hint}</p>}
    </div>
  );
};

/** Immutable list replace helper used by every sheet editor. */
export function replaceById<T extends { id: string }>(list: T[], item: T): T[] {
  return list.some((x) => x.id === item.id)
    ? list.map((x) => (x.id === item.id ? item : x))
    : [...list, item];
}

export function sortBy<T>(list: T[], key: (item: T) => string | number): T[] {
  return [...list].sort((a, b) => {
    const ka = key(a);
    const kb = key(b);
    if (typeof ka === 'number' && typeof kb === 'number') return ka - kb;
    return String(ka).localeCompare(String(kb), 'id', { numeric: true });
  });
}

/** Renders an account <select> that always shows the current code, even if unknown. */
export const CoaSelect: React.FC<{
  value: string;
  onChange: (kode: string) => void;
  options: { value: string; label: string }[];
  className?: string;
}> = ({ value, onChange, options, className = selectClass }) => {
  const known = options.some((o) => o.value === value);
  return (
    <select className={className} value={value} onChange={(e) => onChange(e.target.value)}>
      {!known && value && <option value={value}>{value} (tidak terdaftar)</option>}
      {!value && <option value="">— pilih akun —</option>}
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
};
