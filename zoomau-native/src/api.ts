import {
  CHANNEL_STATUS_ENDPOINT,
  LIVEKIT_SERVER_URL,
  TOKEN_ENDPOINT,
  type PhoneticChannel,
  normalizeSessionKey,
} from './constants';

export interface ChannelStatusInfo {
  channel: PhoneticChannel;
  label: string;
  locked: boolean;
  status: 'TERSEDIA' | 'TERKUNCI / DIPAKAI';
  numParticipants: number;
  activeRoomsCount: number;
}

export type ChannelStatusMap = Partial<Record<PhoneticChannel, ChannelStatusInfo>>;

export interface LiveKitTokenResponse {
  token: string;
  serverUrl: string;
  roomName: string;
  participantName: string;
  channel: PhoneticChannel | null;
  sessionKey: string;
  isHost: boolean;
  locked: boolean;
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = 12000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchChannelStatuses(): Promise<{
  channels: ChannelStatusMap;
  updatedAt?: string;
}> {
  const res = await fetchWithTimeout(
    CHANNEL_STATUS_ENDPOINT,
    {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'Cache-Control': 'no-cache',
      },
    },
    10000
  );

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Gagal memeriksa status channel (HTTP ${res.status}).`);
  }

  return {
    channels: (data?.channels || {}) as ChannelStatusMap,
    updatedAt: data?.updatedAt,
  };
}

export async function requestLiveKitToken(params: {
  roomName: string;
  participantName: string;
  sandi: string;
  channel: PhoneticChannel;
  sessionKey?: string;
  joinCode?: string;
}): Promise<LiveKitTokenResponse> {
  const cleanKey = normalizeSessionKey(params.sessionKey);
  const cleanJoinCode = normalizeSessionKey(params.joinCode);
  const payload = {
    roomName: params.roomName.trim(),
    participantName: params.participantName.trim(),
    displayName: params.participantName.trim(),
    sandi: params.sandi.trim(),
    channel: params.channel,
    sessionKey: cleanKey || undefined,
    key: cleanKey || undefined,
    joinCode: cleanJoinCode || undefined,
  };

  const res = await fetchWithTimeout(
    TOKEN_ENDPOINT,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
    },
    15000
  );

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 403 || data?.invalidKey) {
      throw new Error(data?.error || 'Kode rapat salah atau belum sesuai.');
    }
    if (res.status === 401) {
      throw new Error(data?.error || 'Sandi Gabung tidak valid.');
    }
    throw new Error(data?.error || `Gagal mengambil token rapat (HTTP ${res.status}).`);
  }

  if (!data?.token) {
    throw new Error('Server tidak mengembalikan token LiveKit yang valid.');
  }

  return {
    token: String(data.token),
    serverUrl: String(data.serverUrl || LIVEKIT_SERVER_URL),
    roomName: String(data.roomName || params.roomName),
    participantName: String(data.participantName || params.participantName),
    channel: (data.channel as PhoneticChannel) || params.channel,
    sessionKey: normalizeSessionKey(data.sessionKey || cleanJoinCode || cleanKey),
    isHost: Boolean(data.isHost),
    locked: Boolean(data.locked),
  };
}
