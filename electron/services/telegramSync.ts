import QRCode from 'qrcode';
import type { SqliteDatabase } from '../db/seed';
import type { AppSettings, SyncRunResult, TelegramChannelInfo } from '../types';
import {
  buildSyncSnapshot,
  mergeSyncSnapshot,
  type SyncSnapshotPayload,
} from '../db/syncSchema';
import { getSettings, updateSettings } from '../db/coreOps';

export interface TelegramNativeHttpClient {
  request: (options: {
    url: string;
    method?: string;
    headers?: Record<string, string>;
    data?: any;
    responseType?: 'arraybuffer' | 'blob' | 'json' | 'text' | 'document';
    dataType?: 'file' | 'formData';
    connectTimeout?: number;
    readTimeout?: number;
  }) => Promise<{ status: number; data: any }>;
}

let registeredNativeHttp: TelegramNativeHttpClient | null = null;

export function setTelegramNativeHttp(client: TelegramNativeHttpClient | null): void {
  registeredNativeHttp = client;
}

const PACKET_MAGIC = [0x4d, 0x53, 0x01]; // "MS\x01"
const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function toBase64(bytes: Uint8Array): string {
  let bin = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(bin);
}

function fromBase64(b64: string): Uint8Array {
  const clean = b64.replace(/\s+/g, '');
  const bin = atob(clean);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function toBase64Url(str: string): string {
  return toBase64(textEncoder.encode(str))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function fromBase64Url(b64u: string): string {
  const padded =
    b64u.replace(/-/g, '+').replace(/_/g, '/') +
    '==='.slice((b64u.length + 3) % 4);
  return textDecoder.decode(fromBase64(padded));
}

export function generateSyncSecretKey(): string {
  const bytes = new Uint8Array(32);
  globalThis.crypto.getRandomValues(bytes);
  return toBase64(bytes);
}

async function importAesKey(keyB64: string): Promise<CryptoKey> {
  const raw = fromBase64(keyB64);
  if (raw.byteLength !== 32) {
    throw new Error('Некорректный ключ шифрования AES-256.');
  }
  return globalThis.crypto.subtle.importKey(
    'raw',
    raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer,
    { name: 'AES-GCM' },
    false,
    ['encrypt', 'decrypt']
  );
}

async function compressPayload(raw: Uint8Array): Promise<Uint8Array> {
  if (typeof CompressionStream !== 'undefined') {
    const cs = new CompressionStream('gzip');
    const stream = new Blob([
      raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer,
    ])
      .stream()
      .pipeThrough(cs);
    const ab = await new Response(stream).arrayBuffer();
    const gz = new Uint8Array(ab);
    const out = new Uint8Array(gz.length + 1);
    out[0] = 0x01;
    out.set(gz, 1);
    return out;
  }
  const out = new Uint8Array(raw.length + 1);
  out[0] = 0x00;
  out.set(raw, 1);
  return out;
}

async function decompressPayload(buf: Uint8Array): Promise<Uint8Array> {
  if (buf.length === 0) throw new Error('Пустой пакет данных');
  const flag = buf[0];
  const body = buf.slice(1);
  if (flag === 0x01) {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('DecompressionStream недоступен для распаковки.');
    }
    const ds = new DecompressionStream('gzip');
    const stream = new Blob([
      body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength) as ArrayBuffer,
    ])
      .stream()
      .pipeThrough(ds);
    const ab = await new Response(stream).arrayBuffer();
    return new Uint8Array(ab);
  }
  return body;
}

export async function encryptSnapshot(
  snapshot: SyncSnapshotPayload,
  keyB64: string
): Promise<Uint8Array> {
  const jsonBytes = textEncoder.encode(JSON.stringify(snapshot));
  const compressed = await compressPayload(jsonBytes);
  const key = await importAesKey(keyB64);
  const iv = new Uint8Array(12);
  globalThis.crypto.getRandomValues(iv);

  const cipherBuf = await globalThis.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    compressed.buffer.slice(
      compressed.byteOffset,
      compressed.byteOffset + compressed.byteLength
    ) as ArrayBuffer
  );
  const cipher = new Uint8Array(cipherBuf);
  const packet = new Uint8Array(PACKET_MAGIC.length + iv.length + cipher.length);
  packet.set(PACKET_MAGIC, 0);
  packet.set(iv, PACKET_MAGIC.length);
  packet.set(cipher, PACKET_MAGIC.length + iv.length);
  return packet;
}

export async function decryptSnapshot(
  packet: Uint8Array,
  keyB64: string
): Promise<SyncSnapshotPayload> {
  if (
    packet.length < 18 ||
    packet[0] !== PACKET_MAGIC[0] ||
    packet[1] !== PACKET_MAGIC[1] ||
    packet[2] !== PACKET_MAGIC[2]
  ) {
    throw new Error('Поврежден или не распознан заголовок файла .msync');
  }
  const iv = packet.slice(3, 15);
  const cipher = packet.slice(15);
  const key = await importAesKey(keyB64);
  let plainBuf: ArrayBuffer;
  try {
    plainBuf = await globalThis.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      key,
      cipher.buffer.slice(cipher.byteOffset, cipher.byteOffset + cipher.byteLength) as ArrayBuffer
    );
  } catch {
    throw new Error(
      'KEY_MISMATCH: Ключ AES-256 не подходит к пакету в канале (отсканируйте актуальный QR с другого устройства)'
    );
  }
  const raw = await decompressPayload(new Uint8Array(plainBuf));
  let parsed: any;
  try {
    parsed = JSON.parse(textDecoder.decode(raw));
  } catch {
    throw new Error('Повреждена JSON-структура пакета синхронизации.');
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Некорректная структура пакета синхронизации.');
  }
  return parsed as SyncSnapshotPayload;
}

async function computeSnapshotDigest(snapshot: SyncSnapshotPayload): Promise<string> {
  const stable = { ...snapshot, exportedAt: '' };
  const bytes = textEncoder.encode(JSON.stringify(stable));
  const hashBuf = await globalThis.crypto.subtle.digest(
    'SHA-256',
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
  );
  return Array.from(new Uint8Array(hashBuf), (b) => b.toString(16).padStart(2, '0')).join('');
}

async function tgCall(token: string, method: string, body?: Record<string, any>): Promise<any> {
  const url = `https://api.telegram.org/bot${token.trim()}/${method}`;

  if (registeredNativeHttp) {
    const res = await registeredNativeHttp.request({
      url,
      method: body ? 'POST' : 'GET',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      data: body ?? undefined,
      responseType: 'json',
      connectTimeout: 15000,
      readTimeout: 25000,
    });
    const json = typeof res.data === 'string' ? JSON.parse(res.data) : res.data;
    if (!json?.ok) {
      throw new Error(`[${method}] ${json?.description || `Telegram HTTP ${res.status}`}`);
    }
    return json.result;
  }

  const res = await fetch(
    url,
    body
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(25000),
        }
      : { signal: AbortSignal.timeout(25000) }
  );
  const json = (await res.json()) as any;
  if (!json?.ok) {
    throw new Error(`[${method}] ${json?.description || `Telegram HTTP ${res.status}`}`);
  }
  return json.result;
}

async function tgUploadDocument(
  token: string,
  chatId: string,
  fileName: string,
  packet: Uint8Array,
  caption: string
): Promise<any> {
  const url = `https://api.telegram.org/bot${token.trim()}/sendDocument`;

  if (registeredNativeHttp) {
    const res = await registeredNativeHttp.request({
      url,
      method: 'POST',
      headers: { 'Content-Type': 'multipart/form-data' },
      dataType: 'formData',
      data: [
        { type: 'string', key: 'chat_id', value: chatId },
        { type: 'string', key: 'caption', value: caption },
        { type: 'string', key: 'disable_notification', value: 'true' },
        {
          type: 'base64File',
          key: 'document',
          value: toBase64(packet),
          fileName,
          contentType: 'application/octet-stream',
        },
      ],
      responseType: 'json',
      connectTimeout: 15000,
      readTimeout: 30000,
    });
    const json = typeof res.data === 'string' ? JSON.parse(res.data) : res.data;
    if (!json?.ok) {
      throw new Error(`[sendDocument] ${json?.description || `Telegram HTTP ${res.status}`}`);
    }
    return json.result;
  }

  const form = new FormData();
  form.append('chat_id', chatId);
  form.append(
    'document',
    new Blob(
      [packet.buffer.slice(packet.byteOffset, packet.byteOffset + packet.byteLength) as ArrayBuffer],
      { type: 'application/octet-stream' }
    ),
    fileName
  );
  form.append('caption', caption);
  form.append('disable_notification', 'true');

  const res = await fetch(url, { method: 'POST', body: form, signal: AbortSignal.timeout(35000) });
  const json = (await res.json()) as any;
  if (!json?.ok) {
    throw new Error(`[sendDocument] ${json?.description || `Telegram HTTP ${res.status}`}`);
  }
  return json.result;
}

async function tgDownloadBinary(token: string, filePath: string): Promise<Uint8Array> {
  const url = `https://api.telegram.org/file/bot${token.trim()}/${filePath}`;

  if (registeredNativeHttp) {
    const res = await registeredNativeHttp.request({
      url,
      method: 'GET',
      responseType: 'arraybuffer',
      connectTimeout: 15000,
      readTimeout: 30000,
    });
    if (res.status < 200 || res.status >= 300) {
      throw new Error(`[dlFile] HTTP ${res.status}`);
    }
    if (typeof res.data === 'string') {
      return fromBase64(res.data);
    }
    if (res.data instanceof ArrayBuffer) {
      return new Uint8Array(res.data);
    }
    if (ArrayBuffer.isView(res.data)) {
      return new Uint8Array(res.data.buffer, res.data.byteOffset, res.data.byteLength);
    }
    throw new Error('[dlFile] Неожиданный формат бинарного ответа');
  }

  const dlRes = await fetch(url, { signal: AbortSignal.timeout(35000) });
  if (!dlRes.ok) throw new Error(`[dlFile] HTTP ${dlRes.status}`);
  return new Uint8Array(await dlRes.arrayBuffer());
}

export async function discoverTelegramChannels(botToken: string): Promise<{
  ok: boolean;
  botUsername?: string;
  channels: TelegramChannelInfo[];
  error?: string;
}> {
  const tok = botToken.trim();
  if (!tok) {
    return { ok: false, channels: [], error: 'Введите токен бота из @BotFather.' };
  }
  try {
    const me = await tgCall(tok, 'getMe');
    const updates = (await tgCall(tok, 'getUpdates', {
      limit: 100,
      timeout: 0,
      allowed_updates: ['channel_post', 'edited_channel_post', 'my_chat_member', 'message'],
    })) as any[];

    const chatMap = new Map<string, TelegramChannelInfo>();
    for (const u of updates || []) {
      const obj = u.channel_post || u.edited_channel_post || u.my_chat_member || u.message;
      const chat = obj?.chat;
      if (!chat || (chat.type !== 'channel' && chat.type !== 'supergroup')) continue;
      const idStr = String(chat.id);
      const title = String(chat.title || idStr);
      let roleGuess: 'PC' | 'ANDROID' | undefined;
      if (/android|phone|mob|тел|смарт/i.test(title)) roleGuess = 'ANDROID';
      else if (/pc|desktop|пк|комп|win/i.test(title)) roleGuess = 'PC';
      chatMap.set(idStr, { id: idStr, title, roleGuess });
    }

    return {
      ok: true,
      botUsername: me?.username,
      channels: Array.from(chatMap.values()),
    };
  } catch (err: any) {
    return {
      ok: false,
      channels: [],
      error: err?.message || 'Не удалось связаться с Telegram API',
    };
  }
}

export function buildPairingPayload(db: SqliteDatabase): {
  payload: string;
  secretKey: string;
} {
  let settings = getSettings(db);
  if (!settings.sync_secret_key) {
    const freshKey = generateSyncSecretKey();
    settings = updateSettings(db, { sync_secret_key: freshKey });
  }
  if (
    !settings.sync_tg_bot_token.trim() ||
    !settings.sync_tg_pc_channel_id.trim() ||
    !settings.sync_tg_android_channel_id.trim()
  ) {
    throw new Error('Сначала заполните токен бота и ID обоих каналов (PC и ANDROID).');
  }
  const obj = {
    v: 1,
    t: settings.sync_tg_bot_token.trim(),
    pc: settings.sync_tg_pc_channel_id.trim(),
    an: settings.sync_tg_android_channel_id.trim(),
    k: settings.sync_secret_key.trim(),
  };
  return {
    payload: `msync1:${toBase64Url(JSON.stringify(obj))}`,
    secretKey: settings.sync_secret_key,
  };
}

export async function generatePairingQrDataUrl(db: SqliteDatabase): Promise<{
  payload: string;
  qrDataUrl: string;
}> {
  const { payload } = buildPairingPayload(db);
  const qrDataUrl = await QRCode.toDataURL(payload, {
    width: 440,
    margin: 4,
    errorCorrectionLevel: 'L',
    color: { dark: '#000000', light: '#FFFFFF' },
  });
  return { payload, qrDataUrl };
}

export function importPairingPayload(db: SqliteDatabase, rawPayload: string): AppSettings {
  const trimmed = rawPayload.trim();
  if (!trimmed.startsWith('msync1:')) {
    throw new Error('Неверный формат QR-кода подключения (ожидается msync1:...).');
  }
  let parsed: any;
  try {
    parsed = JSON.parse(fromBase64Url(trimmed.slice('msync1:'.length)));
  } catch {
    throw new Error('Не удалось расшифровать строку подключения msync1.');
  }
  if (!parsed || parsed.v !== 1 || !parsed.t || !parsed.pc || !parsed.an || !parsed.k) {
    throw new Error('Код подключения неполный или поврежден.');
  }
  const token = String(parsed.t).trim();
  const pcChan = String(parsed.pc).trim();
  const anChan = String(parsed.an).trim();
  const secretKey = String(parsed.k).trim();
  if (pcChan === anChan) {
    throw new Error('Каналы PC и ANDROID в коде подключения совпадают.');
  }
  let decodedKey: Uint8Array;
  try {
    decodedKey = fromBase64(secretKey);
  } catch {
    throw new Error('Ключ шифрования в QR-коде поврежден.');
  }
  if (decodedKey.byteLength !== 32) {
    throw new Error('Некорректная длина ключа AES-256 в QR-коде.');
  }

  const updated = updateSettings(db, {
    sync_tg_bot_token: token,
    sync_tg_pc_channel_id: pcChan,
    sync_tg_android_channel_id: anChan,
    sync_secret_key: secretKey,
    sync_last_remote_file_id: '',
  });
  db.prepare(
    "INSERT INTO settings (key, value) VALUES ('sync_last_local_hash', '') ON CONFLICT(key) DO UPDATE SET value = ''"
  ).run();
  db.prepare(
    "INSERT INTO settings (key, value) VALUES ('settings_updated_at', '1970-01-01T00:00:00.000Z') ON CONFLICT(key) DO UPDATE SET value = '1970-01-01T00:00:00.000Z'"
  ).run();
  return updated;
}

let syncInFlight: Promise<SyncRunResult> | null = null;

export async function syncWithTelegram(
  db: SqliteDatabase,
  reason: 'MANUAL' | 'AUTO' | 'STARTUP' = 'MANUAL'
): Promise<SyncRunResult> {
  if (syncInFlight) {
    if (reason !== 'MANUAL') return syncInFlight;
    await syncInFlight.catch(() => undefined);
  }
  syncInFlight = runSyncInternal(db, reason).finally(() => {
    syncInFlight = null;
  });
  return syncInFlight;
}

async function runSyncInternal(
  db: SqliteDatabase,
  reason: 'MANUAL' | 'AUTO' | 'STARTUP'
): Promise<SyncRunResult> {
  const settings = getSettings(db);
  const nowIso = new Date().toISOString();

  const token = settings.sync_tg_bot_token.trim();
  const pcChan = settings.sync_tg_pc_channel_id.trim();
  const anChan = settings.sync_tg_android_channel_id.trim();
  const secretKey = settings.sync_secret_key.trim();

  if (!token || !pcChan || !anChan || !secretKey) {
    const status = 'НЕ НАСТРОЕНО';
    updateSettings(db, { sync_last_status: status });
    return { ok: false, status, syncedAt: nowIso, pulledCount: 0, pushed: false, error: status };
  }

  if (pcChan === anChan) {
    const errMsg = 'Укажите разные каналы для MONOLITH PC и MONOLITH ANDROID';
    updateSettings(db, { sync_last_status: `ОШИБКА: ${errMsg}` });
    return { ok: false, status: 'ОШИБКА', syncedAt: nowIso, pulledCount: 0, pushed: false, error: errMsg };
  }

  const readChannel = settings.sync_role === 'PC' ? anChan : pcChan;
  const writeChannel = settings.sync_role === 'PC' ? pcChan : anChan;

  let pulledCount = 0;
  let pushed = false;
  let pullWarning: string | undefined;

  try {
    // 1. PULL latest pinned .msync packet from remote device's channel
    try {
      const chatInfo = await tgCall(token, 'getChat', { chat_id: readChannel });
      const pinnedDoc = chatInfo?.pinned_message?.document;
      const remoteFileId = pinnedDoc?.file_id ? String(pinnedDoc.file_id) : '';

      if (remoteFileId && remoteFileId !== settings.sync_last_remote_file_id) {
        const fileMeta = await tgCall(token, 'getFile', { file_id: remoteFileId });
        const filePath = fileMeta?.file_path;
        if (!filePath) throw new Error('Telegram не вернул file_path для скачивания');
        const buf = await tgDownloadBinary(token, filePath);
        const remoteSnapshot = await decryptSnapshot(buf, secretKey);
        if (remoteSnapshot.sourceDeviceId === settings.sync_device_id) {
          throw new Error(
            'Каналы PC и ANDROID перепутаны местами (устройство прочитало свой же пакет)'
          );
        }
        pulledCount = mergeSyncSnapshot(db, remoteSnapshot);
        updateSettings(db, { sync_last_remote_file_id: remoteFileId });
      }
    } catch (pullErr: any) {
      const msg = String(pullErr?.message || '');
      if (msg.startsWith('KEY_MISMATCH:')) {
        pullWarning =
          reason === 'MANUAL'
            ? 'На втором устройстве старый ключ шифрования — наш актуальный пакет отправлен в Telegram. Покажите QR на этом устройстве и отсканируйте на втором.'
            : 'Ключ шифрования на втором устройстве не совпадает. Покажите QR и отсканируйте повторно.';
      } else {
        throw pullErr;
      }
    }

    // 2. PUSH local snapshot if state changed (never auto-overwrite peer channel on background KEY_MISMATCH)
    const snapshot = buildSyncSnapshot(db);
    const localDigest = await computeSnapshotDigest(snapshot);
    const lastLocalHash = (
      db.prepare("SELECT value FROM settings WHERE key = 'sync_last_local_hash'").get() as
        | { value: string }
        | undefined
    )?.value || '';

    const shouldPush =
      (reason === 'MANUAL' && Boolean(pullWarning)) ||
      (!pullWarning && (localDigest !== lastLocalHash || !lastLocalHash || reason === 'MANUAL'));

    if (shouldPush) {
      const packet = await encryptSnapshot(snapshot, secretKey);
      const sentMsg = await tgUploadDocument(
        token,
        writeChannel,
        `monolith-${settings.sync_role.toLowerCase()}.msync`,
        packet,
        `MONOLITH ${settings.sync_role} · ${nowIso}`
      );
      if (sentMsg?.message_id) {
        await tgCall(token, 'pinChatMessage', {
          chat_id: writeChannel,
          message_id: sentMsg.message_id,
          disable_notification: true,
        });
      }
      db.prepare(
        "INSERT INTO settings (key, value) VALUES ('sync_last_local_hash', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
      ).run(localDigest);
      pushed = true;
    }

    if (pullWarning && !pushed) {
      const mismatchStatus = 'ОШИБКА КЛЮЧА · ОТСКАНИРУЙТЕ QR';
      updateSettings(db, { sync_last_status: mismatchStatus });
      return {
        ok: false,
        status: mismatchStatus,
        syncedAt: nowIso,
        pulledCount,
        pushed: false,
        error: pullWarning,
      };
    }

    const statusMsg = pullWarning
      ? 'ОТПРАВЛЕНО · ЖДЁТ QR НА 2-М УСТРОЙСТВЕ'
      : pulledCount > 0 && pushed
      ? `СИНХРОНИЗИРОВАНО (↓${pulledCount} · ↑)`
      : pulledCount > 0
      ? `ПОЛУЧЕНО ИЗМЕНЕНИЙ: ${pulledCount}`
      : pushed
      ? 'ОТПРАВЛЕНО В TELEGRAM'
      : 'АКТУАЛЬНО';

    updateSettings(db, { sync_last_at: nowIso, sync_last_status: statusMsg });
    return {
      ok: true,
      status: statusMsg,
      syncedAt: nowIso,
      pulledCount,
      pushed,
      error: pullWarning,
    };
  } catch (err: any) {
    const errMsg = err?.message || 'Ошибка синхронизации';
    updateSettings(db, { sync_last_status: `ОШИБКА: ${errMsg.slice(0, 80)}` });
    return {
      ok: false,
      status: `ОШИБКА`,
      syncedAt: nowIso,
      pulledCount,
      pushed,
      error: errMsg,
    };
  }
}
