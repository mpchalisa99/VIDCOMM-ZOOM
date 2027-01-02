/**
 * ============================================================================
 * FILE BACKEND: api/token.js (Vercel Serverless Function & Express Route)
 * TACTICAL VIDCOMM DISKOMLEKAU - LiveKit Access Token Generator & Auto-Lock
 * ============================================================================
 */

import { AccessToken, RoomServiceClient } from 'livekit-server-sdk';
import {
  CHANNEL_TO_LETTER,
  buildChannelRoomName,
  extractChannelFromRoomName,
  generateSessionKey,
  isRoomEffectivelyLocked,
  normalizeChannel,
  normalizeSessionKey,
  parseRoomMetadata,
  safeCompareKeys,
  setPublicCorsHeaders,
  toLiveKitHttpUrl,
} from './_channelUtils.js';

export default async function handler(req, res) {
  setPublicCorsHeaders(res);
  res.setHeader('Cache-Control', 'no-store, max-age=0');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST' && req.method !== 'GET') {
    return res.status(405).json({
      error: 'Method Not Allowed. Gunakan metode HTTP POST atau GET.',
    });
  }

  try {
    const source = req.method === 'GET' ? req.query : req.body || {};
    const {
      roomName,
      participantName,
      displayName,
      metadata,
      sandi,
      pwd,
      channel: rawChannel,
      sessionKey: rawSessionKey,
      key: rawKey,
      joinCode: rawJoinCode,
    } = source;

    if (!roomName || !participantName) {
      return res.status(400).json({
        error: 'Parameter roomName (Nama Room) dan participantName (Callsign) wajib diisi.',
      });
    }

    const providedSandi = String(sandi ?? pwd ?? '').trim();
    if (!providedSandi) {
      return res.status(401).json({
        error: 'Sandi Gabung operasi wajib diisi.',
      });
    }

    if (
      process.env.VTC_JOIN_PASSWORD &&
      providedSandi.toLowerCase() !== process.env.VTC_JOIN_PASSWORD.trim().toLowerCase()
    ) {
      return res.status(401).json({
        error: 'Sandi Gabung tidak valid.',
      });
    }

    const apiKey = process.env.LIVEKIT_API_KEY || process.env.VITE_LIVEKIT_API_KEY;
    const apiSecret = process.env.LIVEKIT_API_SECRET || process.env.VITE_LIVEKIT_API_SECRET;
    const livekitUrl = process.env.LIVEKIT_URL || process.env.VITE_LIVEKIT_URL || '';

    if (!apiKey || !apiSecret) {
      return res.status(500).json({
        error:
          'Server belum memiliki konfigurasi LIVEKIT_API_KEY dan LIVEKIT_API_SECRET di Environment Variables.',
        missingCredentials: true,
      });
    }

    const cleanIdentity = String(participantName).trim().slice(0, 80);
    const initialName = displayName ? String(displayName).trim().slice(0, 80) : cleanIdentity;
    const initialMetadata = metadata ? String(metadata) : undefined;
    const providedSessionKey = normalizeSessionKey(rawSessionKey ?? rawKey ?? rawJoinCode);
    const providedJoinCode = normalizeSessionKey(rawJoinCode);

    // Normalisasi channel fonetik militer (ALPHA..HOTEL) jika disertakan atau terdeteksi pada nama room
    const explicitChannel = rawChannel !== undefined && rawChannel !== '' ? normalizeChannel(rawChannel) : '';
    if (rawChannel && !explicitChannel) {
      return res.status(400).json({
        error: 'Channel tidak valid. Pilih salah satu dari ALPHA hingga HOTEL.',
      });
    }

    const resolvedChannel = explicitChannel || extractChannelFromRoomName(roomName);
    let finalRoomName = resolvedChannel
      ? buildChannelRoomName(resolvedChannel, roomName)
      : String(roomName).trim();

    let sessionKeyToReturn = '';
    let isHost = false;
    let isLocked = false;

    // Auto-Lock Channel via LiveKit RoomServiceClient bila URL tersedia
    if (resolvedChannel && livekitUrl) {
      try {
        const httpUrl = toLiveKitHttpUrl(livekitUrl);
        const roomService = new RoomServiceClient(httpUrl, apiKey, apiSecret);
        const allRooms = await roomService.listRooms();
        const now = Date.now();

        const lockedChannelRooms = (allRooms || []).filter(
          (r) => extractChannelFromRoomName(r?.name) === resolvedChannel && isRoomEffectivelyLocked(r, now)
        );

        if (lockedChannelRooms.length > 0) {
          // Cari room aktif yang cocok dengan key undangan (atau ambil room terkunci pertama di channel)
          let matchedRoom = null;
          if (providedSessionKey) {
            matchedRoom = lockedChannelRooms.find((r) => {
              const meta = parseRoomMetadata(r?.metadata);
              return meta.sessionKey && safeCompareKeys(providedSessionKey, meta.sessionKey);
            });
          }

          if (!matchedRoom) {
            return res.status(403).json({
              error: 'Key salah atau belum diisi.',
              channelLocked: true,
              invalidKey: true,
              channel: resolvedChannel,
            });
          }

          const matchedMeta = parseRoomMetadata(matchedRoom.metadata);
          finalRoomName = matchedRoom.name;
          sessionKeyToReturn = normalizeSessionKey(matchedMeta.sessionKey || providedSessionKey);
          isHost = Boolean(matchedMeta.hostIdentity && matchedMeta.hostIdentity === cleanIdentity);
          isLocked = true;
        } else {
          // Channel TERSEDIA -> pengguna pertama menjadi Host & channel otomatis dikunci
          const channelLetter = CHANNEL_TO_LETTER[resolvedChannel] || 'A';
          const candidateKey = providedJoinCode || providedSessionKey;
          if (/^[A-H]\d{3}$/.test(candidateKey) && candidateKey[0] === channelLetter) {
            sessionKeyToReturn = candidateKey;
          } else if (/^\d{3}$/.test(candidateKey)) {
            sessionKeyToReturn = `${channelLetter}${candidateKey}`;
          } else {
            sessionKeyToReturn = generateSessionKey(resolvedChannel);
          }
          isHost = true;
          isLocked = true;

          const lockMetadata = JSON.stringify({
            channel: resolvedChannel,
            locked: true,
            sessionKey: sessionKeyToReturn,
            lockedAt: now,
            hostIdentity: cleanIdentity,
          });

          const existingEmptyRoom = (allRooms || []).find((r) => r?.name === finalRoomName);
          if (existingEmptyRoom) {
            await roomService.updateRoomMetadata(finalRoomName, lockMetadata);
          } else {
            await roomService.createRoom({
              name: finalRoomName,
              emptyTimeout: 60,
              metadata: lockMetadata,
            });
          }
        }
      } catch (lockErr) {
        console.warn('[CHANNEL AUTO-LOCK NOTICE]:', lockErr?.message || lockErr);
        // Jika gagal memeriksa metadata karena error transien, hanya lanjut jika tidak ada konflik
        if (!sessionKeyToReturn) {
          sessionKeyToReturn =
            providedJoinCode || providedSessionKey || generateSessionKey(resolvedChannel);
          isHost = !providedSessionKey && !providedJoinCode;
          isLocked = true;
        }
      }
    }

    const at = new AccessToken(apiKey, apiSecret, {
      identity: cleanIdentity,
      name: initialName,
      metadata: initialMetadata,
      ttl: '6h',
    });

    at.addGrant({
      roomJoin: true,
      room: finalRoomName,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
      canUpdateOwnMetadata: true,
    });

    const token = await at.toJwt();

    return res.status(200).json({
      token,
      serverUrl: livekitUrl,
      roomName: finalRoomName,
      participantName: cleanIdentity,
      channel: resolvedChannel || null,
      sessionKey: sessionKeyToReturn || null,
      isHost,
      locked: isLocked,
    });
  } catch (error) {
    console.error('[TACTICAL VIDCOMM TOKEN ERROR]:', error);
    return res.status(500).json({
      error: 'Gagal membuat AccessToken LiveKit dari livekit-server-sdk.',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
}
