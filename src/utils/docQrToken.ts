import crypto from 'node:crypto';
import type { DocQrPayload } from './docQr.ts';

/**
 * Pembuatan & pemeriksaan token HMAC untuk QR verifikasi dokumen.
 *
 * HANYA untuk server: kunci HMAC (`docSigningSecret`) tidak boleh sampai ke
 * browser, karena siapa pun yang memegangnya dapat membuat QR palsu.
 */

const HMAC_ALGO = 'sha256';

function canonicalize(payload: DocQrPayload): string {
  const lines = [
    String(payload.v),
    payload.kind,
    payload.doc,
    payload.date,
    payload.party,
    payload.ref,
    payload.sign,
    payload.issuer,
  ];
  for (const field of payload.extra || []) {
    lines.push(field.label, field.value);
  }
  return lines.join('\n');
}

function computeSignature(payload: DocQrPayload, secret: string): string {
  return crypto.createHmac(HMAC_ALGO, secret).update(canonicalize(payload)).digest('base64url');
}

/** Format token: `<body>.<signature>` — body adalah payload JSON ber-encoding base64url. */
export function createDocQrToken(payload: DocQrPayload, secret: string): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  return `${body}.${computeSignature(payload, secret)}`;
}

export type DocQrVerifyResult =
  | { ok: true; payload: DocQrPayload }
  | { ok: false; reason: 'MALFORMED' | 'INVALID_SIGNATURE' | 'UNSUPPORTED_VERSION' };

export function verifyDocQrToken(token: string, secret: string): DocQrVerifyResult {
  const raw = String(token || '').trim();
  const separator = raw.lastIndexOf('.');
  if (separator <= 0 || separator === raw.length - 1) {
    return { ok: false, reason: 'MALFORMED' };
  }

  let parsed: DocQrPayload;
  try {
    parsed = JSON.parse(Buffer.from(raw.slice(0, separator), 'base64url').toString('utf8'));
  } catch {
    return { ok: false, reason: 'MALFORMED' };
  }
  if (!parsed || typeof parsed !== 'object' || typeof parsed.doc !== 'string') {
    return { ok: false, reason: 'MALFORMED' };
  }
  if (parsed.v !== 1) {
    return { ok: false, reason: 'UNSUPPORTED_VERSION' };
  }

  const expected = Buffer.from(computeSignature(parsed, secret), 'utf8');
  const actual = Buffer.from(raw.slice(separator + 1), 'utf8');
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
    return { ok: false, reason: 'INVALID_SIGNATURE' };
  }
  return { ok: true, payload: parsed };
}

/**
 * Menentukan isi QR sebuah dokumen. Token yang sudah tersimpan dipakai ulang
 * agar QR pada dokumen yang sudah dicetak tetap menunjuk tautan yang sama.
 */
export function resolveDocQrToken<T extends { qrToken?: string; qrIssuedAt?: string }>(
  record: T,
  payload: DocQrPayload,
  secret: string,
  now: string = new Date().toISOString()
): { qrToken: string; qrIssuedAt: string } {
  if (record.qrToken) {
    const existing = verifyDocQrToken(record.qrToken, secret);
    if (existing.ok && existing.payload.doc === payload.doc) {
      return { qrToken: record.qrToken, qrIssuedAt: record.qrIssuedAt || now };
    }
  }
  return { qrToken: createDocQrToken(payload, secret), qrIssuedAt: now };
}
