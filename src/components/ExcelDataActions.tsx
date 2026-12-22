import React, { useRef, useState } from 'react';
import { Download, FileSpreadsheet, Upload } from 'lucide-react';

interface IdentifiedRecord {
  id: string;
}

interface ImportSummary {
  added: number;
  updated: number;
}

interface ExcelDataActionsProps<T extends IdentifiedRecord> {
  title: string;
  description?: string;
  fileName: string;
  records: T[];
  template?: T;
  canImport: boolean;
  requiredFields?: readonly (keyof T)[];
  onImport: (records: T[], summary: ImportSummary) => Promise<void>;
}

interface PreparedImport<T> {
  records: T[];
  summary: ImportSummary;
}

function blankValue(value: unknown): unknown {
  if (typeof value === 'string') return '';
  if (typeof value === 'number') return 0;
  if (typeof value === 'boolean') return false;
  if (Array.isArray(value)) return [];
  if (value && typeof value === 'object') return {};
  return value;
}

function blankRecord<T>(template: T): T {
  return Object.fromEntries(
    Object.entries(template as Record<string, unknown>).map(([key, value]) => [
      key,
      blankValue(value),
    ])
  ) as T;
}

function serializeCell(value: unknown): string | number | boolean {
  if (value === null || value === undefined) return '';
  if (typeof value === 'object') return JSON.stringify(value);
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  return String(value);
}

function parseCell(
  value: unknown,
  templateValue: unknown,
  existingValue: unknown,
  rowNumber: number,
  column: string
): unknown {
  if (value === '' || value === null || value === undefined) {
    if (existingValue !== undefined && typeof existingValue !== 'string') return existingValue;
    return blankValue(templateValue);
  }

  if (templateValue instanceof Date) {
    const date = value instanceof Date ? value : new Date(String(value));
    if (Number.isNaN(date.getTime())) {
      throw new Error(`Baris ${rowNumber}: nilai tanggal "${column}" tidak valid.`);
    }
    return date.toISOString();
  }

  if (typeof templateValue === 'number' || typeof existingValue === 'number') {
    const parsed = typeof value === 'number' ? value : Number(String(value).replace(/,/g, ''));
    if (!Number.isFinite(parsed)) {
      throw new Error(`Baris ${rowNumber}: nilai angka "${column}" tidak valid.`);
    }
    return parsed;
  }

  if (typeof templateValue === 'boolean' || typeof existingValue === 'boolean') {
    if (typeof value === 'boolean') return value;
    const normalized = String(value).trim().toLowerCase();
    if (['true', '1', 'ya', 'yes'].includes(normalized)) return true;
    if (['false', '0', 'tidak', 'no'].includes(normalized)) return false;
    throw new Error(`Baris ${rowNumber}: nilai boolean "${column}" harus Ya/Tidak.`);
  }

  if (Array.isArray(templateValue) || Array.isArray(existingValue)) {
    if (Array.isArray(value)) return value;
    try {
      const parsed: unknown = JSON.parse(String(value));
      if (!Array.isArray(parsed)) throw new Error();
      return parsed;
    } catch {
      throw new Error(`Baris ${rowNumber}: kolom "${column}" harus berisi JSON array.`);
    }
  }

  if (
    (templateValue && typeof templateValue === 'object') ||
    (existingValue && typeof existingValue === 'object')
  ) {
    if (typeof value === 'object') return value;
    try {
      const parsed: unknown = JSON.parse(String(value));
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error();
      return parsed;
    } catch {
      throw new Error(`Baris ${rowNumber}: kolom "${column}" harus berisi JSON object.`);
    }
  }

  if (value instanceof Date) return value.toISOString();
  if (typeof templateValue === 'string' || typeof existingValue === 'string') {
    return String(value);
  }
  return value;
}

export function prepareImport<T extends IdentifiedRecord>(
  rows: Record<string, unknown>[],
  records: T[],
  template: T,
  requiredFields: readonly (keyof T)[] = []
): PreparedImport<T> {
  const allowedFields = new Set([
    ...Object.keys(template as Record<string, unknown>),
    ...records.flatMap((record) => Object.keys(record)),
  ]);
  const existingById = new Map(records.map((record) => [record.id, record]));
  const seenIds = new Set<string>();
  const updates = new Map<string, T>();
  const additions: T[] = [];

  rows.forEach((row, index) => {
    const rowNumber = index + 2;
    const unknownField = Object.keys(row).find((key) => !allowedFields.has(key));
    if (unknownField) {
      throw new Error(`Kolom "${unknownField}" tidak dikenal untuk ${records.length ? 'data ini' : 'template ini'}.`);
    }

    const requestedId = String(row.id ?? '').trim();
    const id = requestedId || crypto.randomUUID();
    if (seenIds.has(id)) {
      throw new Error(`Baris ${rowNumber}: ID "${id}" muncul lebih dari sekali dalam file.`);
    }
    seenIds.add(id);

    const existing = existingById.get(id);
    const next: Record<string, unknown> = existing
      ? Object.fromEntries(Object.entries(existing))
      : Object.fromEntries(Object.entries(blankRecord(template)));
    next.id = id;

    for (const [key, value] of Object.entries(row)) {
      if (key === 'id') continue;
      next[key] = parseCell(
        value,
        (template as Record<string, unknown>)[key],
        existing ? (existing as Record<string, unknown>)[key] : undefined,
        rowNumber,
        key
      );
    }

    for (const key of ['containers', 'items']) {
      const nested = next[key];
      if (!existing && Array.isArray(nested)) {
        next[key] = nested.map((item) =>
          item && typeof item === 'object' && 'shipmentId' in item
            ? { ...item, shipmentId: id }
            : item
        );
      }
    }
    for (const field of requiredFields) {
      const value = next[String(field)];
      if (value === null || value === undefined || (typeof value === 'string' && !value.trim())) {
        throw new Error(`Baris ${rowNumber}: kolom "${String(field)}" wajib diisi.`);
      }
    }
    if (!existing) {
      for (const key of ['createdAt', 'updatedAt']) {
        if (key in next && !next[key]) next[key] = new Date().toISOString();
      }
      additions.push(next as T);
    } else {
      updates.set(id, next as T);
    }
  });

  return {
    records: [
      ...records.map((record) => updates.get(record.id) || record),
      ...additions,
    ],
    summary: { added: additions.length, updated: updates.size },
  };
}

export function ExcelDataActions<T extends IdentifiedRecord>({
  title,
  description,
  fileName,
  records,
  template,
  canImport,
  requiredFields,
  onImport,
}: ExcelDataActionsProps<T>) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [pendingImport, setPendingImport] = useState<PreparedImport<T> | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const recordTemplate =
    template || records[0] || ({ id: '' } as T);
  const columns = Array.from(
    new Set([
      ...Object.keys(recordTemplate as Record<string, unknown>),
      ...records.flatMap((record) => Object.keys(record)),
    ])
  );

  async function exportExcel() {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const XLSX = await import('@e965/xlsx');
      const worksheet = XLSX.utils.aoa_to_sheet([
        columns,
        ...records.map((record) =>
          columns.map((column) =>
            serializeCell((record as Record<string, unknown>)[column])
          )
        ),
      ]);
      worksheet['!cols'] = columns.map((column) => ({
        wch: Math.min(36, Math.max(14, column.length + 3)),
      }));
      const workbook = XLSX.utils.book_new();
      const sheetName = title.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Data';
      XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
      XLSX.writeFile(workbook, `${fileName}-${new Date().toISOString().slice(0, 10)}.xlsx`);
      setMessage(`${records.length} baris ${title} diekspor.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Gagal mengekspor data Excel.');
    } finally {
      setBusy(false);
    }
  }

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    setPendingImport(null);
    try {
      const XLSX = await import('@e965/xlsx');
      if (!file.name.toLowerCase().endsWith('.xlsx')) {
        throw new Error('Pilih file Excel dengan format .xlsx.');
      }
      if (file.size > 20 * 1024 * 1024) {
        throw new Error('Ukuran file maksimal 20 MB.');
      }
      const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
      const worksheet = workbook.Sheets[workbook.SheetNames[0]];
      if (!worksheet) throw new Error('File Excel tidak memiliki worksheet.');

      const matrix = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
        header: 1,
        defval: '',
        raw: true,
        blankrows: false,
      });
      const headerRow = matrix[0];
      if (!headerRow?.length) throw new Error('Baris pertama harus berisi nama kolom.');
      const headers = headerRow.map((value) => String(value ?? '').trim());
      if (headers.some((header) => !header)) {
        throw new Error('Semua kolom pada baris pertama harus memiliki nama.');
      }
      if (new Set(headers).size !== headers.length) {
        throw new Error('Nama kolom pada file Excel tidak boleh duplikat.');
      }
      if (!headers.includes('id')) {
        throw new Error('Kolom "id" wajib ada. Kosongkan ID untuk membuat record baru.');
      }

      const rows = matrix.slice(1).map((cells) =>
        Object.fromEntries(headers.map((header, index) => [header, cells[index] ?? '']))
      );
      const nonEmptyRows = rows.filter((row) =>
        Object.values(row).some((value) => value !== '' && value !== null && value !== undefined)
      );
      if (nonEmptyRows.length === 0) throw new Error('File Excel tidak memiliki baris data.');
      setPendingImport(prepareImport(nonEmptyRows, records, recordTemplate, requiredFields));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Gagal membaca file Excel.');
    } finally {
      setBusy(false);
    }
  }

  async function confirmImport() {
    if (!pendingImport || busy) return;
    setBusy(true);
    setError(null);
    try {
      const requestSize = new TextEncoder().encode(JSON.stringify(pendingImport.records)).byteLength;
      if (requestSize > 4 * 1024 * 1024) {
        throw new Error('Data hasil impor melebihi batas aman penyimpanan 4 MB.');
      }
      await onImport(pendingImport.records, pendingImport.summary);
      setMessage(
        `Impor ${title} berhasil: ${pendingImport.summary.added} baru, ${pendingImport.summary.updated} diperbarui.`
      );
      setPendingImport(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Gagal menyimpan data hasil impor.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="w-full bg-white border border-slate-200 rounded-xl p-4">
      <div className="mb-3">
        <h2 className="font-display text-sm font-bold text-slate-900">{title}</h2>
        <p className="mt-1 text-xs text-slate-500">
          {description || `Ekspor atau impor data ${title} dalam format Excel (.xlsx).`}
        </p>
      </div>
      <div className="inline-flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void exportExcel()}
          disabled={busy}
          className="px-3 py-2 border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Ekspor Excel</span>
        </button>
        {canImport && (
          <>
            <input
              ref={fileInput}
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              disabled={busy}
              className="px-3 py-2 border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-800 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{busy ? 'Memproses...' : 'Impor Excel'}</span>
            </button>
          </>
        )}
        {pendingImport && (
          <div className="basis-full flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            <span>
              {pendingImport.summary.added} baris baru dan {pendingImport.summary.updated} pembaruan
              untuk {title}. Data lain tidak dihapus.
            </span>
            <span className="inline-flex gap-2">
              <button
                type="button"
                onClick={() => setPendingImport(null)}
                disabled={busy}
                className="rounded border border-amber-300 bg-white px-2.5 py-1 font-semibold cursor-pointer disabled:opacity-60"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={confirmImport}
                disabled={busy}
                className="rounded bg-amber-800 px-2.5 py-1 font-semibold text-white cursor-pointer disabled:opacity-60"
              >
                {busy ? 'Menyimpan...' : 'Konfirmasi Impor'}
              </button>
            </span>
          </div>
        )}
        {message && (
          <p role="status" className="basis-full text-xs text-emerald-700">
            <FileSpreadsheet className="mr-1 inline h-3.5 w-3.5" />
            {message}
          </p>
        )}
        {error && (
          <p role="alert" className="basis-full text-xs text-red-700">
            {error}
          </p>
        )}
        {canImport && (
          <p className="basis-full text-[11px] text-slate-500">
            Impor memperbarui data dengan ID yang sama, ID kosong dibuat baru, dan tidak menghapus data lainnya.
          </p>
        )}
      </div>
    </div>
  );
}
