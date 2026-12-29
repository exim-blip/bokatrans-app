import test from 'node:test';
import assert from 'node:assert/strict';
import { filterAlamatGudang } from './warehouseSearch.ts';
import type { AlamatGudang } from '../types.ts';

const gudang: AlamatGudang[] = [
  {
    id: 'wh-1',
    noUrut: 1,
    namaGudang: 'Gudang Cikarang Blok C',
    alamatLengkap: 'Jl. Industri Selatan Blok C, Cikarang',
    pic: 'Budi',
    noTlp: '081200000001',
  },
  {
    id: 'wh-2',
    noUrut: 2,
    namaGudang: 'Gudang Marunda',
    alamatLengkap: 'Jl. Raya Marunda No. 12, Bekasi',
    pic: 'Siti',
    noTlp: '081200000002',
  },
];

test('filterAlamatGudang mengembalikan semua data bila query kosong', () => {
  assert.equal(filterAlamatGudang(gudang, '').length, 2);
  assert.equal(filterAlamatGudang(gudang, '   ').length, 2);
});

test('filterAlamatGudang mencocokkan nama gudang tanpa peduli huruf besar/kecil', () => {
  assert.deepEqual(
    filterAlamatGudang(gudang, 'marunda').map((g) => g.id),
    ['wh-2']
  );
});

test('filterAlamatGudang mencocokkan alamat lengkap', () => {
  assert.deepEqual(
    filterAlamatGudang(gudang, 'industri selatan').map((g) => g.id),
    ['wh-1']
  );
});

test('filterAlamatGudang mencocokkan PIC dan nomor telepon', () => {
  assert.deepEqual(
    filterAlamatGudang(gudang, 'siti').map((g) => g.id),
    ['wh-2']
  );
  assert.deepEqual(
    filterAlamatGudang(gudang, '081200000001').map((g) => g.id),
    ['wh-1']
  );
});

test('filterAlamatGudang mengembalikan daftar kosong bila tidak ada yang cocok', () => {
  assert.deepEqual(filterAlamatGudang(gudang, 'gudang tidak ada'), []);
});
