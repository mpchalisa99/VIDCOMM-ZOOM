/**
 * ============================================================================
 * FILE BACKEND HELPER: api/_channelUtils.js
 * Utilitas Channel Fonetik Militer & Auto-Lock Session Key (Server-Only)
 * ============================================================================
 */

import crypto from 'crypto';

export const PHONETIC_CHANNELS = [
  'alpha',
  'bravo',
  'charlie',
  'delta',
  'echo',
  'foxtrot',
  'golf',
  'hotel',
];

// Grace period singkat (15 detik) agar Host yang baru menerima token tidak ter-race sebelum WS join
export const LOCK_GRACE_PERIOD_MS = 15000;

export function normalizeChannel(raw) {
  const value = String(raw || '')
    .trim()
    .toLowerCase();
  return PHONETIC_CHANNELS.includes(value) ? value : '';
}

export function slugifyRoomSegment(raw) {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

export function buildChannelRoomName(channel, rawRoom) {
  const cleanChannel = normalizeChannel(channel);
  const cleanSlug = slugifyRoomSegment(rawRoom) || 'utama';
  if (!cleanChannel) return cleanSlug;
  if (cleanSlug === cleanChannel || cleanSlug.startsWith(`${cleanChannel}-`)) {
    return cleanSlug;
  }
  return `${cleanChannel}-${cleanSlug}`;
}

export function extractChannelFromRoomName(roomName) {
  const lower = String(roomName || '')
    .trim()
    .toLowerCase();
  for (const ch of PHONETIC_CHANNELS) {
    if (lower === ch || lower.startsWith(`${ch}-`)) {
      return ch;
    }
  }
  return '';
}

export function toLiveKitHttpUrl(livekitUrl) {
  const raw = String(livekitUrl || '').trim();
  if (!raw) return '';
  if (raw.startsWith('wss://')) return `https://${raw.slice(6)}`;
  if (raw.startsWith('ws://')) return `http://${raw.slice(5)}`;
  return raw;
}

export function parseRoomMetadata(metadata) {
  if (!metadata || typeof metadata !== 'string') return {};
  try {
    const parsed = JSON.parse(metadata);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function isRoomEffectivelyLocked(room, now = Date.now()) {
  if (!room) return false;
  if (Number(room.numParticipants || 0) > 0) return true;
  const meta = parseRoomMetadata(room.metadata);
  const lockedAt = Number(meta.lockedAt || 0);
  if (meta.locked && lockedAt > 0 && now - lockedAt < LOCK_GRACE_PERIOD_MS) {
    return true;
  }
  return false;
}

const SESSION_KEY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const CHANNEL_TO_LETTER = {
  alpha: 'A',
  bravo: 'B',
  charlie: 'C',
  delta: 'D',
  echo: 'E',
  foxtrot: 'F',
  golf: 'G',
  hotel: 'H',
};

export function generateSessionKey(channel) {
  const cleanChannel = normalizeChannel(channel);
  if (cleanChannel && CHANNEL_TO_LETTER[cleanChannel]) {
    const num = crypto.randomInt(100, 1000);
    return `${CHANNEL_TO_LETTER[cleanChannel]}${num}`;
  }
  let key = '';
  for (let i = 0; i < 6; i++) {
    key += SESSION_KEY_ALPHABET[crypto.randomInt(0, SESSION_KEY_ALPHABET.length)];
  }
  return key;
}

export function normalizeSessionKey(raw) {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

function timingSafeStringEq(strA, strB) {
  if (!strA || !strB) return false;
  const bufA = Buffer.from(strA, 'utf8');
  const bufB = Buffer.from(strB, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function safeCompareKeys(a, b) {
  const strA = normalizeSessionKey(a);
  const strB = normalizeSessionKey(b);
  if (!strA || !strB) return false;
  if (timingSafeStringEq(strA, strB)) return true;

  // Kompatibilitas 4 karakter ([A-H]482) dengan 3 angka validasi (482)
  const shortA = strA.match(/^([A-H])(\d{3})$/);
  const shortB = strB.match(/^([A-H])(\d{3})$/);
  if (shortA && /^\d{3}$/.test(strB)) {
    return timingSafeStringEq(shortA[2], strB);
  }
  if (shortB && /^\d{3}$/.test(strA)) {
    return timingSafeStringEq(strA, shortB[2]);
  }
  return false;
}

export function setPublicCorsHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}
