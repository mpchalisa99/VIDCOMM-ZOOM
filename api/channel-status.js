/**
 * ============================================================================
 * FILE BACKEND: api/channel-status.js (Vercel Serverless Function & Express Route)
 * TACTICAL VIDCOMM DISKOMLEKAU - Real-Time Phonetic Channel Lock Status
 * ============================================================================
 */

import { RoomServiceClient } from 'livekit-server-sdk';
import {
  PHONETIC_CHANNELS,
  extractChannelFromRoomName,
  isRoomEffectivelyLocked,
  setPublicCorsHeaders,
  toLiveKitHttpUrl,
} from './_channelUtils.js';

export default async function handler(req, res) {
  setPublicCorsHeaders(res);
  res.setHeader('Cache-Control', 'no-store, max-age=0');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({
      error: 'Method Not Allowed. Gunakan metode HTTP GET.',
    });
  }

  const apiKey = process.env.LIVEKIT_API_KEY || process.env.VITE_LIVEKIT_API_KEY;
  const apiSecret = process.env.LIVEKIT_API_SECRET || process.env.VITE_LIVEKIT_API_SECRET;
  const livekitUrl = process.env.LIVEKIT_URL || process.env.VITE_LIVEKIT_URL || '';

  if (!apiKey || !apiSecret || !livekitUrl) {
    return res.status(500).json({
      error:
        'Server belum memiliki konfigurasi LIVEKIT_API_KEY, LIVEKIT_API_SECRET, atau LIVEKIT_URL.',
      missingCredentials: true,
    });
  }

  try {
    const httpUrl = toLiveKitHttpUrl(livekitUrl);
    const roomService = new RoomServiceClient(httpUrl, apiKey, apiSecret);
    const rooms = await roomService.listRooms();
    const now = Date.now();

    const channels = {};
    for (const ch of PHONETIC_CHANNELS) {
      channels[ch] = {
        channel: ch,
        label: ch.toUpperCase(),
        locked: false,
        status: 'TERSEDIA',
        numParticipants: 0,
        activeRoomsCount: 0,
      };
    }

    for (const room of rooms || []) {
      const ch = extractChannelFromRoomName(room?.name);
      if (!ch || !channels[ch]) continue;

      const participants = Number(room?.numParticipants || 0);
      const locked = isRoomEffectivelyLocked(room, now);

      if (locked) {
        channels[ch].locked = true;
        channels[ch].status = 'TERKUNCI / DIPAKAI';
        channels[ch].numParticipants += participants;
        channels[ch].activeRoomsCount += 1;
      }
    }

    return res.status(200).json({
      channels,
      updatedAt: new Date(now).toISOString(),
    });
  } catch (error) {
    console.error('[CHANNEL STATUS ERROR]:', error);
    return res.status(500).json({
      error: 'Gagal membaca status channel aktif dari server LiveKit.',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
}
