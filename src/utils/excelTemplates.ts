import { createInitialSnapshot } from './seedData.ts';

const initialSnapshot = createInitialSnapshot();

function firstRecord<T>(records: T[] | undefined, name: string): T {
  const record = records?.[0];
  if (!record) throw new Error(`Excel schema template is missing for ${name}.`);
  return record;
}

export const EXCEL_TEMPLATES = {
  planShipments: firstRecord(initialSnapshot.planShipments, 'Plan Shipment'),
  shipments: firstRecord(initialSnapshot.shipments, 'Shipment'),
  kepabeanan: firstRecord(initialSnapshot.kepabeanan, 'Kepabeanan'),
  suratJalan: firstRecord(initialSnapshot.suratJalanList, 'Surat Jalan'),
  invoices: firstRecord(initialSnapshot.invoices, 'Invoice'),
  alamatGudang: firstRecord(initialSnapshot.alamatGudang, 'Alamat Gudang'),
  alamatPenagihan: firstRecord(initialSnapshot.alamatPenagihan, 'Alamat Penagihan'),
  accountingEntries: firstRecord(initialSnapshot.accountingEntries, 'Transaksi Accounting'),
  accountingAccounts: firstRecord(initialSnapshot.accountingAccounts, 'Akun Kas/Bank'),
};
