export const API_BASE_URL = 'https://vidcomm-zoom.vercel.app';
export const TOKEN_ENDPOINT = `${API_BASE_URL}/api/livekit-token`;
export const CHANNEL_STATUS_ENDPOINT = `${API_BASE_URL}/api/channel-status`;
export const LIVEKIT_SERVER_URL = 'wss://zoom-diskomlek-1fm77w0s.livekit.cloud';

export const DEFAULT_ROOM_NAME = 'yes';
export const DEFAULT_SANDI = 'yes';

export const PHONETIC_CHANNELS = [
  'alpha',
  'bravo',
  'charlie',
  'delta',
  'echo',
  'foxtrot',
  'golf',
  'hotel',
] as const;

export type PhoneticChannel = (typeof PHONETIC_CHANNELS)[number];

export const STORAGE_KEYS = {
  theme: 'zoomau_native_theme',
  callsign: 'zoomau_native_callsign',
  roomName: 'zoomau_native_room_name',
  sandi: 'zoomau_native_sandi',
  lastChannel: 'zoomau_native_last_channel',
  sessionKeyPrefix: 'zoomau_session_',
} as const;

export function getSessionKeyStorageKey(channel: PhoneticChannel): string {
  return `${STORAGE_KEYS.sessionKeyPrefix}${channel}`;
}

export const CHANNEL_TO_LETTER: Record<PhoneticChannel, string> = {
  alpha: 'A',
  bravo: 'B',
  charlie: 'C',
  delta: 'D',
  echo: 'E',
  foxtrot: 'F',
  golf: 'G',
  hotel: 'H',
};

export const CHANNEL_LETTER_MAP: Record<string, PhoneticChannel> = {
  A: 'alpha',
  B: 'bravo',
  C: 'charlie',
  D: 'delta',
  E: 'echo',
  F: 'foxtrot',
  G: 'golf',
  H: 'hotel',
};

export interface ParsedJoinCode {
  code: string;
  channel: PhoneticChannel | '';
  digits: string;
  isShortCode: boolean;
  isComplete: boolean;
}

export function normalizeChannel(raw: unknown): PhoneticChannel | '' {
  const value = String(raw || '').trim().toLowerCase();
  return (PHONETIC_CHANNELS as readonly string[]).includes(value)
    ? (value as PhoneticChannel)
    : '';
}

export function normalizeSessionKey(raw: unknown): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
}

/**
 * Buat kode rapat 4 karakter sederhana tanpa tanda strip: [A-H][100-999]
 * Contoh: "A482", "B105", "C739"
 */
export function generateShortJoinCode(channel: PhoneticChannel): string {
  const letter = CHANNEL_TO_LETTER[channel] || 'A';
  const num = Math.floor(100 + Math.random() * 900);
  return `${letter}${num}`;
}

/**
 * Parse kode rapat dari input pengguna (huruf kecil otomatis jadi huruf besar, strip dihapus).
 * - Format utama: 4 karakter [A-H][3 angka], contoh "A482" -> channel "alpha", digits "482"
 * - Tetap menerima kode lama 6 karakter (mis. "K7M2P9") sebagai fallback kompatibilitas.
 */
export function parseJoinCode(raw: unknown): ParsedJoinCode {
  const cleaned = normalizeSessionKey(raw);
  if (!cleaned) {
    return { code: '', channel: '', digits: '', isShortCode: false, isComplete: false };
  }

  const firstChar = cleaned[0];
  const mappedChannel = CHANNEL_LETTER_MAP[firstChar] || '';
  const shortMatch = cleaned.match(/^([A-H])(\d{3})$/);
  if (shortMatch) {
    return {
      code: `${shortMatch[1]}${shortMatch[2]}`,
      channel: mappedChannel,
      digits: shortMatch[2],
      isShortCode: true,
      isComplete: true,
    };
  }

  if (mappedChannel && cleaned.length < 4 && /^[A-H]\d*$/.test(cleaned)) {
    return {
      code: cleaned,
      channel: mappedChannel,
      digits: cleaned.slice(1),
      isShortCode: true,
      isComplete: false,
    };
  }

  return {
    code: cleaned,
    channel: '',
    digits: cleaned,
    isShortCode: false,
    isComplete: cleaned.length >= 6,
  };
}

/**
 * Format kode rapat untuk ditampilkan (badge KODE: A482 & pesan Share).
 * Menggabungkan huruf channel jika server hanya mengembalikan 3 angka.
 */
export function formatDisplayJoinCode(
  channel: PhoneticChannel,
  rawKey: unknown
): string {
  const cleaned = normalizeSessionKey(rawKey);
  if (!cleaned) return '';
  if (/^[A-H]\d{3}$/.test(cleaned)) return cleaned;
  if (/^\d{3}$/.test(cleaned)) {
    return `${CHANNEL_TO_LETTER[channel] || 'A'}${cleaned}`;
  }
  return cleaned;
}

export function slugifyRoomSegment(raw: string): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

export function formatChannelRoomName(channel: PhoneticChannel, rawRoom: string): string {
  const slug = slugifyRoomSegment(rawRoom) || 'koordinasi';
  if (slug === channel || slug.startsWith(`${channel}-`)) {
    return slug;
  }
  return `${channel}-${slug}`;
}

export function buildInviteUrl(params: {
  room: string;
  channel: PhoneticChannel;
  sessionKey?: string;
  sandi?: string;
}): string {
  const query = new URLSearchParams();
  const displayCode = formatDisplayJoinCode(params.channel, params.sessionKey);
  const parsed = parseJoinCode(displayCode);

  if (displayCode) query.set('code', displayCode);
  if (params.room) query.set('room', params.room.trim());
  if (params.channel) query.set('channel', params.channel);
  if (parsed.isShortCode && parsed.digits) {
    query.set('key', parsed.digits);
  } else if (displayCode) {
    query.set('key', displayCode);
  }
  if (params.sandi) query.set('sandi', params.sandi.trim());
  return `${API_BASE_URL}/?${query.toString()}`;
}

export function buildShareMessageText(params: {
  channel: PhoneticChannel;
  sessionKey?: string;
}): string {
  const namaChannel = params.channel.toUpperCase();
  const displayCode = formatDisplayJoinCode(params.channel, params.sessionKey);
  return displayCode
    ? `Silakan bergabung ke rapat ZoomAU DISKOMLEKAU. KODE RAPAT: ${displayCode} (Channel ${namaChannel}).`
    : `Silakan bergabung ke rapat ZoomAU DISKOMLEKAU (Channel ${namaChannel}).`;
}

export function buildFullShareMessage(params: {
  room: string;
  channel: PhoneticChannel;
  sessionKey?: string;
  sandi?: string;
}): { url: string; text: string; fullMessage: string; displayCode: string } {
  const url = buildInviteUrl(params);
  const displayCode = formatDisplayJoinCode(params.channel, params.sessionKey);
  const text = buildShareMessageText({
    channel: params.channel,
    sessionKey: displayCode,
  });
  return {
    url,
    text,
    displayCode,
    fullMessage: `${text} Klik tautan: ${url}`,
  };
}
