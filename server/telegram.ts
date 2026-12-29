/**
 * Pengirim notifikasi Telegram via Bot API (gratis, resmi, tanpa biaya per pesan).
 * Konfigurasi diambil dari environment variable karena cPanel menyimpan nilai
 * rahasia di ~/public_html/.htaccess bagian "CLOUDLINUX ENV VARS".
 */

export interface TelegramConfig {
  botToken: string;
  chatId: string;
}

export interface TelegramSendResult {
  ok: boolean;
  error?: string;
}

export interface TelegramApiResponse {
  ok?: boolean;
  description?: string;
  parameters?: {
    migrate_to_chat_id?: number;
    retry_after?: number;
  };
}

const TELEGRAM_API_BASE = 'https://api.telegram.org';
const MAX_MESSAGE_LENGTH = 4096;
const REQUEST_TIMEOUT_MS = 15000;

export function getTelegramConfigFromEnv(
  env: Record<string, string | undefined> = process.env
): TelegramConfig | null {
  const botToken = (env.TELEGRAM_BOT_TOKEN || '').trim();
  const chatId = (env.TELEGRAM_CHAT_ID || '').trim();
  if (!botToken || !chatId) return null;
  return { botToken, chatId };
}

export function maskChatId(chatId: string): string {
  if (chatId.length <= 4) return '****';
  return `${chatId.slice(0, 3)}****${chatId.slice(-3)}`;
}

/**
 * Ubah respons error Bot API menjadi pesan yang bisa langsung ditindaklanjuti.
 * Kasus paling sering: grup di-upgrade Telegram menjadi supergroup sehingga
 * `chat_id` lama tidak lagi valid ("group chat was upgraded to a supergroup chat").
 */
export function formatTelegramError(
  json: TelegramApiResponse | null,
  status: number
): string {
  const base = json?.description || `Telegram menolak permintaan (HTTP ${status}).`;
  const migratedTo = json?.parameters?.migrate_to_chat_id;

  if (migratedTo !== undefined) {
    return (
      `${base}\n\nGrup tujuan sudah di-upgrade menjadi supergroup, sehingga chat_id lama tidak ` +
      `berlaku lagi. Ganti TELEGRAM_CHAT_ID menjadi ${migratedTo} di Environment Variables cPanel ` +
      `(~/.cl.selector/node-selector.json dan .htaccess), lalu Restart aplikasi.`
    );
  }

  if (/upgraded to a supergroup/i.test(base)) {
    return (
      `${base}\n\nGrup tujuan sudah di-upgrade menjadi supergroup. Kirim satu pesan di grup, ` +
      `buka https://api.telegram.org/bot<TOKEN>/getUpdates, lalu salin nilai chat.id yang baru ` +
      `(berawalan -100) ke TELEGRAM_CHAT_ID dan Restart aplikasi.`
    );
  }

  return base;
}

function splitMessage(text: string): string[] {
  if (text.length <= MAX_MESSAGE_LENGTH) return [text];
  const chunks: string[] = [];
  let remaining = text;
  while (remaining.length > MAX_MESSAGE_LENGTH) {
    let cut = remaining.lastIndexOf('\n', MAX_MESSAGE_LENGTH);
    if (cut < MAX_MESSAGE_LENGTH / 2) cut = MAX_MESSAGE_LENGTH;
    chunks.push(remaining.slice(0, cut));
    remaining = remaining.slice(cut);
  }
  if (remaining) chunks.push(remaining);
  return chunks;
}

/**
 * Kirim teks ke chat/grup Telegram. Pesan panjang dipotong otomatis agar tidak
 * melewati batas 4096 karakter Bot API.
 */
export async function sendTelegramMessage(
  config: TelegramConfig,
  text: string,
  options: { parseMode?: 'Markdown' | 'HTML' | 'none'; disableNotification?: boolean } = {}
): Promise<TelegramSendResult> {
  const parseMode = options.parseMode ?? 'Markdown';
  const body = text.trim() || '(pesan kosong)';
  const chunks = splitMessage(body);

  for (const chunk of chunks) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const payload: Record<string, unknown> = {
        chat_id: config.chatId,
        text: chunk,
        disable_web_page_preview: true,
      };
      if (parseMode !== 'none') payload.parse_mode = parseMode;
      if (options.disableNotification) payload.disable_notification = true;

      const res = await fetch(
        `${TELEGRAM_API_BASE}/bot${config.botToken}/sendMessage`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: controller.signal,
        }
      );

      const json = (await res.json().catch(() => null)) as TelegramApiResponse | null;

      if (!res.ok || !json?.ok) {
        return { ok: false, error: formatTelegramError(json, res.status) };
      }
    } catch (err) {
      const e = err as { name?: string; message?: string };
      if (e?.name === 'AbortError') {
        return { ok: false, error: 'Timeout saat menghubungi Telegram Bot API.' };
      }
      return { ok: false, error: e?.message || 'Gagal mengirim pesan Telegram.' };
    } finally {
      clearTimeout(timer);
    }
  }

  return { ok: true };
}
