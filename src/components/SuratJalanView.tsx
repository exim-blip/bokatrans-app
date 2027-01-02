import React, { useEffect, useMemo, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Anchor, Edit3, Eye, Printer, Save, Search, Trash2, Upload, X } from 'lucide-react';
import type {
  AlamatGudang,
  CmsSettings,
  CrudPermission,
  KepabeananPib,
  Shipment,
  SuratJalan,
  SuratJalanItemRow,
} from '../types.ts';
import {
  formatDateId,
  formatSuratJalanNumber,
} from '../utils/formatters.ts';
import {
  filterSuratJalanShipmentOptions,
  getSuratJalanShipmentYears,
} from '../utils/shipmentFilters.ts';
import { filterAlamatGudang } from '../utils/warehouseSearch.ts';
import { buildDocQrLink, buildSuratJalanQrPayload } from '../utils/docQr.ts';

/** Token QR verifikasi per id dokumen, dihitung di server. */
type DocQrTokenMap = Record<string, string>;

interface SuratJalanViewProps {
  mode: 'generator' | 'list';
  settings: CmsSettings;
  shipments: Shipment[];
  alamatGudang: AlamatGudang[];
  suratJalanList: SuratJalan[];
  kepabeanan: KepabeananPib[];
  docQrTokens?: DocQrTokenMap;
  currentUserName: string;
  generatorCrud: CrudPermission;
  listCrud: CrudPermission;
  onSaveSuratJalanList: (
    nextItems: SuratJalan[],
    action: 'CREATE' | 'UPDATE' | 'DELETE',
    details: string
  ) => Promise<void>;
  onSwitchMode: (mode: 'generator' | 'list') => void;
}

function padFiveRows(items: SuratJalanItemRow[]): SuratJalanItemRow[] {
  const padded = items.slice(0, 5).map((r) => ({ ...r }));
  while (padded.length < 5) {
    padded.push({
      description: '',
      hsCode: '',
      pkgs: '',
      grossWeight: '',
      cbm: '',
      keterangan: '',
    });
  }
  return padded;
}

/**
 * Arsip Surat Jalan lama belum menyimpan `noAju` di payload-nya.
 * Ambil nilai dari Data Shipment (atau dokumen PIB) yang terkait agar tetap tercetak.
 */
export function resolveSuratJalanNoAju(
  sj: Pick<SuratJalan, 'noAju' | 'shipmentId' | 'noOrder'>,
  shipments: Shipment[],
  kepabeanan: KepabeananPib[]
): string {
  if (sj.noAju) return sj.noAju;
  const shp =
    shipments.find((s) => s.id === sj.shipmentId) ||
    shipments.find((s) => s.noOrder === sj.noOrder);
  const pib =
    kepabeanan.find((k) => k.shipmentId === sj.shipmentId) ||
    kepabeanan.find((k) => k.noOrder === sj.noOrder);
  return shp?.noAju || pib?.noAju || '';
}

const SuratJalanA5Copy: React.FC<{
  data: SuratJalan;
  settings: CmsSettings;
  copyLabel: string;
  /** Tautan verifikasi QR; kosong berarti QR tidak dicetak. */
  verifyUrl?: string;
}> = ({ data, settings, copyLabel, verifyUrl }) => {
  const logo = settings.kopLogoUrl || settings.appLogoUrl;
  const signatureStamp = data.pengirimSignatureStampUrl;
  return (
    <div className="print-a5-half border border-slate-400 bg-white p-4 text-[10px] leading-tight text-slate-900 flex flex-col justify-between">
      {/* KOP SURAT JALAN */}
      <div>
        <div className="flex items-start justify-between border-b-2 border-slate-900 pb-2 mb-2.5 gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {logo ? (
              <img
                src={logo}
                alt={settings.companyName}
                referrerPolicy="no-referrer"
                className="h-11 w-auto max-w-[144px] object-contain shrink-0"
              />
            ) : (
              <div className="w-10 h-10 bg-slate-900 text-white rounded flex items-center justify-center shrink-0">
                <Anchor className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0">
              <div className="font-display font-bold text-xs uppercase tracking-wide text-slate-900">
                {settings.companyName}
              </div>
              <div className="text-[9px] text-slate-600 max-w-md">{settings.companyAddress}</div>
              <div className="text-[9px] text-slate-600">
                Telp: {settings.companyPhone} · Email: {settings.companyEmail}
              </div>
            </div>
          </div>

          <div className="text-right shrink-0">
            <div className="font-display font-extrabold text-sm tracking-wide uppercase">
              SURAT JALAN
            </div>
            <div className="font-mono font-bold text-[10px] text-slate-900">
              {data.noSurat}
            </div>
            <div className="text-[9px] text-slate-600">
              Tanggal: <span className="font-mono">{formatDateId(data.tanggalSurat)}</span>
            </div>
            <div className="mt-0.5 text-[8px] font-bold uppercase tracking-wider text-slate-700">
              {copyLabel}
            </div>
          </div>
        </div>

        {/* INFORMASI PENGIRIMAN: Kiri (Detail Shipment/Cont) & Kanan (Tujuan Bongkar) */}
        <div className="grid grid-cols-12 gap-3 mb-2.5">
          <div className="col-span-7 border border-slate-300 rounded p-2">
            <div className="font-bold text-slate-800 uppercase text-[8.5px] mb-1">
              Referensi Shipment
            </div>
            <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-[9.5px]">
              <div className="flex justify-between gap-1">
                <span className="text-slate-500">Importir:</span>
                <span className="font-semibold text-right truncate">{data.importir || '-'}</span>
              </div>
              <div className="flex justify-between gap-1">
                <span className="text-slate-500">No. Cont:</span>
                <span className="font-mono font-bold text-right">{data.noContainer || '-'}</span>
              </div>
              <div className="flex justify-between gap-1">
                <span className="text-slate-500">POL:</span>
                <span className="text-right truncate">{data.pol || '-'}</span>
              </div>
              <div className="flex justify-between gap-1">
                <span className="text-slate-500">No. Seal:</span>
                <span className="font-mono text-right">{data.noSeal || '-'}</span>
              </div>
              <div className="flex justify-between gap-1">
                <span className="text-slate-500">Vessel:</span>
                <span className="text-right truncate">{data.vessel || '-'}</span>
              </div>
              <div className="flex justify-between gap-1">
                <span className="text-slate-500">No. BL:</span>
                <span className="font-mono text-right">{data.noBl || '-'}</span>
              </div>
              <div className="flex justify-between gap-1">
                <span className="text-slate-500">ETA:</span>
                <span className="font-mono text-right">{formatDateId(data.eta)}</span>
              </div>
              <div className="flex justify-between gap-1">
                <span className="text-slate-500">Party:</span>
                <span className="font-mono font-semibold text-right">{data.party || '-'}</span>
              </div>
              <div className="col-span-2 flex justify-between gap-1 border-t border-slate-200 pt-0.5 mt-0.5">
                <span className="text-slate-500">No. AJU:</span>
                <span className="font-mono font-bold text-right">{data.noAju || '-'}</span>
              </div>
              <div className="col-span-2 flex justify-between gap-1">
                <span className="text-slate-500">No. Polisi Truck:</span>
                <span className="font-mono font-bold text-right">{data.noPolisiTruck || '-'}</span>
              </div>
            </div>
          </div>

          <div className="col-span-5 space-y-2">
            <div className="border border-slate-300 rounded p-2 bg-slate-50/50 text-[9.5px]">
              <div className="font-bold text-slate-800 uppercase text-[8.5px] mb-0.5">
                Alamat Tujuan Bongkar
              </div>
              <div className="font-semibold text-slate-900">{data.tujuanBongkarNama || '-'}</div>
              <div className="text-slate-700 leading-snug mt-0.5">
                {data.tujuanBongkarAlamat || '-'}
              </div>
              {data.tujuanBongkarPic && (
                <div className="text-slate-600 mt-0.5">PIC: {data.tujuanBongkarPic}</div>
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 divide-x divide-slate-300 border border-slate-300 rounded mb-2.5 text-[9.5px]">
          <div className="px-2 py-1 flex justify-between gap-2">
            <span className="text-slate-500">Quantity:</span>
            <span className="font-semibold text-right">{data.pkgsSummary || '-'}</span>
          </div>
          <div className="px-2 py-1 flex justify-between gap-2">
            <span className="text-slate-500">GW:</span>
            <span className="font-semibold text-right">{data.gwSummary || '-'}</span>
          </div>
          <div className="px-2 py-1 flex justify-between gap-2">
            <span className="text-slate-500">CBM:</span>
            <span className="font-semibold text-right">{data.cbmSummary || '-'}</span>
          </div>
        </div>

        {/* TABEL DESKRIPSI BARANG & HS CODE (FIXED 5 BARIS) */}
        <table className="w-full border-collapse border border-slate-400 text-[9px]">
          <thead>
            <tr className="bg-slate-100 text-slate-800">
              <th className="border border-slate-400 px-1.5 py-1 w-6 text-center">No</th>
              <th className="border border-slate-400 px-1.5 py-1 text-left">Deskripsi Barang</th>
              <th className="border border-slate-400 px-1.5 py-1 w-20 text-left">HS Code</th>
              <th className="border border-slate-400 px-1.5 py-1 w-24 text-left">Keterangan</th>
            </tr>
          </thead>
          <tbody>
            {padFiveRows(data.items).map((row, idx) => (
              <tr key={idx} className="h-5">
                <td className="border border-slate-300 px-1.5 py-0.5 text-center font-mono">
                  {idx + 1}
                </td>
                <td className="border border-slate-300 px-1.5 py-0.5">{row.description}</td>
                <td className="border border-slate-300 px-1.5 py-0.5 font-mono">{row.hsCode}</td>
                <td className="border border-slate-300 px-1.5 py-0.5">{row.keterangan}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* TANDA TANGAN: Pengirim, Supir Truck, Penerima */}
      <div className="grid grid-cols-3 gap-4 pt-2 mt-2 text-center text-[9.5px]">
        <div>
          <div className="font-semibold text-slate-700">Pengirim</div>
          <div className="h-12 flex items-center justify-center gap-2">
            {signatureStamp && (
              <img
                src={signatureStamp}
                alt="Tanda Tangan & Stempel Pengirim"
                referrerPolicy="no-referrer"
                className="max-h-12 w-auto max-w-[100px] object-contain"
              />
            )}
            {verifyUrl && (
              <QRCodeSVG
                value={verifyUrl}
                size={46}
                level="L"
                marginSize={0}
                bgColor="#ffffff"
                fgColor="#000000"
                title="Verifikasi dokumen"
              />
            )}
          </div>
          <div className="border-t border-slate-400 pt-0.5 font-semibold mx-4">
            {data.pengirim || settings.companyName}
          </div>
          {verifyUrl && (
            <div className="text-[6.5px] leading-tight text-slate-600 mt-0.5">
              Pindai untuk verifikasi
            </div>
          )}
        </div>
        <div>
          <div className="font-semibold text-slate-700">Supir Truck</div>
          <div className="h-12" />
          <div className="border-t border-slate-400 pt-0.5 font-semibold mx-4">
            {data.supirTruck || '( .......................... )'}
          </div>
        </div>
        <div>
          <div className="font-semibold text-slate-700">Penerima</div>
          <div className="h-12" />
          <div className="border-t border-slate-400 pt-0.5 font-semibold mx-4">
            {data.penerima || '( .......................... )'}
          </div>
        </div>
      </div>
    </div>
  );
};

export const SuratJalanView: React.FC<SuratJalanViewProps> = ({
  mode,
  settings,
  shipments,
  alamatGudang,
  suratJalanList,
  kepabeanan,
  docQrTokens,
  currentUserName,
  generatorCrud,
  listCrud,
  onSaveSuratJalanList,
  onSwitchMode,
}) => {
  const canCreate = generatorCrud.create || listCrud.create;
  const canUpdate = generatorCrud.update || listCrud.update;
  const canDelete = generatorCrud.delete || listCrud.delete;
  const today = new Date().toISOString().slice(0, 10);

  const buildInitialForm = (): SuratJalan => ({
    id: `sj-${Date.now()}`,
    noSurat: `SJ/00000/BOKAMT/XII/${new Date().getFullYear()}`,
    tanggalSurat: today,
    shipmentId: '',
    noOrder: '',
    containerId: '',
    importir: '',
    pol: '',
    vessel: '',
    eta: '',
    noAju: '',
    noPolisiTruck: '',
    noContainer: '',
    noSeal: '',
    noBl: '',
    party: '',
    pkgsSummary: '',
    gwSummary: '',
    cbmSummary: '',
    warehouseId: '',
    tujuanBongkarNama: '',
    tujuanBongkarAlamat: '',
    tujuanBongkarPic: '',
    items: padFiveRows([]),
    pengirim: settings.companyName,
    supirTruck: '',
    penerima: '',
    createdBy: currentUserName,
    createdAt: new Date().toISOString(),
  });

  const [form, setForm] = useState<SuratJalan>(buildInitialForm);
  const [searchList, setSearchList] = useState('');
  // null = belum dipilih user, sehingga tahun terbaru dipakai otomatis.
  const [shipmentYearFilter, setShipmentYearFilter] = useState<number | 'ALL' | null>(null);
  const [previewRecord, setPreviewRecord] = useState<SuratJalan | null>(null);
  const [printTarget, setPrintTarget] = useState<SuratJalan | null>(null);
  const [warehouseSearch, setWarehouseSearch] = useState('');
  const [uploadError, setUploadError] = useState<string | null>(null);

  /**
   * QR memuat tautan pendek `/v/q1_sj_<id>` supaya jumlah modulnya kecil dan
   * tetap terbaca kamera ponsel pada ukuran cetak. Token HMAC panjang tidak
   * lagi dicetak; server menyusun ulang payload bertanda tangan dari id.
   */
  const buildVerifyUrl = (record: SuratJalan): string | undefined => {
    const origin = typeof window === 'undefined' ? '' : window.location.origin;
    if (!origin || !record.id) return undefined;
    return buildDocQrLink('sj', record.id, origin);
  };

  const uploadSignatureStamp = (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    if (file.size > 500 * 1024) {
      setUploadError('Ukuran gambar tanda tangan & stempel maksimal 500KB.');
      input.value = '';
      return;
    }
    setUploadError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setForm((prev) => ({ ...prev, pengirimSignatureStampUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
    input.value = '';
  };

  const filteredAlamatGudang = useMemo(
    () => filterAlamatGudang(alamatGudang, warehouseSearch),
    [alamatGudang, warehouseSearch]
  );

  // Bersihkan kolom pencarian saat form direset (mis. "Buat Surat Jalan Baru").
  useEffect(() => {
    setWarehouseSearch('');
  }, [form.id]);

  const selectedShipment = useMemo(
    () => shipments.find((s) => s.id === form.shipmentId),
    [shipments, form.shipmentId]
  );

  const shipmentYears = useMemo(() => getSuratJalanShipmentYears(shipments), [shipments]);

  // Tahun terbaru dipakai otomatis sampai user memilih sendiri filter tahunnya.
  const activeShipmentYear: number | 'ALL' =
    shipmentYearFilter ?? (shipmentYears.length > 0 ? shipmentYears[0] : 'ALL');

  // Status SELESAI disembunyikan dari daftar pilihan shipment.
  const selectableShipments = useMemo(
    () => filterSuratJalanShipmentOptions(shipments, activeShipmentYear, form.shipmentId),
    [shipments, activeShipmentYear, form.shipmentId]
  );

  function applyShipmentAndContainer(
    shipment: Shipment,
    containerIdx: number,
    tanggalSurat: string
  ) {
    const containers = shipment.containers || [];
    const container = containers[containerIdx] || containers[0];
    const noSurat = formatSuratJalanNumber(
      shipment.noOrder,
      containerIdx,
      containers.length,
      tanggalSurat
    );

    const mappedItems: SuratJalanItemRow[] = (shipment.items || []).slice(0, 5).map((it) => ({
      description: it.description,
      hsCode: it.hsCode,
      pkgs: it.pkgs,
      grossWeight: it.grossWeight ? String(it.grossWeight) : '',
      cbm: it.cbm ? String(it.cbm) : '',
      keterangan: it.keterangan,
    }));

    setForm((prev) => ({
      ...prev,
      shipmentId: shipment.id,
      noOrder: shipment.noOrder,
      containerId: container?.id || '',
      noSurat,
      tanggalSurat,
      importir: shipment.cnee,
      pol: shipment.pol,
      vessel: shipment.vessel,
      eta: shipment.eta,
      noAju: shipment.noAju || '',
      noBl: shipment.noBl,
      noContainer: container?.noContainer || '',
      noSeal: container?.noSeal || '',
      party: container ? (container.ukuran === 'LCL' ? 'LCL' : `1x${container.ukuran}`) : '',
      pkgsSummary: container ? `${container.pkgsCount} ${container.pkgsUnit}` : '',
      gwSummary: container ? `${container.kgs} KGS` : '',
      cbmSummary: container ? `${container.cbm} CBM` : '',
      items: padFiveRows(mappedItems),
    }));
  }

  function handleSelectShipment(shipmentId: string) {
    const shp = shipments.find((s) => s.id === shipmentId);
    if (!shp) return;
    applyShipmentAndContainer(shp, 0, form.tanggalSurat);
  }

  function handleSelectContainer(containerId: string) {
    if (!selectedShipment) return;
    const idx = selectedShipment.containers.findIndex((c) => c.id === containerId);
    if (idx === -1) return;
    applyShipmentAndContainer(selectedShipment, idx, form.tanggalSurat);
  }

  function handleDateChange(nextDate: string) {
    if (selectedShipment) {
      const idx = Math.max(
        0,
        selectedShipment.containers.findIndex((c) => c.id === form.containerId)
      );
      setForm((prev) => ({
        ...prev,
        tanggalSurat: nextDate,
        noSurat: formatSuratJalanNumber(
          selectedShipment.noOrder,
          idx,
          selectedShipment.containers.length,
          nextDate
        ),
      }));
    } else {
      setForm((prev) => ({ ...prev, tanggalSurat: nextDate }));
    }
  }

  function handleSelectWarehouse(whId: string) {
    const wh = alamatGudang.find((g) => g.id === whId);
    if (!wh) {
      setForm((prev) => ({ ...prev, warehouseId: '' }));
      return;
    }
    setForm((prev) => ({
      ...prev,
      warehouseId: wh.id,
      tujuanBongkarNama: wh.namaGudang,
      tujuanBongkarAlamat: wh.alamatLengkap,
      tujuanBongkarPic: `${wh.pic} (${wh.noTlp})`,
      penerima: wh.pic,
    }));
  }

  async function saveCurrentForm(): Promise<SuratJalan | null> {
    const exists = suratJalanList.some((x) => x.id === form.id);
    if (exists ? !canUpdate : !canCreate) return null;
    const toSave: SuratJalan = {
      ...form,
      items: padFiveRows(form.items),
      createdBy: currentUserName,
    };
    const next = exists
      ? suratJalanList.map((x) => (x.id === form.id ? toSave : x))
      : [toSave, ...suratJalanList];
    await onSaveSuratJalanList(
      next,
      exists ? 'UPDATE' : 'CREATE',
      `${exists ? 'Memperbarui' : 'Menyimpan'} Surat Jalan ${toSave.noSurat} (${toSave.noContainer})`
    );
    return toSave;
  }

  function triggerPrintA4(record: SuratJalan) {
    setPrintTarget(record);
    setTimeout(() => {
      window.print();
    }, 120);
  }

  async function handleSaveAndPrint() {
    const saved = await saveCurrentForm();
    if (saved) triggerPrintA4(saved);
  }

  const filteredList = useMemo(() => {
    const q = searchList.trim().toLowerCase();
    if (!q) return suratJalanList;
    return suratJalanList.filter(
      (sj) =>
        sj.noSurat.toLowerCase().includes(q) ||
        sj.importir.toLowerCase().includes(q) ||
        sj.noContainer.toLowerCase().includes(q) ||
        sj.noPolisiTruck.toLowerCase().includes(q)
    );
  }, [suratJalanList, searchList]);

  // Dedicated Print Layer (Visible when printing)
  const activePrintDoc = printTarget || form;
  const isExistingRecord = suratJalanList.some((x) => x.id === form.id);
  const canSaveCurrent = isExistingRecord ? canUpdate : canCreate;

  // Dokumen tanpa token (mis. form yang belum disimpan) memakai token server
  // milik record arsip dengan id sama, supaya QR pada preview tetap tampil.
  const withQrToken = (sj: SuratJalan): SuratJalan => {
    const token = sj.qrToken || docQrTokens?.[sj.id];
    return token ? { ...sj, qrToken: token } : sj;
  };

  // Arsip lama mungkin belum menyimpan noAju: ambil dari shipment / dokumen PIB terkait.
  const withNoAju = (sj: SuratJalan): SuratJalan => {
    const resolved = resolveSuratJalanNoAju(sj, shipments, kepabeanan);
    return resolved === sj.noAju ? sj : { ...sj, noAju: resolved };
  };

  return (
    <div className="space-y-5">
      {/* Screen Header & Sub-tab Switcher */}
      <div className="no-print flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
            {mode === 'generator' ? 'Generator Surat Jalan' : 'List Surat Jalan'}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Format A5 dicetak 2 rangkap dalam 1 kertas A4 (Arsip Gudang &amp; Arsip Perusahaan)
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          {generatorCrud.read && (
            <button
              type="button"
              onClick={() => onSwitchMode('generator')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                mode === 'generator' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Generator Surat Jalan
            </button>
          )}
          {listCrud.read && (
            <button
              type="button"
              onClick={() => onSwitchMode('list')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                mode === 'list' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              List Surat Jalan ({suratJalanList.length})
            </button>
          )}
        </div>
      </div>

      {/* MODE: GENERATOR */}
      {mode === 'generator' && (
        <div className="no-print grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left Form Panel */}
          <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs">
            <div className="font-display text-sm font-bold text-slate-900 border-b border-slate-200 pb-2.5">
              Input Data Surat Jalan (Per Container)
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <label className="block font-semibold text-slate-700">
                    Pilih Data Shipment (No. Order)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] text-slate-500">Tahun:</span>
                    <select
                      value={activeShipmentYear}
                      onChange={(e) =>
                        setShipmentYearFilter(
                          e.target.value === 'ALL' ? 'ALL' : Number(e.target.value)
                        )
                      }
                      className="border border-slate-300 rounded-md px-2 py-1 text-[11px] font-semibold text-slate-700"
                    >
                      {shipmentYears.map((y) => (
                        <option key={y} value={y}>
                          {y}
                        </option>
                      ))}
                      <option value="ALL">Semua Tahun</option>
                    </select>
                  </div>
                </div>
                <select
                  value={form.shipmentId}
                  onChange={(e) => handleSelectShipment(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                >
                  <option value="">-- Pilih Shipment dari Database --</option>
                  {selectableShipments.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.noOrder} — {s.cnee} ({s.containers.length} Cont)
                    </option>
                  ))}
                </select>
                <div className="text-[10px] text-slate-500 mt-1">
                  {selectableShipments.length} shipment tersedia
                  {activeShipmentYear === 'ALL' ? ' (semua tahun)' : ` tahun ${activeShipmentYear}`}
                  {' · '}shipment berstatus SELESAI tidak ditampilkan.
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">
                  Pilih Container (Otomatis PKGS, GW, CBM per Container)
                </label>
                <select
                  value={form.containerId}
                  onChange={(e) => handleSelectContainer(e.target.value)}
                  disabled={!selectedShipment}
                  className="w-full border border-blue-300 bg-blue-50/40 rounded-lg px-3 py-2 font-mono disabled:opacity-50"
                >
                  <option value="">-- Pilih Nomor Container --</option>
                  {selectedShipment?.containers.map((c, idx) => (
                    <option key={c.id} value={c.id}>
                      {selectedShipment.containers.length > 1
                        ? `[${String.fromCharCode(65 + idx)}] `
                        : ''}
                      {c.noContainer} ({c.ukuran}) · {c.pkgsCount} {c.pkgsUnit} · {c.kgs} KGS ·{' '}
                      {c.cbm} CBM
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">No. Surat Jalan</label>
                <input
                  type="text"
                  value={form.noSurat}
                  onChange={(e) => setForm({ ...form, noSurat: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono font-bold text-blue-700"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tanggal Surat</label>
                <input
                  type="date"
                  value={form.tanggalSurat}
                  onChange={(e) => handleDateChange(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                />
              </div>
            </div>

            {/* Selected Container Summary Strip */}
            {form.noContainer && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg grid grid-cols-3 gap-2 font-mono">
                <div>
                  <div className="text-[10px] text-slate-500">Quantity</div>
                  <div className="font-bold text-slate-900">{form.pkgsSummary || '-'}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500">Gross Weight</div>
                  <div className="font-bold text-slate-900">{form.gwSummary || '-'}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500">Volume CBM</div>
                  <div className="font-bold text-slate-900">{form.cbmSummary || '-'}</div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  No. Polisi Truck
                </label>
                <input
                  type="text"
                  value={form.noPolisiTruck}
                  onChange={(e) => setForm({ ...form, noPolisiTruck: e.target.value })}
                  placeholder="B 9412 UXZ"
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Supir Truck</label>
                <input
                  type="text"
                  value={form.supirTruck}
                  onChange={(e) => setForm({ ...form, supirTruck: e.target.value })}
                  placeholder="Nama Supir"
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>
            </div>

            {/* Alamat Gudang Selector */}
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <label className="block font-semibold text-slate-700">
                Tujuan Bongkar (Pilih Alamat Gudang)
              </label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={warehouseSearch}
                  onChange={(e) => setWarehouseSearch(e.target.value)}
                  placeholder="Cari alamat gudang (nama, alamat, PIC, no. tlp)..."
                  className="w-full border border-slate-300 rounded-lg pl-9 pr-8 py-2"
                />
                {warehouseSearch && (
                  <button
                    type="button"
                    onClick={() => setWarehouseSearch('')}
                    title="Bersihkan pencarian"
                    className="absolute right-2 top-2 p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <select
                value={form.warehouseId}
                onChange={(e) => handleSelectWarehouse(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2"
              >
                <option value="">-- Pilih dari Master Alamat Gudang --</option>
                {filteredAlamatGudang.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.namaGudang} (PIC: {g.pic})
                  </option>
                ))}
              </select>
              <div className="text-[10px] text-slate-500">
                {filteredAlamatGudang.length} dari {alamatGudang.length} alamat gudang ditampilkan
                {warehouseSearch.trim() ? ` untuk pencarian "${warehouseSearch.trim()}".` : '.'}
              </div>
              <input
                type="text"
                value={form.tujuanBongkarNama}
                onChange={(e) => setForm({ ...form, tujuanBongkarNama: e.target.value })}
                placeholder="Nama Gudang Tujuan"
                className="w-full border border-slate-300 rounded-lg px-3 py-2"
              />
              <textarea
                rows={2}
                value={form.tujuanBongkarAlamat}
                onChange={(e) => setForm({ ...form, tujuanBongkarAlamat: e.target.value })}
                placeholder="Alamat Lengkap Bongkar"
                className="w-full border border-slate-300 rounded-lg px-3 py-2"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Pengirim</label>
                <input
                  type="text"
                  value={form.pengirim}
                  onChange={(e) => setForm({ ...form, pengirim: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Penerima</label>
                <input
                  type="text"
                  value={form.penerima}
                  onChange={(e) => setForm({ ...form, penerima: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>
            </div>

            {/* Tanda tangan & stempel pengirim: dipindai jadi satu gambar lalu dicetak bersama QR */}
            <div className="pt-2 border-t border-slate-100">
              <label className="block font-semibold text-slate-700 mb-1">
                Tanda Tangan &amp; Stempel Pengirim
              </label>
              <div className="flex items-center gap-3">
                <label className="px-3 py-2 border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-lg font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{form.pengirimSignatureStampUrl ? 'Ganti Gambar' : 'Unggah Gambar'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={uploadSignatureStamp}
                  />
                </label>
                {form.pengirimSignatureStampUrl ? (
                  <div className="flex items-center gap-2">
                    <img
                      src={form.pengirimSignatureStampUrl}
                      alt="Tanda Tangan & Stempel Pengirim"
                      className="h-12 w-auto max-w-[140px] object-contain border border-slate-200 rounded bg-white"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({ ...prev, pengirimSignatureStampUrl: '' }))
                      }
                      className="text-[11px] text-red-600 hover:underline cursor-pointer"
                    >
                      Hapus
                    </button>
                  </div>
                ) : (
                  <span className="text-[11px] text-slate-500">
                    Gabungan tanda tangan &amp; stempel dalam satu gambar (maks. 500KB).
                  </span>
                )}
              </div>
              {uploadError && (
                <div className="mt-1 text-[11px] text-red-600">{uploadError}</div>
              )}
            </div>

            {/* Editable 5 Rows Description */}
            <div className="pt-2 border-t border-slate-100 space-y-2">
              <div className="font-semibold text-slate-700">
                Deskripsi Barang &amp; HS Code (5 Baris Tetap)
              </div>
              {form.items.map((row, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                  <span className="col-span-1 font-mono text-center text-slate-400">
                    {idx + 1}.
                  </span>
                  <input
                    type="text"
                    value={row.description}
                    onChange={(e) => {
                      const next = form.items.map((r, i) =>
                        i === idx ? { ...r, description: e.target.value } : r
                      );
                      setForm({ ...form, items: next });
                    }}
                    placeholder="Deskripsi"
                    className="col-span-7 border border-slate-300 rounded px-2 py-1"
                  />
                  <input
                    type="text"
                    value={row.hsCode}
                    onChange={(e) => {
                      const next = form.items.map((r, i) =>
                        i === idx ? { ...r, hsCode: e.target.value } : r
                      );
                      setForm({ ...form, items: next });
                    }}
                    placeholder="HS Code"
                    className="col-span-4 border border-slate-300 rounded px-2 py-1 font-mono"
                  />
                </div>
              ))}
            </div>

            {/* Action Buttons */}
            <div className="pt-3 border-t border-slate-200 flex flex-wrap gap-2">
              {canSaveCurrent && (
                <>
                  <button
                    type="button"
                    onClick={saveCurrentForm}
                    className="flex-1 px-3 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{isExistingRecord ? 'Update ke List' : 'Simpan ke List'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveAndPrint}
                    className="flex-1 px-3 py-2.5 bg-blue-700 hover:bg-blue-800 text-white rounded-lg font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Simpan &amp; Cetak</span>
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => triggerPrintA4(form)}
                className="w-full px-3 py-2 border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-lg font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Cetak Langsung Tanpa Simpan (2x A5 pada A4)</span>
              </button>
            </div>
          </div>

          {/* Right Live A4 (2x A5) Preview */}
          <div className="xl:col-span-7 bg-slate-200/70 border border-slate-300 rounded-xl p-5 overflow-x-auto">
            <div className="text-xs font-semibold text-slate-600 mb-3 flex items-center justify-between">
              <span>Preview Kertas A4 (2 Lembar A5 Identik)</span>
              <span className="font-mono">210mm × 297mm</span>
            </div>
            <div className="bg-white p-4 shadow-sm space-y-3 min-w-[640px]">
              <SuratJalanA5Copy
                data={withNoAju(form)}
                settings={settings}
                copyLabel="LEMBAR 1: ARSIP GUDANG"
                verifyUrl={buildVerifyUrl(form)}
              />
              <div className="border-t border-dashed border-slate-400 text-center text-[9px] text-slate-400 pt-0.5">
                ---------------- Potong di sini ----------------
              </div>
              <SuratJalanA5Copy
                data={withNoAju(form)}
                settings={settings}
                copyLabel="LEMBAR 2: ARSIP PERUSAHAAN (DIKEMBALIKAN)"
                verifyUrl={buildVerifyUrl(form)}
              />
            </div>
          </div>
        </div>
      )}

      {/* MODE: LIST SURAT JALAN */}
      {mode === 'list' && (
        <div className="no-print space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchList}
                onChange={(e) => setSearchList(e.target.value)}
                placeholder="Cari No. Surat, Importir, No. Container, Truck..."
                className="pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-xs w-72"
              />
            </div>
            {generatorCrud.read && canCreate && (
              <button
                type="button"
                onClick={() => {
                  setForm(buildInitialForm());
                  onSwitchMode('generator');
                }}
                className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-xs font-semibold cursor-pointer"
              >
                + Buat Surat Jalan Baru
              </button>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto max-h-[500px]">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold sticky top-0 z-10">
                  <tr>
                    <th className="px-4 py-3 text-left">Aksi</th>
                    <th className="px-4 py-3 whitespace-nowrap">No. Surat Jalan</th>
                    <th className="px-4 py-3 whitespace-nowrap">Tanggal</th>
                    <th className="px-4 py-3">Importir</th>
                    <th className="px-4 py-3 whitespace-nowrap">Container / Seal</th>
                    <th className="px-4 py-3 whitespace-nowrap">No. Pol Truck / Supir</th>
                    <th className="px-4 py-3">Tujuan Bongkar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredList.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                        Belum ada Surat Jalan tersimpan.
                      </td>
                    </tr>
                  ) : (
                    filteredList.map((sj) => (
                      <tr key={sj.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setPreviewRecord(sj)}
                              className="p-1.5 text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded cursor-pointer"
                              title="Lihat Preview"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => triggerPrintA4(sj)}
                              className="p-1.5 text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 rounded cursor-pointer"
                              title="Cetak Ulang A4 (2x A5)"
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </button>
                            {generatorCrud.read && canUpdate && (
                              <button
                                type="button"
                                onClick={() => {
                                  setForm({ ...sj, items: padFiveRows(sj.items) });
                                  onSwitchMode('generator');
                                }}
                                className="p-1.5 text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded cursor-pointer"
                                title="Edit di Generator"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {canDelete && (
                              <button
                                type="button"
                                onClick={() =>
                                  onSaveSuratJalanList(
                                    suratJalanList.filter((x) => x.id !== sj.id),
                                    'DELETE',
                                    `Menghapus Surat Jalan ${sj.noSurat}`
                                  )
                                }
                                className="p-1.5 text-slate-600 hover:text-red-700 hover:bg-red-50 rounded cursor-pointer"
                                title="Hapus"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono font-bold text-blue-700 whitespace-nowrap">
                          {sj.noSurat}
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-600 whitespace-nowrap">
                          {formatDateId(sj.tanggalSurat)}
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-900">{sj.importir}</td>
                        <td className="px-4 py-3 font-mono">
                          <div className="font-semibold text-slate-900">{sj.noContainer}</div>
                          <div className="text-slate-500">
                            {sj.party} · Seal {sj.noSeal}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-mono font-semibold text-slate-800">
                            {sj.noPolisiTruck || '-'}
                          </div>
                          <div className="text-slate-500">{sj.supirTruck || '-'}</div>
                        </td>
                        <td className="px-4 py-3 text-slate-700">{sj.tujuanBongkarNama || '-'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Preview Modal from List */}
      {previewRecord && (
        <div className="no-print fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl w-full max-w-4xl max-h-[92vh] overflow-y-auto p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="font-display font-bold text-slate-900">
                Preview Cetak Ulang — {previewRecord.noSurat}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => triggerPrintA4(previewRecord)}
                  className="px-4 py-1.5 bg-blue-700 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Cetak A4 (2x A5)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewRecord(null)}
                  className="p-1 text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="space-y-3">
              <SuratJalanA5Copy
                data={withNoAju(previewRecord)}
                settings={settings}
                copyLabel="LEMBAR 1: ARSIP GUDANG"
                verifyUrl={buildVerifyUrl(previewRecord)}
              />
              <div className="border-t border-dashed border-slate-400" />
              <SuratJalanA5Copy
                data={withNoAju(previewRecord)}
                settings={settings}
                copyLabel="LEMBAR 2: ARSIP PERUSAHAAN (DIKEMBALIKAN)"
                verifyUrl={buildVerifyUrl(previewRecord)}
              />
            </div>
          </div>
        </div>
      )}

      {/* PRINT-ONLY A4 CONTAINER (2x A5 Identical Slips) */}
      <div className="hidden print-only print-a4-sheet">
        <div className="space-y-3">
          <SuratJalanA5Copy
            data={withNoAju(activePrintDoc)}
            settings={settings}
            copyLabel="LEMBAR 1: ARSIP GUDANG"
            verifyUrl={buildVerifyUrl(activePrintDoc)}
          />
          <div className="border-t border-dashed border-slate-500 my-1" />
          <SuratJalanA5Copy
            data={withNoAju(activePrintDoc)}
            settings={settings}
            copyLabel="LEMBAR 2: ARSIP PERUSAHAAN (DIKEMBALIKAN)"
            verifyUrl={buildVerifyUrl(activePrintDoc)}
          />
        </div>
      </div>
    </div>
  );
};
