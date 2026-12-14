import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  ChevronDown,
  Download,
  Edit3,
  Filter,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ContainerSize,
  CrudPermission,
  DoStatus,
  KepabeananPib,
  PlanShipment,
  Shipment,
  ShipmentContainer,
  ShipmentFieldOptions,
  ShipmentItem,
  ShipmentStatus,
} from '../types.ts';
import {
  INDONESIAN_MONTHS,
  formatDateId,
  generateNextOrderNumber,
  getMonthNameFromDate,
  summarizeContainers,
} from '../utils/formatters.ts';
import {
  EMPTY_CNEE_KEY,
  EMPTY_MONTH_KEY,
  EMPTY_POD_KEY,
  EMPTY_PPJK_KEY,
  EMPTY_USER_KEY,
  EMPTY_VENDOR_KEY,
  EMPTY_WORK_TYPE_KEY,
  STATUS_LIST,
  buildHiddenStatusesFromInitial,
  createEmptyDataShipmentFilters,
  loadSavedDataShipmentFilters,
  matchesDataShipmentColumnAndSearchFilters,
  parseWorkTypesValue,
  saveDataShipmentFilters,
} from '../utils/shipmentFilters.ts';
import type { PersistedDataShipmentFilters } from '../utils/shipmentFilters.ts';

interface DataShipmentViewProps {
  shipments: Shipment[];
  planShipments: PlanShipment[];
  kepabeanan: KepabeananPib[];
  fieldOptions?: ShipmentFieldOptions;
  userId?: string;
  crud: CrudPermission;
  initialStatusFilter?: ShipmentStatus | 'ALL';
  onSaveShipments: (
    nextItems: Shipment[],
    nextPlans: PlanShipment[] | undefined,
    nextKepabeanan: KepabeananPib[] | undefined,
    action: 'CREATE' | 'UPDATE' | 'DELETE',
    details: string
  ) => Promise<void>;
  onSaveFieldOptions: (nextOptions: ShipmentFieldOptions) => Promise<void>;
}

const STATUS_TEXT_STYLE: Record<ShipmentStatus, string> = {
  DRAFT: 'text-slate-600',
  SPJM: 'text-red-600 font-bold',
  SPJK: 'text-amber-700 font-bold',
  SPPB: 'text-emerald-700 font-bold',
  DELIVERY: 'text-blue-700 font-bold',
  INVOICE: 'text-indigo-700 font-bold',
  SELESAI: 'text-emerald-800 font-bold',
};

type HeaderFilterKey =
  | 'bulan'
  | 'cnee'
  | 'user'
  | 'status'
  | 'do'
  | 'ppjk'
  | 'pod'
  | 'vendor'
  | 'workType';

interface HeaderFilterOption {
  key: string;
  label: string;
  count: number;
  labelClassName?: string;
}

interface ColumnFilterDropdownProps {
  label: string;
  title: string;
  isOpen: boolean;
  onToggleOpen: () => void;
  onClose: () => void;
  options: HeaderFilterOption[];
  hiddenMap: Record<string, boolean>;
  onToggleOption: (key: string) => void;
  onSelectAll: () => void;
  onClearAll: () => void;
  scrollContainerRef: React.RefObject<HTMLDivElement | null>;
}

const ColumnFilterDropdown: React.FC<ColumnFilterDropdownProps> = ({
  label,
  title,
  isOpen,
  onToggleOpen,
  onClose,
  options,
  hiddenMap,
  onToggleOption,
  onSelectAll,
  onClearAll,
  scrollContainerRef,
}) => {
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [optionQuery, setOptionQuery] = useState('');

  const visibleCount = options.filter((o) => !hiddenMap[o.key]).length;
  const isFiltered = visibleCount < options.length;
  const filteredOptions = useMemo(() => {
    const q = optionQuery.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => o.label.toLowerCase().includes(q));
  }, [options, optionQuery]);

  useEffect(() => {
    if (!isOpen) setOptionQuery('');
  }, [isOpen]);

  useLayoutEffect(() => {
    if (!isOpen || !triggerRef.current || !popoverRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const pop = popoverRef.current;
    const popWidth = pop.offsetWidth || 256;
    const popHeight = pop.offsetHeight || 300;
    const margin = 12;

    const clampedLeft = Math.min(
      Math.max(rect.left, margin),
      Math.max(margin, window.innerWidth - popWidth - margin)
    );
    let top = rect.bottom + 6;
    if (top + popHeight > window.innerHeight - margin && rect.top - popHeight - 6 > margin) {
      top = rect.top - popHeight - 6;
    }

    pop.style.left = `${clampedLeft}px`;
    pop.style.top = `${top}px`;
  }, [isOpen, options.length]);

  useEffect(() => {
    if (!isOpen) return;

    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || popoverRef.current?.contains(target)) {
        return;
      }
      onClose();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };

    const scrollEl = scrollContainerRef.current;
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', onClose);
    scrollEl?.addEventListener('scroll', onClose, { passive: true });

    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', onClose);
      scrollEl?.removeEventListener('scroll', onClose);
    };
  }, [isOpen, onClose, scrollContainerRef]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={onToggleOpen}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        title={title}
        className={`inline-flex items-center gap-1 rounded-md px-1.5 py-1 -mx-1.5 transition-colors cursor-pointer whitespace-nowrap ${
          isFiltered
            ? 'bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100/80 font-semibold'
            : isOpen
              ? 'bg-slate-200/80 text-slate-900'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
        }`}
      >
        {isFiltered && <Filter className="w-3 h-3 text-blue-600 shrink-0" />}
        <span>{label}</span>
        {isFiltered && (
          <span className="font-mono text-[10px] tabular-nums">
            ({visibleCount}/{options.length})
          </span>
        )}
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 transition-transform ${
            isOpen ? 'rotate-180 text-slate-700' : isFiltered ? 'text-blue-600' : 'text-slate-400'
          }`}
        />
      </button>

      {isOpen &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label={title}
            className="fixed z-50 w-64 bg-white border border-slate-200 rounded-xl shadow-lg text-xs text-slate-700 overflow-hidden"
          >
            <div className="px-3 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
              <div className="font-semibold text-slate-800 truncate">{title}</div>
              <div className="flex items-center gap-2 shrink-0 text-[11px]">
                <button
                  type="button"
                  onClick={onSelectAll}
                  className="text-blue-700 hover:underline font-semibold cursor-pointer"
                >
                  Semua
                </button>
                <span className="text-slate-300" aria-hidden="true">
                  |
                </span>
                <button
                  type="button"
                  onClick={onClearAll}
                  className="text-slate-500 hover:text-slate-800 font-medium cursor-pointer"
                >
                  Kosongkan
                </button>
              </div>
            </div>

            {options.length > 6 && (
              <div className="px-2.5 py-2 border-b border-slate-100 bg-white">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                  <input
                    type="text"
                    value={optionQuery}
                    onChange={(e) => setOptionQuery(e.target.value)}
                    placeholder="Cari pilihan..."
                    className="w-full pl-8 pr-2.5 py-1.5 border border-slate-300 rounded-md text-xs focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>
            )}

            <div className="max-h-64 overflow-y-auto py-1 divide-y divide-slate-50">
              {filteredOptions.length === 0 ? (
                <div className="px-3 py-4 text-center text-slate-400">
                  Tidak ada pilihan yang cocok.
                </div>
              ) : (
                filteredOptions.map((opt) => {
                  const visible = !hiddenMap[opt.key];
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      aria-pressed={visible}
                      onClick={() => onToggleOption(opt.key)}
                      className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                        visible ? 'hover:bg-blue-50/50' : 'bg-slate-50/60 hover:bg-slate-100/70'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-4 h-4 rounded-xs border flex items-center justify-center shrink-0 transition-colors ${
                            visible
                              ? 'bg-blue-700 border-blue-700 text-white'
                              : 'bg-white border-slate-300 text-transparent'
                          }`}
                        >
                          <Check className="w-3 h-3" />
                        </span>
                        <span
                          className={`truncate ${
                            visible
                              ? opt.labelClassName || 'font-medium text-slate-800'
                              : 'text-slate-400 line-through decoration-slate-300'
                          }`}
                        >
                          {opt.label}
                        </span>
                      </span>
                      <span className="font-mono text-[11px] tabular-nums text-slate-400 shrink-0">
                        {opt.count}
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            <div className="px-3 py-2 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[11px]">
              <span className="text-slate-500 tabular-nums">
                {visibleCount} dari {options.length} dipilih
              </span>
              <button
                type="button"
                onClick={onClose}
                className="px-2.5 py-1 bg-white border border-slate-300 hover:bg-slate-100 rounded-md font-semibold text-slate-700 cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};



const DEFAULT_FIELD_OPTIONS: ShipmentFieldOptions = {
  users: ['Bpk. Darmawan (SCM)', 'Ibu Clarissa (Import)', 'Ibu Novi (Exim)'],
  ppjk: ['PT. BOKA TRANS MARITIM'],
  pods: ['JAKARTA', 'SEMARANG', 'SURABAYA'],
  workTypes: [
    'Customs Clearance',
    'Trucking',
    'Undername / QQ',
    'All-In Import Door to Door',
    'Customs Clearance (Jalur Merah)',
    'Customs Clearance + Trucking',
  ],
  vendors: [
    'PT. ARTHA LOGISTIK PRIMA',
    'CV. SURYA TRANS NUSANTARA',
    'PT. SEMARANG PORT TRANS',
  ],
};

type FieldOptionCategory = keyof ShipmentFieldOptions;

const FIELD_OPTION_META: {
  key: FieldOptionCategory;
  label: string;
  placeholder: string;
  uppercase?: boolean;
  multiNote?: string;
}[] = [
  {
    key: 'users',
    label: 'User (Pemberi Kerja)',
    placeholder: 'Contoh: Bpk. Hendra (Import)',
  },
  {
    key: 'ppjk',
    label: 'PPJK',
    placeholder: 'Contoh: PT. BOKA TRANS MARITIM',
  },
  {
    key: 'pods',
    label: 'POD',
    placeholder: 'Contoh: BELAWAN / MAKASSAR',
    uppercase: true,
  },
  {
    key: 'workTypes',
    label: 'Work Type',
    placeholder: 'Contoh: Trucking / Handling LCL',
    multiNote: 'Mendukung pemilihan lebih dari 1 Work Type sekaligus pada form shipment.',
  },
  {
    key: 'vendors',
    label: 'Vendor',
    placeholder: 'Contoh: PT. TRANS LOGISTIK JAYA',
  },
];



interface CreatableFieldDropdownProps {
  value: string;
  options: string[];
  placeholder: string;
  addPlaceholder: string;
  uppercase?: boolean;
  canCreateOption: boolean;
  onChange: (nextVal: string) => void;
  onAddNewOption: (newVal: string) => Promise<void>;
  onEditOption?: (oldVal: string, newVal: string) => Promise<boolean>;
  onDeleteOption?: (val: string) => Promise<void>;
  scrollContainerRef?: React.RefObject<HTMLDivElement | null>;
}

const CreatableFieldDropdown: React.FC<CreatableFieldDropdownProps> = ({
  value,
  options,
  placeholder,
  addPlaceholder,
  uppercase = false,
  canCreateOption,
  onChange,
  onAddNewOption,
  onEditOption,
  onDeleteOption,
  scrollContainerRef,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [newText, setNewText] = useState('');
  const [adding, setAdding] = useState(false);
  const [editingOpt, setEditingOpt] = useState<string | null>(null);
  const [editingOptText, setEditingOptText] = useState('');
  const [inlineError, setInlineError] = useState<string | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const mergedOptions = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    const pushVal = (v: string) => {
      const clean = v.trim();
      if (!clean) return;
      const k = clean.toLowerCase();
      if (!seen.has(k)) {
        seen.add(k);
        list.push(clean);
      }
    };
    options.forEach(pushVal);
    if (value) pushVal(value);
    return list;
  }, [options, value]);

  useEffect(() => {
    if (!isOpen) {
      setEditingOpt(null);
      setEditingOptText('');
      setInlineError(null);
    }
  }, [isOpen]);

  useLayoutEffect(() => {
    if (!isOpen || !triggerRef.current || !popoverRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const pop = popoverRef.current;
    const popWidth = Math.max(rect.width, 280);
    pop.style.width = `${popWidth}px`;
    const popHeight = pop.offsetHeight || 290;
    const margin = 12;

    const clampedLeft = Math.min(
      Math.max(rect.left, margin),
      Math.max(margin, window.innerWidth - popWidth - margin)
    );
    let top = rect.bottom + 4;
    if (top + popHeight > window.innerHeight - margin && rect.top - popHeight - 4 > margin) {
      top = rect.top - popHeight - 4;
    }

    pop.style.left = `${clampedLeft}px`;
    pop.style.top = `${top}px`;
  }, [isOpen, mergedOptions.length, editingOpt, inlineError]);

  useEffect(() => {
    if (!isOpen) return;
    const close = () => setIsOpen(false);
    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || popoverRef.current?.contains(target)) {
        return;
      }
      close();
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (editingOpt !== null) {
          setEditingOpt(null);
          setEditingOptText('');
          setInlineError(null);
        } else {
          close();
        }
      }
    };
    const scrollEl = scrollContainerRef?.current;
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', close);
    scrollEl?.addEventListener('scroll', close, { passive: true });
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', close);
      scrollEl?.removeEventListener('scroll', close);
    };
  }, [isOpen, scrollContainerRef, editingOpt]);

  async function handleCreate() {
    const clean = uppercase ? newText.trim().toUpperCase() : newText.trim();
    if (!clean || adding) return;
    setAdding(true);
    setInlineError(null);
    try {
      await onAddNewOption(clean);
      onChange(clean);
      setNewText('');
      setIsOpen(false);
    } catch (err) {
      setInlineError((err as Error).message || 'Gagal menambah pilihan.');
    } finally {
      setAdding(false);
    }
  }

  async function handleSaveInlineEdit(oldOpt: string) {
    if (!onEditOption || adding) return;
    const clean = uppercase ? editingOptText.trim().toUpperCase() : editingOptText.trim();
    if (!clean) {
      setInlineError('Nama pilihan tidak boleh kosong.');
      return;
    }
    setAdding(true);
    setInlineError(null);
    try {
      const ok = await onEditOption(oldOpt, clean);
      if (ok) {
        if (value.trim().toLowerCase() === oldOpt.toLowerCase()) {
          onChange(clean);
        }
        setEditingOpt(null);
        setEditingOptText('');
      }
    } catch (err) {
      setInlineError((err as Error).message || 'Gagal mengubah pilihan.');
    } finally {
      setAdding(false);
    }
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white text-left flex items-center justify-between gap-2 hover:border-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 cursor-pointer"
      >
        <span className={`truncate ${value ? 'text-slate-900 font-medium' : 'text-slate-400'}`}>
          {value || placeholder}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${
            isOpen ? 'rotate-180 text-slate-700' : ''
          }`}
        />
      </button>

      {isOpen &&
        createPortal(
          <div
            ref={popoverRef}
            className="fixed z-[60] bg-white border border-slate-200 rounded-xl shadow-xl text-xs text-slate-700 overflow-hidden"
          >
            {inlineError && (
              <div className="px-3 py-1.5 bg-red-50 border-b border-red-200 text-red-700 text-[11px] flex items-center justify-between gap-2">
                <span className="truncate">{inlineError}</span>
                <button
                  type="button"
                  onClick={() => setInlineError(null)}
                  className="text-red-500 hover:text-red-700 cursor-pointer shrink-0"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}

            <div className="max-h-56 overflow-y-auto py-1 divide-y divide-slate-50">
              {value && (
                <button
                  type="button"
                  onClick={() => {
                    onChange('');
                    setIsOpen(false);
                  }}
                  className="w-full px-3 py-2 text-left text-slate-400 hover:bg-slate-50 hover:text-slate-600 cursor-pointer"
                >
                  -- Kosongkan pilihan --
                </button>
              )}
              {mergedOptions.length === 0 ? (
                <div className="px-3 py-3 text-slate-400 text-center">Belum ada daftar pilihan.</div>
              ) : (
                mergedOptions.map((opt) => {
                  const selected = value.trim().toLowerCase() === opt.toLowerCase();
                  const inSavedList = options.some((o) => o.toLowerCase() === opt.toLowerCase());
                  const isEditingThis = editingOpt === opt;

                  if (isEditingThis) {
                    return (
                      <div key={opt} className="px-2.5 py-1.5 flex items-center gap-1 bg-blue-50/40">
                        <input
                          type="text"
                          autoFocus
                          value={editingOptText}
                          onChange={(e) => setEditingOptText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              e.stopPropagation();
                              handleSaveInlineEdit(opt);
                            } else if (e.key === 'Escape') {
                              e.preventDefault();
                              e.stopPropagation();
                              setEditingOpt(null);
                              setEditingOptText('');
                            }
                          }}
                          className="flex-1 min-w-0 border border-blue-400 bg-white rounded px-2 py-1 text-xs focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={adding}
                          onClick={() => handleSaveInlineEdit(opt)}
                          title="Simpan"
                          className="p-1 bg-blue-700 hover:bg-blue-800 text-white rounded cursor-pointer shrink-0"
                        >
                          <Check className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingOpt(null);
                            setEditingOptText('');
                          }}
                          title="Batal"
                          className="p-1 border border-slate-300 bg-white hover:bg-slate-100 text-slate-600 rounded cursor-pointer shrink-0"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={opt}
                      className={`flex items-center justify-between gap-1 px-3 py-1.5 ${
                        selected ? 'bg-blue-50 text-blue-800 font-semibold' : 'hover:bg-slate-50'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onChange(opt);
                          setIsOpen(false);
                        }}
                        className="flex-1 min-w-0 flex items-center gap-1.5 text-left py-0.5 cursor-pointer"
                      >
                        <span className="truncate">{opt}</span>
                        {selected && <Check className="w-3.5 h-3.5 text-blue-700 shrink-0" />}
                      </button>

                      {canCreateOption && inSavedList && (onEditOption || onDeleteOption) && (
                        <div className="flex items-center gap-0.5 shrink-0">
                          {onEditOption && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setEditingOpt(opt);
                                setEditingOptText(opt);
                                setInlineError(null);
                              }}
                              title="Edit pilihan"
                              className="p-1 text-slate-400 hover:text-blue-700 hover:bg-blue-50 rounded cursor-pointer"
                            >
                              <Edit3 className="w-3 h-3" />
                            </button>
                          )}
                          {onDeleteOption && (
                            <button
                              type="button"
                              disabled={adding}
                              onClick={async (e) => {
                                e.stopPropagation();
                                setAdding(true);
                                setInlineError(null);
                                try {
                                  await onDeleteOption(opt);
                                  if (value.trim().toLowerCase() === opt.toLowerCase()) {
                                    onChange('');
                                  }
                                } catch (err) {
                                  setInlineError((err as Error).message || 'Gagal menghapus pilihan.');
                                } finally {
                                  setAdding(false);
                                }
                              }}
                              title="Hapus pilihan"
                              className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {canCreateOption && (
              <div className="p-2 bg-slate-50 border-t border-slate-200 flex items-center gap-1.5">
                <input
                  type="text"
                  value={newText}
                  onChange={(e) => setNewText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      e.stopPropagation();
                      handleCreate();
                    }
                  }}
                  placeholder={addPlaceholder}
                  className="flex-1 min-w-0 border border-slate-300 bg-white rounded-md px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <button
                  type="button"
                  disabled={!newText.trim() || adding}
                  onClick={handleCreate}
                  className="px-2.5 py-1.5 bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white rounded-md font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>Tambah</span>
                </button>
              </div>
            )}
          </div>,
          document.body
        )}
    </>
  );
};

interface MultiWorkTypeDropdownProps {
  value: string;
  options: string[];
  canCreateOption: boolean;
  onChange: (nextVal: string) => void;
  onAddNewOption: (newVal: string) => Promise<void>;
  onEditOption?: (oldVal: string, newVal: string) => Promise<boolean>;
  onDeleteOption?: (val: string) => Promise<void>;
  scrollContainerRef?: React.RefObject<HTMLDivElement | null>;
}

const MultiWorkTypeDropdown: React.FC<MultiWorkTypeDropdownProps> = ({
  value,
  options,
  canCreateOption,
  onChange,
  onAddNewOption,
  onEditOption,
  onDeleteOption,
  scrollContainerRef,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [newText, setNewText] = useState('');
  const [adding, setAdding] = useState(false);
  const [editingOpt, setEditingOpt] = useState<string | null>(null);
  const [editingOptText, setEditingOptText] = useState('');
  const [inlineError, setInlineError] = useState<string | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const selectedItems = useMemo(() => parseWorkTypesValue(value, options), [value, options]);

  const mergedOptions = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    const pushVal = (v: string) => {
      const clean = v.trim();
      if (!clean) return;
      const k = clean.toLowerCase();
      if (!seen.has(k)) {
        seen.add(k);
        list.push(clean);
      }
    };
    options.forEach(pushVal);
    selectedItems.forEach(pushVal);
    return list;
  }, [options, selectedItems]);

  useEffect(() => {
    if (!isOpen) {
      setEditingOpt(null);
      setEditingOptText('');
      setInlineError(null);
    }
  }, [isOpen]);

  useLayoutEffect(() => {
    if (!isOpen || !triggerRef.current || !popoverRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const pop = popoverRef.current;
    const popWidth = Math.max(rect.width, 300);
    pop.style.width = `${popWidth}px`;
    const popHeight = pop.offsetHeight || 320;
    const margin = 12;

    const clampedLeft = Math.min(
      Math.max(rect.left, margin),
      Math.max(margin, window.innerWidth - popWidth - margin)
    );
    let top = rect.bottom + 4;
    if (top + popHeight > window.innerHeight - margin && rect.top - popHeight - 4 > margin) {
      top = rect.top - popHeight - 4;
    }

    pop.style.left = `${clampedLeft}px`;
    pop.style.top = `${top}px`;
  }, [isOpen, mergedOptions.length, editingOpt, inlineError]);

  useEffect(() => {
    if (!isOpen) return;
    const close = () => setIsOpen(false);
    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || popoverRef.current?.contains(target)) {
        return;
      }
      close();
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (editingOpt !== null) {
          setEditingOpt(null);
          setEditingOptText('');
          setInlineError(null);
        } else {
          close();
        }
      }
    };
    const scrollEl = scrollContainerRef?.current;
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', close);
    scrollEl?.addEventListener('scroll', close, { passive: true });
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', close);
      scrollEl?.removeEventListener('scroll', close);
    };
  }, [isOpen, scrollContainerRef, editingOpt]);

  function toggleWorkType(opt: string) {
    const exists = selectedItems.some((s) => s.toLowerCase() === opt.toLowerCase());
    const next = exists
      ? selectedItems.filter((s) => s.toLowerCase() !== opt.toLowerCase())
      : [...selectedItems, opt];
    onChange(next.join(', '));
  }

  async function handleCreate() {
    const clean = newText.trim();
    if (!clean || adding) return;
    setAdding(true);
    setInlineError(null);
    try {
      await onAddNewOption(clean);
      const exists = selectedItems.some((s) => s.toLowerCase() === clean.toLowerCase());
      if (!exists) {
        onChange([...selectedItems, clean].join(', '));
      }
      setNewText('');
    } catch (err) {
      setInlineError((err as Error).message || 'Gagal menambah Work Type.');
    } finally {
      setAdding(false);
    }
  }

  async function handleSaveInlineEdit(oldOpt: string) {
    if (!onEditOption || adding) return;
    const clean = editingOptText.trim();
    if (!clean) {
      setInlineError('Nama Work Type tidak boleh kosong.');
      return;
    }
    setAdding(true);
    setInlineError(null);
    try {
      const ok = await onEditOption(oldOpt, clean);
      if (ok) {
        if (selectedItems.some((s) => s.toLowerCase() === oldOpt.toLowerCase())) {
          const next = selectedItems.map((s) =>
            s.toLowerCase() === oldOpt.toLowerCase() ? clean : s
          );
          onChange(next.join(', '));
        }
        setEditingOpt(null);
        setEditingOptText('');
      }
    } catch (err) {
      setInlineError((err as Error).message || 'Gagal mengubah Work Type.');
    } finally {
      setAdding(false);
    }
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        title={selectedItems.length > 0 ? selectedItems.join(', ') : 'Pilih Work Type'}
        className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white text-left flex items-center justify-between gap-2 hover:border-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 cursor-pointer"
      >
        <span
          className={`truncate ${
            selectedItems.length > 0 ? 'text-slate-900 font-medium' : 'text-slate-400'
          }`}
        >
          {selectedItems.length > 0 ? selectedItems.join(', ') : '-- Pilih Work Type (Multi) --'}
        </span>
        <span className="inline-flex items-center gap-1 shrink-0">
          {selectedItems.length > 1 && (
            <span className="font-mono text-[10px] font-bold text-blue-700 bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded tabular-nums">
              {selectedItems.length}
            </span>
          )}
          <ChevronDown
            className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
              isOpen ? 'rotate-180 text-slate-700' : ''
            }`}
          />
        </span>
      </button>

      {isOpen &&
        createPortal(
          <div
            ref={popoverRef}
            className="fixed z-[60] bg-white border border-slate-200 rounded-xl shadow-xl text-xs text-slate-700 overflow-hidden"
          >
            <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-700">Pilih Work Type (Bisa &gt; 1)</span>
              {selectedItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => onChange('')}
                  className="text-[11px] text-slate-500 hover:text-slate-800 font-medium cursor-pointer"
                >
                  Kosongkan
                </button>
              )}
            </div>

            {inlineError && (
              <div className="px-3 py-1.5 bg-red-50 border-b border-red-200 text-red-700 text-[11px] flex items-center justify-between gap-2">
                <span className="truncate">{inlineError}</span>
                <button
                  type="button"
                  onClick={() => setInlineError(null)}
                  className="text-red-500 hover:text-red-700 cursor-pointer shrink-0"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}

            <div className="max-h-56 overflow-y-auto py-1 divide-y divide-slate-50">
              {mergedOptions.length === 0 ? (
                <div className="px-3 py-3 text-slate-400 text-center">Belum ada Work Type.</div>
              ) : (
                mergedOptions.map((opt) => {
                  const checked = selectedItems.some(
                    (s) => s.toLowerCase() === opt.toLowerCase()
                  );
                  const inSavedList = options.some((o) => o.toLowerCase() === opt.toLowerCase());
                  const isEditingThis = editingOpt === opt;

                  if (isEditingThis) {
                    return (
                      <div key={opt} className="px-2.5 py-1.5 flex items-center gap-1 bg-blue-50/40">
                        <input
                          type="text"
                          autoFocus
                          value={editingOptText}
                          onChange={(e) => setEditingOptText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              e.stopPropagation();
                              handleSaveInlineEdit(opt);
                            } else if (e.key === 'Escape') {
                              e.preventDefault();
                              e.stopPropagation();
                              setEditingOpt(null);
                              setEditingOptText('');
                            }
                          }}
                          className="flex-1 min-w-0 border border-blue-400 bg-white rounded px-2 py-1 text-xs focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={adding}
                          onClick={() => handleSaveInlineEdit(opt)}
                          title="Simpan"
                          className="p-1 bg-blue-700 hover:bg-blue-800 text-white rounded cursor-pointer shrink-0"
                        >
                          <Check className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingOpt(null);
                            setEditingOptText('');
                          }}
                          title="Batal"
                          className="p-1 border border-slate-300 bg-white hover:bg-slate-100 text-slate-600 rounded cursor-pointer shrink-0"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={opt}
                      className={`flex items-center justify-between gap-1 px-3 py-1.5 ${
                        checked ? 'bg-blue-50/70 text-blue-900 font-semibold' : 'hover:bg-slate-50'
                      }`}
                    >
                      <button
                        type="button"
                        aria-pressed={checked}
                        onClick={() => toggleWorkType(opt)}
                        className="flex-1 min-w-0 flex items-center gap-2 text-left py-0.5 cursor-pointer"
                      >
                        <span
                          className={`w-4 h-4 rounded-xs border flex items-center justify-center shrink-0 ${
                            checked
                              ? 'bg-blue-700 border-blue-700 text-white'
                              : 'bg-white border-slate-300 text-transparent'
                          }`}
                        >
                          <Check className="w-3 h-3" />
                        </span>
                        <span className="truncate">{opt}</span>
                      </button>

                      {canCreateOption && inSavedList && (onEditOption || onDeleteOption) && (
                        <div className="flex items-center gap-0.5 shrink-0">
                          {onEditOption && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setEditingOpt(opt);
                                setEditingOptText(opt);
                                setInlineError(null);
                              }}
                              title="Edit Work Type"
                              className="p-1 text-slate-400 hover:text-blue-700 hover:bg-blue-50 rounded cursor-pointer"
                            >
                              <Edit3 className="w-3 h-3" />
                            </button>
                          )}
                          {onDeleteOption && (
                            <button
                              type="button"
                              disabled={adding}
                              onClick={async (e) => {
                                e.stopPropagation();
                                setAdding(true);
                                setInlineError(null);
                                try {
                                  await onDeleteOption(opt);
                                  if (selectedItems.some((s) => s.toLowerCase() === opt.toLowerCase())) {
                                    onChange(
                                      selectedItems
                                        .filter((s) => s.toLowerCase() !== opt.toLowerCase())
                                        .join(', ')
                                    );
                                  }
                                } catch (err) {
                                  setInlineError((err as Error).message || 'Gagal menghapus Work Type.');
                                } finally {
                                  setAdding(false);
                                }
                              }}
                              title="Hapus Work Type"
                              className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {canCreateOption && (
              <div className="p-2 bg-slate-50 border-t border-slate-200 flex items-center gap-1.5">
                <input
                  type="text"
                  value={newText}
                  onChange={(e) => setNewText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      e.stopPropagation();
                      handleCreate();
                    }
                  }}
                  placeholder="Tambah Work Type baru..."
                  className="flex-1 min-w-0 border border-slate-300 bg-white rounded-md px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <button
                  type="button"
                  disabled={!newText.trim() || adding}
                  onClick={handleCreate}
                  className="px-2.5 py-1.5 bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white rounded-md font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>Tambah</span>
                </button>
              </div>
            )}

            <div className="px-3 py-2 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[11px]">
              <span className="text-slate-500 tabular-nums">{selectedItems.length} dipilih</span>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="px-2.5 py-1 bg-white border border-slate-300 hover:bg-slate-100 rounded-md font-semibold text-slate-700 cursor-pointer"
              >
                Selesai
              </button>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};

export const DataShipmentView: React.FC<DataShipmentViewProps> = ({
  shipments,
  planShipments,
  kepabeanan,
  fieldOptions,
  userId,
  crud,
  initialStatusFilter = 'ALL',
  onSaveShipments,
  onSaveFieldOptions,
}) => {
  const activeFieldOptions = useMemo<ShipmentFieldOptions>(
    () => ({
      users: fieldOptions?.users ?? DEFAULT_FIELD_OPTIONS.users,
      ppjk: fieldOptions?.ppjk ?? DEFAULT_FIELD_OPTIONS.ppjk,
      pods: fieldOptions?.pods ?? DEFAULT_FIELD_OPTIONS.pods,
      workTypes: fieldOptions?.workTypes ?? DEFAULT_FIELD_OPTIONS.workTypes,
      vendors: fieldOptions?.vendors ?? DEFAULT_FIELD_OPTIONS.vendors,
    }),
    [fieldOptions]
  );

  const canManageOptions = crud.create || crud.update;

  const [showOptionsModal, setShowOptionsModal] = useState(false);
  const [activeOptionTab, setActiveOptionTab] = useState<FieldOptionCategory>('users');
  const [newOptionValue, setNewOptionValue] = useState('');
  const [editingOptionIdx, setEditingOptionIdx] = useState<number | null>(null);
  const [editingOptionText, setEditingOptionText] = useState('');
  const [optionError, setOptionError] = useState<string | null>(null);
  const [savingOptions, setSavingOptions] = useState(false);
  const [syncRenameToShipments, setSyncRenameToShipments] = useState(true);

  async function syncOptionRenameInShipments(
    category: FieldOptionCategory,
    oldVal: string,
    newVal: string
  ) {
    if (!crud.update) return;
    const oldLower = oldVal.trim().toLowerCase();
    let changed = false;
    const nextShipments = shipments.map((s) => {
      if (category === 'users' && s.userPemberiKerja.trim().toLowerCase() === oldLower) {
        changed = true;
        return { ...s, userPemberiKerja: newVal, updatedAt: new Date().toISOString() };
      }
      if (category === 'ppjk' && s.ppjk.trim().toLowerCase() === oldLower) {
        changed = true;
        return { ...s, ppjk: newVal, updatedAt: new Date().toISOString() };
      }
      if (category === 'pods' && s.pod.trim().toLowerCase() === oldLower) {
        changed = true;
        return { ...s, pod: newVal, updatedAt: new Date().toISOString() };
      }
      if (category === 'vendors' && s.vendor.trim().toLowerCase() === oldLower) {
        changed = true;
        return { ...s, vendor: newVal, updatedAt: new Date().toISOString() };
      }
      if (category === 'workTypes' && s.workType.trim()) {
        const parts = parseWorkTypesValue(s.workType, activeFieldOptions.workTypes);
        if (parts.some((p) => p.toLowerCase() === oldLower)) {
          changed = true;
          const updatedParts = parts.map((p) => (p.toLowerCase() === oldLower ? newVal : p));
          return {
            ...s,
            workType: updatedParts.join(', '),
            updatedAt: new Date().toISOString(),
          };
        }
      }
      return s;
    });

    if (changed) {
      await onSaveShipments(
        nextShipments,
        undefined,
        undefined,
        'UPDATE',
        `Menyesuaikan "${oldVal}" menjadi "${newVal}" pada data shipment`
      );
    }
  }

  async function addFieldOption(category: FieldOptionCategory, rawValue: string) {
    const meta = FIELD_OPTION_META.find((m) => m.key === category);
    const clean = meta?.uppercase ? rawValue.trim().toUpperCase() : rawValue.trim();
    if (!clean) return;
    const currentList = activeFieldOptions[category];
    if (currentList.some((item) => item.toLowerCase() === clean.toLowerCase())) {
      return;
    }
    setSavingOptions(true);
    try {
      setOptionError(null);
      const nextOptions: ShipmentFieldOptions = {
        ...activeFieldOptions,
        [category]: [...currentList, clean],
      };
      await onSaveFieldOptions(nextOptions);
    } catch (err) {
      const msg = (err as Error).message || 'Gagal menambah pilihan.';
      setOptionError(msg);
      throw err;
    } finally {
      setSavingOptions(false);
    }
  }

  async function updateFieldOption(
    category: FieldOptionCategory,
    index: number,
    rawNextValue: string
  ): Promise<boolean> {
    const meta = FIELD_OPTION_META.find((m) => m.key === category);
    const clean = meta?.uppercase ? rawNextValue.trim().toUpperCase() : rawNextValue.trim();
    if (!clean) {
      setOptionError('Nama pilihan tidak boleh kosong.');
      return false;
    }
    const currentList = activeFieldOptions[category];
    const oldValue = currentList[index];
    const duplicate = currentList.some(
      (item, idx) => idx !== index && item.toLowerCase() === clean.toLowerCase()
    );
    if (duplicate) {
      setOptionError(`"${clean}" sudah ada di daftar ${meta?.label || category}.`);
      return false;
    }
    setSavingOptions(true);
    try {
      setOptionError(null);
      const nextList = currentList.map((item, idx) => (idx === index ? clean : item));
      await onSaveFieldOptions({
        ...activeFieldOptions,
        [category]: nextList,
      });
      if (syncRenameToShipments && oldValue && oldValue !== clean) {
        await syncOptionRenameInShipments(category, oldValue, clean);
      }
      return true;
    } catch (err) {
      setOptionError((err as Error).message || 'Gagal menyimpan perubahan.');
      return false;
    } finally {
      setSavingOptions(false);
    }
  }

  async function updateFieldOptionByValue(
    category: FieldOptionCategory,
    oldValue: string,
    rawNextValue: string
  ): Promise<boolean> {
    const idx = activeFieldOptions[category].findIndex(
      (item) => item.toLowerCase() === oldValue.trim().toLowerCase()
    );
    if (idx === -1) return false;
    return updateFieldOption(category, idx, rawNextValue);
  }

  async function removeFieldOption(category: FieldOptionCategory, valueToRemove: string) {
    setSavingOptions(true);
    try {
      setOptionError(null);
      const nextOptions: ShipmentFieldOptions = {
        ...activeFieldOptions,
        [category]: activeFieldOptions[category].filter(
          (item) => item.toLowerCase() !== valueToRemove.toLowerCase()
        ),
      };
      await onSaveFieldOptions(nextOptions);
    } catch (err) {
      const msg = (err as Error).message || 'Gagal menghapus pilihan.';
      setOptionError(msg);
      throw err;
    } finally {
      setSavingOptions(false);
    }
  }

  async function clearFieldOptions(category: FieldOptionCategory) {
    setSavingOptions(true);
    try {
      setOptionError(null);
      await onSaveFieldOptions({
        ...activeFieldOptions,
        [category]: [],
      });
    } catch (err) {
      setOptionError((err as Error).message || 'Gagal mengosongkan daftar.');
    } finally {
      setSavingOptions(false);
    }
  }

  const availableYears = useMemo(() => {
    const yrs = new Set<number>([new Date().getFullYear()]);
    shipments.forEach((s) => {
      if (s.tahun) yrs.add(s.tahun);
    });
    return Array.from(yrs).sort((a, b) => b - a);
  }, [shipments]);

  const monthOptions = useMemo(() => {
    const base: string[] = [...INDONESIAN_MONTHS];
    const extras = new Set<string>();
    shipments.forEach((s) => {
      const m = (s.bulan || '').trim();
      if (m && !base.includes(m)) {
        extras.add(m);
      }
    });
    return [...base, ...Array.from(extras), EMPTY_MONTH_KEY];
  }, [shipments]);

  const cneeOptions = useMemo(() => {
    const map = new Map<string, string>();
    let hasEmpty = false;
    shipments.forEach((s) => {
      const trimmed = (s.cnee || '').trim();
      if (trimmed) {
        const key = trimmed.toUpperCase();
        if (!map.has(key)) map.set(key, trimmed);
      } else {
        hasEmpty = true;
      }
    });
    const list = Array.from(map.entries())
      .map(([key, label]) => ({ key, label }))
      .sort((a, b) => a.label.localeCompare(b.label, 'id-ID'));
    if (hasEmpty) list.push({ key: EMPTY_CNEE_KEY, label: 'Tanpa Importir' });
    return list;
  }, [shipments]);

  const userOptions = useMemo(() => {
    const map = new Map<string, string>();
    let hasEmpty = false;
    activeFieldOptions.users.forEach((u) => {
      const trimmed = u.trim();
      if (trimmed) {
        const key = trimmed.toUpperCase();
        if (!map.has(key)) map.set(key, trimmed);
      }
    });
    shipments.forEach((s) => {
      const trimmed = (s.userPemberiKerja || '').trim();
      if (trimmed) {
        const key = trimmed.toUpperCase();
        if (!map.has(key)) map.set(key, trimmed);
      } else {
        hasEmpty = true;
      }
    });
    const list = Array.from(map.entries())
      .map(([key, label]) => ({ key, label }))
      .sort((a, b) => a.label.localeCompare(b.label, 'id-ID'));
    if (hasEmpty) list.push({ key: EMPTY_USER_KEY, label: 'Tanpa User' });
    return list;
  }, [shipments, activeFieldOptions.users]);

  const ppjkOptions = useMemo(() => {
    const map = new Map<string, string>();
    let hasEmpty = false;
    activeFieldOptions.ppjk.forEach((p) => {
      const trimmed = p.trim();
      if (trimmed) {
        const key = trimmed.toUpperCase();
        if (!map.has(key)) map.set(key, trimmed);
      }
    });
    shipments.forEach((s) => {
      const trimmed = (s.ppjk || '').trim();
      if (trimmed) {
        const key = trimmed.toUpperCase();
        if (!map.has(key)) map.set(key, trimmed);
      } else {
        hasEmpty = true;
      }
    });
    const list = Array.from(map.entries())
      .map(([key, label]) => ({ key, label }))
      .sort((a, b) => a.label.localeCompare(b.label, 'id-ID'));
    if (hasEmpty) list.push({ key: EMPTY_PPJK_KEY, label: 'Tanpa PPJK' });
    return list;
  }, [shipments, activeFieldOptions.ppjk]);

  const podOptions = useMemo(() => {
    const pods = new Set<string>(
      activeFieldOptions.pods.map((p) => p.trim().toUpperCase()).filter(Boolean)
    );
    let hasEmpty = false;
    shipments.forEach((s) => {
      const normalized = (s.pod || '').trim().toUpperCase();
      if (normalized) {
        pods.add(normalized);
      } else {
        hasEmpty = true;
      }
    });
    const list = Array.from(pods);
    if (hasEmpty) list.push(EMPTY_POD_KEY);
    return list;
  }, [shipments, activeFieldOptions.pods]);

  const vendorOptions = useMemo(() => {
    const map = new Map<string, string>();
    let hasEmpty = false;
    activeFieldOptions.vendors.forEach((v) => {
      const trimmed = v.trim();
      if (trimmed) {
        const key = trimmed.toUpperCase();
        if (!map.has(key)) map.set(key, trimmed);
      }
    });
    shipments.forEach((s) => {
      const trimmed = (s.vendor || '').trim();
      if (trimmed) {
        const key = trimmed.toUpperCase();
        if (!map.has(key)) {
          map.set(key, trimmed);
        }
      } else {
        hasEmpty = true;
      }
    });
    const list = Array.from(map.entries())
      .map(([key, label]) => ({ key, label }))
      .sort((a, b) => a.label.localeCompare(b.label, 'id-ID'));
    if (hasEmpty) {
      list.push({ key: EMPTY_VENDOR_KEY, label: 'Tanpa Vendor' });
    }
    return list;
  }, [shipments, activeFieldOptions.vendors]);

  const workTypeOptions = useMemo(() => {
    const map = new Map<string, string>();
    let hasEmpty = false;
    activeFieldOptions.workTypes.forEach((wt) => {
      const trimmed = wt.trim();
      if (trimmed) {
        const key = trimmed.toUpperCase();
        if (!map.has(key)) map.set(key, trimmed);
      }
    });
    shipments.forEach((s) => {
      const parts = parseWorkTypesValue(s.workType, activeFieldOptions.workTypes);
      if (parts.length === 0) {
        hasEmpty = true;
      } else {
        parts.forEach((p) => {
          const key = p.toUpperCase();
          if (!map.has(key)) map.set(key, p);
        });
      }
    });
    const list = Array.from(map.entries())
      .map(([key, label]) => ({ key, label }))
      .sort((a, b) => a.label.localeCompare(b.label, 'id-ID'));
    if (hasEmpty) {
      list.push({ key: EMPTY_WORK_TYPE_KEY, label: 'Tanpa Work Type' });
    }
    return list;
  }, [shipments, activeFieldOptions.workTypes]);

  const defaultYear = availableYears[0] || 2026;
  const [filters, setFilters] = useState<PersistedDataShipmentFilters>(() =>
    loadSavedDataShipmentFilters(userId, defaultYear, initialStatusFilter)
  );
  const prevUserIdRef = useRef(userId);

  useEffect(() => {
    if (prevUserIdRef.current !== userId) {
      prevUserIdRef.current = userId;
      setFilters(loadSavedDataShipmentFilters(userId, defaultYear, initialStatusFilter));
    }
  }, [userId, defaultYear, initialStatusFilter]);

  const updateFilters = useCallback(
    (updater: (prev: PersistedDataShipmentFilters) => PersistedDataShipmentFilters) => {
      setFilters((prev) => {
        const next = updater(prev);
        saveDataShipmentFilters(userId, next);
        return next;
      });
    },
    [userId]
  );

  useEffect(() => {
    if (initialStatusFilter && initialStatusFilter !== 'ALL') {
      const nextHiddenStatuses = buildHiddenStatusesFromInitial(initialStatusFilter);
      updateFilters((prev) => ({ ...prev, hiddenStatuses: nextHiddenStatuses }));
    }
  }, [initialStatusFilter, updateFilters]);

  const {
    yearFilter: rawYearFilter,
    search,
    hiddenStatuses,
    hiddenMonths,
    hiddenCnees,
    hiddenUsers,
    hiddenDos,
    hiddenPpjks,
    hiddenPods,
    hiddenVendors,
    hiddenWorkTypes,
  } = filters;

  const yearFilter: number | 'ALL' =
    rawYearFilter === 'ALL' || availableYears.includes(rawYearFilter) ? rawYearFilter : defaultYear;

  const setYearFilter = (nextYear: number | 'ALL') => {
    updateFilters((prev) => ({ ...prev, yearFilter: nextYear }));
  };
  const setSearch = (nextSearch: string) => {
    updateFilters((prev) => ({ ...prev, search: nextSearch }));
  };
  const setHiddenStatuses = (next: Record<string, boolean>) => {
    updateFilters((prev) => ({ ...prev, hiddenStatuses: next }));
  };
  const setHiddenMonths = (next: Record<string, boolean>) => {
    updateFilters((prev) => ({ ...prev, hiddenMonths: next }));
  };
  const setHiddenCnees = (next: Record<string, boolean>) => {
    updateFilters((prev) => ({ ...prev, hiddenCnees: next }));
  };
  const setHiddenUsers = (next: Record<string, boolean>) => {
    updateFilters((prev) => ({ ...prev, hiddenUsers: next }));
  };
  const setHiddenDos = (next: Record<string, boolean>) => {
    updateFilters((prev) => ({ ...prev, hiddenDos: next }));
  };
  const setHiddenPpjks = (next: Record<string, boolean>) => {
    updateFilters((prev) => ({ ...prev, hiddenPpjks: next }));
  };
  const setHiddenPods = (next: Record<string, boolean>) => {
    updateFilters((prev) => ({ ...prev, hiddenPods: next }));
  };
  const setHiddenVendors = (next: Record<string, boolean>) => {
    updateFilters((prev) => ({ ...prev, hiddenVendors: next }));
  };
  const setHiddenWorkTypes = (next: Record<string, boolean>) => {
    updateFilters((prev) => ({ ...prev, hiddenWorkTypes: next }));
  };

  const [openHeaderFilter, setOpenHeaderFilter] = useState<HeaderFilterKey | null>(null);
  const tableScrollRef = useRef<HTMLDivElement | null>(null);
  const shipmentModalScrollRef = useRef<HTMLDivElement | null>(null);

  const [editing, setEditing] = useState<Shipment | null>(null);
  const [isNewRecord, setIsNewRecord] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const toggleStatusVisibility = (status: string) => {
    updateFilters((prev) => ({
      ...prev,
      hiddenStatuses: { ...prev.hiddenStatuses, [status]: !prev.hiddenStatuses[status] },
    }));
  };
  const toggleMonthVisibility = (monthKey: string) => {
    updateFilters((prev) => ({
      ...prev,
      hiddenMonths: { ...prev.hiddenMonths, [monthKey]: !prev.hiddenMonths[monthKey] },
    }));
  };
  const toggleCneeVisibility = (cneeKey: string) => {
    updateFilters((prev) => ({
      ...prev,
      hiddenCnees: { ...prev.hiddenCnees, [cneeKey]: !prev.hiddenCnees[cneeKey] },
    }));
  };
  const toggleUserVisibility = (userKey: string) => {
    updateFilters((prev) => ({
      ...prev,
      hiddenUsers: { ...prev.hiddenUsers, [userKey]: !prev.hiddenUsers[userKey] },
    }));
  };
  const toggleDoVisibility = (doKey: string) => {
    updateFilters((prev) => ({
      ...prev,
      hiddenDos: { ...prev.hiddenDos, [doKey]: !prev.hiddenDos[doKey] },
    }));
  };
  const togglePpjkVisibility = (ppjkKey: string) => {
    updateFilters((prev) => ({
      ...prev,
      hiddenPpjks: { ...prev.hiddenPpjks, [ppjkKey]: !prev.hiddenPpjks[ppjkKey] },
    }));
  };
  const togglePodVisibility = (podKey: string) => {
    updateFilters((prev) => ({
      ...prev,
      hiddenPods: { ...prev.hiddenPods, [podKey]: !prev.hiddenPods[podKey] },
    }));
  };
  const toggleVendorVisibility = (vendorKey: string) => {
    updateFilters((prev) => ({
      ...prev,
      hiddenVendors: { ...prev.hiddenVendors, [vendorKey]: !prev.hiddenVendors[vendorKey] },
    }));
  };
  const toggleWorkTypeVisibility = (wtKey: string) => {
    updateFilters((prev) => ({
      ...prev,
      hiddenWorkTypes: { ...prev.hiddenWorkTypes, [wtKey]: !prev.hiddenWorkTypes[wtKey] },
    }));
  };

  const hasHiddenStatus = STATUS_LIST.some((st) => hiddenStatuses[st]);
  const hasHiddenMonth = monthOptions.some((m) => hiddenMonths[m]);
  const hasHiddenCnee = cneeOptions.some((c) => hiddenCnees[c.key]);
  const hasHiddenUser = userOptions.some((u) => hiddenUsers[u.key]);
  const hasHiddenDo = (['On Proses', 'Release'] as DoStatus[]).some((d) => hiddenDos[d]);
  const hasHiddenPpjk = ppjkOptions.some((p) => hiddenPpjks[p.key]);
  const hasHiddenPod = podOptions.some((p) => hiddenPods[p]);
  const hasHiddenVendor = vendorOptions.some((v) => hiddenVendors[v.key]);
  const hasHiddenWorkType = workTypeOptions.some((w) => hiddenWorkTypes[w.key]);
  const hasActiveFilters =
    Boolean(search.trim()) ||
    hasHiddenStatus ||
    hasHiddenMonth ||
    hasHiddenCnee ||
    hasHiddenUser ||
    hasHiddenDo ||
    hasHiddenPpjk ||
    hasHiddenPod ||
    hasHiddenVendor ||
    hasHiddenWorkType;

  const resetAllFilters = () => {
    updateFilters((prev) => ({
      ...createEmptyDataShipmentFilters(prev.yearFilter),
    }));
  };

  const yearScopedShipments = useMemo(
    () => shipments.filter((s) => (yearFilter === 'ALL' ? true : s.tahun === yearFilter)),
    [shipments, yearFilter]
  );

  const yearScopedCount = yearScopedShipments.length;

  const monthFilterOptions = useMemo<HeaderFilterOption[]>(() => {
    const counts: Record<string, number> = {};
    yearScopedShipments.forEach((s) => {
      const k = (s.bulan || '').trim() || EMPTY_MONTH_KEY;
      counts[k] = (counts[k] || 0) + 1;
    });
    return monthOptions.map((key) => ({
      key,
      label: key === EMPTY_MONTH_KEY ? 'Belum Delivery' : key,
      count: counts[key] || 0,
    }));
  }, [monthOptions, yearScopedShipments]);

  const cneeFilterOptions = useMemo<HeaderFilterOption[]>(() => {
    const counts: Record<string, number> = {};
    yearScopedShipments.forEach((s) => {
      const k = (s.cnee || '').trim().toUpperCase() || EMPTY_CNEE_KEY;
      counts[k] = (counts[k] || 0) + 1;
    });
    return cneeOptions.map((c) => ({
      key: c.key,
      label: c.label,
      count: counts[c.key] || 0,
    }));
  }, [cneeOptions, yearScopedShipments]);

  const userFilterOptions = useMemo<HeaderFilterOption[]>(() => {
    const counts: Record<string, number> = {};
    yearScopedShipments.forEach((s) => {
      const k = (s.userPemberiKerja || '').trim().toUpperCase() || EMPTY_USER_KEY;
      counts[k] = (counts[k] || 0) + 1;
    });
    return userOptions.map((u) => ({
      key: u.key,
      label: u.label,
      count: counts[u.key] || 0,
    }));
  }, [userOptions, yearScopedShipments]);

  const statusFilterOptions = useMemo<HeaderFilterOption[]>(() => {
    const counts: Record<string, number> = {};
    yearScopedShipments.forEach((s) => {
      counts[s.status] = (counts[s.status] || 0) + 1;
    });
    return STATUS_LIST.map((st) => ({
      key: st,
      label: st,
      count: counts[st] || 0,
      labelClassName: STATUS_TEXT_STYLE[st],
    }));
  }, [yearScopedShipments]);

  const doFilterOptions = useMemo<HeaderFilterOption[]>(() => {
    const counts: Record<string, number> = {};
    yearScopedShipments.forEach((s) => {
      counts[s.doStatus] = (counts[s.doStatus] || 0) + 1;
    });
    return [
      {
        key: 'Release',
        label: 'Release',
        count: counts['Release'] || 0,
        labelClassName: 'text-emerald-700 font-semibold',
      },
      {
        key: 'On Proses',
        label: 'On Proses',
        count: counts['On Proses'] || 0,
        labelClassName: 'text-amber-700 font-semibold',
      },
    ];
  }, [yearScopedShipments]);

  const ppjkFilterOptions = useMemo<HeaderFilterOption[]>(() => {
    const counts: Record<string, number> = {};
    yearScopedShipments.forEach((s) => {
      const k = (s.ppjk || '').trim().toUpperCase() || EMPTY_PPJK_KEY;
      counts[k] = (counts[k] || 0) + 1;
    });
    return ppjkOptions.map((p) => ({
      key: p.key,
      label: p.label,
      count: counts[p.key] || 0,
    }));
  }, [ppjkOptions, yearScopedShipments]);

  const podFilterOptions = useMemo<HeaderFilterOption[]>(() => {
    const counts: Record<string, number> = {};
    yearScopedShipments.forEach((s) => {
      const k = (s.pod || '').trim().toUpperCase() || EMPTY_POD_KEY;
      counts[k] = (counts[k] || 0) + 1;
    });
    return podOptions.map((key) => ({
      key,
      label: key === EMPTY_POD_KEY ? 'Tanpa POD' : key,
      count: counts[key] || 0,
    }));
  }, [podOptions, yearScopedShipments]);

  const vendorFilterOptions = useMemo<HeaderFilterOption[]>(() => {
    const counts: Record<string, number> = {};
    yearScopedShipments.forEach((s) => {
      const k = (s.vendor || '').trim().toUpperCase() || EMPTY_VENDOR_KEY;
      counts[k] = (counts[k] || 0) + 1;
    });
    return vendorOptions.map((v) => ({
      key: v.key,
      label: v.label,
      count: counts[v.key] || 0,
    }));
  }, [vendorOptions, yearScopedShipments]);

  const workTypeFilterOptions = useMemo<HeaderFilterOption[]>(() => {
    const counts: Record<string, number> = {};
    yearScopedShipments.forEach((s) => {
      const parts = parseWorkTypesValue(s.workType, activeFieldOptions.workTypes);
      if (parts.length === 0) {
        counts[EMPTY_WORK_TYPE_KEY] = (counts[EMPTY_WORK_TYPE_KEY] || 0) + 1;
      } else {
        const uniqueRowKeys = new Set(parts.map((p) => p.toUpperCase()));
        uniqueRowKeys.forEach((k) => {
          counts[k] = (counts[k] || 0) + 1;
        });
      }
    });
    return workTypeOptions.map((w) => ({
      key: w.key,
      label: w.label,
      count: counts[w.key] || 0,
    }));
  }, [workTypeOptions, yearScopedShipments, activeFieldOptions.workTypes]);

  const filteredShipments = useMemo(() => {
    return shipments
      .filter((s) => {
        if (yearFilter !== 'ALL' && s.tahun !== yearFilter) return false;
        return matchesDataShipmentColumnAndSearchFilters(s, filters, activeFieldOptions.workTypes);
      })
      .sort((a, b) => a.noOrder.localeCompare(b.noOrder, undefined, { numeric: true }));
  }, [shipments, yearFilter, filters, activeFieldOptions.workTypes]);

  function createEmptyContainer(shipmentId: string): ShipmentContainer {
    return {
      id: `cnt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      shipmentId,
      noContainer: '',
      ukuran: '40ft',
      noSeal: '',
      pkgsCount: 0,
      pkgsUnit: 'Cartons',
      kgs: 0,
      cbm: 0,
      qty: 1,
    };
  }

  function createEmptyItem(shipmentId: string, urutan: number): ShipmentItem {
    return {
      id: `itm-${Date.now()}-${urutan}`,
      shipmentId,
      urutan,
      description: '',
      hsCode: '',
      pkgs: '',
      grossWeight: 0,
      cbm: 0,
      keterangan: '',
    };
  }

  function openCreateModal() {
    if (!crud.create) return;
    const id = `shp-${Date.now()}`;
    const targetYear = yearFilter === 'ALL' ? new Date().getFullYear() : yearFilter;
    setFormError(null);
    setIsNewRecord(true);
    setEditing({
      id,
      noOrder: '', // Auto-generated when CNEE is filled!
      tahun: targetYear,
      bulan: '',
      userPemberiKerja: '',
      cnee: '',
      noInv: '',
      noBl: '',
      tglBl: '',
      eta: '',
      status: 'DRAFT',
      noAju: '',
      doStatus: 'On Proses',
      ppjk: activeFieldOptions.ppjk[0] || '',
      vessel: '',
      pol: '',
      pod: activeFieldOptions.pods[0] || '',
      acceptDocDate: new Date().toISOString().slice(0, 10),
      receivedDocDate: '',
      deliveryDate: '',
      workType: activeFieldOptions.workTypes[0] || '',
      vendor: '',
      containers: [createEmptyContainer(id)],
      items: [createEmptyItem(id, 1)],
      customFields: {},
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  }

  function openEditModal(item: Shipment) {
    if (!crud.update) return;
    setFormError(null);
    setIsNewRecord(false);
    setEditing({
      ...item,
      containers: item.containers.map((c) => ({ ...c })),
      items: item.items.map((it) => ({ ...it })),
      customFields: { ...(item.customFields || {}) },
    });
  }

  function handleCneeChange(nextCnee: string) {
    if (!editing) return;
    let nextOrder = editing.noOrder;
    if (isNewRecord && nextCnee.trim().length > 0 && !editing.noOrder) {
      nextOrder = generateNextOrderNumber(shipments, editing.tahun);
    }
    setEditing({
      ...editing,
      cnee: nextCnee,
      noOrder: nextOrder,
    });
  }

  function handleSelectPlanInvoice(noInv: string) {
    if (!editing) return;
    const plan = planShipments.find((p) => p.noInvoice === noInv);
    if (!plan) {
      setEditing({ ...editing, noInv });
      return;
    }
    const nextOrder =
      isNewRecord && !editing.noOrder && plan.namaImportir
        ? generateNextOrderNumber(shipments, editing.tahun)
        : editing.noOrder;
    setEditing({
      ...editing,
      noInv: plan.noInvoice,
      cnee: plan.namaImportir || editing.cnee,
      noOrder: nextOrder,
      noBl: plan.noBl || editing.noBl,
      tglBl: plan.tglBl || editing.tglBl,
      pod: plan.pod || editing.pod,
      eta: plan.eta || editing.eta,
    });
  }

  function handleDeliveryDateChange(dateStr: string) {
    if (!editing) return;
    const autoMonth = getMonthNameFromDate(dateStr);
    setEditing({
      ...editing,
      deliveryDate: dateStr,
      bulan: autoMonth || editing.bulan,
    });
  }

  function handleAddContainer() {
    if (!editing) return;
    setEditing({
      ...editing,
      containers: [...editing.containers, createEmptyContainer(editing.id)],
    });
  }

  function handleRemoveContainer(cId: string) {
    if (!editing || editing.containers.length <= 1) return;
    setEditing({
      ...editing,
      containers: editing.containers.filter((c) => c.id !== cId),
    });
  }

  function handleAddItem() {
    if (!editing || editing.items.length >= 5) return;
    setEditing({
      ...editing,
      items: [...editing.items, createEmptyItem(editing.id, editing.items.length + 1)],
    });
  }

  function handleRemoveItem(itemId: string) {
    if (!editing || editing.items.length <= 1) return;
    const filtered = editing.items
      .filter((it) => it.id !== itemId)
      .map((it, idx) => ({ ...it, urutan: idx + 1 }));
    setEditing({ ...editing, items: filtered });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    if (isNewRecord ? !crud.create : !crud.update) return;

    const finalOrder =
      editing.noOrder.trim() || generateNextOrderNumber(shipments, editing.tahun);

    // Ensure unique No. Order
    const orderDuplicate = shipments.some(
      (s) => s.id !== editing.id && s.noOrder === finalOrder
    );
    if (orderDuplicate) {
      setFormError(`No. Order ${finalOrder} sudah digunakan.`);
      return;
    }
    setFormError(null);

    const finalShipment: Shipment = {
      ...editing,
      noOrder: finalOrder,
      bulan: editing.deliveryDate ? getMonthNameFromDate(editing.deliveryDate) : editing.bulan,
      updatedAt: new Date().toISOString(),
    };

    const nextShipments = isNewRecord
      ? [...shipments, finalShipment]
      : shipments.map((s) => (s.id === finalShipment.id ? finalShipment : s));

    // Mark matching Plan Shipment Req PIB checked if linked by No. Invoice
    let nextPlans: PlanShipment[] | undefined;
    if (finalShipment.noInv) {
      const hasMatch = planShipments.some((p) => p.noInvoice === finalShipment.noInv);
      if (hasMatch) {
        const today = new Date().toISOString().slice(0, 10);
        nextPlans = planShipments.map((p) =>
          p.noInvoice === finalShipment.noInv
            ? {
                ...p,
                reqPibChecked: true,
                reqPibDate: p.reqPibDate || today,
              }
            : p
        );
      }
    }

    // Auto-create or sync Kepabeanan_PIB link if No. AJU exists
    let nextKepabeanan: KepabeananPib[] | undefined;
    const existingPib = kepabeanan.find((k) => k.shipmentId === finalShipment.id);
    if (!existingPib && finalShipment.noAju) {
      nextKepabeanan = [
        {
          id: `pib-${Date.now()}`,
          shipmentId: finalShipment.id,
          noOrder: finalShipment.noOrder,
          cnee: finalShipment.cnee,
          noAju: finalShipment.noAju,
          respon:
            finalShipment.status === 'SPJM' ||
            finalShipment.status === 'SPJK' ||
            finalShipment.status === 'SPPB'
              ? finalShipment.status
              : 'SPJH',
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
        },
        ...kepabeanan,
      ];
    } else if (existingPib) {
      nextKepabeanan = kepabeanan.map((k) =>
        k.shipmentId === finalShipment.id
          ? {
              ...k,
              noOrder: finalShipment.noOrder,
              cnee: finalShipment.cnee,
              noAju: finalShipment.noAju || k.noAju,
            }
          : k
      );
    }

    await onSaveShipments(
      nextShipments,
      nextPlans,
      nextKepabeanan,
      isNewRecord ? 'CREATE' : 'UPDATE',
      `${isNewRecord ? 'Menambah' : 'Mengubah'} Data Shipment No. Order ${finalShipment.noOrder} (${finalShipment.cnee})`
    );
    setEditing(null);
  }

  async function handleDelete(item: Shipment) {
    if (!crud.delete) return;
    const nextShipments = shipments.filter((s) => s.id !== item.id);
    const nextKepabeanan = kepabeanan.filter((k) => k.shipmentId !== item.id);
    await onSaveShipments(
      nextShipments,
      undefined,
      nextKepabeanan,
      'DELETE',
      `Menghapus Shipment No. Order ${item.noOrder} (${item.cnee})`
    );
  }

  function handleExportCsv() {
    const headers = [
      'No. Order',
      'Tahun',
      'Bulan',
      'User',
      'CNEE',
      'No. INV',
      'No. BL',
      'Tgl. BL',
      'ETA',
      'Status',
      'No. AJU',
      'DO',
      'PPJK',
      'Vessel',
      'POL',
      'POD',
      'Party',
      'No. Container',
      'No. Seal',
      'PKGS',
      'KGS',
      'CBM',
      'QTY',
      'Delivery Date',
      'Work Type',
      'Vendor',
    ];
    const rows = filteredShipments.map((s) => {
      const sum = summarizeContainers(s);
      return [
        s.noOrder,
        s.tahun,
        s.bulan,
        s.userPemberiKerja,
        s.cnee,
        s.noInv,
        s.noBl,
        s.tglBl,
        s.eta,
        s.status,
        s.noAju,
        s.doStatus,
        s.ppjk,
        s.vessel,
        s.pol,
        s.pod,
        sum.partySummary,
        sum.containerNumbers,
        sum.sealNumbers,
        sum.pkgsSummary,
        sum.totalKgs,
        sum.totalCbm,
        sum.totalQty,
        s.deliveryDate,
        s.workType,
        s.vendor,
      ]
        .map((val) => `"${String(val ?? '').replace(/"/g, '""')}"`)
        .join(',');
    });
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `data-shipment-${yearFilter}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      {/* Header & Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
            Database Shipment
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Master data shipment per tahun dengan relasi multi-container dan 5 item HS Code
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canManageOptions && (
            <button
              type="button"
              onClick={() => setShowOptionsModal(true)}
              className="px-3.5 py-2 border border-slate-300 bg-white hover:bg-slate-50 rounded-lg text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Atur Pilihan Kolom</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3.5 py-2 border border-slate-300 bg-white hover:bg-slate-50 rounded-lg text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
          {crud.create && (
            <button
              type="button"
              onClick={openCreateModal}
              className="bg-blue-700 hover:bg-blue-800 text-white font-semibold px-4 py-2 rounded-lg text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Shipment</span>
            </button>
          )}
        </div>
      </div>

      {/* Year Separation Tabs + Search Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Pemisahan Data Shipment Per Tahun */}
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {availableYears.map((y) => (
              <button
                key={y}
                type="button"
                onClick={() => setYearFilter(y)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  yearFilter === y
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Tahun {y}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setYearFilter('ALL')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                yearFilter === 'ALL'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Semua Tahun
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="text-xs text-slate-500 font-medium tabular-nums mr-1">
              Menampilkan <span className="font-bold text-slate-800">{filteredShipments.length}</span> dari{' '}
              <span className="font-semibold text-slate-700">{yearScopedCount}</span> data
            </div>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari No. Order, CNEE, Container, BL, POD..."
                className="pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-xs w-64 sm:w-72 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="px-3 py-2 border border-blue-200 bg-blue-50 hover:bg-blue-100 rounded-lg text-xs font-semibold text-blue-700 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Tampilkan Semua</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Dense Master Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div ref={tableScrollRef} className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
              <tr>
                <th className="px-3 py-3 whitespace-nowrap">No. Order</th>
                <th className="px-3 py-2.5 whitespace-nowrap">
                  <ColumnFilterDropdown
                    label="Bulan"
                    title="Filter Bulan"
                    isOpen={openHeaderFilter === 'bulan'}
                    onToggleOpen={() =>
                      setOpenHeaderFilter((prev) => (prev === 'bulan' ? null : 'bulan'))
                    }
                    onClose={() => setOpenHeaderFilter(null)}
                    options={monthFilterOptions}
                    hiddenMap={hiddenMonths}
                    onToggleOption={toggleMonthVisibility}
                    onSelectAll={() => setHiddenMonths({})}
                    onClearAll={() => {
                      const allHidden: Record<string, boolean> = {};
                      monthOptions.forEach((m) => {
                        allHidden[m] = true;
                      });
                      setHiddenMonths(allHidden);
                    }}
                    scrollContainerRef={tableScrollRef}
                  />
                </th>
                <th className="px-3 py-2.5 min-w-[160px] whitespace-nowrap">
                  <ColumnFilterDropdown
                    label="CNEE / Importir"
                    title="Filter Importir (CNEE)"
                    isOpen={openHeaderFilter === 'cnee'}
                    onToggleOpen={() =>
                      setOpenHeaderFilter((prev) => (prev === 'cnee' ? null : 'cnee'))
                    }
                    onClose={() => setOpenHeaderFilter(null)}
                    options={cneeFilterOptions}
                    hiddenMap={hiddenCnees}
                    onToggleOption={toggleCneeVisibility}
                    onSelectAll={() => setHiddenCnees({})}
                    onClearAll={() => {
                      const allHidden: Record<string, boolean> = {};
                      cneeOptions.forEach((c) => {
                        allHidden[c.key] = true;
                      });
                      setHiddenCnees(allHidden);
                    }}
                    scrollContainerRef={tableScrollRef}
                  />
                </th>
                <th className="px-3 py-2.5 whitespace-nowrap">
                  <ColumnFilterDropdown
                    label="User (Pemberi Kerja)"
                    title="Filter User (Pemberi Kerja)"
                    isOpen={openHeaderFilter === 'user'}
                    onToggleOpen={() =>
                      setOpenHeaderFilter((prev) => (prev === 'user' ? null : 'user'))
                    }
                    onClose={() => setOpenHeaderFilter(null)}
                    options={userFilterOptions}
                    hiddenMap={hiddenUsers}
                    onToggleOption={toggleUserVisibility}
                    onSelectAll={() => setHiddenUsers({})}
                    onClearAll={() => {
                      const allHidden: Record<string, boolean> = {};
                      userOptions.forEach((u) => {
                        allHidden[u.key] = true;
                      });
                      setHiddenUsers(allHidden);
                    }}
                    scrollContainerRef={tableScrollRef}
                  />
                </th>
                <th className="px-3 py-3 whitespace-nowrap">No. INV / BL</th>
                <th className="px-3 py-3 whitespace-nowrap">ETA</th>
                <th className="px-3 py-2.5 whitespace-nowrap">
                  <ColumnFilterDropdown
                    label="Status"
                    title="Filter Status"
                    isOpen={openHeaderFilter === 'status'}
                    onToggleOpen={() =>
                      setOpenHeaderFilter((prev) => (prev === 'status' ? null : 'status'))
                    }
                    onClose={() => setOpenHeaderFilter(null)}
                    options={statusFilterOptions}
                    hiddenMap={hiddenStatuses}
                    onToggleOption={toggleStatusVisibility}
                    onSelectAll={() => setHiddenStatuses({})}
                    onClearAll={() => {
                      const allHidden: Record<string, boolean> = {};
                      STATUS_LIST.forEach((st) => {
                        allHidden[st] = true;
                      });
                      setHiddenStatuses(allHidden);
                    }}
                    scrollContainerRef={tableScrollRef}
                  />
                </th>
                <th className="px-3 py-2.5 whitespace-nowrap">
                  <div className="inline-flex items-center gap-1.5">
                    <span>No. AJU</span>
                    <span className="text-slate-300" aria-hidden="true">
                      /
                    </span>
                    <ColumnFilterDropdown
                      label="DO"
                      title="Filter Status DO"
                      isOpen={openHeaderFilter === 'do'}
                      onToggleOpen={() =>
                        setOpenHeaderFilter((prev) => (prev === 'do' ? null : 'do'))
                      }
                      onClose={() => setOpenHeaderFilter(null)}
                      options={doFilterOptions}
                      hiddenMap={hiddenDos}
                      onToggleOption={toggleDoVisibility}
                      onSelectAll={() => setHiddenDos({})}
                      onClearAll={() => setHiddenDos({ Release: true, 'On Proses': true })}
                      scrollContainerRef={tableScrollRef}
                    />
                  </div>
                </th>
                <th className="px-3 py-2.5 whitespace-nowrap">
                  <ColumnFilterDropdown
                    label="PPJK"
                    title="Filter PPJK"
                    isOpen={openHeaderFilter === 'ppjk'}
                    onToggleOpen={() =>
                      setOpenHeaderFilter((prev) => (prev === 'ppjk' ? null : 'ppjk'))
                    }
                    onClose={() => setOpenHeaderFilter(null)}
                    options={ppjkFilterOptions}
                    hiddenMap={hiddenPpjks}
                    onToggleOption={togglePpjkVisibility}
                    onSelectAll={() => setHiddenPpjks({})}
                    onClearAll={() => {
                      const allHidden: Record<string, boolean> = {};
                      ppjkOptions.forEach((p) => {
                        allHidden[p.key] = true;
                      });
                      setHiddenPpjks(allHidden);
                    }}
                    scrollContainerRef={tableScrollRef}
                  />
                </th>
                <th className="px-3 py-2.5 min-w-[165px] whitespace-nowrap">
                  <div className="inline-flex items-center gap-1.5">
                    <span>Vessel &amp; Rute</span>
                    <span className="text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <ColumnFilterDropdown
                      label="POD"
                      title="Filter POD"
                      isOpen={openHeaderFilter === 'pod'}
                      onToggleOpen={() =>
                        setOpenHeaderFilter((prev) => (prev === 'pod' ? null : 'pod'))
                      }
                      onClose={() => setOpenHeaderFilter(null)}
                      options={podFilterOptions}
                      hiddenMap={hiddenPods}
                      onToggleOption={togglePodVisibility}
                      onSelectAll={() => setHiddenPods({})}
                      onClearAll={() => {
                        const allHidden: Record<string, boolean> = {};
                        podOptions.forEach((p) => {
                          allHidden[p] = true;
                        });
                        setHiddenPods(allHidden);
                      }}
                      scrollContainerRef={tableScrollRef}
                    />
                  </div>
                </th>
                <th className="px-3 py-3 whitespace-nowrap">Party / Cont</th>
                <th className="px-3 py-3 whitespace-nowrap">PKGS / GW / CBM</th>
                <th className="px-3 py-3 whitespace-nowrap">Delivery</th>
                <th className="px-3 py-2.5 whitespace-nowrap">
                  <div className="inline-flex items-center gap-1.5">
                    <ColumnFilterDropdown
                      label="Vendor"
                      title="Filter Vendor"
                      isOpen={openHeaderFilter === 'vendor'}
                      onToggleOpen={() =>
                        setOpenHeaderFilter((prev) => (prev === 'vendor' ? null : 'vendor'))
                      }
                      onClose={() => setOpenHeaderFilter(null)}
                      options={vendorFilterOptions}
                      hiddenMap={hiddenVendors}
                      onToggleOption={toggleVendorVisibility}
                      onSelectAll={() => setHiddenVendors({})}
                      onClearAll={() => {
                        const allHidden: Record<string, boolean> = {};
                        vendorOptions.forEach((v) => {
                          allHidden[v.key] = true;
                        });
                        setHiddenVendors(allHidden);
                      }}
                      scrollContainerRef={tableScrollRef}
                    />
                    <span className="text-slate-300" aria-hidden="true">
                      /
                    </span>
                    <ColumnFilterDropdown
                      label="Work Type"
                      title="Filter Work Type"
                      isOpen={openHeaderFilter === 'workType'}
                      onToggleOpen={() =>
                        setOpenHeaderFilter((prev) => (prev === 'workType' ? null : 'workType'))
                      }
                      onClose={() => setOpenHeaderFilter(null)}
                      options={workTypeFilterOptions}
                      hiddenMap={hiddenWorkTypes}
                      onToggleOption={toggleWorkTypeVisibility}
                      onSelectAll={() => setHiddenWorkTypes({})}
                      onClearAll={() => {
                        const allHidden: Record<string, boolean> = {};
                        workTypeOptions.forEach((w) => {
                          allHidden[w.key] = true;
                        });
                        setHiddenWorkTypes(allHidden);
                      }}
                      scrollContainerRef={tableScrollRef}
                    />
                  </div>
                </th>
                {(crud.update || crud.delete) && (
                  <th className="px-3 py-3 text-right whitespace-nowrap">Aksi</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredShipments.length === 0 ? (
                <tr>
                  <td
                    colSpan={crud.update || crud.delete ? 15 : 14}
                    className="px-4 py-10 text-center text-slate-500 space-y-2"
                  >
                    <div>
                      Tidak ada data shipment yang sesuai dengan filter yang dipilih.
                    </div>
                    {hasActiveFilters && (
                      <div>
                        <button
                          type="button"
                          onClick={resetAllFilters}
                          className="px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 rounded-lg text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Tampilkan Semua Filter</span>
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ) : (
                filteredShipments.map((s) => {
                  const sum = summarizeContainers(s);
                  return (
                    <tr key={s.id} className="hover:bg-slate-50 align-top">
                      <td className="px-3 py-3 font-mono font-bold text-blue-700 whitespace-nowrap">
                        {s.noOrder}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-slate-700">
                        {s.bulan || '-'}
                      </td>
                      <td className="px-3 py-3 font-semibold text-slate-900">{s.cnee}</td>
                      <td className="px-3 py-3 text-slate-600">{s.userPemberiKerja || '-'}</td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <div className="font-mono font-medium text-slate-800">{s.noInv || '-'}</div>
                        <div className="font-mono text-slate-500">{s.noBl || '-'}</div>
                      </td>
                      <td className="px-3 py-3 font-mono text-slate-700 whitespace-nowrap">
                        {formatDateId(s.eta)}
                      </td>
                      <td className={`px-3 py-3 font-mono whitespace-nowrap ${STATUS_TEXT_STYLE[s.status]}`}>
                        {s.status}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <div className="font-mono text-slate-700">{s.noAju || '-'}</div>
                        <div
                          className={`text-[11px] font-semibold ${
                            s.doStatus === 'Release' ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          DO: {s.doStatus}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-slate-700 whitespace-nowrap">
                        {s.ppjk || '-'}
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-medium text-slate-800">{s.vessel || '-'}</div>
                        <div className="text-slate-500">
                          {s.pol} → {s.pod}
                        </div>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <div className="font-mono font-semibold text-slate-900">
                          {sum.partySummary} ({sum.totalQty})
                        </div>
                        <div className="font-mono text-[11px] text-slate-500 max-w-[180px] truncate" title={sum.containerNumbers}>
                          {sum.containerNumbers}
                        </div>
                      </td>
                      <td className="px-3 py-3 font-mono text-slate-700 whitespace-nowrap">
                        <div>{sum.pkgsSummary}</div>
                        <div className="text-slate-500">
                          {sum.totalKgs.toLocaleString('id-ID')} KGS · {sum.totalCbm} CBM
                        </div>
                      </td>
                      <td className="px-3 py-3 font-mono text-slate-700 whitespace-nowrap">
                        {formatDateId(s.deliveryDate)}
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-medium text-slate-800">{s.vendor || '-'}</div>
                        <div className="text-slate-500">{s.workType || '-'}</div>
                      </td>
                      {(crud.update || crud.delete) && (
                        <td className="px-3 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {crud.update && (
                              <button
                                type="button"
                                onClick={() => openEditModal(s)}
                                className="p-1.5 text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded cursor-pointer"
                                title="Edit Shipment"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {crud.delete && (
                              <button
                                type="button"
                                onClick={() => handleDelete(s)}
                                className="p-1.5 text-slate-600 hover:text-red-700 hover:bg-red-50 rounded cursor-pointer"
                                title="Hapus Shipment"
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

      {/* Pengaturan Referensi Dropdown Kolom Modal */}
      {showOptionsModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  Pengaturan Pilihan Dropdown Kolom
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Kelola daftar referensi untuk kolom User, PPJK, POD, Work Type (multi-pilih), dan
                  Vendor
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowOptionsModal(false);
                  setNewOptionValue('');
                  setEditingOptionIdx(null);
                  setEditingOptionText('');
                  setOptionError(null);
                }}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Category Tabs */}
            <div className="px-6 pt-3 pb-2 bg-slate-50 border-b border-slate-200 flex flex-wrap gap-1.5">
              {FIELD_OPTION_META.map((tab) => {
                const active = activeOptionTab === tab.key;
                const count = activeFieldOptions[tab.key].length;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => {
                      setActiveOptionTab(tab.key);
                      setNewOptionValue('');
                      setEditingOptionIdx(null);
                      setEditingOptionText('');
                      setOptionError(null);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                      active
                        ? 'bg-slate-900 text-white'
                        : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`font-mono text-[11px] tabular-nums ${
                        active ? 'text-slate-300' : 'text-slate-400'
                      }`}
                    >
                      ({count})
                    </span>
                  </button>
                );
              })}
            </div>

            {(() => {
              const currentMeta =
                FIELD_OPTION_META.find((m) => m.key === activeOptionTab) || FIELD_OPTION_META[0];
              const currentList = activeFieldOptions[activeOptionTab];
              return (
                <div className="p-6 space-y-4 overflow-y-auto text-xs flex-1">
                  {currentMeta.multiNote && (
                    <div className="px-3.5 py-2.5 bg-blue-50 border border-blue-200 rounded-lg text-blue-800 font-medium">
                      {currentMeta.multiNote}
                    </div>
                  )}

                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const clean = currentMeta.uppercase
                        ? newOptionValue.trim().toUpperCase()
                        : newOptionValue.trim();
                      if (!clean) return;
                      if (currentList.some((x) => x.toLowerCase() === clean.toLowerCase())) {
                        setOptionError(`"${clean}" sudah ada di daftar ${currentMeta.label}.`);
                        return;
                      }
                      setOptionError(null);
                      await addFieldOption(activeOptionTab, clean);
                      setNewOptionValue('');
                    }}
                    className="flex gap-2"
                  >
                    <input
                      type="text"
                      required
                      value={newOptionValue}
                      onChange={(e) => {
                        setNewOptionValue(e.target.value);
                        if (optionError) setOptionError(null);
                      }}
                      placeholder={currentMeta.placeholder}
                      className="flex-1 border border-slate-300 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                    <button
                      type="submit"
                      className="bg-blue-700 hover:bg-blue-800 text-white px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Tambah Baru</span>
                    </button>
                  </form>

                  {optionError && (
                    <div className="px-3.5 py-2 bg-red-50 border border-red-200 rounded-lg text-red-700 font-medium flex items-center justify-between gap-2">
                      <span>{optionError}</span>
                      <button
                        type="button"
                        onClick={() => setOptionError(null)}
                        className="text-red-500 hover:text-red-700 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-3 text-[11px] text-slate-500">
                    <span>
                      Daftar {currentMeta.label} ({currentList.length} item) — klik{' '}
                      <span className="font-semibold text-slate-700">Edit</span> untuk mengganti
                      atau <span className="font-semibold text-slate-700">Hapus</span> untuk
                      menghilangkan item.
                    </span>
                    {currentList.length > 0 && (
                      <button
                        type="button"
                        disabled={savingOptions}
                        onClick={async () => {
                          setEditingOptionIdx(null);
                          setEditingOptionText('');
                          setOptionError(null);
                          await clearFieldOptions(activeOptionTab);
                        }}
                        className="text-red-600 hover:text-red-800 disabled:opacity-50 font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Hapus Semua</span>
                      </button>
                    )}
                  </div>

                  {crud.update && (
                    <label className="flex items-center gap-2 text-[11px] text-slate-600 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={syncRenameToShipments}
                        onChange={(e) => setSyncRenameToShipments(e.target.checked)}
                        className="rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                      />
                      <span>
                        Saat menekan <strong>Edit → Simpan</strong>, ikut perbarui data shipment
                        yang masih memakai nama lama
                      </span>
                    </label>
                  )}

                  <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                    {currentList.length === 0 ? (
                      <div className="p-6 text-center text-slate-400">
                        Daftar kosong. Tambahkan pilihan baru melalui kolom input di atas.
                      </div>
                    ) : (
                      currentList.map((item, idx) => {
                        const isEditingRow = editingOptionIdx === idx;
                        return (
                          <div
                            key={`${item}-${idx}`}
                            className="px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50"
                          >
                            {isEditingRow ? (
                              <div className="flex items-center gap-2 flex-1 min-w-0">
                                <span className="font-mono text-[11px] text-slate-400 tabular-nums w-5 shrink-0">
                                  {idx + 1}.
                                </span>
                                <input
                                  type="text"
                                  autoFocus
                                  value={editingOptionText}
                                  onChange={(e) => setEditingOptionText(e.target.value)}
                                  onKeyDown={async (e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      const ok = await updateFieldOption(
                                        activeOptionTab,
                                        idx,
                                        editingOptionText
                                      );
                                      if (ok) {
                                        setEditingOptionIdx(null);
                                        setEditingOptionText('');
                                      }
                                    } else if (e.key === 'Escape') {
                                      setEditingOptionIdx(null);
                                      setEditingOptionText('');
                                    }
                                  }}
                                  className="flex-1 min-w-0 border border-blue-400 rounded-md px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-600"
                                />
                                <button
                                  type="button"
                                  disabled={savingOptions}
                                  onClick={async () => {
                                    const ok = await updateFieldOption(
                                      activeOptionTab,
                                      idx,
                                      editingOptionText
                                    );
                                    if (ok) {
                                      setEditingOptionIdx(null);
                                      setEditingOptionText('');
                                    }
                                  }}
                                  className="px-2.5 py-1.5 bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white rounded-md font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                                >
                                  <Check className="w-3 h-3" />
                                  <span>Simpan</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingOptionIdx(null);
                                    setEditingOptionText('');
                                  }}
                                  className="px-2.5 py-1.5 border border-slate-300 bg-white hover:bg-slate-100 text-slate-600 rounded-md font-semibold cursor-pointer shrink-0"
                                >
                                  Batal
                                </button>
                              </div>
                            ) : (
                              <>
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span className="font-mono text-[11px] text-slate-400 tabular-nums w-5 shrink-0">
                                    {idx + 1}.
                                  </span>
                                  <span className="font-medium text-slate-900 truncate">{item}</span>
                                </div>
                                <div className="flex items-center gap-3 shrink-0">
                                  <button
                                    type="button"
                                    disabled={savingOptions}
                                    onClick={() => {
                                      setEditingOptionIdx(idx);
                                      setEditingOptionText(item);
                                      setOptionError(null);
                                    }}
                                    className="text-blue-700 hover:text-blue-900 disabled:opacity-50 font-semibold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                    <span>Edit</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={savingOptions}
                                    onClick={async () => {
                                      if (editingOptionIdx === idx) {
                                        setEditingOptionIdx(null);
                                        setEditingOptionText('');
                                      }
                                      await removeFieldOption(activeOptionTab, item);
                                    }}
                                    className="text-red-600 hover:text-red-800 disabled:opacity-50 font-semibold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>Hapus</span>
                                  </button>
                                </div>
                              </>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>

                  <div className="pt-2 flex items-center justify-between gap-3">
                    <span className="text-[11px] text-slate-400">
                      {savingOptions
                        ? 'Menyimpan perubahan...'
                        : 'Semua perubahan otomatis tersimpan ke database.'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setShowOptionsModal(false);
                        setNewOptionValue('');
                        setEditingOptionIdx(null);
                        setEditingOptionText('');
                        setOptionError(null);
                      }}
                      className="px-4 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold cursor-pointer shrink-0"
                    >
                      Selesai
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* Full Shipment Form Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div
            ref={shipmentModalScrollRef}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-5xl max-h-[92vh] overflow-y-auto"
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between sticky top-0 bg-white z-10">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  {isNewRecord
                    ? 'Input Data Shipment Baru'
                    : `Edit Data Shipment — No. Order ${editing.noOrder}`}
                </h3>
                <p className="text-xs text-slate-500">
                  No. Order otomatis terisi setelah CNEE diinput · Bulan otomatis terisi setelah
                  Delivery diinput
                </p>
              </div>
              <button
                onClick={() => setEditing(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-6 text-xs">
              {formError && (
                <div className="px-4 py-2.5 bg-red-50 border border-red-200 rounded-lg text-red-700 font-medium flex items-center justify-between gap-2">
                  <span>{formError}</span>
                  <button
                    type="button"
                    onClick={() => setFormError(null)}
                    className="text-red-500 hover:text-red-700 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}
              {/* Section 1: Referensi Plan Shipment & Identitas */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="md:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Ambil dari Plan Shipment (Dropdown No. Invoice)
                  </label>
                  <select
                    value={
                      planShipments.some((p) => p.noInvoice === editing.noInv)
                        ? editing.noInv
                        : ''
                    }
                    onChange={(e) => handleSelectPlanInvoice(e.target.value)}
                    className="w-full border border-blue-300 bg-blue-50/40 rounded-lg px-3 py-2 font-mono"
                  >
                    <option value="">-- Pilih No. Invoice dari Plan Shipment (Opsional) --</option>
                    {planShipments.map((p) => (
                      <option key={p.id} value={p.noInvoice}>
                        {p.noInvoice} — {p.namaImportir} ({p.pod})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    No. Order (Auto YY001)
                  </label>
                  <input
                    type="text"
                    required
                    value={editing.noOrder}
                    onChange={(e) => setEditing({ ...editing, noOrder: e.target.value })}
                    placeholder="Terisi otomatis saat isi CNEE"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono font-bold text-blue-700 bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tahun</label>
                  <input
                    type="number"
                    required
                    value={editing.tahun}
                    onChange={(e) => setEditing({ ...editing, tahun: Number(e.target.value) })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
              </div>

              {/* Section 2: Main Shipment Info */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="md:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    CNEE / Nama Importir *
                  </label>
                  <input
                    type="text"
                    required
                    value={editing.cnee}
                    onChange={(e) => handleCneeChange(e.target.value)}
                    placeholder="Contoh: PT. NUSANTARA ELEKTRONIK MAJU"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    USER (Pemberi Kerja)
                  </label>
                  <CreatableFieldDropdown
                    value={editing.userPemberiKerja}
                    options={activeFieldOptions.users}
                    placeholder="-- Pilih User --"
                    addPlaceholder="Tambah User baru..."
                    canCreateOption={canManageOptions}
                    onChange={(val) => setEditing({ ...editing, userPemberiKerja: val })}
                    onAddNewOption={(val) => addFieldOption('users', val)}
                    onEditOption={(oldVal, newVal) =>
                      updateFieldOptionByValue('users', oldVal, newVal)
                    }
                    onDeleteOption={(val) => removeFieldOption('users', val)}
                    scrollContainerRef={shipmentModalScrollRef}
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    NO. INV (Manual / Plan)
                  </label>
                  <input
                    type="text"
                    value={editing.noInv}
                    onChange={(e) => setEditing({ ...editing, noInv: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">NO. BL</label>
                  <input
                    type="text"
                    value={editing.noBl}
                    onChange={(e) => setEditing({ ...editing, noBl: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    TGL. BL (Issued)
                  </label>
                  <input
                    type="date"
                    value={editing.tglBl}
                    onChange={(e) => setEditing({ ...editing, tglBl: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">ETA Kapal</label>
                  <input
                    type="date"
                    value={editing.eta}
                    onChange={(e) => setEditing({ ...editing, eta: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">STATUS</label>
                  <select
                    value={editing.status}
                    onChange={(e) =>
                      setEditing({ ...editing, status: e.target.value as ShipmentStatus })
                    }
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-semibold"
                  >
                    {STATUS_LIST.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">NO. AJU PIB</label>
                  <input
                    type="text"
                    value={editing.noAju}
                    onChange={(e) => setEditing({ ...editing, noAju: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Status DO</label>
                  <select
                    value={editing.doStatus}
                    onChange={(e) =>
                      setEditing({ ...editing, doStatus: e.target.value as DoStatus })
                    }
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-semibold"
                  >
                    <option value="On Proses">On Proses</option>
                    <option value="Release">Release</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">PPJK</label>
                  <CreatableFieldDropdown
                    value={editing.ppjk}
                    options={activeFieldOptions.ppjk}
                    placeholder="-- Pilih PPJK --"
                    addPlaceholder="Tambah PPJK baru..."
                    canCreateOption={canManageOptions}
                    onChange={(val) => setEditing({ ...editing, ppjk: val })}
                    onAddNewOption={(val) => addFieldOption('ppjk', val)}
                    onEditOption={(oldVal, newVal) =>
                      updateFieldOptionByValue('ppjk', oldVal, newVal)
                    }
                    onDeleteOption={(val) => removeFieldOption('ppjk', val)}
                    scrollContainerRef={shipmentModalScrollRef}
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    VESSEL (Nama &amp; No Kapal)
                  </label>
                  <input
                    type="text"
                    value={editing.vessel}
                    onChange={(e) => setEditing({ ...editing, vessel: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    POL (Pelabuhan Muat)
                  </label>
                  <input
                    type="text"
                    value={editing.pol}
                    onChange={(e) => setEditing({ ...editing, pol: e.target.value })}
                    placeholder="Contoh: NANSHA, CHINA"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    POD (Pelabuhan Bongkar)
                  </label>
                  <CreatableFieldDropdown
                    value={editing.pod}
                    options={activeFieldOptions.pods}
                    placeholder="-- Pilih POD --"
                    addPlaceholder="Tambah POD baru..."
                    uppercase
                    canCreateOption={canManageOptions}
                    onChange={(val) => setEditing({ ...editing, pod: val })}
                    onAddNewOption={(val) => addFieldOption('pods', val)}
                    onEditOption={(oldVal, newVal) =>
                      updateFieldOptionByValue('pods', oldVal, newVal)
                    }
                    onDeleteOption={(val) => removeFieldOption('pods', val)}
                    scrollContainerRef={shipmentModalScrollRef}
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">ACCEPT DOC</label>
                  <input
                    type="date"
                    value={editing.acceptDocDate}
                    onChange={(e) => setEditing({ ...editing, acceptDocDate: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">RECEIVED DOC</label>
                  <input
                    type="date"
                    value={editing.receivedDocDate}
                    onChange={(e) =>
                      setEditing({ ...editing, receivedDocDate: e.target.value })
                    }
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    DELIVERY (Tanggal)
                  </label>
                  <input
                    type="date"
                    value={editing.deliveryDate}
                    onChange={(e) => handleDeliveryDateChange(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    BULAN (Auto dari Delivery)
                  </label>
                  <input
                    type="text"
                    value={editing.bulan}
                    onChange={(e) => setEditing({ ...editing, bulan: e.target.value })}
                    placeholder="Otomatis terisi"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    WORK TYPE (Multi-Pilih)
                  </label>
                  <MultiWorkTypeDropdown
                    value={editing.workType}
                    options={activeFieldOptions.workTypes}
                    canCreateOption={canManageOptions}
                    onChange={(val) => setEditing({ ...editing, workType: val })}
                    onAddNewOption={(val) => addFieldOption('workTypes', val)}
                    onEditOption={(oldVal, newVal) =>
                      updateFieldOptionByValue('workTypes', oldVal, newVal)
                    }
                    onDeleteOption={(val) => removeFieldOption('workTypes', val)}
                    scrollContainerRef={shipmentModalScrollRef}
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">VENDOR</label>
                  <CreatableFieldDropdown
                    value={editing.vendor}
                    options={activeFieldOptions.vendors}
                    placeholder="-- Pilih Vendor --"
                    addPlaceholder="Tambah Vendor baru..."
                    canCreateOption={canManageOptions}
                    onChange={(val) => setEditing({ ...editing, vendor: val })}
                    onAddNewOption={(val) => addFieldOption('vendors', val)}
                    onEditOption={(oldVal, newVal) =>
                      updateFieldOptionByValue('vendors', oldVal, newVal)
                    }
                    onDeleteOption={(val) => removeFieldOption('vendors', val)}
                    scrollContainerRef={shipmentModalScrollRef}
                  />
                </div>
              </div>

              {/* Section 3: Relational Multi-Container Table (Unlimited) */}
              <div className="pt-4 border-t border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-display text-sm font-bold text-slate-900">
                      Rincian Container (Tanpa Batas — Relasi ke Surat Jalan per Container)
                    </div>
                    <div className="text-slate-500">
                      Input No. Container, Ukuran (20ft/40ft/LCL), Seal, PKGS, KGS, CBM per
                      container
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddContainer}
                    className="px-3 py-1.5 bg-slate-900 text-white rounded-lg font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah Container</span>
                  </button>
                </div>

                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="p-2">#</th>
                        <th className="p-2">No. Container</th>
                        <th className="p-2">Ukuran</th>
                        <th className="p-2">No. Seal</th>
                        <th className="p-2">Jml PKGS</th>
                        <th className="p-2">Satuan PKGS</th>
                        <th className="p-2">KGS (GW)</th>
                        <th className="p-2">CBM</th>
                        <th className="p-2">QTY</th>
                        <th className="p-2"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {editing.containers.map((c, idx) => (
                        <tr key={c.id}>
                          <td className="p-2 font-mono text-slate-500">
                            {String.fromCharCode(65 + (idx % 26))}
                          </td>
                          <td className="p-2">
                            <input
                              type="text"
                              value={c.noContainer}
                              onChange={(e) => {
                                const next = editing.containers.map((x) =>
                                  x.id === c.id ? { ...x, noContainer: e.target.value } : x
                                );
                                setEditing({ ...editing, containers: next });
                              }}
                              placeholder="CBHU8819204"
                              className="w-32 border border-slate-300 rounded px-2 py-1.5 font-mono"
                            />
                          </td>
                          <td className="p-2">
                            <select
                              value={c.ukuran}
                              onChange={(e) => {
                                const next = editing.containers.map((x) =>
                                  x.id === c.id
                                    ? { ...x, ukuran: e.target.value as ContainerSize }
                                    : x
                                );
                                setEditing({ ...editing, containers: next });
                              }}
                              className="border border-slate-300 rounded px-2 py-1.5 font-mono"
                            >
                              <option value="20ft">20ft</option>
                              <option value="40ft">40ft</option>
                              <option value="LCL">LCL</option>
                            </select>
                          </td>
                          <td className="p-2">
                            <input
                              type="text"
                              value={c.noSeal}
                              onChange={(e) => {
                                const next = editing.containers.map((x) =>
                                  x.id === c.id ? { ...x, noSeal: e.target.value } : x
                                );
                                setEditing({ ...editing, containers: next });
                              }}
                              placeholder="CS991021"
                              className="w-28 border border-slate-300 rounded px-2 py-1.5 font-mono"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="number"
                              value={c.pkgsCount}
                              onChange={(e) => {
                                const next = editing.containers.map((x) =>
                                  x.id === c.id
                                    ? { ...x, pkgsCount: Number(e.target.value) }
                                    : x
                                );
                                setEditing({ ...editing, containers: next });
                              }}
                              className="w-20 border border-slate-300 rounded px-2 py-1.5 font-mono"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="text"
                              value={c.pkgsUnit}
                              onChange={(e) => {
                                const next = editing.containers.map((x) =>
                                  x.id === c.id ? { ...x, pkgsUnit: e.target.value } : x
                                );
                                setEditing({ ...editing, containers: next });
                              }}
                              placeholder="Cartons"
                              className="w-24 border border-slate-300 rounded px-2 py-1.5"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="number"
                              step="0.01"
                              value={c.kgs}
                              onChange={(e) => {
                                const next = editing.containers.map((x) =>
                                  x.id === c.id ? { ...x, kgs: Number(e.target.value) } : x
                                );
                                setEditing({ ...editing, containers: next });
                              }}
                              className="w-24 border border-slate-300 rounded px-2 py-1.5 font-mono"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="number"
                              step="0.01"
                              value={c.cbm}
                              onChange={(e) => {
                                const next = editing.containers.map((x) =>
                                  x.id === c.id ? { ...x, cbm: Number(e.target.value) } : x
                                );
                                setEditing({ ...editing, containers: next });
                              }}
                              className="w-20 border border-slate-300 rounded px-2 py-1.5 font-mono"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="number"
                              min={1}
                              value={c.qty}
                              onChange={(e) => {
                                const next = editing.containers.map((x) =>
                                  x.id === c.id ? { ...x, qty: Number(e.target.value) } : x
                                );
                                setEditing({ ...editing, containers: next });
                              }}
                              className="w-16 border border-slate-300 rounded px-2 py-1.5 font-mono"
                            />
                          </td>
                          <td className="p-2 text-right">
                            {editing.containers.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleRemoveContainer(c.id)}
                                className="text-red-600 hover:text-red-800 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Section 4: Deskripsi Barang & HS Code (Max 5 items) */}
              <div className="pt-4 border-t border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-display text-sm font-bold text-slate-900">
                      Deskripsi Barang &amp; HS Code (Maksimal 5 Item)
                    </div>
                    <div className="text-slate-500">
                      Digunakan otomatis pada tabel 5 baris Surat Jalan
                    </div>
                  </div>
                  {editing.items.length < 5 && (
                    <button
                      type="button"
                      onClick={handleAddItem}
                      className="px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 rounded-lg font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Tambah Item ({editing.items.length}/5)</span>
                    </button>
                  )}
                </div>

                <div className="space-y-2">
                  {editing.items.map((it) => (
                    <div
                      key={it.id}
                      className="grid grid-cols-1 md:grid-cols-12 gap-2 p-2.5 border border-slate-200 rounded-lg bg-slate-50/50 items-center"
                    >
                      <div className="md:col-span-4">
                        <input
                          type="text"
                          value={it.description}
                          onChange={(e) => {
                            const next = editing.items.map((x) =>
                              x.id === it.id ? { ...x, description: e.target.value } : x
                            );
                            setEditing({ ...editing, items: next });
                          }}
                          placeholder={`Deskripsi Barang #${it.urutan}`}
                          className="w-full border border-slate-300 bg-white rounded px-2.5 py-1.5"
                        />
                      </div>
                      <div className="md:col-span-2">
                        <input
                          type="text"
                          value={it.hsCode}
                          onChange={(e) => {
                            const next = editing.items.map((x) =>
                              x.id === it.id ? { ...x, hsCode: e.target.value } : x
                            );
                            setEditing({ ...editing, items: next });
                          }}
                          placeholder="HS Code"
                          className="w-full border border-slate-300 bg-white rounded px-2.5 py-1.5 font-mono"
                        />
                      </div>
                      <div className="md:col-span-2">
                        <input
                          type="text"
                          value={it.pkgs}
                          onChange={(e) => {
                            const next = editing.items.map((x) =>
                              x.id === it.id ? { ...x, pkgs: e.target.value } : x
                            );
                            setEditing({ ...editing, items: next });
                          }}
                          placeholder="PKGS"
                          className="w-full border border-slate-300 bg-white rounded px-2.5 py-1.5"
                        />
                      </div>
                      <div className="md:col-span-1">
                        <input
                          type="number"
                          value={it.grossWeight}
                          onChange={(e) => {
                            const next = editing.items.map((x) =>
                              x.id === it.id
                                ? { ...x, grossWeight: Number(e.target.value) }
                                : x
                            );
                            setEditing({ ...editing, items: next });
                          }}
                          placeholder="GW"
                          className="w-full border border-slate-300 bg-white rounded px-2 py-1.5 font-mono"
                        />
                      </div>
                      <div className="md:col-span-1">
                        <input
                          type="number"
                          step="0.01"
                          value={it.cbm}
                          onChange={(e) => {
                            const next = editing.items.map((x) =>
                              x.id === it.id ? { ...x, cbm: Number(e.target.value) } : x
                            );
                            setEditing({ ...editing, items: next });
                          }}
                          placeholder="CBM"
                          className="w-full border border-slate-300 bg-white rounded px-2 py-1.5 font-mono"
                        />
                      </div>
                      <div className="md:col-span-2 flex items-center gap-1.5">
                        <input
                          type="text"
                          value={it.keterangan}
                          onChange={(e) => {
                            const next = editing.items.map((x) =>
                              x.id === it.id ? { ...x, keterangan: e.target.value } : x
                            );
                            setEditing({ ...editing, items: next });
                          }}
                          placeholder="Keterangan"
                          className="w-full border border-slate-300 bg-white rounded px-2 py-1.5"
                        />
                        {editing.items.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(it.id)}
                            className="text-red-600 hover:text-red-800 p-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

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
                  Simpan Data Shipment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
