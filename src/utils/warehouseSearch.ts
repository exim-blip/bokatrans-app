import type { AlamatGudang } from '../types.ts';

/**
 * Filter Master Alamat Gudang untuk dropdown "Tujuan Bongkar".
 * Pencarian mencakup nama gudang, alamat lengkap, PIC, dan nomor telepon.
 * Query kosong mengembalikan seluruh daftar.
 */
export function filterAlamatGudang(list: AlamatGudang[], query: string): AlamatGudang[] {
  const q = query.trim().toLowerCase();
  if (!q) return list;
  return list.filter((g) =>
    [g.namaGudang, g.alamatLengkap, g.pic, g.noTlp].some((field) =>
      (field || '').toLowerCase().includes(q)
    )
  );
}
