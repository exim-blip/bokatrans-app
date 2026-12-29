import test from 'node:test';
import assert from 'node:assert/strict';
import { formatTelegramError, sendTelegramMessage } from './telegram.ts';

test('formatTelegramError menyertakan chat_id baru saat Telegram mengirim migrate_to_chat_id', () => {
  const msg = formatTelegramError(
    {
      ok: false,
      description: 'Bad Request: group chat was upgraded to a supergroup chat',
      parameters: { migrate_to_chat_id: -1001234567890 },
    },
    400
  );

  assert.match(msg, /group chat was upgraded to a supergroup chat/);
  assert.match(msg, /-1001234567890/);
  assert.match(msg, /TELEGRAM_CHAT_ID/);
});

test('formatTelegramError memberi panduan getUpdates saat upgrade terdeteksi tanpa migrate_to_chat_id', () => {
  const msg = formatTelegramError(
    { ok: false, description: 'Bad Request: group chat was upgraded to a supergroup chat' },
    400
  );

  assert.match(msg, /getUpdates/);
  assert.match(msg, /TELEGRAM_CHAT_ID/);
});

test('formatTelegramError memakai deskripsi Telegram apa adanya untuk error lain', () => {
  const msg = formatTelegramError({ ok: false, description: "Bad Request: can't parse entities" }, 400);

  assert.equal(msg, "Bad Request: can't parse entities");
});

test('formatTelegramError memakai status HTTP saat deskripsi tidak tersedia', () => {
  assert.equal(formatTelegramError(null, 502), 'Telegram menolak permintaan (HTTP 502).');
});

test('sendTelegramMessage meneruskan error upgrade supergroup ke pemanggil', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({
        ok: false,
        description: 'Bad Request: group chat was upgraded to a supergroup chat',
        parameters: { migrate_to_chat_id: -1009876543210 },
      }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    )) as typeof fetch;

  try {
    const result = await sendTelegramMessage(
      { botToken: 'test-token', chatId: '-5484268761' },
      'uji'
    );

    assert.equal(result.ok, false);
    assert.match(result.error ?? '', /-1009876543210/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
