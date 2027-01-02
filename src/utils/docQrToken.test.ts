import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDocQrToken,
  resolveDocQrToken,
  verifyDocQrToken,
} from './docQrToken.ts';
import {
  buildDocQrImageUrl,
  buildDocQrLink,
  buildDocVerifyUrl,
  buildInvoiceQrPayload,
  buildSuratJalanQrPayload,
  parseDocQrLink,
  parseDocVerifyPath,
  resolveInvoiceQrImages,
  resolveSuratJalanQrImages,
} from './docQr.ts';
import { createInitialSnapshot } from './seedData.ts';

const SECRET = 'uji-kunci-hmac-dokumen-0123456789';
const snapshot = createInitialSnapshot();
const suratJalan = snapshot.suratJalanList[0];
const invoice = snapshot.invoices[0];

test('aset QR Surat Jalan memakai tanda tangan dan stempel CMS secara terpisah', () => {
  assert.deepEqual(
    resolveSuratJalanQrImages(
      { pengirimSignatureStampUrl: 'data:image/png;base64,doc' },
      {
        suratJalanQrSignatureUrl: 'data:image/png;base64,signature',
        suratJalanQrStampUrl: 'data:image/png;base64,stamp',
      }
    ),
    {
      signatureUrl: 'data:image/png;base64,signature',
      stampUrl: 'data:image/png;base64,stamp',
    }
  );
  assert.deepEqual(
    resolveSuratJalanQrImages({ pengirimSignatureStampUrl: 'data:image/png;base64,legacy' }, {}),
    { signatureUrl: 'data:image/png;base64,legacy', stampUrl: '' }
  );
  assert.deepEqual(
    resolveSuratJalanQrImages(
      {},
      { suratJalanQrSignatureStampUrl: 'data:image/png;base64,legacy-cms' }
    ),
    { signatureUrl: 'data:image/png;base64,legacy-cms', stampUrl: '' }
  );
});

test('aset QR Invoice mengutamakan pengaturan CMS dan mempertahankan fallback arsip lama', () => {
  assert.deepEqual(
    resolveInvoiceQrImages(
      { signatureUrl: '', stampUrl: '' },
      {
        defaultSignatureUrl: 'data:image/png;base64,signature',
        companyStampUrl: 'data:image/png;base64,stamp',
      }
    ),
    {
      signatureUrl: 'data:image/png;base64,signature',
      stampUrl: 'data:image/png;base64,stamp',
    }
  );
  assert.deepEqual(
    resolveInvoiceQrImages(
      { signatureUrl: 'data:image/png;base64,invoice', stampUrl: 'data:image/png;base64,stamp' },
      {
        defaultSignatureUrl: 'data:image/png;base64,default-signature',
        companyStampUrl: 'data:image/png;base64,default-stamp',
      }
    ),
    {
      signatureUrl: 'data:image/png;base64,default-signature',
      stampUrl: 'data:image/png;base64,default-stamp',
    }
  );
  assert.deepEqual(
    resolveInvoiceQrImages({ signatureUrl: 'legacy-signature', stampUrl: 'legacy-stamp' }, {}),
    { signatureUrl: 'legacy-signature', stampUrl: 'legacy-stamp' }
  );
});

function payload() {
  return buildSuratJalanQrPayload(suratJalan, snapshot.settings.companyName);
}

test('token QR dokumen lolos verifikasi dan memuat metadata dokumen', () => {
  const token = createDocQrToken(payload(), SECRET);
  const result = verifyDocQrToken(token, SECRET);
  assert.equal(result.ok, true);
  assert.equal(result.ok && result.payload.doc, suratJalan.noSurat);
  assert.equal(result.ok && result.payload.kind, 'SURAT_JALAN');
});

test('token QR dokumen dengan isi yang diubah ditolak', () => {
  const token = createDocQrToken(payload(), SECRET);
  const [body, signature] = token.split('.');
  const tampered = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  tampered.doc = 'SJ/PALSU/0001';
  const forgedBody = Buffer.from(JSON.stringify(tampered), 'utf8').toString('base64url');

  const result = verifyDocQrToken(`${forgedBody}.${signature}`, SECRET);
  assert.equal(result.ok, false);
  assert.equal(result.ok === false && result.reason, 'INVALID_SIGNATURE');
});

test('token QR dokumen dengan kunci berbeda ditolak', () => {
  const token = createDocQrToken(payload(), SECRET);
  const result = verifyDocQrToken(token, 'kunci-lain-yang-juga-panjang-0123456789');
  assert.equal(result.ok, false);
  assert.equal(result.ok === false && result.reason, 'INVALID_SIGNATURE');
});

test('token QR dokumen cacat atau tanpa tanda tangan ditolak sebagai MALFORMED', () => {
  for (const bad of ['', 'tanpa-titik', 'body.', '.signature', 'a.b.c.d']) {
    const result = verifyDocQrToken(bad, SECRET);
    assert.equal(result.ok, false, `token "${bad}" seharusnya ditolak`);
    assert.equal(result.ok === false && result.reason, 'MALFORMED');
  }
});

test('token QR dokumen dengan versi payload baru ditolak sebagai UNSUPPORTED_VERSION', () => {
  const future = { ...payload(), v: 2 } as never;
  const token = createDocQrToken(future, SECRET);
  const result = verifyDocQrToken(token, SECRET);
  assert.equal(result.ok, false);
  assert.equal(result.ok === false && result.reason, 'UNSUPPORTED_VERSION');
});

test('resolveDocQrToken memakai ulang token valid agar QR lama tetap sama', () => {
  const first = resolveDocQrToken({}, payload(), SECRET, '2026-01-01T00:00:00.000Z');
  const second = resolveDocQrToken(
    { qrToken: first.qrToken, qrIssuedAt: first.qrIssuedAt },
    payload(),
    SECRET,
    '2026-06-01T00:00:00.000Z'
  );
  assert.equal(second.qrToken, first.qrToken);
  assert.equal(second.qrIssuedAt, '2026-01-01T00:00:00.000Z');
});

test('resolveDocQrToken membuat token baru bila nomor dokumen berubah', () => {
  const first = resolveDocQrToken({}, payload(), SECRET, '2026-01-01T00:00:00.000Z');
  const next = resolveDocQrToken(
    { qrToken: first.qrToken, qrIssuedAt: first.qrIssuedAt },
    { ...payload(), doc: 'SJ/99999/BOKAMT/XII/2026' },
    SECRET,
    '2026-06-01T00:00:00.000Z'
  );
  assert.notEqual(next.qrToken, first.qrToken);
  assert.equal(next.qrIssuedAt, '2026-06-01T00:00:00.000Z');
});

test('resolveDocQrToken mengabaikan token tersimpan yang tidak valid', () => {
  const next = resolveDocQrToken(
    { qrToken: 'token-palsu', qrIssuedAt: '2026-01-01T00:00:00.000Z' },
    payload(),
    SECRET,
    '2026-06-01T00:00:00.000Z'
  );
  assert.equal(verifyDocQrToken(next.qrToken, SECRET).ok, true);
  assert.equal(next.qrIssuedAt, '2026-06-01T00:00:00.000Z');
});

test('payload invoice memuat nomor invoice dan total tagihan', () => {
  const built = buildInvoiceQrPayload(invoice, snapshot.settings.companyName);
  assert.equal(built.kind, 'INVOICE');
  assert.equal(built.doc, invoice.noInvoice);
  assert.equal(built.extra.some((f) => f.label === 'Total'), true);
});

test('tautan verifikasi dibentuk dari origin dan bisa dibaca kembali dari path', () => {
  const url = buildDocVerifyUrl('abc.def', 'https://bokatrans.example.com/');
  assert.equal(url, 'https://bokatrans.example.com/verify/abc.def');
  assert.equal(parseDocVerifyPath('/verify/abc.def'), 'abc.def');
  assert.equal(parseDocVerifyPath('/some/base/verify/abc.def?x=1'), 'abc.def');
  assert.equal(parseDocVerifyPath('/dashboard'), null);
});

test('tautan QR pendek jauh lebih ringkas daripada tautan bertoken', () => {
  const link = buildDocQrLink('sj', 'sj-1767300000000', 'https://bokatrans.example.com');
  assert.equal(link, 'https://bokatrans.example.com/v/q1_sj_sj-1767300000000');

  const legacy = buildDocVerifyUrl(createDocQrToken(payload(), SECRET), 'https://bokatrans.example.com');
  assert.ok(legacy.length > 500);
  assert.ok(link.length < 60);
});

test('tautan QR pendek dibaca kembali menjadi jenis dokumen dan id', () => {
  assert.deepEqual(parseDocQrLink('/v/q1_sj_sj-1767300000000'), {
    kindCode: 'sj',
    id: 'sj-1767300000000',
  });
  assert.deepEqual(parseDocQrLink('/v/q1_inv_inv-1767300000000?utm=qr'), {
    kindCode: 'inv',
    id: 'inv-1767300000000',
  });
  assert.deepEqual(parseDocQrLink('/base/v/q1_inv_inv-1'), { kindCode: 'inv', id: 'inv-1' });
});

test('tautan QR pendek yang tidak dikenal diabaikan', () => {
  for (const bad of ['/', '/dashboard', '/v/', '/v/q1_xx_1', '/v/q1_sj_', '/v/lama_sj_1', '/verify/abc']) {
    assert.equal(parseDocQrLink(bad), null, `path "${bad}" seharusnya diabaikan`);
  }
});

test('URL gambar tanda tangan memakai rute publik server', () => {
  assert.equal(buildDocQrImageUrl('inv', 'inv-1', 'sig'), '/api/qr-image/inv/inv-1/sig');
  assert.equal(buildDocQrImageUrl('sj', 'sj-1', 'stamp'), '/api/qr-image/sj/sj-1/stamp');
});
