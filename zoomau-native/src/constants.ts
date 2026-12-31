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
  if (params.room) query.set('room', params.room.trim());
  if (params.channel) query.set('channel', params.channel);
  const cleanKey = normalizeSessionKey(params.sessionKey);
  if (cleanKey) query.set('key', cleanKey);
  if (params.sandi) query.set('sandi', params.sandi.trim());
  return `${API_BASE_URL}/?${query.toString()}`;
}

export function buildShareMessageText(params: {
  channel: PhoneticChannel;
  sessionKey?: string;
}): string {
  const namaChannel = params.channel.toUpperCase();
  const cleanKey = normalizeSessionKey(params.sessionKey);
  return cleanKey
    ? `Silakan bergabung ke rapat ZoomAU (Channel: ${namaChannel}, Key: ${cleanKey}).`
    : `Silakan bergabung ke rapat ZoomAU (Channel: ${namaChannel}).`;
}

export function buildFullShareMessage(params: {
  room: string;
  channel: PhoneticChannel;
  sessionKey?: string;
  sandi?: string;
}): { url: string; text: string; fullMessage: string } {
  const url = buildInviteUrl(params);
  const text = buildShareMessageText({
    channel: params.channel,
    sessionKey: params.sessionKey,
  });
  return {
    url,
    text,
    fullMessage: `${text} Klik tautan: ${url}`,
  };
}
