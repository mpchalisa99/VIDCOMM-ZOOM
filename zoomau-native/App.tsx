import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  Image,
  KeyboardAvoidingView,
  PermissionsAndroid,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import {
  AndroidAudioTypePresets,
  AudioSession,
  LiveKitRoom,
  type TrackReferenceOrPlaceholder,
  VideoTrack,
  isTrackReference,
  useConnectionState,
  useLocalParticipant,
  useParticipants,
  useRoomContext,
  useTracks,
} from '@livekit/react-native';
import { ConnectionState, LocalVideoTrack, RoomEvent, Track } from 'livekit-client';

function encodeUtf8(str: string): Uint8Array {
  const bytes: number[] = [];
  for (let i = 0; i < str.length; i++) {
    let code = str.charCodeAt(i);
    if (code < 0x80) {
      bytes.push(code);
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < str.length) {
      const next = str.charCodeAt(++i);
      code = 0x10000 + (((code & 0x3ff) << 10) | (next & 0x3ff));
      bytes.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 0x3f),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f)
      );
    } else {
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    }
  }
  return new Uint8Array(bytes);
}

function decodeUtf8(bytes: Uint8Array): string {
  let out = '';
  let i = 0;
  while (i < bytes.length) {
    const c = bytes[i++];
    if (c < 0x80) {
      out += String.fromCharCode(c);
    } else if (c >= 0xc0 && c < 0xe0 && i < bytes.length) {
      out += String.fromCharCode(((c & 0x1f) << 6) | (bytes[i++] & 0x3f));
    } else if (c >= 0xe0 && c < 0xf0 && i + 1 < bytes.length) {
      const c2 = bytes[i++];
      const c3 = bytes[i++];
      out += String.fromCharCode(((c & 0x0f) << 12) | ((c2 & 0x3f) << 6) | (c3 & 0x3f));
    } else if (c >= 0xf0 && i + 2 < bytes.length) {
      const c2 = bytes[i++];
      const c3 = bytes[i++];
      const c4 = bytes[i++];
      const cp =
        (((c & 0x07) << 18) | ((c2 & 0x3f) << 12) | ((c3 & 0x3f) << 6) | (c4 & 0x3f)) -
        0x10000;
      out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
    }
  }
  return out;
}

import {
  DEFAULT_ROOM_NAME,
  DEFAULT_SANDI,
  LIVEKIT_SERVER_URL,
  PHONETIC_CHANNELS,
  STORAGE_KEYS,
  type PhoneticChannel,
  formatChannelRoomName,
  formatDisplayJoinCode,
  generateShortJoinCode,
  getSessionKeyStorageKey,
  normalizeChannel,
  normalizeSessionKey,
  parseJoinCode,
} from './src/constants';
import {
  type ChannelStatusMap,
  fetchChannelStatuses,
  requestLiveKitToken,
} from './src/api';
import {
  DEFAULT_THEME_ID,
  FONT_MONO,
  FONT_SANS,
  FONT_SANS_MEDIUM,
  THEMES,
  type ThemeId,
  type ZoomAuTheme,
} from './src/themes';
import {
  type ParticipantItemInfo,
  ParticipantsModal,
  SettingsModal,
  ShareModal,
} from './src/components';

const APP_ICON = require('./assets/icon.png');

interface ActiveCallSession {
  token: string;
  serverUrl: string;
  roomName: string;
  rawRoomInput: string;
  participantName: string;
  sandi: string;
  channel: PhoneticChannel;
  sessionKey: string;
  isHost: boolean;
}

/**
 * Meminta seluruh izin runtime Android secara berurutan:
 * 1. Kamera (CAMERA)
 * 2. Mikrofon (RECORD_AUDIO)
 * 3. Lokasi Presisi & Perkiraan (ACCESS_FINE_LOCATION & ACCESS_COARSE_LOCATION)
 * 4. Notifikasi Android 13+ (POST_NOTIFICATIONS) untuk Foreground Service MediaProjection + Mikrofon
 */
async function requestAndroidPermissions(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  try {
    const perms: (typeof PermissionsAndroid.PERMISSIONS)[keyof typeof PermissionsAndroid.PERMISSIONS][] = [
      PermissionsAndroid.PERMISSIONS.CAMERA,
      PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
      PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
      PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
    ];
    if (Number(Platform.Version) >= 33 && PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS) {
      perms.push(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
    }

    const results: Record<string, string> = {};
    for (const perm of perms) {
      try {
        const alreadyGranted = await PermissionsAndroid.check(perm);
        if (alreadyGranted) {
          results[perm] = PermissionsAndroid.RESULTS.GRANTED;
        } else {
          results[perm] = await PermissionsAndroid.request(perm);
        }
      } catch (permErr) {
        console.warn(`[Permissions] Gagal meminta ${perm}:`, permErr);
      }
    }

    const camOk =
      results[PermissionsAndroid.PERMISSIONS.CAMERA] === PermissionsAndroid.RESULTS.GRANTED;
    const micOk =
      results[PermissionsAndroid.PERMISSIONS.RECORD_AUDIO] === PermissionsAndroid.RESULTS.GRANTED;
    return camOk && micOk;
  } catch (err) {
    console.warn('[Permissions] Gagal meminta izin Android:', err);
    return false;
  }
}

/**
 * Konfigurasi AudioSession Android dalam mode komunikasi / VOIP (MODE_IN_COMMUNICATION)
 * agar mikrofon tidak di-mute oleh sistem saat ZoomAU berada di background (buka PPT).
 */
async function configureVoipAudioSession(): Promise<void> {
  await AudioSession.configureAudio({
    android: {
      preferredOutputList: ['bluetooth', 'headset', 'speaker', 'earpiece'],
      audioTypeOptions: AndroidAudioTypePresets.communication,
    },
    ios: {
      defaultOutput: 'speaker',
    },
  });
}

/**
 * Kartu Video / Placeholder Peserta (mendukung Kamera & ScreenShare Native)
 */
function ParticipantVideoCard({
  trackRef,
  theme,
  compact = false,
  isFocused = false,
  onPress,
}: {
  trackRef: TrackReferenceOrPlaceholder;
  theme: ZoomAuTheme;
  compact?: boolean;
  isFocused?: boolean;
  onPress?: () => void;
}) {
  const { participant, source } = trackRef;
  const isScreenShare = source === Track.Source.ScreenShare;
  const isSpeaking = participant.isSpeaking;
  const displayName = participant.name || participant.identity || 'Peserta';
  const initials = displayName.slice(0, 2).toUpperCase();
  const hasLiveVideo =
    isTrackReference(trackRef) &&
    Boolean(trackRef.publication?.track) &&
    !trackRef.publication.isMuted;

  return (
    <TouchableOpacity
      activeOpacity={0.92}
      onPress={onPress}
      style={[
        styles.videoCard,
        {
          backgroundColor: theme.tileBg,
          borderColor: isScreenShare
            ? '#38BDF8'
            : isSpeaking
            ? theme.speakingBorder
            : isFocused
            ? theme.accent
            : theme.tileBorder,
          borderWidth: isSpeaking || isScreenShare ? 2 : 1,
        },
      ]}
    >
      {hasLiveVideo ? (
        <VideoTrack
          trackRef={trackRef}
          style={StyleSheet.absoluteFill}
          objectFit={isScreenShare ? 'contain' : 'cover'}
          mirror={participant.isLocal && !isScreenShare}
        />
      ) : (
        <View style={[styles.placeholderCenter, { backgroundColor: theme.tileBg }]}>
          <View
            style={[
              styles.avatarCircle,
              compact ? styles.avatarCircleSmall : styles.avatarCircleLarge,
              {
                backgroundColor: theme.badgeBg,
                borderColor: isSpeaking ? theme.speakingBorder : theme.border,
              },
            ]}
          >
            <Text
              style={[
                styles.avatarText,
                compact ? { fontSize: 14 } : { fontSize: 26 },
                { color: theme.text },
              ]}
            >
              {initials}
            </Text>
          </View>
          {!compact && (
            <Text
              style={[styles.placeholderSubtitle, { color: theme.textMuted }]}
              numberOfLines={1}
            >
              Kamera nonaktif
            </Text>
          )}
        </View>
      )}

      {/* Label Peserta & Indikator Mic/Share */}
      <View
        style={[
          styles.tileOverlayBar,
          compact && { paddingHorizontal: 6, paddingVertical: 3 },
        ]}
      >
        <View style={styles.tileNameWrap}>
          {isScreenShare && (
            <MaterialCommunityIcons
              name="monitor-share"
              size={compact ? 11 : 13}
              color="#38BDF8"
            />
          )}
          <Ionicons
            name={participant.isMicrophoneEnabled ? 'mic' : 'mic-off'}
            size={compact ? 11 : 13}
            color={participant.isMicrophoneEnabled ? '#22C55E' : '#EF4444'}
          />
          <Text
            style={[styles.tileNameText, compact && { fontSize: 10 }]}
            numberOfLines={1}
          >
            {isScreenShare ? `Layar: ${displayName}` : displayName}
            {participant.isLocal && !isScreenShare ? ' (Anda)' : ''}
          </Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}

/**
 * Layar Aktif di Dalam Ruang Rapat LiveKit
 */
function ActiveCallRoom({
  session,
  theme,
  onSelectTheme,
  onLeave,
}: {
  session: ActiveCallSession;
  theme: ZoomAuTheme;
  onSelectTheme: (themeId: ThemeId) => void;
  onLeave: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const isTablet = width >= 720;
  const isLandscape = width > height;

  const room = useRoomContext();
  const connectionState = useConnectionState();
  const participants = useParticipants();
  const {
    localParticipant,
    isMicrophoneEnabled,
    isCameraEnabled,
    isScreenShareEnabled,
  } = useLocalParticipant();

  const tracks = useTracks([
    { source: Track.Source.ScreenShare, withPlaceholder: false },
    { source: Track.Source.Camera, withPlaceholder: true },
  ]);

  const [viewMode, setViewMode] = useState<'speaker' | 'gallery'>('speaker');
  const [pinnedKey, setPinnedKey] = useState<string | null>(null);
  const [activePresenter, setActivePresenter] = useState<{
    identity: string;
    name: string;
    startedAt: number;
  } | null>(null);
  const localScreenShareStartedAtRef = useRef(0);
  const seenScreenShareKeysRef = useRef<Set<string>>(new Set());
  const screenShareOrderRef = useRef<Map<string, number>>(new Map());
  const screenShareSeqRef = useRef(0);

  const [isSwitchingCam, setIsSwitchingCam] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [statusBanner, setStatusBanner] = useState<string>('');
  const [keyCopied, setKeyCopied] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [showParticipants, setShowParticipants] = useState(false);

  const getTrackKey = (t: TrackReferenceOrPlaceholder) =>
    `${t.participant.identity}-${t.source}`;

  // Prioritaskan ScreenShare presenter terbaru agar tampil penuh otomatis bagi semua peserta
  const activeScreenShareTrack = useMemo(() => {
    const shareTracks = tracks.filter(
      (t) => t.source === Track.Source.ScreenShare && isTrackReference(t)
    );
    if (shareTracks.length === 0) return undefined;

    if (activePresenter?.identity) {
      const matched = shareTracks.find(
        (t) => t.participant.identity === activePresenter.identity
      );
      if (matched) return matched;
    }

    return [...shareTracks].sort((a, b) => {
      const keyA =
        (isTrackReference(a) ? a.publication?.trackSid : undefined) ||
        a.participant.identity;
      const keyB =
        (isTrackReference(b) ? b.publication?.trackSid : undefined) ||
        b.participant.identity;
      return (
        (screenShareOrderRef.current.get(keyB) || 0) -
        (screenShareOrderRef.current.get(keyA) || 0)
      );
    })[0];
  }, [tracks, activePresenter]);

  const primaryTrack = useMemo(() => {
    // Jika ada ScreenShare aktif, selalu utamakan tampil full screen untuk semua peserta
    if (activeScreenShareTrack) return activeScreenShareTrack;
    if (pinnedKey) {
      const found = tracks.find((t) => getTrackKey(t) === pinnedKey);
      if (found) return found;
    }
    const remoteSpeaking = tracks.find(
      (t) => !t.participant.isLocal && t.participant.isSpeaking
    );
    if (remoteSpeaking) return remoteSpeaking;
    const firstRemote = tracks.find((t) => !t.participant.isLocal);
    return firstRemote || tracks[0];
  }, [tracks, pinnedKey, activeScreenShareTrack]);

  const ribbonTracks = useMemo(() => {
    if (!primaryTrack) return [];
    const primaryId = getTrackKey(primaryTrack);
    return tracks.filter((t) => getTrackKey(t) !== primaryId);
  }, [tracks, primaryTrack]);

  const participantList: ParticipantItemInfo[] = useMemo(
    () =>
      participants.map((p) => ({
        identity: p.identity,
        name: p.name || p.identity,
        isLocal: p.isLocal,
        isMicOn: p.isMicrophoneEnabled,
        isCamOn: p.isCameraEnabled,
        isScreenSharing: p.isScreenShareEnabled,
        isSpeaking: p.isSpeaking,
      })),
    [participants]
  );

  const showTempBanner = useCallback((msg: string) => {
    setStatusBanner(msg);
    setTimeout(() => {
      setStatusBanner((prev) => (prev === msg ? '' : prev));
    }, 4500);
  }, []);

  const handleToggleMic = useCallback(async () => {
    try {
      await localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled);
    } catch (err) {
      console.warn('[Mic] Gagal mengubah status mikrofon:', err);
      showTempBanner('Gagal mengatur mikrofon. Periksa izin aplikasi.');
    }
  }, [localParticipant, isMicrophoneEnabled, showTempBanner]);

  const handleToggleCam = useCallback(async () => {
    try {
      await localParticipant.setCameraEnabled(!isCameraEnabled);
    } catch (err) {
      console.warn('[Kamera] Gagal mengubah status kamera:', err);
      showTempBanner('Gagal mengatur kamera. Periksa izin aplikasi.');
    }
  }, [localParticipant, isCameraEnabled, showTempBanner]);

  const handleFlipCamera = useCallback(async () => {
    if (isSwitchingCam) return;
    setIsSwitchingCam(true);
    try {
      const pub = localParticipant.getTrackPublication(Track.Source.Camera);
      const localTrack = pub?.track;
      const mediaTrack = localTrack?.mediaStreamTrack as
        | { _switchCamera?: () => void }
        | undefined;

      if (mediaTrack && typeof mediaTrack._switchCamera === 'function') {
        // Native @livekit/react-native-webrtc: flip instan tanpa renegotiation
        mediaTrack._switchCamera();
        setFacingMode((prev) => (prev === 'user' ? 'environment' : 'user'));
      } else if (localTrack && localTrack instanceof LocalVideoTrack) {
        const nextFacing = facingMode === 'user' ? 'environment' : 'user';
        await localTrack.restartTrack({ facingMode: nextFacing });
        setFacingMode(nextFacing);
      } else {
        showTempBanner('Nyalakan kamera terlebih dahulu untuk membalik lensa.');
      }
    } catch (err) {
      console.warn('[FlipKamera] Gagal membalik kamera:', err);
      showTempBanner('Gagal membalik kamera depan/belakang.');
    } finally {
      setIsSwitchingCam(false);
    }
  }, [isSwitchingCam, localParticipant, facingMode, showTempBanner]);

  // Dengarkan sinyal ambil alih Share Screen dari peserta mana pun (DataMessage reliable)
  useEffect(() => {
    if (!room || !localParticipant) return;

    const handleDataReceived = (
      payload: Uint8Array,
      participant?: { name?: string; identity?: string },
      _kind?: unknown,
      topic?: string
    ) => {
      if (topic && topic !== 'zoomau-screenshare') return;
      try {
        const text = decodeUtf8(payload);
        const msg = JSON.parse(text);
        if (msg?.type !== 'ZOOMAU_SCREEN_SHARE_TAKEOVER' || !msg.presenterIdentity) return;

        const nextIdentity = String(msg.presenterIdentity);
        const nextName = String(msg.presenterName || participant?.name || nextIdentity);
        const nextStartedAt = Number(msg.startedAt) || Date.now();
        const myIdentity = String(localParticipant.identity || '');

        setActivePresenter((prev) => {
          if (prev && prev.startedAt > nextStartedAt) return prev;
          if (prev && prev.startedAt === nextStartedAt && prev.identity > nextIdentity) return prev;
          return { identity: nextIdentity, name: nextName, startedAt: nextStartedAt };
        });

        // Otomatis tampilkan layar presenter baru full screen untuk semua orang
        setPinnedKey(null);
        setViewMode('speaker');

        // Jika peserta lain mulai share saat kita sedang berbagi, hentikan share kita otomatis
        if (nextIdentity !== myIdentity && localParticipant.isScreenShareEnabled) {
          const myStartedAt = localScreenShareStartedAtRef.current || 0;
          const shouldYield =
            nextStartedAt > myStartedAt ||
            (nextStartedAt === myStartedAt && nextIdentity.localeCompare(myIdentity) > 0);
          if (shouldYield) {
            localScreenShareStartedAtRef.current = 0;
            localParticipant.setScreenShareEnabled(false).catch(() => {});
            showTempBanner(
              `Berbagi layar Anda dihentikan otomatis karena ${nextName} mulai berbagi layar.`
            );
          }
        }
      } catch {
        // Abaikan payload data non-JSON
      }
    };

    room.on(RoomEvent.DataReceived, handleDataReceived);
    return () => {
      room.off(RoomEvent.DataReceived, handleDataReceived);
    };
  }, [room, localParticipant, showTempBanner]);

  // Fallback otomatis bila track ScreenShare baru muncul dari peserta lain
  useEffect(() => {
    if (!localParticipant) return;
    const shareTracks = tracks.filter(
      (t) => t.source === Track.Source.ScreenShare && isTrackReference(t)
    );
    const activeKeys = new Set<string>();
    const myIdentity = String(localParticipant.identity || '');

    for (const t of shareTracks) {
      const trackKey =
        (isTrackReference(t) ? t.publication?.trackSid : undefined) ||
        `${t.participant.identity}-screenshare`;
      activeKeys.add(trackKey);

      if (!seenScreenShareKeysRef.current.has(trackKey)) {
        seenScreenShareKeysRef.current.add(trackKey);
        screenShareSeqRef.current += 1;
        screenShareOrderRef.current.set(trackKey, screenShareSeqRef.current);

        const presenterId = String(t.participant.identity || '');
        const presenterName = t.participant.name || presenterId || 'Peserta';
        if (presenterId) {
          setActivePresenter({ identity: presenterId, name: presenterName, startedAt: Date.now() });
          setPinnedKey(null);
          setViewMode('speaker');

          if (presenterId !== myIdentity && localParticipant.isScreenShareEnabled) {
            localScreenShareStartedAtRef.current = 0;
            localParticipant.setScreenShareEnabled(false).catch(() => {});
            showTempBanner(
              `Berbagi layar Anda dihentikan otomatis karena ${presenterName} mulai berbagi layar.`
            );
          }
        }
      }
    }

    for (const oldKey of Array.from(seenScreenShareKeysRef.current)) {
      if (!activeKeys.has(oldKey)) {
        seenScreenShareKeysRef.current.delete(oldKey);
        screenShareOrderRef.current.delete(oldKey);
      }
    }

    if (shareTracks.length === 0) {
      setActivePresenter((prev) => (prev ? null : prev));
    }
  }, [tracks, localParticipant, showTempBanner]);

  // Jaga AudioSession tetap aktif saat presenter pindah ke aplikasi lain (PPT) selama Share Screen
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && isScreenShareEnabled) {
        AudioSession.startAudioSession().catch(() => {});
      }
      // Jangan pernah memanggil setMicrophoneEnabled(false) atau stopAudioSession()
      // saat AppState menjadi "background" atau "inactive".
    });
    return () => sub.remove();
  }, [isScreenShareEnabled]);

  const handleToggleScreenShare = useCallback(async () => {
    try {
      const nextState = !isScreenShareEnabled;
      let micPermissionOk = true;
      if (nextState) {
        // Pastikan izin mikrofon aktif sebelum memulai Foreground Service mediaProjection|microphone
        // (wajib di Android 14+ agar suara presenter tetap hidup saat pindah ke PPT)
        if (Platform.OS === 'android') {
          const micGranted = await PermissionsAndroid.check(
            PermissionsAndroid.PERMISSIONS.RECORD_AUDIO
          );
          if (!micGranted) {
            const req = await PermissionsAndroid.request(
              PermissionsAndroid.PERMISSIONS.RECORD_AUDIO
            );
            micPermissionOk = req === PermissionsAndroid.RESULTS.GRANTED;
          }
        }
        await AudioSession.startAudioSession().catch(() => {});
      }

      await localParticipant.setScreenShareEnabled(nextState);
      if (nextState) {
        // JANGAN matikan atau pause track mikrofon lokal; pertahankan mic tetap aktif
        if (micPermissionOk) {
          try {
            await localParticipant.setMicrophoneEnabled(true);
            const micPub = localParticipant.getTrackPublication(Track.Source.Microphone);
            if (micPub?.track && micPub.isMuted) {
              await micPub.track.unmute().catch(() => {});
            }
          } catch (micErr) {
            console.warn('[ScreenShare Native] Gagal mempertahankan mikrofon:', micErr);
          }
        }
        // Pastikan audio session komunikasi/VOIP tetap berjalan di background saat buka PPT
        AudioSession.startAudioSession().catch(() => {});
        const startedAt = Date.now();
        localScreenShareStartedAtRef.current = startedAt;
        const myName =
          localParticipant.name || session.participantName || localParticipant.identity;
        setActivePresenter({
          identity: localParticipant.identity,
          name: myName,
          startedAt,
        });
        setPinnedKey(null);
        setViewMode('speaker');

        try {
          const payload = JSON.stringify({
            type: 'ZOOMAU_SCREEN_SHARE_TAKEOVER',
            presenterIdentity: localParticipant.identity,
            presenterName: myName,
            startedAt,
          });
          await localParticipant.publishData(encodeUtf8(payload), {
            reliable: true,
            topic: 'zoomau-screenshare',
          });
        } catch (pubErr) {
          console.warn('[ScreenShare Native] Gagal kirim sinyal takeover:', pubErr);
        }

        showTempBanner('Berbagi layar aktif (Android MediaProjection).');
      } else {
        localScreenShareStartedAtRef.current = 0;
        setActivePresenter((prev) =>
          prev?.identity === localParticipant.identity ? null : prev
        );
      }
    } catch (err) {
      console.warn('[ScreenShare Native] Error:', err);
      showTempBanner(
        'Izin berbagi layar dibatalkan atau ditolak oleh sistem Android.'
      );
    }
  }, [localParticipant, isScreenShareEnabled, session.participantName, showTempBanner]);

  const displayJoinCode = useMemo(
    () => formatDisplayJoinCode(session.channel, session.sessionKey),
    [session.channel, session.sessionKey]
  );

  const handleCopyKey = useCallback(async () => {
    if (!displayJoinCode) return;
    await Clipboard.setStringAsync(displayJoinCode);
    setKeyCopied(true);
    setTimeout(() => setKeyCopied(false), 2000);
  }, [displayJoinCode]);

  const stateLabel =
    connectionState === ConnectionState.Connected
      ? 'Terhubung'
      : connectionState === ConnectionState.Reconnecting
      ? 'Menyambung ulang...'
      : connectionState === ConnectionState.Connecting
      ? 'Menghubungkan...'
      : 'Terputus';

  const galleryColumns = isTablet || isLandscape ? 3 : 2;
  const tileWidthPercent = galleryColumns === 3 ? '31.5%' : '48%';

  return (
    <View style={styles.flex1}>
      {/* 1. HEADER ATAS (DISKOMLEKAU + 2 BARIS RAPI, TIDAK TERPOTONG DI HP MAUPUN GALAXY TAB S8) */}
      <View
        style={[
          styles.callHeader,
          { backgroundColor: theme.barBg, borderBottomColor: theme.barBorder },
        ]}
      >
        <Text style={styles.orgHeaderText}>DISKOMLEKAU</Text>
        <View style={styles.callHeaderRow1}>
          <View style={styles.callHeaderBrand}>
            <Image source={APP_ICON} style={styles.headerLogo} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text
                style={[styles.headerTitle, { color: theme.text }]}
                numberOfLines={1}
              >
                ZoomAU · {session.channel.toUpperCase()}
              </Text>
              <View style={styles.headerSubRow}>
                <Text
                  style={[styles.headerSubText, { color: theme.textMuted }]}
                  numberOfLines={1}
                >
                  {session.participantName} (Anda)
                </Text>
                <Text style={[styles.headerSubText, { color: theme.textMuted }]}>·</Text>
                <View style={styles.statusDotRow}>
                  <View
                    style={[
                      styles.statusDot,
                      {
                        backgroundColor:
                          connectionState === ConnectionState.Connected
                            ? '#22C55E'
                            : '#F59E0B',
                      },
                    ]}
                  />
                  <Text
                    style={[
                      styles.headerSubText,
                      {
                        color:
                          connectionState === ConnectionState.Connected
                            ? '#22C55E'
                            : '#F59E0B',
                        fontWeight: '700',
                      },
                    ]}
                  >
                    {stateLabel}
                  </Text>
                </View>
              </View>
            </View>
          </View>

          {/* Satu Tombol Pengaturan (Ikon Gear) */}
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => setShowSettings(true)}
            style={[
              styles.headerSettingsBtn,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Ionicons name="settings-sharp" size={18} color={theme.accent} />
            {isTablet && (
              <Text style={[styles.headerSettingsText, { color: theme.text }]}>
                Pengaturan
              </Text>
            )}
          </TouchableOpacity>
        </View>

        <View style={styles.callHeaderRow2}>
          {displayJoinCode ? (
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={handleCopyKey}
              style={[
                styles.headerBadge,
                styles.rowCenterTight,
                { backgroundColor: theme.badgeBg, borderColor: theme.accent },
              ]}
            >
              <Text style={[styles.headerKeyCode, { color: '#FFFFFF' }]}>
                KODE: {displayJoinCode}
              </Text>
              <Ionicons
                name={keyCopied ? 'checkmark' : 'copy-outline'}
                size={13}
                color={keyCopied ? '#22C55E' : '#FFFFFF'}
              />
            </TouchableOpacity>
          ) : (
            <View
              style={[
                styles.headerBadge,
                { backgroundColor: theme.surfaceSubtle, borderColor: theme.accent },
              ]}
            >
              <Text style={[styles.headerBadgeText, { color: theme.accent }]}>
                CHANNEL: {session.channel.toUpperCase()}
              </Text>
            </View>
          )}

          {session.isHost && (
            <View style={[styles.headerBadge, styles.hostBadge]}>
              <MaterialCommunityIcons name="crown" size={11} color="#FBBF24" />
              <Text style={styles.hostBadgeText}>HOST</Text>
            </View>
          )}

          {isScreenShareEnabled && (
            <View style={[styles.headerBadge, styles.shareActiveBadge]}>
              <MaterialCommunityIcons name="monitor-share" size={11} color="#38BDF8" />
              <Text style={styles.shareActiveBadgeText}>SHARE AKTIF</Text>
            </View>
          )}
        </View>
      </View>

      {/* Banner notifikasi singkat */}
      {statusBanner ? (
        <View style={styles.noticeBanner}>
          <Ionicons name="information-circle" size={16} color="#FDE68A" />
          <Text style={styles.noticeBannerText}>{statusBanner}</Text>
        </View>
      ) : null}

      {/* 2. AREA VIDEO UTAMA (FOKUS / GALERI) */}
      <View style={styles.stageContainer}>
        {viewMode === 'gallery' ? (
          <ScrollView contentContainerStyle={styles.galleryScroll}>
            <View style={styles.galleryGrid}>
              {tracks.map((t) => (
                <View
                  key={getTrackKey(t)}
                  style={[
                    styles.galleryTileWrap,
                    { width: tileWidthPercent, aspectRatio: isLandscape ? 16 / 10 : 3 / 4 },
                  ]}
                >
                  <ParticipantVideoCard
                    trackRef={t}
                    theme={theme}
                    onPress={() => {
                      setPinnedKey(getTrackKey(t));
                      setViewMode('speaker');
                    }}
                  />
                </View>
              ))}
            </View>
          </ScrollView>
        ) : (
          <View style={styles.flex1}>
            {/* Ribbon thumbnail peserta lain di atas */}
            {ribbonTracks.length > 0 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.ribbonScroll}
                contentContainerStyle={styles.ribbonContent}
              >
                {ribbonTracks.map((t) => (
                  <View key={getTrackKey(t)} style={styles.ribbonTile}>
                    <ParticipantVideoCard
                      trackRef={t}
                      theme={theme}
                      compact
                      isFocused={pinnedKey === getTrackKey(t)}
                      onPress={() => setPinnedKey(getTrackKey(t))}
                    />
                  </View>
                ))}
              </ScrollView>
            )}

            {/* Video Fokus Utama (atau ScreenShare aktif) */}
            <View style={styles.primaryVideoWrap}>
              {primaryTrack ? (
                <ParticipantVideoCard
                  trackRef={primaryTrack}
                  theme={theme}
                  isFocused
                />
              ) : (
                <View style={styles.placeholderCenter}>
                  <ActivityIndicator size="large" color={theme.accent} />
                  <Text style={[styles.placeholderSubtitle, { color: theme.textMuted }]}>
                    Menunggu peserta bergabung...
                  </Text>
                </View>
              )}
            </View>
          </View>
        )}
      </View>

      {/* 3. FLOATING TOOLBAR BAWAH (7 TOMBOL UTAMA: Mic, Kamera, Flip, Layar, Peserta, Pengaturan, Keluar) */}
      <View style={styles.bottomBarWrapper}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={[
            styles.bottomBar,
            {
              backgroundColor: theme.barBg,
              borderColor: theme.barBorder,
            },
          ]}
        >
          {/* 1. MIC */}
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={handleToggleMic}
            style={[
              styles.ctrlBtn,
              !isMicrophoneEnabled && styles.ctrlBtnDanger,
            ]}
          >
            <Ionicons
              name={isMicrophoneEnabled ? 'mic' : 'mic-off'}
              size={22}
              color={isMicrophoneEnabled ? '#22C55E' : '#FFFFFF'}
            />
            <Text style={[styles.ctrlLabel, { color: isMicrophoneEnabled ? theme.text : '#FFFFFF' }]}>
              Mic
            </Text>
          </TouchableOpacity>

          {/* 2. KAMERA */}
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={handleToggleCam}
            style={[styles.ctrlBtn, !isCameraEnabled && styles.ctrlBtnDanger]}
          >
            <Ionicons
              name={isCameraEnabled ? 'videocam' : 'videocam-off'}
              size={22}
              color={isCameraEnabled ? '#22C55E' : '#FFFFFF'}
            />
            <Text style={[styles.ctrlLabel, { color: isCameraEnabled ? theme.text : '#FFFFFF' }]}>
              Kamera
            </Text>
          </TouchableOpacity>

          {/* 3. FLIP KAMERA */}
          <TouchableOpacity
            activeOpacity={0.85}
            disabled={isSwitchingCam}
            onPress={handleFlipCamera}
            style={styles.ctrlBtn}
          >
            <Ionicons
              name="camera-reverse-outline"
              size={22}
              color={theme.text}
            />
            <Text style={[styles.ctrlLabel, { color: theme.text }]}>Flip</Text>
          </TouchableOpacity>

          {/* 4. LAYAR (SHARE SCREEN NATIVE ANDROID MEDIAPROJECTION) */}
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={handleToggleScreenShare}
            style={[
              styles.ctrlBtn,
              isScreenShareEnabled && styles.ctrlBtnDanger,
              !isScreenShareEnabled && {
                backgroundColor: 'rgba(37, 99, 235, 0.25)',
                borderWidth: 1,
                borderColor: 'rgba(96, 165, 250, 0.45)',
              },
            ]}
          >
            <MaterialCommunityIcons
              name={isScreenShareEnabled ? 'stop-circle-outline' : 'monitor-share'}
              size={22}
              color={isScreenShareEnabled ? '#FFFFFF' : '#60A5FA'}
            />
            <Text
              style={[
                styles.ctrlLabel,
                { color: isScreenShareEnabled ? '#FFFFFF' : '#BFDBFE' },
              ]}
            >
              {isScreenShareEnabled ? 'Berhenti' : 'Layar'}
            </Text>
          </TouchableOpacity>

          {/* 5. PESERTA */}
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => setShowParticipants(true)}
            style={styles.ctrlBtn}
          >
            <View>
              <Ionicons name="people-outline" size={22} color={theme.text} />
              <View style={[styles.countBadge, { backgroundColor: theme.accent }]}>
                <Text style={[styles.countBadgeText, { color: theme.accentText }]}>
                  {participants.length}
                </Text>
              </View>
            </View>
            <Text style={[styles.ctrlLabel, { color: theme.text }]}>Peserta</Text>
          </TouchableOpacity>

          {/* 6. PENGATURAN (TUNGGAL: 6 TEMA, LAYOUT, KEY & SHARE) */}
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => setShowSettings(true)}
            style={styles.ctrlBtn}
          >
            <Ionicons name="settings-outline" size={22} color={theme.accent} />
            <Text style={[styles.ctrlLabel, { color: theme.text }]}>Pengaturan</Text>
          </TouchableOpacity>

          {/* 7. KELUAR */}
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={onLeave}
            style={[styles.ctrlBtn, styles.ctrlBtnLeave]}
          >
            <MaterialCommunityIcons name="phone-hangup" size={22} color="#FFFFFF" />
            <Text style={[styles.ctrlLabel, { color: '#FFFFFF' }]}>Keluar</Text>
          </TouchableOpacity>
        </ScrollView>
      </View>

      {/* Modals */}
      <SettingsModal
        visible={showSettings}
        onClose={() => setShowSettings(false)}
        theme={theme}
        onSelectTheme={onSelectTheme}
        inCall
        viewMode={viewMode}
        onChangeViewMode={setViewMode}
        activeChannel={session.channel}
        roomName={session.roomName}
        sessionKey={session.sessionKey}
        isHost={session.isHost}
        isScreenSharing={isScreenShareEnabled}
        onOpenShare={() => setShowShare(true)}
      />

      <ShareModal
        visible={showShare}
        onClose={() => setShowShare(false)}
        theme={theme}
        room={session.rawRoomInput}
        channel={session.channel}
        sessionKey={session.sessionKey}
        sandi={session.sandi}
      />

      <ParticipantsModal
        visible={showParticipants}
        onClose={() => setShowParticipants(false)}
        theme={theme}
        participants={participantList}
        channel={session.channel}
        onOpenShare={() => setShowShare(true)}
      />
    </View>
  );
}

/**
 * Komponen Utama ZoomAU Native
 */
export default function App() {
  const [themeId, setThemeId] = useState<ThemeId>(DEFAULT_THEME_ID);
  const theme = THEMES[themeId] || THEMES.tactical;

  const [callsign, setCallsign] = useState('');
  const [roomName, setRoomName] = useState(DEFAULT_ROOM_NAME);
  const [sandi, setSandi] = useState(DEFAULT_SANDI);

  const [selectedChannel, setSelectedChannel] = useState<PhoneticChannel>('alpha');
  const [channelKeyInput, setChannelKeyInput] = useState('');
  const [channelStatuses, setChannelStatuses] = useState<ChannelStatusMap>({});
  const [isLoadingChannels, setIsLoadingChannels] = useState(false);
  const [channelStatusNote, setChannelStatusNote] = useState('');

  const [isJoining, setIsJoining] = useState(false);
  const [joinError, setJoinError] = useState('');
  const [activeSession, setActiveSession] = useState<ActiveCallSession | null>(null);

  const [showLobbySettings, setShowLobbySettings] = useState(false);
  const [showLobbyShare, setShowLobbyShare] = useState(false);

  const pendingUrlKeyRef = useRef('');
  const startupPermissionsRequestedRef = useRef(false);
  const activeSessionRef = useRef<ActiveCallSession | null>(null);

  useEffect(() => {
    activeSessionRef.current = activeSession;
  }, [activeSession]);

  // Minta semua izin Android secara berurutan segera saat aplikasi pertama kali dibuka
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    if (startupPermissionsRequestedRef.current) return;
    startupPermissionsRequestedRef.current = true;
    const timer = setTimeout(() => {
      requestAndroidPermissions().catch(() => {});
    }, 300);
    return () => clearTimeout(timer);
  }, []);

  // Konfigurasi AudioSession Android dalam mode komunikasi / VOIP (bukan hanya media)
  // JANGAN hentikan AudioSession saat app state berubah ke background/inactive
  // agar mikrofon presenter tetap hidup saat pindah ke PPT / aplikasi lain.
  useEffect(() => {
    let active = true;
    const initAudio = async () => {
      try {
        await configureVoipAudioSession();
        if (active) {
          await AudioSession.startAudioSession();
        }
      } catch (err) {
        console.warn('[AudioSession] Gagal inisialisasi:', err);
      }
    };
    initAudio();

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && activeSessionRef.current) {
        AudioSession.startAudioSession().catch(() => {});
      }
      // Sengaja tidak memanggil stopAudioSession() atau menghentikan track audio
      // saat AppState berubah ke "background" atau "inactive".
    });

    return () => {
      active = false;
      appStateSub.remove();
      AudioSession.stopAudioSession().catch(() => {});
    };
  }, []);

  // Keep screen awake saat berada di dalam rapat
  useEffect(() => {
    if (activeSession) {
      activateKeepAwakeAsync('zoomau-call').catch(() => {});
    } else {
      deactivateKeepAwake('zoomau-call').catch(() => {});
    }
  }, [activeSession]);

  // Muat preferensi lokal (tema, callsign, room, sandi, channel terakhir)
  useEffect(() => {
    const loadSaved = async () => {
      try {
        const [savedTheme, savedCallsign, savedRoom, savedSandi, savedChannel] =
          await Promise.all([
            AsyncStorage.getItem(STORAGE_KEYS.theme),
            AsyncStorage.getItem(STORAGE_KEYS.callsign),
            AsyncStorage.getItem(STORAGE_KEYS.roomName),
            AsyncStorage.getItem(STORAGE_KEYS.sandi),
            AsyncStorage.getItem(STORAGE_KEYS.lastChannel),
          ]);
        if (savedTheme && savedTheme in THEMES) setThemeId(savedTheme as ThemeId);
        if (savedCallsign) setCallsign(savedCallsign);
        if (savedRoom) setRoomName(savedRoom);
        if (savedSandi) setSandi(savedSandi);
        const normCh = normalizeChannel(savedChannel);
        if (normCh) setSelectedChannel(normCh);
      } catch (err) {
        console.warn('[Storage] Gagal memuat preferensi:', err);
      }
    };
    loadSaved();
  }, []);

  // Isi otomatis Kode Rapat dari URL undangan (tidak menimpa input manual dengan key lama)
  useEffect(() => {
    if (pendingUrlKeyRef.current) {
      setChannelKeyInput(pendingUrlKeyRef.current);
      pendingUrlKeyRef.current = '';
    }
  }, [selectedChannel]);

  // Tangani deep link undangan (zoomau:// atau https://vidcomm-zoom.vercel.app/?code=A482&...)
  useEffect(() => {
    const applyIncomingUrl = (rawUrl: string | null) => {
      if (!rawUrl) return;
      try {
        const parsed = Linking.parse(rawUrl);
        const q = parsed.queryParams || {};
        const urlChannel = normalizeChannel(q.channel);
        const urlRoom = typeof q.room === 'string' ? q.room.trim() : '';
        const urlSandi =
          typeof q.sandi === 'string'
            ? q.sandi.trim()
            : typeof q.pwd === 'string'
            ? q.pwd.trim()
            : '';
        const rawIncomingCode = q.code || q.joinCode || q.key || q.sessionKey;
        const normalizedIncoming = normalizeSessionKey(rawIncomingCode);
        const incomingParsed = parseJoinCode(normalizedIncoming);

        if (urlRoom) setRoomName(urlRoom);
        if (urlSandi) setSandi(urlSandi);

        const resolvedCh = incomingParsed.channel || urlChannel;
        if (resolvedCh) setSelectedChannel(resolvedCh);

        if (normalizedIncoming) {
          const displayCode = resolvedCh
            ? formatDisplayJoinCode(resolvedCh, normalizedIncoming)
            : normalizedIncoming;
          pendingUrlKeyRef.current = displayCode;
          setChannelKeyInput(displayCode);
        }
      } catch (err) {
        console.warn('[DeepLink] Gagal parsing URL:', err);
      }
    };

    Linking.getInitialURL().then(applyIncomingUrl).catch(() => {});
    const sub = Linking.addEventListener('url', ({ url }) => applyIncomingUrl(url));
    return () => sub.remove();
  }, []);

  // Ambil status real-time 8 channel fonetik setiap 10 detik saat berada di Lobby
  const refreshChannelStatuses = useCallback(async (silent = false) => {
    if (!silent) setIsLoadingChannels(true);
    try {
      const data = await fetchChannelStatuses();
      setChannelStatuses(data.channels);
      setChannelStatusNote('');
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Gagal memuat status channel.';
      setChannelStatusNote(message);
    } finally {
      if (!silent) setIsLoadingChannels(false);
    }
  }, []);

  useEffect(() => {
    if (activeSession) return;
    refreshChannelStatuses(false);
    const interval = setInterval(() => refreshChannelStatuses(true), 10000);
    return () => clearInterval(interval);
  }, [activeSession, refreshChannelStatuses]);

  const handleSelectTheme = useCallback(async (nextTheme: ThemeId) => {
    setThemeId(nextTheme);
    AsyncStorage.setItem(STORAGE_KEYS.theme, nextTheme).catch(() => {});
  }, []);

  const parsedCode = useMemo(() => parseJoinCode(channelKeyInput), [channelKeyInput]);
  const effectiveChannel: PhoneticChannel = parsedCode.channel || selectedChannel;
  const effectiveChannelStatus = channelStatuses[effectiveChannel];
  const availableChannelsCount = useMemo(
    () => PHONETIC_CHANNELS.filter((ch) => !channelStatuses[ch]?.locked).length,
    [channelStatuses]
  );

  const previewFullRoomName = useMemo(
    () => formatChannelRoomName(effectiveChannel, roomName),
    [effectiveChannel, roomName]
  );

  const connectWithParams = useCallback(
    async (opts: {
      channel: PhoneticChannel;
      joinCode: string;
      keyToSend: string;
    }) => {
      const cleanCallsign = callsign.trim();
      const cleanRoom = roomName.trim() || DEFAULT_ROOM_NAME;
      const cleanSandi = sandi.trim() || DEFAULT_SANDI;

      setJoinError('');
      setIsJoining(true);

      try {
        const permsOk = await requestAndroidPermissions();
        if (!permsOk && Platform.OS === 'android') {
          Alert.alert(
            'Izin Diperlukan',
            'Aktifkan izin Kamera dan Mikrofon di pengaturan Android agar panggilan berjalan normal.'
          );
        }

        const tokenData = await requestLiveKitToken({
          roomName: cleanRoom,
          participantName: cleanCallsign,
          sandi: cleanSandi,
          channel: opts.channel,
          sessionKey: opts.keyToSend,
          joinCode: opts.joinCode,
        });

        const resolvedChannel = normalizeChannel(tokenData.channel) || opts.channel;
        const resolvedDisplayCode = formatDisplayJoinCode(
          resolvedChannel,
          tokenData.sessionKey || opts.joinCode || opts.keyToSend
        );

        await Promise.all([
          AsyncStorage.setItem(STORAGE_KEYS.callsign, cleanCallsign),
          AsyncStorage.setItem(STORAGE_KEYS.roomName, cleanRoom),
          AsyncStorage.setItem(STORAGE_KEYS.sandi, cleanSandi),
          AsyncStorage.setItem(STORAGE_KEYS.lastChannel, resolvedChannel),
          resolvedDisplayCode
            ? AsyncStorage.setItem(
                getSessionKeyStorageKey(resolvedChannel),
                resolvedDisplayCode
              )
            : Promise.resolve(),
        ]);

        setSelectedChannel(resolvedChannel);
        if (resolvedDisplayCode) {
          setChannelKeyInput(resolvedDisplayCode);
        }

        await configureVoipAudioSession().catch(() => {});
        await AudioSession.startAudioSession().catch(() => {});

        setActiveSession({
          token: tokenData.token,
          serverUrl: tokenData.serverUrl || LIVEKIT_SERVER_URL,
          roomName: tokenData.roomName,
          rawRoomInput: cleanRoom,
          participantName: tokenData.participantName || cleanCallsign,
          sandi: cleanSandi,
          channel: resolvedChannel,
          sessionKey: resolvedDisplayCode,
          isHost: tokenData.isHost,
        });
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Gagal bergabung ke rapat ZoomAU.';
        setJoinError(message);
        refreshChannelStatuses(true);
      } finally {
        setIsJoining(false);
      }
    },
    [callsign, roomName, sandi, refreshChannelStatuses]
  );

  const handleJoinMeeting = useCallback(async () => {
    const cleanCallsign = callsign.trim();
    if (!cleanCallsign) {
      setJoinError('Masukkan Nama Anda / Callsign terlebih dahulu.');
      return;
    }

    const parsed = parseJoinCode(channelKeyInput);
    if (!parsed.code) {
      setJoinError('Masukkan Kode Rapat 4 karakter (contoh: A482).');
      return;
    }

    if (!parsed.isComplete) {
      setJoinError('Format Kode Rapat: 1 huruf channel (A-H) + 3 angka. Contoh: A482.');
      return;
    }

    const targetChannel: PhoneticChannel = parsed.channel || selectedChannel;
    // Huruf pertama menentukan channel, 3 angka belakang dikirim sebagai validasi Key ke Vercel/LiveKit
    await connectWithParams({
      channel: targetChannel,
      joinCode: parsed.code,
      keyToSend: parsed.isShortCode ? parsed.digits : parsed.code,
    });
  }, [callsign, channelKeyInput, selectedChannel, connectWithParams]);

  const handleCreateHostMeeting = useCallback(async () => {
    const cleanCallsign = callsign.trim();
    if (!cleanCallsign) {
      setJoinError('Masukkan Nama Anda / Callsign terlebih dahulu.');
      return;
    }

    // Pilih otomatis channel hijau (tersedia) pertama dari status real-time
    let latestStatuses = channelStatuses;
    if (Object.keys(latestStatuses).length === 0) {
      try {
        const fetched = await fetchChannelStatuses();
        latestStatuses = fetched.channels;
        setChannelStatuses(fetched.channels);
      } catch {
        // Fallback ke channel alpha bila server status sedang lambat
      }
    }

    const freeChannel: PhoneticChannel =
      PHONETIC_CHANNELS.find((ch) => !latestStatuses[ch]?.locked) || 'alpha';
    const newCode = generateShortJoinCode(freeChannel);
    const parsed = parseJoinCode(newCode);

    setSelectedChannel(freeChannel);
    setChannelKeyInput(newCode);

    await connectWithParams({
      channel: freeChannel,
      joinCode: newCode,
      keyToSend: parsed.digits,
    });
  }, [callsign, channelStatuses, connectWithParams]);

  const handleLeaveCall = useCallback(() => {
    setActiveSession(null);
    refreshChannelStatuses(false);
  }, [refreshChannelStatuses]);

  return (
    <SafeAreaProvider>
      <LinearGradient
        colors={[theme.gradientColors[0], theme.gradientColors[1], theme.gradientColors[2]]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.flex1}
      >
        <StatusBar style="light" />
        <SafeAreaView style={styles.flex1} edges={['top', 'left', 'right', 'bottom']}>
          {activeSession ? (
            <LiveKitRoom
              serverUrl={activeSession.serverUrl}
              token={activeSession.token}
              connect={true}
              audio={true}
              video={true}
              options={{
                adaptiveStream: true,
                dynacast: true,
              }}
              onDisconnected={handleLeaveCall}
              onError={(err) => {
                console.warn('[LiveKitRoom Error]:', err);
              }}
            >
              <ActiveCallRoom
                session={activeSession}
                theme={theme}
                onSelectTheme={handleSelectTheme}
                onLeave={handleLeaveCall}
              />
            </LiveKitRoom>
          ) : (
            <KeyboardAvoidingView
              style={styles.flex1}
              behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            >
              <ScrollView
                contentContainerStyle={styles.lobbyScroll}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
              >
                <View style={styles.lobbyTopOrgWrap}>
                  <Text style={styles.orgBannerText}>DISKOMLEKAU</Text>
                </View>

                <View
                  style={[
                    styles.lobbyCard,
                    { backgroundColor: theme.surface, borderColor: theme.border },
                  ]}
                >
                  {/* Header Lobby */}
                  <View style={styles.lobbyHeader}>
                    <View style={styles.lobbyBrandRow}>
                      <Image source={APP_ICON} style={styles.lobbyLogo} />
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.lobbyTitle, { color: theme.text }]}>
                          ZoomAU Native
                        </Text>
                        <Text style={[styles.lobbySubtitle, { color: theme.textMuted }]}>
                          Konferensi Video · Share Screen
                        </Text>
                      </View>
                    </View>
                    <TouchableOpacity
                      activeOpacity={0.85}
                      onPress={() => setShowLobbySettings(true)}
                      style={[
                        styles.lobbyGearBtn,
                        { backgroundColor: theme.surfaceSubtle, borderColor: theme.border },
                      ]}
                    >
                      <Ionicons name="settings-sharp" size={20} color={theme.accent} />
                    </TouchableOpacity>
                  </View>

                  {/* Input 1: Nama Anda / Callsign */}
                  <View style={styles.formGroup}>
                    <Text style={[styles.inputLabel, { color: theme.textMuted }]}>
                      NAMA ANDA / CALLSIGN
                    </Text>
                    <TextInput
                      value={callsign}
                      onChangeText={(txt) => {
                        setCallsign(txt);
                        if (joinError) setJoinError('');
                      }}
                      placeholder="Contoh: KAPTEN BUDI / POSKO-1"
                      placeholderTextColor={theme.textMuted}
                      autoCapitalize="characters"
                      style={[
                        styles.textInput,
                        {
                          backgroundColor: theme.inputBg,
                          borderColor: theme.inputBorder,
                          color: theme.text,
                        },
                      ]}
                    />
                  </View>

                  {/* Input 2: Kode Rapat 4 Karakter Tanpa Tanda Strip (contoh: A482) */}
                  <View style={styles.formGroup}>
                    <View style={styles.channelHeaderRow}>
                      <Text style={[styles.inputLabel, { color: theme.textMuted }]}>
                        KODE RAPAT (CONTOH: A482)
                      </Text>
                      {parsedCode.channel ? (
                        <View
                          style={[
                            styles.codeHintBadge,
                            {
                              borderColor: effectiveChannelStatus?.locked
                                ? 'rgba(248, 113, 113, 0.7)'
                                : 'rgba(74, 222, 128, 0.7)',
                              backgroundColor: effectiveChannelStatus?.locked
                                ? 'rgba(127, 29, 29, 0.4)'
                                : 'rgba(20, 83, 45, 0.4)',
                            },
                          ]}
                        >
                          <View
                            style={[
                              styles.channelStatusDot,
                              {
                                backgroundColor: effectiveChannelStatus?.locked
                                  ? '#EF4444'
                                  : '#22C55E',
                              },
                            ]}
                          />
                          <Text
                            style={[
                              styles.codeHintText,
                              {
                                color: effectiveChannelStatus?.locked
                                  ? '#FCA5A5'
                                  : '#86EFAC',
                              },
                            ]}
                          >
                            {parsedCode.channel.toUpperCase()}
                            {effectiveChannelStatus?.locked ? ' · AKTIF' : ' · TERSEDIA'}
                          </Text>
                        </View>
                      ) : null}
                    </View>

                    <TextInput
                      value={channelKeyInput}
                      onChangeText={(txt) => {
                        const clean = normalizeSessionKey(txt);
                        setChannelKeyInput(clean);
                        const parsed = parseJoinCode(clean);
                        if (parsed.channel) {
                          setSelectedChannel(parsed.channel);
                        }
                        if (joinError) setJoinError('');
                      }}
                      placeholder="A482"
                      placeholderTextColor={theme.textMuted}
                      maxLength={6}
                      autoCapitalize="characters"
                      autoCorrect={false}
                      style={[
                        styles.keyTextInput,
                        {
                          backgroundColor: theme.inputBg,
                          borderColor: parsedCode.channel ? theme.accent : theme.inputBorder,
                          color: '#FFFFFF',
                        },
                      ]}
                    />

                    <Text style={[styles.codeHelperText, { color: theme.textMuted }]}>
                      1 huruf channel (A–H) + 3 angka tanpa strip · huruf kecil otomatis kapital
                    </Text>
                  </View>

                  {joinError ? (
                    <View style={styles.errorBox}>
                      <Ionicons name="alert-circle" size={18} color="#FCA5A5" />
                      <Text style={styles.errorBoxText}>{joinError}</Text>
                    </View>
                  ) : null}

                  {/* Tombol Utama: GABUNG RAPAT */}
                  <TouchableOpacity
                    activeOpacity={0.88}
                    disabled={isJoining}
                    onPress={handleJoinMeeting}
                    style={[
                      styles.joinBtn,
                      { backgroundColor: theme.accent, opacity: isJoining ? 0.7 : 1 },
                    ]}
                  >
                    {isJoining ? (
                      <ActivityIndicator size="small" color={theme.accentText} />
                    ) : (
                      <Ionicons name="videocam" size={20} color={theme.accentText} />
                    )}
                    <Text style={[styles.joinBtnText, { color: theme.accentText }]}>
                      {isJoining ? 'MENGHUBUNGKAN...' : 'GABUNG RAPAT'}
                    </Text>
                  </TouchableOpacity>

                  {/* Tombol Host: Buat Rapat Baru otomatis pilih channel hijau + kode 4 karakter */}
                  <TouchableOpacity
                    activeOpacity={0.85}
                    disabled={isJoining}
                    onPress={handleCreateHostMeeting}
                    style={[
                      styles.hostCreateBtn,
                      {
                        backgroundColor: 'rgba(22, 163, 74, 0.2)',
                        borderColor: '#22C55E',
                        opacity: isJoining ? 0.7 : 1,
                      },
                    ]}
                  >
                    <MaterialCommunityIcons name="crown-outline" size={19} color="#86EFAC" />
                    <Text style={styles.hostCreateBtnText}>
                      Buat Rapat Baru (Host)
                    </Text>
                  </TouchableOpacity>

                  {/* Tombol Share Kode */}
                  <TouchableOpacity
                    activeOpacity={0.85}
                    onPress={() => setShowLobbyShare(true)}
                    style={[
                      styles.lobbyShareBtn,
                      { backgroundColor: theme.surfaceSubtle, borderColor: theme.border },
                    ]}
                  >
                    <Ionicons name="share-social-outline" size={18} color={theme.accent} />
                    <Text style={[styles.lobbyShareBtnText, { color: theme.text }]}>
                      Bagikan Kode (WA / Telegram / SMS)
                    </Text>
                  </TouchableOpacity>

                  {/* Ringkasan ketersediaan channel real-time */}
                  <View style={styles.channelSummaryRow}>
                    <View style={styles.rowCenterTight}>
                      <View
                        style={[
                          styles.channelStatusDot,
                          {
                            backgroundColor:
                              availableChannelsCount > 0 ? '#22C55E' : '#EF4444',
                          },
                        ]}
                      />
                      <Text style={[styles.roomPreviewText, { color: theme.textMuted }]}>
                        {availableChannelsCount} dari {PHONETIC_CHANNELS.length} channel tersedia
                      </Text>
                    </View>
                    <TouchableOpacity
                      activeOpacity={0.8}
                      onPress={() => refreshChannelStatuses(false)}
                      style={styles.refreshBtn}
                    >
                      {isLoadingChannels ? (
                        <ActivityIndicator size="small" color={theme.accent} />
                      ) : (
                        <Ionicons name="refresh" size={14} color={theme.accent} />
                      )}
                      <Text style={[styles.refreshText, { color: theme.accent }]}>
                        Perbarui
                      </Text>
                    </TouchableOpacity>
                  </View>
                  {channelStatusNote ? (
                    <Text style={styles.statusWarnText}>{channelStatusNote}</Text>
                  ) : null}
                </View>
              </ScrollView>

              <SettingsModal
                visible={showLobbySettings}
                onClose={() => setShowLobbySettings(false)}
                theme={theme}
                onSelectTheme={handleSelectTheme}
                activeChannel={effectiveChannel}
                roomName={previewFullRoomName}
                sessionKey={channelKeyInput}
                onOpenShare={() => setShowLobbyShare(true)}
              />

              <ShareModal
                visible={showLobbyShare}
                onClose={() => setShowLobbyShare(false)}
                theme={theme}
                room={roomName.trim() || DEFAULT_ROOM_NAME}
                channel={effectiveChannel}
                sessionKey={channelKeyInput}
                sandi={sandi.trim() || DEFAULT_SANDI}
              />
            </KeyboardAvoidingView>
          )}
        </SafeAreaView>
      </LinearGradient>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  rowCenterTight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },

  /* Lobby */
  lobbyScroll: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  lobbyCard: {
    width: '100%',
    maxWidth: 620,
    borderRadius: 20,
    borderWidth: 1,
    padding: 20,
    gap: 14,
  },
  lobbyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 4,
  },
  lobbyBrandRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  lobbyLogo: {
    width: 48,
    height: 48,
    borderRadius: 12,
  },
  lobbyTitle: {
    fontFamily: FONT_SANS_MEDIUM,
    fontSize: 20,
    fontWeight: '700',
  },
  lobbySubtitle: {
    fontFamily: FONT_SANS,
    fontSize: 12,
    marginTop: 2,
  },
  lobbyGearBtn: {
    width: 42,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  formGroup: {
    gap: 6,
  },
  lobbyTwoCol: {
    flexDirection: 'row',
    gap: 10,
  },
  inputLabel: {
    fontFamily: FONT_SANS_MEDIUM,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  textInput: {
    fontFamily: FONT_SANS,
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 14,
  },
  sandiWrap: {
    position: 'relative',
    justifyContent: 'center',
  },
  sandiEyeBtn: {
    position: 'absolute',
    right: 12,
  },
  channelHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  refreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 2,
  },
  refreshText: {
    fontFamily: FONT_SANS_MEDIUM,
    fontSize: 12,
    fontWeight: '700',
  },
  channelGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  channelCard: {
    width: '48%',
    flexGrow: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 4,
  },
  channelCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  channelName: {
    fontFamily: FONT_SANS_MEDIUM,
    fontSize: 13,
    fontWeight: '700',
  },
  channelStatusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  channelStatusLabel: {
    fontFamily: FONT_SANS_MEDIUM,
    fontSize: 10,
    fontWeight: '700',
  },
  statusWarnText: {
    fontFamily: FONT_SANS,
    fontSize: 11,
    color: '#FCD34D',
    marginTop: 4,
  },
  keyInputBox: {
    marginTop: 8,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.55)',
    backgroundColor: 'rgba(127, 29, 29, 0.25)',
    gap: 6,
  },
  keyInputTitle: {
    fontFamily: FONT_SANS_MEDIUM,
    fontSize: 12,
    fontWeight: '700',
    color: '#FCA5A5',
  },
  keyInputDesc: {
    fontFamily: FONT_SANS,
    fontSize: 11,
    lineHeight: 16,
  },
  keyTextInput: {
    fontFamily: FONT_MONO,
    minHeight: 46,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: 4,
    textAlign: 'center',
  },
  roomPreviewText: {
    fontFamily: FONT_SANS,
    fontSize: 12,
    marginTop: 4,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(153, 27, 27, 0.45)',
    borderColor: 'rgba(248, 113, 113, 0.55)',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  errorBoxText: {
    fontFamily: FONT_SANS_MEDIUM,
    flex: 1,
    color: '#FECACA',
    fontSize: 12,
    fontWeight: '600',
  },
  joinBtn: {
    minHeight: 50,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  joinBtnText: {
    fontFamily: FONT_SANS_MEDIUM,
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  /* DISKOMLEKAU Top Title */
  lobbyTopOrgWrap: {
    width: '100%',
    maxWidth: 620,
    alignItems: 'center',
    marginBottom: 14,
  },
  orgBannerText: {
    fontFamily: FONT_SANS_MEDIUM,
    fontSize: 22,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 3,
    textAlign: 'center',
  },
  orgHeaderText: {
    fontFamily: FONT_SANS_MEDIUM,
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 2.2,
    textAlign: 'center',
    marginBottom: 2,
  },
  codeHintBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
  },
  codeHintText: {
    fontFamily: FONT_SANS_MEDIUM,
    fontSize: 10,
    fontWeight: '700',
  },
  codeHelperText: {
    fontFamily: FONT_SANS,
    fontSize: 11,
    textAlign: 'center',
  },
  hostCreateBtn: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  hostCreateBtnText: {
    fontFamily: FONT_SANS_MEDIUM,
    fontSize: 14,
    fontWeight: '700',
    color: '#86EFAC',
    letterSpacing: 0.3,
  },
  channelSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  lobbyShareBtn: {
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  lobbyShareBtnText: {
    fontFamily: FONT_SANS_MEDIUM,
    fontSize: 13,
    fontWeight: '600',
  },

  /* Active Call Header */
  callHeader: {
    borderBottomWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 6,
  },
  callHeaderRow1: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  callHeaderBrand: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minWidth: 0,
  },
  headerLogo: {
    width: 32,
    height: 32,
    borderRadius: 8,
  },
  headerTitle: {
    fontFamily: FONT_SANS_MEDIUM,
    fontSize: 14,
    fontWeight: '700',
  },
  headerSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 1,
  },
  headerSubText: {
    fontFamily: FONT_SANS,
    fontSize: 11,
  },
  statusDotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  headerSettingsBtn: {
    minHeight: 36,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerSettingsText: {
    fontFamily: FONT_SANS_MEDIUM,
    fontSize: 12,
    fontWeight: '700',
  },
  callHeaderRow2: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  headerBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  headerBadgeText: {
    fontFamily: FONT_SANS_MEDIUM,
    fontSize: 10,
    fontWeight: '700',
  },
  headerKeyCode: {
    fontFamily: FONT_MONO,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
  },
  hostBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(245, 158, 11, 0.2)',
    borderColor: 'rgba(245, 158, 11, 0.5)',
  },
  hostBadgeText: {
    fontFamily: FONT_SANS_MEDIUM,
    fontSize: 10,
    fontWeight: '700',
    color: '#FBBF24',
  },
  shareActiveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(14, 165, 233, 0.2)',
    borderColor: 'rgba(56, 189, 248, 0.55)',
  },
  shareActiveBadgeText: {
    fontFamily: FONT_SANS_MEDIUM,
    fontSize: 10,
    fontWeight: '700',
    color: '#38BDF8',
  },

  /* Banner */
  noticeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: 'rgba(217, 119, 6, 0.25)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(251, 191, 36, 0.45)',
  },
  noticeBannerText: {
    fontFamily: FONT_SANS_MEDIUM,
    flex: 1,
    color: '#FEF3C7',
    fontSize: 12,
    fontWeight: '600',
  },

  /* Stage Video */
  stageContainer: {
    flex: 1,
    padding: 8,
    paddingBottom: 88,
  },
  ribbonScroll: {
    flexGrow: 0,
    maxHeight: 112,
    marginBottom: 8,
  },
  ribbonContent: {
    gap: 8,
    paddingHorizontal: 2,
  },
  ribbonTile: {
    width: 144,
    height: 104,
  },
  primaryVideoWrap: {
    flex: 1,
  },
  galleryScroll: {
    paddingBottom: 16,
  },
  galleryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    justifyContent: 'center',
  },
  galleryTileWrap: {
    minHeight: 160,
  },
  videoCard: {
    flex: 1,
    borderRadius: 14,
    overflow: 'hidden',
    position: 'relative',
  },
  placeholderCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  avatarCircle: {
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarCircleLarge: {
    width: 78,
    height: 78,
    borderRadius: 39,
  },
  avatarCircleSmall: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },
  avatarText: {
    fontFamily: FONT_SANS_MEDIUM,
    fontWeight: '700',
  },
  placeholderSubtitle: {
    fontFamily: FONT_SANS,
    fontSize: 12,
  },
  tileOverlayBar: {
    position: 'absolute',
    left: 8,
    bottom: 8,
    right: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  tileNameWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: 'rgba(0, 0, 0, 0.62)',
    maxWidth: '100%',
  },
  tileNameText: {
    fontFamily: FONT_SANS_MEDIUM,
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
    flexShrink: 1,
  },

  /* Bottom Floating Toolbar */
  bottomBarWrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 10,
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 18,
    borderWidth: 1,
  },
  ctrlBtn: {
    minWidth: 54,
    minHeight: 50,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  ctrlBtnDanger: {
    backgroundColor: '#DC2626',
  },
  ctrlBtnLeave: {
    backgroundColor: '#B91C1C',
  },
  ctrlLabel: {
    fontFamily: FONT_SANS_MEDIUM,
    fontSize: 10,
    fontWeight: '700',
  },
  countBadge: {
    position: 'absolute',
    top: -5,
    right: -10,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  countBadgeText: {
    fontFamily: FONT_SANS_MEDIUM,
    fontSize: 9,
    fontWeight: '700',
  },
});
