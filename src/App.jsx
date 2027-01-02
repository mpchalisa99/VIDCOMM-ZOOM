/**
 * ============================================================================
 * FILE FRONTEND: src/App.jsx
 * ZOOMAU TACTICAL VIDCOMM DISKOMLEKAU — 100% PRODUCTION WEBRTC & PWA
 *
 * FITUR UTAMA & DESAIN:
 * 1. TATA LETAK & ALUR MIRIP ZOOM ASLI (RAMAH AWAM):
 *    - Halaman awal ringkas 3 kolom: Room ID, Callsign/Nama, dan Tombol "GABUNG RAPAT".
 *    - Pengaturan teknis, sandi, enkripsi AES-256-GCM, dan GPS telemetri berada
 *      di dalam menu "Lanjutan & Keamanan" yang rapi dan tidak membingungkan.
 *    - Di dalam rapat: Layar penuh 100dvh, Video Utama besar di tengah (Speaker View)
 *      dengan strip thumbnail peserta di atas + tombol navigasi halaman (50 peserta/halaman).
 *    - View Switcher: Dukungan beralih ke "Tampilan Galeri" (Gallery Grid) ala Zoom.
 *    - 1 Floating Bottom Bar bergaya Zoom: 9 kontrol utama (Mic, Kamera, Flip, Rekam,
 *      VTT, Chat, Peserta, Tema, Keluar) dengan ikon besar, label 1 kata, touch target >= 44px,
 *      dan padding env(safe-area-inset-bottom).
 *    - Status & tooltip bahasa Indonesia jelas saat mic/kamera/rekam aktif.
 *    - Tombol atau badge "AUDIO ONLY" dihapus total; video langsung aktif saat masuk room!
 *
 * 2. PEMILIH 4 TEMA INSTAN (SIMPAN OTOMATIS DI LOCALSTORAGE):
 *    - Loreng Militer (Camo zaitun gelap & khaki)
 *    - Tactical Black (Hitam pekat slate & merah petir ZoomAU)
 *    - Biru Putih (Latar bersih putih & biru Zoom resmi)
 *    - Pink (Soft rose blush & magenta)
 *    - Terapkan seketika via CSS variables (:root / [data-theme]) tanpa reload.
 *
 * 3. PERTAHANKAN FITUR & STABILITAS:
 *    - Rekam audio rapat hemat file (Opus 28 kbps), Voice-to-Text id-ID,
 *      enkripsi AES-256-GCM opsional, badge WSS/SRTP akurat, dan anti-force-close.
 * ============================================================================
 */

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  LiveKitRoom,
  ParticipantTile,
  RoomAudioRenderer,
  ConnectionQualityIndicator,
  TrackToggle,
  useTracks,
  useConnectionState,
  useRoomContext,
  useParticipants,
  useLocalParticipant,
  useParticipantInfo,
  useChat,
  ParticipantContextIfNeeded,
} from '@livekit/components-react';
import { ConnectionState, ConnectionQuality, DisconnectReason, RoomEvent, Track } from 'livekit-client';
import '@livekit/components-styles';
import {
  Shield,
  Radio,
  Lock,
  Users,
  PhoneOff,
  AlertTriangle,
  SlidersHorizontal,
  Wifi,
  WifiOff,
  QrCode,
  X,
  MessageSquare,
  Send,
  Copy,
  Check,
  KeyRound,
  UserCheck,
  RefreshCw,
  Download,
  Smartphone,
  SwitchCamera,
  MapPin,
  Edit3,
  Share2,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Volume2,
  MonitorUp,
  Video,
  VideoOff,
  Disc,
  Square,
  FileText,
  Mic,
  MicOff,
  AlertCircle,
  Trash2,
  Palette,
  Layout,
  Grid,
  Maximize2,
  Pin,
  PinOff,
  Info,
  ExternalLink,
  VolumeX,
  Crown,
  Settings,
  Camera,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';

// Konstanta Default & Backend
export const API_BASE_URL = 'https://vidcomm-zoom.vercel.app';
const DEFAULT_CALLSIGN = '';
const DEFAULT_ROOM_NAME = 'yes';
const DEFAULT_SANDI = 'yes';
const MAX_GALLERY_TILES_PER_PAGE = 8; // Batas render aman per halaman agar hemat CPU/GPU & anti force-close

/**
 * Mendapatkan daftar endpoint token LiveKit berurutan:
 * - Pada APK, Capacitor, WebView, atau origin non-*.vercel.app (localhost, sandbox AI Studio):
 *   Seluruh pemanggilan wajib memprioritaskan `${API_BASE_URL}/api/livekit-token` dengan mode: "cors".
 * - Fallback berurutan:
 *   1. ${API_BASE_URL}/api/livekit-token
 *   2. ${API_BASE_URL}/api/token
 *   3. /api/livekit-token
 *   4. /api/token
 */
function getLiveKitTokenEndpoints() {
  const isVercelOrigin =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'vidcomm-zoom.vercel.app' ||
      window.location.hostname.endsWith('.vercel.app'));

  if (isVercelOrigin) {
    return [
      '/api/livekit-token',
      '/api/token',
      `${API_BASE_URL}/api/livekit-token`,
      `${API_BASE_URL}/api/token`,
    ];
  }

  // APK, Capacitor, WebView, local dev, atau sandbox AI Studio
  return [
    `${API_BASE_URL}/api/livekit-token`,
    `${API_BASE_URL}/api/token`,
    '/api/livekit-token',
    '/api/token',
  ];
}

// Daftar 8 Channel Fonetik Militer (Terisolasi & Auto-Lock)
const PHONETIC_CHANNELS = [
  'alpha',
  'bravo',
  'charlie',
  'delta',
  'echo',
  'foxtrot',
  'golf',
  'hotel',
];

function getChannelStatusEndpoints() {
  const isVercelOrigin =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'vidcomm-zoom.vercel.app' ||
      window.location.hostname.endsWith('.vercel.app'));

  if (isVercelOrigin) {
    return ['/api/channel-status', `${API_BASE_URL}/api/channel-status`];
  }

  return [`${API_BASE_URL}/api/channel-status`, '/api/channel-status'];
}

function normalizePhoneticChannel(raw) {
  const v = String(raw || '').trim().toLowerCase();
  return PHONETIC_CHANNELS.includes(v) ? v : '';
}

function slugifyRoomSegment(raw) {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

function formatChannelRoomName(channel, rawRoom) {
  const ch = normalizePhoneticChannel(channel) || 'alpha';
  const slug = slugifyRoomSegment(rawRoom) || 'koordinasi';
  if (slug === ch || slug.startsWith(`${ch}-`)) {
    return slug;
  }
  return `${ch}-${slug}`;
}

function isDisplayMediaSupported() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isCapacitorOrWebView =
    Boolean(window.Capacitor?.isNativePlatform?.()) ||
    /;\s*wv\)|WebView|Capacitor/i.test(ua);
  if (isCapacitorOrWebView) return false;
  return Boolean(
    navigator.mediaDevices && typeof navigator.mediaDevices.getDisplayMedia === 'function'
  );
}

function buildMeetingUrl({
  baseOrigin,
  room,
  channel,
  sessionKey,
  sandi,
  presentationMode = false,
}) {
  if (!baseOrigin) return '';
  const params = new URLSearchParams();
  if (room) params.set('room', String(room).trim());
  const cleanChannel = normalizePhoneticChannel(channel);
  if (cleanChannel) params.set('channel', cleanChannel);
  if (sessionKey) params.set('key', String(sessionKey).trim());
  if (sandi) params.set('sandi', String(sandi).trim());
  if (presentationMode) {
    params.set('mode', 'share');
    params.set('mic', 'off');
  }
  return `${baseOrigin}/?${params.toString()}`;
}

function getExternalWebOrigin() {
  if (typeof window === 'undefined') return API_BASE_URL;
  const host = window.location.hostname || '';
  const protocol = window.location.protocol || '';
  // Di dalam APK / Capacitor / localhost WebView, arahkan Chrome ke domain Vercel aktif
  if (
    protocol === 'capacitor:' ||
    protocol === 'ionic:' ||
    protocol === 'file:' ||
    host === 'localhost' ||
    host === '127.0.0.1' ||
    Boolean(window.Capacitor?.isNativePlatform?.()) ||
    /;\s*wv\)/i.test(navigator.userAgent || '')
  ) {
    return API_BASE_URL;
  }
  return window.location.origin;
}

const LOGO_DISKOMLEKAU_SRC = '/assets/aistudio/1794622160588_bf320b0e-picsay__1__166e4b0f.png';
const LOGO_TNI_AU_SRC = '/assets/aistudio/1792503945296_954409ac.jpg';

// Helper salin teks ke clipboard dengan fallback textarea (aman untuk Android WebView / APK)
async function copyTextWithFallback(text) {
  if (!text) return false;
  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Lanjut ke fallback execCommand
    }
  }
  if (typeof document !== 'undefined') {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.top = '-9999px';
      textarea.style.left = '-9999px';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      textarea.setSelectionRange(0, text.length);
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      return ok;
    } catch {
      return false;
    }
  }
  return false;
}

// Helper simpan & baca Key Channel 6 karakter di localStorage
function getSavedChannelKey(channel) {
  if (typeof window === 'undefined') return '';
  const ch = normalizePhoneticChannel(channel);
  if (!ch) return '';
  try {
    return (localStorage.getItem(`zoomau_session_${ch}`) || '').trim().toUpperCase();
  } catch {
    return '';
  }
}

function saveChannelKey(channel, key) {
  if (typeof window === 'undefined') return;
  const ch = normalizePhoneticChannel(channel);
  const cleanKey = String(key || '').trim().toUpperCase();
  if (!ch || !cleanKey) return;
  try {
    localStorage.setItem(`zoomau_session_${ch}`, cleanKey);
  } catch {
    // ignore storage errors
  }
}

// Definisi 6 Tema Gradasi Monokromatik ZoomAU
const THEMES = [
  {
    id: 'tactical',
    name: 'Tactical Black',
    badge: 'Hitam Karbon',
    desc: 'Gradasi hitam karbon (#0A0C0F → #161A20 → #050608), border halus #2E343E, teks #F8FAFC.',
    bgPreview: 'linear-gradient(135deg, #0A0C0F 0%, #161A20 50%, #050608 100%)',
    cardPreview: 'linear-gradient(135deg, rgba(22, 26, 32, 0.96) 0%, rgba(10, 12, 15, 0.98) 100%)',
    accentColor: '#EF4444',
    textColor: '#F8FAFC',
  },
  {
    id: 'camo',
    name: 'Loreng Militer',
    badge: 'Zaitun Monokrom',
    desc: 'Gradasi hijau zaitun (#1A2416 → #26331E → #0F160C), border #4A5D3B, teks #F3F6EE.',
    bgPreview: 'linear-gradient(135deg, #1A2416 0%, #26331E 50%, #0F160C 100%)',
    cardPreview: 'linear-gradient(135deg, rgba(38, 51, 30, 0.95) 0%, rgba(20, 29, 17, 0.98) 100%)',
    accentColor: '#8EA66B',
    textColor: '#F3F6EE',
  },
  {
    id: 'blue',
    name: 'Biru Putih',
    badge: 'Biru Dirgantara',
    desc: 'Gradasi biru dirgantara (#0B1F3A → #163A6B → #071426), border #3B6BA5, teks #FFFFFF.',
    bgPreview: 'linear-gradient(135deg, #0B1F3A 0%, #163A6B 50%, #071426 100%)',
    cardPreview: 'linear-gradient(135deg, rgba(22, 58, 107, 0.94) 0%, rgba(7, 20, 38, 0.98) 100%)',
    accentColor: '#60A5FA',
    textColor: '#FFFFFF',
  },
  {
    id: 'pink',
    name: 'Pink',
    badge: 'Rose Elegan',
    desc: 'Gradasi rose elegan (#3A1024 → #5E1D3C → #240816), border #9D4A71, teks #FFF1F5.',
    bgPreview: 'linear-gradient(135deg, #3A1024 0%, #5E1D3C 50%, #240816 100%)',
    cardPreview: 'linear-gradient(135deg, rgba(94, 29, 60, 0.94) 0%, rgba(36, 8, 22, 0.98) 100%)',
    accentColor: '#F472B6',
    textColor: '#FFF1F5',
  },
  {
    id: 'greystone',
    name: 'Grey Stone',
    badge: 'Abu-abu Batu',
    desc: 'Gradasi abu-abu batu (#1F242B → #343B45 → #14171C), border #5A6473, teks #F3F4F6.',
    bgPreview: 'linear-gradient(135deg, #1F242B 0%, #343B45 50%, #14171C 100%)',
    cardPreview: 'linear-gradient(135deg, rgba(52, 59, 69, 0.95) 0%, rgba(20, 23, 28, 0.98) 100%)',
    accentColor: '#94A3B8',
    textColor: '#F3F4F6',
  },
  {
    id: 'emerald',
    name: 'Emerald Gold',
    badge: 'Zamrud & Emas',
    desc: 'Gradasi hijau zamrud (#05261D → #0C4737 → #031A14), border emas tipis #D4AF37, teks #F8FAFC.',
    bgPreview: 'linear-gradient(135deg, #05261D 0%, #0C4737 50%, #031A14 100%)',
    cardPreview: 'linear-gradient(135deg, rgba(12, 71, 55, 0.95) 0%, rgba(3, 26, 20, 0.98) 100%)',
    accentColor: '#D4AF37',
    textColor: '#F8FAFC',
  },
];

/**
 * Hook Manajemen 6 Tema Instan dengan Sinkronisasi Otomatis ke localStorage
 */
function useAppTheme() {
  const [theme, setThemeState] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('zoomau_theme') || 'tactical';
    }
    return 'tactical';
  });

  const setTheme = useCallback((newTheme) => {
    setThemeState(newTheme);
    if (typeof window !== 'undefined') {
      localStorage.setItem('zoomau_theme', newTheme);
      document.documentElement.setAttribute('data-theme', newTheme);
    }
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      document.documentElement.setAttribute('data-theme', theme);
    }
  }, [theme]);

  return { theme, setTheme, themes: THEMES };
}

/**
 * Generator Callsign Acak Otomatis jika Join via Deep Link tanpa nama
 */
function generateRandomCallsign() {
  const randomNumber = Math.floor(10 + Math.random() * 90);
  return `PERSONEL-${randomNumber}`;
}

/**
 * Helper Ekstraksi Metadata JSON dari Participant LiveKit
 */
function parseParticipantMetadata(participant) {
  if (!participant?.metadata) return null;
  try {
    const parsed = JSON.parse(participant.metadata);
    if (parsed && typeof parsed === 'object') {
      return parsed;
    }
  } catch {
    // Abaikan jika bukan JSON valid
  }
  return null;
}

/**
 * Hook Deteksi Perangkat Mobile vs Desktop
 */
function useIsMobileDevice() {
  const [isMobile, setIsMobile] = useState(() => {
    if (typeof window === 'undefined') return false;
    const ua = window.navigator.userAgent || '';
    const mobileRegex = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i;
    return mobileRegex.test(ua) || window.innerWidth <= 768;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleResize = () => {
      const ua = window.navigator.userAgent || '';
      const mobileRegex = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i;
      setIsMobile(mobileRegex.test(ua) || window.innerWidth <= 768);
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  return isMobile;
}

/**
 * Hook Geolocation & Reverse Geocoding Nominatim OpenStreetMap
 */
function useTacticalGpsLocation() {
  const [gpsState, setGpsState] = useState({
    available: false,
    status: 'MENCARI GPS...',
    lat: null,
    lng: null,
    latLngText: '',
    location: '',
  });

  const lastGeocodeRef = useRef({ lat: null, lng: null });

  const fetchNominatimLocation = useCallback(async (lat, lng) => {
    if (
      lastGeocodeRef.current.lat !== null &&
      Math.abs(lastGeocodeRef.current.lat - lat) < 0.001 &&
      Math.abs(lastGeocodeRef.current.lng - lng) < 0.001
    ) {
      return;
    }
    lastGeocodeRef.current = { lat, lng };

    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=14&addressdetails=1&accept-language=id`,
        {
          headers: { Accept: 'application/json' },
        }
      );

      if (response.ok) {
        const data = await response.json();
        const addr = data?.address || {};

        const rawKecamatan =
          addr.suburb ||
          addr.city_district ||
          addr.municipality ||
          addr.town ||
          addr.village ||
          addr.neighbourhood ||
          '';
        const rawKotaKab =
          addr.city ||
          addr.county ||
          addr.regency ||
          addr.state_district ||
          addr.state ||
          '';

        const cleanKec = rawKecamatan.replace(/^(Kecamatan|Kec\.)\s+/i, '').trim();
        const formattedKec = cleanKec ? `Kec. ${cleanKec}` : '';
        const cleanKota = rawKotaKab.trim();

        const parts = [formattedKec, cleanKota].filter(Boolean);
        const uniqueParts = parts.filter((item, index) => parts.indexOf(item) === index);
        const locationName = uniqueParts.join(', ');

        if (locationName) {
          setGpsState((prev) => ({
            ...prev,
            location: locationName,
          }));
          return;
        }
      }
    } catch {
      // Fallback geocode
    }

    try {
      const fbRes = await fetch(
        `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=id`
      );
      if (fbRes.ok) {
        const fbData = await fbRes.json();
        const rawKec = (fbData.locality || '').replace(/^(Kecamatan|Kec\.)\s+/i, '').trim();
        const formattedKec = rawKec ? `Kec. ${rawKec}` : '';
        const kota = (fbData.city || fbData.principalSubdivision || '').trim();
        const parts = [formattedKec, kota].filter(Boolean);
        const uniqueParts = parts.filter((item, index) => parts.indexOf(item) === index);
        const locationName = uniqueParts.join(', ');

        if (locationName) {
          setGpsState((prev) => ({
            ...prev,
            location: locationName,
          }));
        }
      }
    } catch {
      // Tetap tampilkan koordinat jika offline
    }
  }, []);

  const triggerGetCurrentPosition = useCallback(() => {
    if (typeof window === 'undefined' || !('geolocation' in navigator)) {
      setGpsState((prev) => ({
        ...prev,
        available: false,
        status: 'GPS TIDAK TERSEDIA',
      }));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        const formattedCoord = `${latitude.toFixed(5)},${longitude.toFixed(5)}`;

        setGpsState((prev) => ({
          ...prev,
          available: true,
          status: 'GPS LOCKED',
          lat: latitude,
          lng: longitude,
          latLngText: formattedCoord,
        }));

        fetchNominatimLocation(latitude, longitude);
      },
      (err) => {
        setGpsState((prev) => ({
          ...prev,
          available: false,
          status: err.code === 1 ? 'IZIN GPS DITOLAK' : 'GPS STANDBY',
        }));
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 15000,
      }
    );
  }, [fetchNominatimLocation]);

  useEffect(() => {
    triggerGetCurrentPosition();

    if (typeof window === 'undefined' || !('geolocation' in navigator)) return;

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        const formattedCoord = `${latitude.toFixed(5)},${longitude.toFixed(5)}`;

        setGpsState((prev) => ({
          ...prev,
          available: true,
          status: 'GPS LOCKED',
          lat: latitude,
          lng: longitude,
          latLngText: formattedCoord,
        }));

        fetchNominatimLocation(latitude, longitude);
      },
      () => {},
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 10000,
      }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [triggerGetCurrentPosition, fetchNominatimLocation]);

  return {
    ...gpsState,
    refreshGps: triggerGetCurrentPosition,
  };
}

/**
 * Hook PWA Install Prompt
 */
function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const checkStandalone = () => {
      const isStandaloneMedia = window.matchMedia('(display-mode: standalone)').matches;
      const isIOSStandalone = window.navigator.standalone === true;
      const isAndroidApp = document.referrer.includes('android-app://');
      return isStandaloneMedia || isIOSStandalone || isAndroidApp;
    };

    setIsInstalled(checkStandalone());

    const mql = window.matchMedia('(display-mode: standalone)');
    const handleMql = (e) => setIsInstalled(e.matches || checkStandalone());
    try {
      mql.addEventListener('change', handleMql);
    } catch {
      mql.addListener?.(handleMql);
    }

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const handleBeforeInstallPrompt = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      try {
        mql.removeEventListener('change', handleMql);
      } catch {
        mql.removeListener?.(handleMql);
      }
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const triggerInstall = async () => {
    if (!deferredPrompt) return false;
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice && choice.outcome === 'accepted') {
        setIsInstalled(true);
        setDeferredPrompt(null);
        return true;
      }
    } catch (err) {
      console.warn('[PWA] Error launching install prompt:', err);
    }
    return false;
  };

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    isIOS,
    triggerInstall,
  };
}

/**
 * Tombol Pasang APK / PWA
 */
function PWAInstallButton({ compact = false }) {
  const { isInstallable, isInstalled, isIOS, triggerInstall } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await triggerInstall();
      if (!accepted) {
        setShowGuideModal(true);
      }
    } else {
      setShowGuideModal(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`rounded-xl border font-bold tracking-normal uppercase flex items-center justify-center gap-1.5 transition-all cursor-pointer shrink-0 shadow-sm hover:opacity-90 active:scale-95 ${
          compact ? 'px-2 py-1 text-[10px] sm:text-xs' : 'px-3 py-1.5 text-xs'
        }`}
        style={{
          backgroundColor: 'var(--color-surface)',
          borderColor: 'var(--color-border)',
          color: 'var(--color-text)',
        }}
        title="Pasang ZoomAU ke Layar Utama HP (APK Standalone)"
      >
        <img
          src="/pwa-192x192.png"
          alt="Icon ZoomAU"
          className="w-4 h-4 rounded-full object-cover shrink-0"
        />
        <span>{compact ? 'APK' : 'PASANG APK'}</span>
      </button>

      {showGuideModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div
            className="w-full max-w-sm rounded-2xl p-5 shadow-2xl border space-y-3.5 text-left"
            style={{
              backgroundColor: 'var(--color-surface)',
              borderColor: 'var(--color-border)',
              color: 'var(--color-text)',
            }}
          >
            <div className="flex items-center justify-between border-b pb-2.5" style={{ borderColor: 'var(--color-border-subtle)' }}>
              <div className="flex items-center gap-2.5">
                <img
                  src="/pwa-192x192.png"
                  alt="ZoomAU Icon"
                  className="w-10 h-10 rounded-xl shadow border shrink-0"
                  style={{ borderColor: 'var(--color-border)' }}
                />
                <div>
                  <h3 className="text-xs sm:text-sm font-bold uppercase leading-snug">
                    PASANG ZOOMAU KE HP
                  </h3>
                  <p className="text-[10px] opacity-80 font-semibold tracking-normal">
                    APK STANDALONE FULLSCREEN
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="p-1 rounded-lg border hover:opacity-80 cursor-pointer"
                style={{ borderColor: 'var(--color-border-subtle)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isInstallable && (
              <button
                type="button"
                onClick={async () => {
                  await triggerInstall();
                  setShowGuideModal(false);
                }}
                className="w-full py-2.5 px-3 rounded-xl font-bold text-xs tracking-normal uppercase flex items-center justify-center gap-2 shadow-md cursor-pointer transition active:scale-98"
                style={{
                  backgroundColor: 'var(--color-accent)',
                  color: 'var(--color-accent-text)',
                }}
              >
                <Download className="w-4 h-4" />
                <span>PASANG APK SEKARANG (OTOMATIS)</span>
              </button>
            )}

            {isIOS ? (
              <div className="space-y-2 text-xs leading-relaxed opacity-90">
                <p className="font-bold flex items-center gap-1.5" style={{ color: 'var(--color-accent)' }}>
                  <Smartphone className="w-4 h-4" /> Panduan iPhone / iPad (Safari):
                </p>
                <ol className="list-decimal list-inside space-y-1.5 text-[11px]">
                  <li>Ketuk ikon <strong>Bagikan (Share)</strong> di bilah bawah Safari.</li>
                  <li>Pilih <strong>&quot;Tambahkan ke Layar Utama&quot;</strong>.</li>
                  <li>Ketuk <strong>Tambah</strong> di pojok kanan atas. Ikon ZoomAU akan muncul di layar iPhone.</li>
                </ol>
              </div>
            ) : (
              <div className="space-y-2 text-xs leading-relaxed opacity-90">
                <p className="font-bold flex items-center gap-1.5" style={{ color: 'var(--color-accent)' }}>
                  <Smartphone className="w-4 h-4" /> Panduan Android (Chrome / Edge):
                </p>
                <ol className="list-decimal list-inside space-y-1.5 text-[11px]">
                  <li>Buka link aplikasi di tab utama <strong>Google Chrome</strong>.</li>
                  <li>Ketuk tombol menu <strong>Titik Tiga (⋮)</strong> di pojok kanan atas.</li>
                  <li>Pilih <strong>&quot;Instal aplikasi&quot;</strong> atau <strong>&quot;Tambahkan ke Layar Utama&quot;</strong>.</li>
                  <li>Konfirmasi <strong>Instal</strong>. WebAPK ZoomAU akan otomatis terpasang dengan ikon resmi!</li>
                </ol>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="w-full py-2 rounded-xl border font-bold text-xs tracking-normal uppercase cursor-pointer hover:opacity-80 transition"
              style={{
                backgroundColor: 'var(--color-surface-subtle)',
                borderColor: 'var(--color-border-subtle)',
              }}
            >
              TUTUP
            </button>
          </div>
        </div>
      )}
    </>
  );
}

/**
 * Banner Pasang APK / PWA (Muncul di Lobby jika belum diinstal sebagai Standalone)
 */
function PWAInstallBanner() {
  const { isInstallable, isInstalled, isIOS, triggerInstall } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  // Jangan tampilkan jika sudah diinstal sebagai PWA standalone atau user menutup sementara
  if (isInstalled || dismissed) return null;

  const handleInstallClick = async () => {
    if (isInstallable) {
      const accepted = await triggerInstall();
      if (!accepted) {
        setShowGuideModal(true);
      }
    } else {
      setShowGuideModal(true);
    }
  };

  return (
    <>
      <div
        className="w-full rounded-2xl p-3.5 sm:p-4 border shadow-md flex items-center justify-between gap-3 text-left transition-all"
        style={{
          backgroundColor: 'var(--color-surface)',
          borderColor: 'var(--color-border)',
          color: 'var(--color-text)',
        }}
      >
        <div className="flex items-center gap-3 min-w-0">
          <img
            src="/pwa-192x192.png"
            alt="ZoomAU APK"
            className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl shadow-xs border shrink-0 object-cover"
            style={{ borderColor: 'var(--color-border)' }}
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs sm:text-sm font-extrabold tracking-wide uppercase">
                PASANG ZOOMAU (APK)
              </span>
              <span
                className="text-[9px] px-1.5 py-0.5 rounded-full font-bold uppercase tracking-normal"
                style={{
                  backgroundColor: 'var(--color-surface-subtle)',
                  color: 'var(--color-accent)',
                  border: '1px solid var(--color-border-subtle)',
                }}
              >
                STANDALONE APK
              </span>
            </div>
            <p className="text-[11px] opacity-75 truncate sm:whitespace-normal leading-tight mt-0.5">
              Akses cepat tanpa browser bar, layar penuh 100dvh & stabil di HP.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleInstallClick}
            className="px-3 py-2 sm:px-4 sm:py-2 rounded-xl font-bold text-xs tracking-normal uppercase flex items-center gap-1.5 cursor-pointer shadow-sm hover:opacity-90 active:scale-95 transition"
            style={{
              backgroundColor: 'var(--color-accent)',
              color: 'var(--color-accent-text)',
            }}
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">PASANG SEKARANG</span>
            <span className="sm:hidden">PASANG</span>
          </button>

          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="p-1.5 rounded-lg border hover:opacity-75 cursor-pointer transition text-xs"
            style={{ borderColor: 'var(--color-border-subtle)' }}
            title="Sembunyikan sementara"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {showGuideModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div
            className="w-full max-w-sm rounded-2xl p-5 shadow-2xl border space-y-3.5 text-left"
            style={{
              backgroundColor: 'var(--color-surface)',
              borderColor: 'var(--color-border)',
              color: 'var(--color-text)',
            }}
          >
            <div
              className="flex items-center justify-between border-b pb-2.5"
              style={{ borderColor: 'var(--color-border-subtle)' }}
            >
              <div className="flex items-center gap-2.5">
                <img
                  src="/pwa-192x192.png"
                  alt="ZoomAU Icon"
                  className="w-10 h-10 rounded-xl shadow border shrink-0"
                  style={{ borderColor: 'var(--color-border)' }}
                />
                <div>
                  <h3 className="text-xs sm:text-sm font-bold uppercase leading-snug">
                    PASANG ZOOMAU KE HP
                  </h3>
                  <p className="text-[10px] opacity-80 font-semibold tracking-normal">
                    APK STANDALONE FULLSCREEN
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="p-1 rounded-lg border hover:opacity-80 cursor-pointer"
                style={{ borderColor: 'var(--color-border-subtle)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isInstallable && (
              <button
                type="button"
                onClick={async () => {
                  await triggerInstall();
                  setShowGuideModal(false);
                }}
                className="w-full py-2.5 px-3 rounded-xl font-bold text-xs tracking-normal uppercase flex items-center justify-center gap-2 shadow-md cursor-pointer transition active:scale-98"
                style={{
                  backgroundColor: 'var(--color-accent)',
                  color: 'var(--color-accent-text)',
                }}
              >
                <Download className="w-4 h-4" />
                <span>PASANG APK SEKARANG (OTOMATIS)</span>
              </button>
            )}

            {isIOS ? (
              <div className="space-y-2 text-xs leading-relaxed opacity-90">
                <p className="font-bold flex items-center gap-1.5" style={{ color: 'var(--color-accent)' }}>
                  <Smartphone className="w-4 h-4" /> Panduan iPhone / iPad (Safari):
                </p>
                <ol className="list-decimal list-inside space-y-1.5 text-[11px]">
                  <li>Ketuk tombol <strong>Bagikan (Share)</strong> di bilah bawah Safari.</li>
                  <li>Pilih <strong>&quot;Tambahkan ke Layar Utama&quot;</strong>.</li>
                  <li>Ketuk <strong>Tambah</strong> di pojok kanan atas.</li>
                </ol>
              </div>
            ) : (
              <div className="space-y-2 text-xs leading-relaxed opacity-90">
                <p className="font-bold flex items-center gap-1.5" style={{ color: 'var(--color-accent)' }}>
                  <Smartphone className="w-4 h-4" /> Panduan Android (Chrome / Edge):
                </p>
                <ol className="list-decimal list-inside space-y-1.5 text-[11px]">
                  <li>Buka link aplikasi di tab browser <strong>Google Chrome</strong>.</li>
                  <li>Ketuk menu <strong>Titik Tiga (⋮)</strong> di pojok kanan atas.</li>
                  <li>Pilih <strong>&quot;Instal aplikasi&quot;</strong> atau <strong>&quot;Tambahkan ke Layar Utama&quot;</strong>.</li>
                  <li>Konfirmasi <strong>Instal</strong>. Aplikasi akan terpasang di HP dengan ikon resmi ZoomAU.</li>
                </ol>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="w-full py-2 rounded-xl border font-bold text-xs tracking-normal uppercase cursor-pointer hover:opacity-80 transition"
              style={{
                backgroundColor: 'var(--color-surface-subtle)',
                borderColor: 'var(--color-border-subtle)',
              }}
            >
              TUTUP
            </button>
          </div>
        </div>
      )}
    </>
  );
}

/**
 * Komponen Panel Pengaturan Terpadu (Bottom-Sheet di HP/Tablet, Modal di Desktop)
 * Menyatukan Tema (5 tema), Perangkat (Kamera/Mikrofon/Speaker), Tampilan Rapat,
 * Fitur Rekam / VTT, Info Keamanan Koneksi, QR Undangan, dan Bagikan Aplikasi.
 */
function SettingsSheetModal({
  isOpen,
  onClose,
  currentTheme,
  onSelectTheme,
  viewMode,
  onChangeViewMode,
  inCall = false,
  room = null,
  audioRecorder = null,
  voiceToText = null,
  onToggleVtt = null,
  onOpenQrModal = null,
  onShareApp = null,
  shareLinkStatus = '',
  activeChannel = '',
  roomName = '',
  sessionKey = '',
  isHost = false,
  isPresentationMode = false,
}) {
  const [cameras, setCameras] = useState([]);
  const [mics, setMics] = useState([]);
  const [speakers, setSpeakers] = useState([]);
  const [selectedCameraId, setSelectedCameraId] = useState('');
  const [selectedMicId, setSelectedMicId] = useState('');
  const [keyCopied, setKeyCopied] = useState(false);
  const [selectedSpeakerId, setSelectedSpeakerId] = useState('');
  const [deviceNotice, setDeviceNotice] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    const loadDevices = async () => {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
        return;
      }
      try {
        const list = await navigator.mediaDevices.enumerateDevices();
        if (cancelled) return;
        const cams = list.filter((d) => d.kind === 'videoinput');
        const audIns = list.filter((d) => d.kind === 'audioinput');
        const audOuts = list.filter((d) => d.kind === 'audiooutput');
        setCameras(cams);
        setMics(audIns);
        setSpeakers(audOuts);

        const activeCam =
          typeof room?.getActiveDevice === 'function' ? room.getActiveDevice('videoinput') : '';
        const activeMic =
          typeof room?.getActiveDevice === 'function' ? room.getActiveDevice('audioinput') : '';
        const activeSpk =
          typeof room?.getActiveDevice === 'function' ? room.getActiveDevice('audiooutput') : '';

        setSelectedCameraId(
          activeCam ||
            localStorage.getItem('zoomau_camera_id') ||
            cams[0]?.deviceId ||
            ''
        );
        setSelectedMicId(
          activeMic ||
            localStorage.getItem('zoomau_mic_id') ||
            audIns[0]?.deviceId ||
            ''
        );
        setSelectedSpeakerId(
          activeSpk ||
            localStorage.getItem('zoomau_speaker_id') ||
            audOuts[0]?.deviceId ||
            ''
        );
      } catch {
        // Biarkan kosong jika WebView tidak mengizinkan enumerateDevices
      }
    };

    loadDevices();
    return () => {
      cancelled = true;
    };
  }, [isOpen, room]);

  const handleDeviceChange = async (kind, deviceId) => {
    setDeviceNotice('');
    if (kind === 'videoinput') {
      setSelectedCameraId(deviceId);
      try {
        localStorage.setItem('zoomau_camera_id', deviceId);
      } catch {
        // ignore storage errors
      }
    } else if (kind === 'audioinput') {
      setSelectedMicId(deviceId);
      try {
        localStorage.setItem('zoomau_mic_id', deviceId);
      } catch {
        // ignore storage errors
      }
    } else if (kind === 'audiooutput') {
      setSelectedSpeakerId(deviceId);
      try {
        localStorage.setItem('zoomau_speaker_id', deviceId);
      } catch {
        // ignore storage errors
      }
    }

    if (inCall && room && typeof room.switchActiveDevice === 'function' && deviceId) {
      try {
        await room.switchActiveDevice(kind, deviceId);
        const label =
          kind === 'videoinput' ? 'Kamera' : kind === 'audioinput' ? 'Mikrofon' : 'Speaker';
        setDeviceNotice(`${label} berhasil diperbarui.`);
      } catch {
        setDeviceNotice('Perangkat tidak didukung untuk diganti langsung di perangkat ini.');
      }
    } else {
      setDeviceNotice('Pilihan perangkat disimpan.');
    }
  };

  if (!isOpen) return null;

  const channelLabel = (normalizePhoneticChannel(activeChannel) || 'alpha').toUpperCase();

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="theme-glass w-full sm:max-w-lg max-h-[88dvh] rounded-t-3xl sm:rounded-2xl shadow-2xl border flex flex-col overflow-hidden text-left"
        style={{
          backgroundColor: 'var(--color-surface)',
          borderColor: 'var(--color-border)',
          color: 'var(--color-text)',
          paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        }}
      >
        {/* Drag Handle (Mobile Bottom Sheet) */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0">
          <div
            className="w-10 h-1 rounded-full opacity-40"
            style={{ backgroundColor: 'var(--color-text-muted)' }}
          />
        </div>

        {/* Header */}
        <div
          className="flex items-center justify-between px-5 py-3.5 border-b shrink-0"
          style={{ borderColor: 'var(--color-border-subtle)' }}
        >
          <div className="flex items-center gap-2.5">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center border shrink-0"
              style={{
                backgroundColor: 'var(--color-surface-subtle)',
                borderColor: 'var(--color-border)',
              }}
            >
              <Settings className="w-4.5 h-4.5" style={{ color: 'var(--color-accent)' }} />
            </div>
            <div>
              <h3 className="text-sm font-bold tracking-wide">Pengaturan ZoomAU</h3>
              <p className="text-[11px] opacity-75">
                Tema, perangkat audio/video, tampilan & keamanan
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl border flex items-center justify-center hover:opacity-80 transition cursor-pointer shrink-0"
            style={{
              backgroundColor: 'var(--color-surface-subtle)',
              borderColor: 'var(--color-border-subtle)',
            }}
            aria-label="Tutup Pengaturan"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {/* 1. PILIHAN TEMA (6 TEMA) */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-normal flex items-center gap-1.5 opacity-90">
                <Palette className="w-3.5 h-3.5" style={{ color: 'var(--color-accent)' }} />
                <span>Tema Tampilan</span>
              </h4>
              <span className="text-[10px] opacity-70">6 Tema · Simpan Otomatis</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {THEMES.map((t) => {
                const isSelected = currentTheme === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onSelectTheme(t.id)}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                      isSelected ? 'ring-2 shadow-md' : 'hover:opacity-90'
                    }`}
                    style={{
                      background: t.cardPreview,
                      borderColor: isSelected ? t.accentColor : 'var(--color-border-subtle)',
                      color: t.textColor,
                      boxShadow: isSelected ? `0 0 12px ${t.accentColor}40` : undefined,
                    }}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-4 h-4 rounded-full border border-white/25 shrink-0 shadow-xs"
                        style={{ backgroundColor: t.accentColor }}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate">{t.name}</div>
                        <div className="text-[10px] opacity-75 truncate">{t.badge}</div>
                      </div>
                    </div>
                    {isSelected && (
                      <span
                        className="w-5 h-5 rounded-full flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: t.accentColor,
                          color: t.id === 'tactical' ? '#ffffff' : '#0b0f14',
                        }}
                      >
                        <Check className="w-3 h-3 stroke-[3]" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          {/* 2. TAMPILAN RAPAT (GALERI / FOKUS) */}
          {onChangeViewMode && (
            <section
              className="space-y-2.5 pt-4 border-t"
              style={{ borderColor: 'var(--color-border-subtle)' }}
            >
              <h4 className="text-xs font-bold uppercase tracking-normal flex items-center gap-1.5 opacity-90">
                <Layout className="w-3.5 h-3.5" style={{ color: 'var(--color-accent)' }} />
                <span>Tampilan Rapat</span>
              </h4>
              <div
                className="grid grid-cols-2 gap-2 p-1 rounded-xl border"
                style={{
                  backgroundColor: 'var(--color-surface-subtle)',
                  borderColor: 'var(--color-border-subtle)',
                }}
              >
                <button
                  type="button"
                  onClick={() => onChangeViewMode('speaker')}
                  className="py-2.5 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
                  style={
                    viewMode === 'speaker'
                      ? {
                          backgroundColor: 'var(--color-accent)',
                          color: 'var(--color-accent-text)',
                        }
                      : { color: 'var(--color-text)' }
                  }
                >
                  <Layout className="w-3.5 h-3.5" />
                  <span>Fokus Pembicara</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeViewMode('gallery')}
                  className="py-2.5 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
                  style={
                    viewMode === 'gallery'
                      ? {
                          backgroundColor: 'var(--color-accent)',
                          color: 'var(--color-accent-text)',
                        }
                      : { color: 'var(--color-text)' }
                  }
                >
                  <Grid className="w-3.5 h-3.5" />
                  <span>Galeri Peserta</span>
                </button>
              </div>
            </section>
          )}

          {/* 3. PENGATURAN PERANGKAT (KAMERA, MIKROFON, SPEAKER) */}
          <section
            className="space-y-2.5 pt-4 border-t"
            style={{ borderColor: 'var(--color-border-subtle)' }}
          >
            <h4 className="text-xs font-bold uppercase tracking-normal flex items-center gap-1.5 opacity-90">
              <Camera className="w-3.5 h-3.5" style={{ color: 'var(--color-accent)' }} />
              <span>Perangkat Audio & Video</span>
            </h4>
            <div className="space-y-2.5">
              <div>
                <label className="text-[11px] font-semibold opacity-80 flex items-center gap-1.5 mb-1">
                  <Video className="w-3.5 h-3.5" /> Kamera
                </label>
                <select
                  value={selectedCameraId}
                  onChange={(e) => handleDeviceChange('videoinput', e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border text-xs outline-none cursor-pointer"
                  style={{
                    backgroundColor: 'var(--color-input-bg)',
                    borderColor: 'var(--color-input-border)',
                    color: 'var(--color-input-text)',
                  }}
                >
                  {cameras.length === 0 ? (
                    <option value="">Kamera Bawaan Perangkat</option>
                  ) : (
                    cameras.map((d, idx) => (
                      <option key={d.deviceId || idx} value={d.deviceId}>
                        {d.label || `Kamera ${idx + 1}`}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label className="text-[11px] font-semibold opacity-80 flex items-center gap-1.5 mb-1">
                  <Mic className="w-3.5 h-3.5" /> Mikrofon
                </label>
                <select
                  value={selectedMicId}
                  onChange={(e) => handleDeviceChange('audioinput', e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border text-xs outline-none cursor-pointer"
                  style={{
                    backgroundColor: 'var(--color-input-bg)',
                    borderColor: 'var(--color-input-border)',
                    color: 'var(--color-input-text)',
                  }}
                >
                  {mics.length === 0 ? (
                    <option value="">Mikrofon Bawaan Perangkat</option>
                  ) : (
                    mics.map((d, idx) => (
                      <option key={d.deviceId || idx} value={d.deviceId}>
                        {d.label || `Mikrofon ${idx + 1}`}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label className="text-[11px] font-semibold opacity-80 flex items-center gap-1.5 mb-1">
                  <Volume2 className="w-3.5 h-3.5" /> Speaker / Audio Output
                </label>
                <select
                  value={selectedSpeakerId}
                  onChange={(e) => handleDeviceChange('audiooutput', e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border text-xs outline-none cursor-pointer"
                  style={{
                    backgroundColor: 'var(--color-input-bg)',
                    borderColor: 'var(--color-input-border)',
                    color: 'var(--color-input-text)',
                  }}
                >
                  {speakers.length === 0 ? (
                    <option value="">Speaker Bawaan Sistem</option>
                  ) : (
                    speakers.map((d, idx) => (
                      <option key={d.deviceId || idx} value={d.deviceId}>
                        {d.label || `Speaker ${idx + 1}`}
                      </option>
                    ))
                  )}
                </select>
              </div>

              {deviceNotice && (
                <p className="text-[11px] font-medium text-emerald-400 flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5" />
                  <span>{deviceNotice}</span>
                </p>
              )}
            </div>
          </section>

          {/* 4. FITUR RAPAT (REKAM & VTT) — SAAT DI DALAM RAPAT */}
          {inCall && (audioRecorder || onToggleVtt) && (
            <section
              className="space-y-2.5 pt-4 border-t"
              style={{ borderColor: 'var(--color-border-subtle)' }}
            >
              <h4 className="text-xs font-bold uppercase tracking-normal flex items-center gap-1.5 opacity-90">
                <SlidersHorizontal className="w-3.5 h-3.5" style={{ color: 'var(--color-accent)' }} />
                <span>Fitur Rapat</span>
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {audioRecorder && (
                  <button
                    type="button"
                    onClick={() => {
                      if (audioRecorder.isRecording) {
                        audioRecorder.stopRecording();
                      } else {
                        audioRecorder.startRecording();
                      }
                    }}
                    className={`p-3 rounded-xl border flex items-center gap-2.5 text-left transition cursor-pointer ${
                      audioRecorder.isRecording
                        ? 'bg-red-600 border-red-500 text-white shadow-md'
                        : 'hover:opacity-85'
                    }`}
                    style={
                      !audioRecorder.isRecording
                        ? {
                            backgroundColor: 'var(--color-surface-subtle)',
                            borderColor: 'var(--color-border-subtle)',
                            color: 'var(--color-text)',
                          }
                        : undefined
                    }
                  >
                    {audioRecorder.isRecording ? (
                      <Square className="w-4.5 h-4.5 fill-current shrink-0" />
                    ) : (
                      <Disc className="w-4.5 h-4.5 shrink-0" style={{ color: 'var(--color-accent)' }} />
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-bold">
                        {audioRecorder.isRecording
                          ? `Hentikan (${audioRecorder.durationText})`
                          : 'Rekam Audio Rapat'}
                      </div>
                      <div className="text-[10px] opacity-75">Opus hemat 28 kbps</div>
                    </div>
                  </button>
                )}

                {onToggleVtt && (
                  <button
                    type="button"
                    onClick={() => {
                      onToggleVtt();
                      onClose();
                    }}
                    className={`p-3 rounded-xl border flex items-center gap-2.5 text-left transition cursor-pointer ${
                      voiceToText?.isListening
                        ? 'bg-cyan-600/20 border-cyan-400 text-cyan-300'
                        : 'hover:opacity-85'
                    }`}
                    style={
                      !voiceToText?.isListening
                        ? {
                            backgroundColor: 'var(--color-surface-subtle)',
                            borderColor: 'var(--color-border-subtle)',
                            color: 'var(--color-text)',
                          }
                        : undefined
                    }
                  >
                    <FileText
                      className="w-4.5 h-4.5 shrink-0"
                      style={{
                        color: voiceToText?.isListening ? undefined : 'var(--color-accent)',
                      }}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold">Transkrip Suara (VTT)</div>
                      <div className="text-[10px] opacity-75">
                        {voiceToText?.isListening ? 'Sedang aktif · id-ID' : 'Buka panel transkrip'}
                      </div>
                    </div>
                  </button>
                )}
              </div>
            </section>
          )}

          {/* 5. INFO KEAMANAN & UNGGAH/BAGIKAN */}
          <section
            className="space-y-2.5 pt-4 border-t"
            style={{ borderColor: 'var(--color-border-subtle)' }}
          >
            <h4 className="text-xs font-bold uppercase tracking-normal flex items-center gap-1.5 opacity-90">
              <Shield className="w-3.5 h-3.5" style={{ color: 'var(--color-accent)' }} />
              <span>Keamanan Koneksi & Undangan</span>
            </h4>
            <div
              className="p-3 rounded-xl border space-y-1.5 text-[11px]"
              style={{
                backgroundColor: 'var(--color-surface-subtle)',
                borderColor: 'var(--color-border-subtle)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="opacity-75">Protokol Enkripsi</span>
                <span className="font-bold text-emerald-400">WSS TLS 1.3 · SRTP 256-bit</span>
              </div>
              {inCall && (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <span className="opacity-75">Channel Aktif</span>
                    <span className="font-bold" style={{ color: 'var(--color-accent)' }}>
                      {channelLabel} {isHost ? '· HOST' : ''}
                    </span>
                  </div>
                  {roomName && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="opacity-75">Ruang Rapat</span>
                      <span className="font-semibold truncate max-w-[190px]">
                        {roomName}
                      </span>
                    </div>
                  )}
                  {sessionKey && (
                    <div className="flex items-center justify-between gap-2 pt-1 border-t" style={{ borderColor: 'var(--color-border-subtle)' }}>
                      <span className="opacity-75 flex items-center gap-1">
                        <KeyRound className="w-3 h-3" style={{ color: 'var(--color-accent)' }} />
                        Key Channel
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await copyTextWithFallback(sessionKey);
                          if (ok) {
                            setKeyCopied(true);
                            setTimeout(() => setKeyCopied(false), 2000);
                          }
                        }}
                        className="px-2 py-0.5 rounded-lg border font-key-code font-bold flex items-center gap-1.5 cursor-pointer hover:opacity-85 transition"
                        style={{
                          backgroundColor: 'var(--color-badge-bg)',
                          borderColor: 'var(--color-accent)',
                          color: 'var(--color-text)',
                        }}
                        title="Salin Key Channel"
                      >
                        <span>Key: {sessionKey}</span>
                        {keyCopied ? (
                          <Check className="w-3 h-3 text-emerald-400" />
                        ) : (
                          <Copy className="w-3 h-3 opacity-80" />
                        )}
                      </button>
                    </div>
                  )}
                  {isPresentationMode && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="opacity-75">Mode Audio</span>
                      <span className="font-bold text-amber-300">Presentasi (Bebas-Echo)</span>
                    </div>
                  )}
                </>
              )}
              <div className="flex items-center justify-between gap-2">
                <span className="opacity-75">Keamanan Data/File</span>
                <span className="opacity-85 font-semibold">AES-256-GCM (Opsional)</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {onShareApp && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onShareApp();
                  }}
                  className="py-2.5 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer shadow-xs active:scale-98"
                  style={{
                    backgroundColor: 'var(--color-accent)',
                    color: 'var(--color-accent-text)',
                  }}
                >
                  <Share2 className="w-4 h-4 shrink-0" />
                  <span>Bagikan Aplikasi</span>
                </button>
              )}
              {inCall && onOpenQrModal && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenQrModal();
                  }}
                  className="py-2.5 px-3 rounded-xl border font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer hover:opacity-85 active:scale-98"
                  style={{
                    backgroundColor: 'var(--color-surface-subtle)',
                    borderColor: 'var(--color-border)',
                    color: 'var(--color-text)',
                  }}
                >
                  <QrCode className="w-4 h-4 shrink-0" style={{ color: 'var(--color-accent)' }} />
                  <span>QR Code Undangan</span>
                </button>
              )}
            </div>
          </section>
        </div>

        {/* Footer */}
        <div
          className="px-5 py-3 border-t flex justify-end shrink-0"
          style={{ borderColor: 'var(--color-border-subtle)' }}
        >
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-normal transition cursor-pointer active:scale-95"
            style={{
              backgroundColor: 'var(--color-surface-hover)',
              color: 'var(--color-text)',
            }}
          >
            Selesai
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Komponen Modal / Bottom-Sheet Bagikan Tautan Langsung (WhatsApp, Telegram, SMS, Salin Link)
 * Tidak bergantung pada navigator.share() sehingga 100% jalan di Android WebView APK & PC.
 */
function ShareSheetModal({
  isOpen,
  onClose,
  channelName,
  sessionKey = '',
  linkRapat,
  onCopySuccess,
}) {
  const [copiedLocal, setCopiedLocal] = useState(false);
  const [keyCopiedLocal, setKeyCopiedLocal] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setCopiedLocal(false);
      setKeyCopiedLocal(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const namaChannel = (channelName || 'ALPHA').toUpperCase();
  const cleanKey = String(sessionKey || '').trim().toUpperCase();
  const safeLink = linkRapat || API_BASE_URL;
  const teksPesan = cleanKey
    ? `Silakan bergabung ke rapat ZoomAU (Channel: ${namaChannel}, Key: ${cleanKey}).`
    : `Silakan bergabung ke rapat ZoomAU (Channel: ${namaChannel}).`;
  const pesanLengkap = `${teksPesan} Klik tautan: ${safeLink}`;

  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(pesanLengkap)}`;
  const telegramHref = `https://t.me/share/url?url=${encodeURIComponent(safeLink)}&text=${encodeURIComponent(teksPesan)}`;
  const smsHref = `sms:?body=${encodeURIComponent(pesanLengkap)}`;

  const handleCopy = async () => {
    const ok = await copyTextWithFallback(pesanLengkap);
    if (ok) {
      setCopiedLocal(true);
      if (onCopySuccess) onCopySuccess('Link disalin!');
      setTimeout(() => setCopiedLocal(false), 2600);
    }
  };

  const handleCopyKey = async () => {
    if (!cleanKey) return;
    const ok = await copyTextWithFallback(cleanKey);
    if (ok) {
      setKeyCopiedLocal(true);
      if (onCopySuccess) onCopySuccess(`Key ${cleanKey} disalin!`);
      setTimeout(() => setKeyCopiedLocal(false), 2200);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[55] bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="theme-glass w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl shadow-2xl border flex flex-col overflow-hidden text-left"
        style={{
          backgroundColor: 'var(--color-surface)',
          borderColor: 'var(--color-border)',
          color: 'var(--color-text)',
          paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        }}
      >
        {/* Drag Handle (Mobile Bottom Sheet) */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0">
          <div
            className="w-10 h-1 rounded-full opacity-40"
            style={{ backgroundColor: 'var(--color-text-muted)' }}
          />
        </div>

        {/* Header */}
        <div
          className="flex items-center justify-between px-5 py-3.5 border-b shrink-0"
          style={{ borderColor: 'var(--color-border-subtle)' }}
        >
          <div className="flex items-center gap-2.5">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center border shrink-0"
              style={{
                backgroundColor: 'var(--color-surface-subtle)',
                borderColor: 'var(--color-border)',
              }}
            >
              <Share2 className="w-4.5 h-4.5" style={{ color: 'var(--color-accent)' }} />
            </div>
            <div>
              <h3 className="text-sm font-bold tracking-wide">Bagikan Rapat ZoomAU</h3>
              <p className="text-[11px] opacity-75">
                Channel: <span className="font-bold">{namaChannel}</span> · Pilih aplikasi tujuan
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl border flex items-center justify-center hover:opacity-80 transition cursor-pointer shrink-0"
            style={{
              backgroundColor: 'var(--color-surface-subtle)',
              borderColor: 'var(--color-border-subtle)',
            }}
            aria-label="Tutup Menu Bagikan"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="px-5 py-4 space-y-3.5">
          {/* Chip Key 6 Karakter jika tersedia */}
          {cleanKey && (
            <div
              className="px-3 py-2.5 rounded-xl border flex items-center justify-between gap-2"
              style={{
                backgroundColor: 'var(--color-badge-bg)',
                borderColor: 'var(--color-accent)',
              }}
            >
              <div className="flex items-center gap-2 text-xs font-bold">
                <KeyRound className="w-4 h-4 shrink-0" style={{ color: 'var(--color-accent)' }} />
                <span>Key:</span>
                <span className="font-key-code font-bold text-sm">{cleanKey}</span>
              </div>
              <button
                type="button"
                onClick={handleCopyKey}
                className="px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer hover:opacity-85 transition"
                style={{
                  backgroundColor: 'var(--color-surface-subtle)',
                  borderColor: 'var(--color-border)',
                  color: 'var(--color-text)',
                }}
              >
                {keyCopiedLocal ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Disalin</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Salin Key</span>
                  </>
                )}
              </button>
            </div>
          )}

          {/* Preview Pesan */}
          <div
            className="p-3 rounded-xl border text-[11px] leading-relaxed break-all select-all"
            style={{
              backgroundColor: 'var(--color-surface-subtle)',
              borderColor: 'var(--color-border-subtle)',
            }}
          >
            {pesanLengkap}
          </div>

          {/* 4 Tombol Bagikan Langsung */}
          <div className="grid grid-cols-1 gap-2.5">
            {/* 1. Kirim via WhatsApp */}
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#25D366] hover:bg-[#1fb859] text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2.5 shadow-md transition active:scale-98"
            >
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38c1.45.79 3.08 1.21 4.79 1.21h.01c5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2m0 18.15h-.01c-1.48 0-2.93-.4-4.2-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.2 8.2 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.25-8.24 2.2 0 4.27.86 5.82 2.42a8.18 8.18 0 0 1 2.41 5.83c0 4.54-3.7 8.23-8.22 8.23m4.52-6.16c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.12-.17.25-.64.81-.78.97-.14.17-.29.19-.54.06-.25-.12-1.05-.39-1.99-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.02-.38.11-.5.11-.11.25-.29.37-.43.12-.14.17-.25.25-.41.08-.17.04-.31-.02-.43-.06-.12-.56-1.34-.76-1.84-.2-.48-.41-.42-.56-.43h-.48c-.17 0-.43.06-.66.31-.23.25-.87.85-.87 2.07s.89 2.4 1.01 2.57c.12.17 1.75 2.67 4.23 3.74.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.48-.07 1.47-.6 1.67-1.18.21-.58.21-1.07.14-1.18-.06-.1-.23-.17-.48-.29" />
              </svg>
              <span>Kirim via WhatsApp</span>
            </a>

            {/* 2. Kirim via Telegram */}
            <a
              href={telegramHref}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#229ED9] hover:bg-[#1b8cc2] text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2.5 shadow-md transition active:scale-98"
            >
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z" />
              </svg>
              <span>Kirim via Telegram</span>
            </a>

            {/* 3. Kirim via SMS */}
            <a
              href={smsHref}
              className="w-full min-h-[48px] px-4 py-3 rounded-xl border font-bold text-xs sm:text-sm flex items-center justify-center gap-2.5 transition hover:opacity-90 active:scale-98"
              style={{
                backgroundColor: 'var(--color-surface-subtle)',
                borderColor: 'var(--color-border)',
                color: 'var(--color-text)',
              }}
            >
              <MessageSquare className="w-5 h-5 shrink-0" style={{ color: 'var(--color-accent)' }} />
              <span>Kirim via SMS</span>
            </a>

            {/* 4. Salin Link */}
            <button
              type="button"
              onClick={handleCopy}
              className="w-full min-h-[48px] px-4 py-3 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2.5 shadow-md transition cursor-pointer active:scale-98"
              style={{
                backgroundColor: copiedLocal ? '#10b981' : 'var(--color-accent)',
                color: copiedLocal ? '#ffffff' : 'var(--color-accent-text)',
              }}
            >
              {copiedLocal ? (
                <>
                  <Check className="w-5 h-5 shrink-0" />
                  <span>Link disalin!</span>
                </>
              ) : (
                <>
                  <Copy className="w-5 h-5 shrink-0" />
                  <span>Salin Link</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Footer */}
        <div
          className="px-5 py-3 border-t flex justify-end shrink-0"
          style={{ borderColor: 'var(--color-border-subtle)' }}
        >
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-normal transition cursor-pointer active:scale-95"
            style={{
              backgroundColor: 'var(--color-surface-hover)',
              color: 'var(--color-text)',
            }}
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Komponen Logo ZoomAU dengan Ikon Petir Merah Resmi
 */
function ZoomAuLightningLogo({ className = 'w-9 h-9' }) {
  return (
    <div
      className={`relative flex items-center justify-center rounded-xl overflow-hidden border shadow-sm shrink-0 ${className}`}
      style={{
        backgroundColor: 'var(--color-surface)',
        borderColor: 'var(--color-border)',
      }}
      title="ZoomAU TACTICAL VIDCOMM DISKOMLEKAU"
    >
      <img
        src="/pwa-192x192.png"
        alt="Logo ZoomAU"
        className="w-full h-full object-cover"
      />
    </div>
  );
}

function TacticalRadarLogo({ className = 'w-9 h-9' }) {
  return (
    <div
      className={`relative flex items-center justify-center rounded-xl overflow-hidden border shadow-sm shrink-0 ${className}`}
      style={{
        backgroundColor: 'var(--color-surface)',
        borderColor: 'var(--color-border)',
      }}
    >
      <img
        src={LOGO_DISKOMLEKAU_SRC}
        alt="Logo DISKOMLEKAU"
        referrerPolicy="no-referrer"
        className="w-full h-full object-cover"
      />
    </div>
  );
}

function TniAuLogo({ className = 'w-9 h-9' }) {
  return (
    <div
      className={`relative flex items-center justify-center rounded-xl overflow-hidden border shadow-sm shrink-0 ${className}`}
      style={{
        backgroundColor: 'var(--color-surface)',
        borderColor: 'var(--color-border)',
      }}
      title="TNI Angkatan Udara — Swa Bhuwana Paksa"
    >
      <img
        src={LOGO_TNI_AU_SRC}
        alt="Logo TNI AU"
        referrerPolicy="no-referrer"
        className="w-full h-full object-cover"
      />
    </div>
  );
}

/**
 * ============================================================================
 * KOMPONEN WRAPPER PARTICIPANT TILE (ZOOM STYLE + OVERLAY HUD TAKTIS)
 * ============================================================================
 */
function CustomParticipantTile({
  trackRef,
  participant,
  localGps,
  localCallsign,
  isMainStage = false,
  isPinned = false,
  onTogglePin,
}) {
  const targetParticipant = trackRef?.participant || participant;
  const participantInfo = useParticipantInfo({ participant: targetParticipant });

  const meta = parseParticipantMetadata(targetParticipant);
  const isLocal = Boolean(targetParticipant?.isLocal);
  const isScreenShare = trackRef?.source === Track.Source.ScreenShare;

  // 1. CALLSIGN
  const rawCallsign =
    meta?.callsign ||
    participantInfo?.name ||
    targetParticipant?.name ||
    (isLocal ? localCallsign : '') ||
    participantInfo?.identity ||
    targetParticipant?.identity ||
    'PERSONEL';
  const callsignText = String(rawCallsign).split('\n')[0].trim().toUpperCase();

  // 2. LAT,LNG
  let latLngText = 'GPS-OK';
  if (
    isLocal &&
    localGps?.available &&
    typeof localGps.lat === 'number' &&
    typeof localGps.lng === 'number'
  ) {
    latLngText = `${localGps.lat.toFixed(4)},${localGps.lng.toFixed(4)}`;
  } else if (meta && typeof meta.lat === 'number' && typeof meta.lng === 'number') {
    latLngText = `${Number(meta.lat).toFixed(4)},${Number(meta.lng).toFixed(4)}`;
  } else if (meta?.latLng) {
    latLngText = String(meta.latLng).replace(/\s+/g, '');
  }

  // 3. NAMA LOKASI
  const locationText = isLocal
    ? localGps?.location ||
      meta?.location ||
      (localGps?.available ? 'GPS AKTIF' : localGps?.status || 'LOKASI-OFF')
    : meta?.location || meta?.region || 'TERKONEKSI';

  const overlayString = `${callsignText}${
    isScreenShare ? ' [PRESENTASI]' : ''
  } · ${latLngText} · ${locationText}`;

  return (
    <div
      className={`relative w-full h-full overflow-hidden rounded-xl border transition-all ${
        targetParticipant?.isSpeaking ? 'ring-2' : ''
      }`}
      style={{
        backgroundColor: 'var(--color-tile-bg)',
        borderColor: targetParticipant?.isSpeaking
          ? 'var(--color-speaking)'
          : isPinned
          ? 'var(--color-accent)'
          : 'var(--color-tile-border)',
        boxShadow: targetParticipant?.isSpeaking
          ? `0 0 16px var(--color-speaking)`
          : undefined,
      }}
    >
      {trackRef && (
        <ParticipantTile trackRef={trackRef} className="!h-full !w-full" />
      )}

      {/* Badge Atas Kiri: Screen Share / Speaking / Pin Indicator */}
      <div className="pointer-events-none absolute top-2 left-2 z-40 flex flex-wrap items-center gap-1.5">
        {isScreenShare && (
          <span className="px-2 py-0.5 rounded-md bg-cyan-500/90 text-slate-950 font-bold text-[9px] md:text-[10px] uppercase flex items-center gap-1 shadow">
            <MonitorUp className="w-3 h-3" />
            <span>BERBAGI LAYAR</span>
          </span>
        )}
        {targetParticipant?.isSpeaking && !isScreenShare && (
          <span className="px-2 py-0.5 rounded-md bg-emerald-500 text-white font-bold text-[9px] md:text-[10px] uppercase flex items-center gap-1 shadow animate-pulse">
            <Volume2 className="w-3 h-3" />
            <span>BICARA</span>
          </span>
        )}
        {isPinned && isMainStage && (
          <span
            className="px-2 py-0.5 rounded-md text-white font-bold text-[9px] md:text-[10px] uppercase flex items-center gap-1 shadow"
            style={{ backgroundColor: 'var(--color-accent)' }}
          >
            <Pin className="w-3 h-3 fill-current" />
            <span>TERSEMAT</span>
          </span>
        )}
      </div>

      {/* Tombol Pin / Spotlight di Pojok Kanan Atas */}
      {onTogglePin && (
        <button
          type="button"
          onClick={onTogglePin}
          className="absolute top-2 right-2 z-40 p-1.5 rounded-lg bg-black/60 hover:bg-black/80 backdrop-blur-sm text-white/90 hover:text-white border border-white/20 transition cursor-pointer"
          title={isPinned ? 'Lepas Sematan (Auto Pembicara)' : 'Sematkan ke Layar Utama'}
        >
          {isPinned ? <PinOff className="w-3.5 h-3.5 text-amber-300" /> : <Pin className="w-3.5 h-3.5" />}
        </button>
      )}

      {/* OVERLAY HUD TAKTIS TRANSPARAN DI BAWAH TILE */}
      <div className="absolute bottom-1.5 left-1.5 right-1.5 z-40 bg-black/65 backdrop-blur-sm text-white text-[9px] sm:text-[10px] md:text-[11px] px-2 py-1 rounded-lg pointer-events-none flex items-center justify-between gap-1.5">
        <span className="truncate font-semibold tracking-wide">
          {overlayString}
        </span>

        {targetParticipant && (
          <ParticipantContextIfNeeded participant={targetParticipant}>
            <div className="flex items-center gap-1 shrink-0">
              <ConnectionQualityIndicator className="!p-0 !bg-transparent" />
            </div>
          </ParticipantContextIfNeeded>
        )}
      </div>
    </div>
  );
}

/**
 * Thumbnail Peserta di Ribbon Strip Atas (Speaker View)
 */
function ThumbnailStripItem({
  trackRef,
  participant,
  isSelected,
  onSelect,
}) {
  const meta = parseParticipantMetadata(participant);
  const callsign = meta?.callsign || participant?.name || participant?.identity || 'PERSONEL';

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`w-28 sm:w-36 h-full shrink-0 relative rounded-xl overflow-hidden border-2 text-left transition-all cursor-pointer shadow-sm ${
        isSelected ? 'scale-[0.98]' : 'hover:opacity-90'
      }`}
      style={{
        backgroundColor: 'var(--color-tile-bg)',
        borderColor: isSelected
          ? 'var(--color-accent)'
          : participant?.isSpeaking
          ? 'var(--color-speaking)'
          : 'var(--color-tile-border)',
        boxShadow: isSelected ? '0 0 10px var(--color-accent)' : undefined,
      }}
      title={`Sematkan ${callsign} ke Layar Utama`}
    >
      {trackRef && (
        <ParticipantTile trackRef={trackRef} className="!h-full !w-full pointer-events-none" />
      )}
      <div className="absolute bottom-1 left-1 right-1 bg-black/70 backdrop-blur-xs text-white text-[8px] sm:text-[9px] font-bold px-1 py-0.5 rounded truncate">
        {callsign}
      </div>
      {participant?.isSpeaking && (
        <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
      )}
    </button>
  );
}

/**
 * ============================================================================
 * HEADER HUD ATAS SAAT DI DALAM RAPAT (IN_CALL)
 * ============================================================================
 */
function InCallHeaderBar({
  roomName,
  activeChannel,
  sessionKey = '',
  isHost,
  isPresentationMode,
  participantName,
  recordingState,
  voiceState,
  onOpenSettings,
}) {
  const connectionState = useConnectionState();
  const { localParticipant } = useLocalParticipant();
  const [keyCopied, setKeyCopied] = useState(false);

  const stateLabel = {
    [ConnectionState.Connected]: 'TERHUBUNG',
    [ConnectionState.Connecting]: 'MENGHUBUNGKAN...',
    [ConnectionState.Reconnecting]: 'MENGHUBUNGKAN ULANG',
    [ConnectionState.Disconnected]: 'TERPUTUS',
  }[connectionState] || 'STATUS';

  const channelLabel = (normalizePhoneticChannel(activeChannel) || 'alpha').toUpperCase();
  const cleanKey = String(sessionKey || '').trim().toUpperCase();

  return (
    <header
      className="theme-glass shrink-0 border-b px-3 py-2 sm:px-5 flex flex-col gap-1.5 z-30 shadow-xs w-full"
      style={{
        backgroundColor: 'var(--color-bar-bg)',
        borderColor: 'var(--color-bar-border)',
        color: 'var(--color-text)',
      }}
    >
      {/* Baris 1: Brand, Nama Ruang, Status Ringkas & Tombol Pengaturan (tidak terpotong di HP/Tablet) */}
      <div className="w-full flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
          <ZoomAuLightningLogo className="w-7 h-7 sm:w-8 sm:h-8 shrink-0" />
          <div className="min-w-0 flex-1">
            <h1 className="text-xs sm:text-sm font-bold tracking-wide truncate leading-tight">
              ZoomAU · {roomName}
            </h1>
            <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] opacity-75 min-w-0 leading-tight mt-0.5">
              <span className="truncate">{participantName} (Anda)</span>
              <span className="shrink-0">·</span>
              <span className="flex items-center gap-1 text-emerald-500 font-semibold shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                {stateLabel}
              </span>
              <span className="hidden md:inline shrink-0">·</span>
              <span className="hidden md:inline text-[10px] opacity-80 shrink-0" title="Enkripsi WebRTC DTLS-SRTP 256-bit">
                🔒 SRTP 256-BIT
              </span>
            </div>
          </div>
        </div>

        {/* Controls & Quick Actions — Bersih dengan 1 Tombol Pengaturan */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <TniAuLogo className="w-6 h-6 sm:w-7 sm:h-7 shrink-0 hidden md:flex" />

          {/* Indikator Sinyal */}
          {localParticipant && (
            <ParticipantContextIfNeeded participant={localParticipant}>
              <div
                className="hidden sm:flex items-center gap-1 px-2 py-1.5 rounded-xl border text-[11px]"
                style={{
                  backgroundColor: 'var(--color-surface-subtle)',
                  borderColor: 'var(--color-border-subtle)',
                }}
                title="Kualitas Koneksi Anda"
              >
                <ConnectionQualityIndicator className="!p-0 !bg-transparent" />
              </div>
            </ParticipantContextIfNeeded>
          )}

          {/* Satu Tombol Pengaturan (Gear Icon) */}
          <button
            type="button"
            onClick={onOpenSettings}
            className="relative px-2.5 py-1.5 min-h-[36px] rounded-xl border text-xs font-bold flex items-center gap-1.5 transition cursor-pointer hover:opacity-85 shadow-xs shrink-0"
            style={{
              backgroundColor: 'var(--color-surface)',
              borderColor: 'var(--color-border)',
              color: 'var(--color-text)',
            }}
            title="Pengaturan (Tema, Perangkat, Tampilan, Rekam, VTT, Keamanan)"
          >
            <Settings className="w-4 h-4 shrink-0" style={{ color: 'var(--color-accent)' }} />
            <span className="hidden sm:inline whitespace-nowrap">Pengaturan</span>
            {(recordingState?.isRecording || voiceState?.isListening) && (
              <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-red-500 ring-2 ring-black/40 animate-pulse" />
            )}
          </button>
        </div>
      </div>

      {/* Baris 2: Badge Channel, Key, Host, Presentasi, REC & VTT (membungkus rapi di layar kecil) */}
      <div className="w-full flex flex-wrap items-center gap-1.5">
        <span
          className="px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-normal shrink-0 border whitespace-nowrap"
          style={{
            backgroundColor: 'var(--color-surface-subtle)',
            borderColor: 'var(--color-accent)',
            color: 'var(--color-accent)',
          }}
          title={`Channel Fonetik Aktif: ${channelLabel}`}
        >
          CHANNEL: {channelLabel}
        </span>
        {cleanKey && (
          <button
            type="button"
            onClick={async () => {
              const ok = await copyTextWithFallback(cleanKey);
              if (ok) {
                setKeyCopied(true);
                setTimeout(() => setKeyCopied(false), 2000);
              }
            }}
            className="px-2 py-0.5 rounded-md text-[10px] font-key-code font-bold shrink-0 border flex items-center gap-1 cursor-pointer hover:opacity-85 transition whitespace-nowrap"
            style={{
              backgroundColor: 'var(--color-badge-bg)',
              borderColor: 'var(--color-accent)',
              color: 'var(--color-badge-text)',
            }}
            title="Klik untuk menyalin Key Channel"
          >
            <span>Key: {cleanKey}</span>
            {keyCopied ? (
              <Check className="w-2.5 h-2.5 text-emerald-400 shrink-0" />
            ) : (
              <Copy className="w-2.5 h-2.5 opacity-80 shrink-0" />
            )}
          </button>
        )}
        {isHost && (
          <span
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[9px] font-bold uppercase shrink-0 bg-amber-500/20 text-amber-400 border border-amber-500/40 whitespace-nowrap"
            title="Anda adalah Host pengunci channel ini"
          >
            <Crown className="w-2.5 h-2.5 shrink-0" />
            <span>HOST</span>
          </span>
        )}
        {isPresentationMode && (
          <span
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[9px] font-bold uppercase shrink-0 bg-cyan-500/20 text-cyan-300 border border-cyan-400/50 whitespace-nowrap"
            title="Mode Presentasi Bebas-Echo"
          >
            <MonitorUp className="w-2.5 h-2.5 shrink-0" />
            <span>PRESENTASI</span>
          </span>
        )}

        {/* Badge Rekam Audio Rapat */}
        {recordingState?.isRecording && (
          <span className="px-2 py-0.5 rounded-full bg-red-600 text-white text-[9px] sm:text-[10px] font-bold uppercase shrink-0 animate-pulse flex items-center gap-1 shadow whitespace-nowrap">
            <span className="w-1.5 h-1.5 rounded-full bg-white shrink-0" />
            <span>REC {recordingState.durationText}</span>
          </span>
        )}

        {/* Badge Voice to Text id-ID */}
        {voiceState?.isListening && (
          <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-cyan-500/20 border border-cyan-400 text-cyan-400 text-[9px] font-bold uppercase shrink-0 whitespace-nowrap">
            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-ping shrink-0" />
            <span>VTT id-ID</span>
          </span>
        )}
      </div>
    </header>
  );
}

/**
 * ============================================================================
 * 1 FLOATING BOTTOM BAR BERGAYA ZOOM (8 KONTROL UTAMA RINGKAS + TOUCH TARGET >= 44PX)
 * Mic, Kamera, Flip, Layar/Chrome, Chat, Peserta, Pengaturan, Keluar
 * ============================================================================
 */
function FloatingZoomControlBar({
  isMicOn,
  onToggleMic,
  isCamOn,
  onToggleCam,
  isScreenShareOn,
  onToggleScreenShare,
  canShareScreen,
  presentationChromeUrl,
  onOpenChromePresentation,
  isPresentationMode,
  onSwitchCamera,
  isSwitchingCamera,
  hasActiveFeature = false,
  isChatOpen,
  onToggleChat,
  unreadChatCount,
  participantsCount,
  onOpenParticipants,
  onOpenSettings,
  onLeaveCall,
}) {
  return (
    <div
      className="fixed bottom-3 sm:bottom-4 left-1/2 -translate-x-1/2 z-40 max-w-3xl w-[calc(100%-16px)] sm:w-auto px-2 sm:px-3.5 py-2 rounded-2xl shadow-2xl border flex items-center justify-between sm:justify-center gap-1 sm:gap-2 overflow-x-auto no-scrollbar"
      style={{
        backgroundColor: 'var(--color-bar-bg)',
        borderColor: 'var(--color-bar-border)',
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
        paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 8px)',
      }}
    >
      {/* 1. MIC */}
      <button
        type="button"
        onClick={onToggleMic}
        className={`min-w-[44px] min-h-[46px] sm:min-w-[54px] sm:min-h-[50px] p-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer active:scale-95 ${
          !isMicOn
            ? 'bg-red-600/90 hover:bg-red-600 text-white shadow-sm'
            : 'hover:opacity-85'
        }`}
        style={isMicOn ? { color: 'var(--color-text)' } : undefined}
        title={isMicOn ? 'Matikan Mikrofon (Mute)' : 'Nyalakan Mikrofon (Unmute)'}
      >
        {isMicOn ? (
          <Mic className="w-5 h-5 text-emerald-400 shrink-0" />
        ) : (
          <MicOff className="w-5 h-5 text-white shrink-0" />
        )}
        <span className="text-[10px] font-bold tracking-tight">Mic</span>
      </button>

      {/* 2. KAMERA */}
      <button
        type="button"
        onClick={onToggleCam}
        className={`min-w-[44px] min-h-[46px] sm:min-w-[54px] sm:min-h-[50px] p-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer active:scale-95 ${
          !isCamOn
            ? 'bg-red-600/90 hover:bg-red-600 text-white shadow-sm'
            : 'hover:opacity-85'
        }`}
        style={isCamOn ? { color: 'var(--color-text)' } : undefined}
        title={isCamOn ? 'Matikan Kamera Video' : 'Nyalakan Kamera Video'}
      >
        {isCamOn ? (
          <Video className="w-5 h-5 text-emerald-400 shrink-0" />
        ) : (
          <VideoOff className="w-5 h-5 text-white shrink-0" />
        )}
        <span className="text-[10px] font-bold tracking-tight">Kamera</span>
      </button>

      {/* 3. FLIP (PINDAH KAMERA DEPAN/BELAKANG) */}
      <button
        type="button"
        onClick={onSwitchCamera}
        disabled={isSwitchingCamera}
        className="min-w-[44px] min-h-[46px] sm:min-w-[54px] sm:min-h-[50px] p-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer active:scale-95 hover:opacity-85 disabled:opacity-50"
        style={{ color: 'var(--color-text)' }}
        title="Ganti Kamera Depan / Belakang"
      >
        <SwitchCamera className={`w-5 h-5 shrink-0 ${isSwitchingCamera ? 'animate-spin' : ''}`} />
        <span className="text-[10px] font-bold tracking-tight">Flip</span>
      </button>

      {/* 4. LAYAR / SHARE SCREEN ATAU PRESENTASI VIA CHROME */}
      {isPresentationMode || canShareScreen ? (
        <button
          type="button"
          onClick={onToggleScreenShare}
          className={`shrink-0 min-h-[46px] sm:min-h-[50px] rounded-xl flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer active:scale-95 ${
            isScreenShareOn
              ? 'min-w-[64px] px-2.5 py-1.5 bg-red-600 hover:bg-red-500 text-white shadow-md'
              : isPresentationMode
              ? 'min-w-[78px] px-2.5 py-1.5 bg-blue-600 hover:bg-blue-500 text-white shadow-md'
              : 'min-w-[44px] sm:min-w-[54px] p-1.5 hover:opacity-85'
          }`}
          style={
            !isScreenShareOn && !isPresentationMode
              ? { color: 'var(--color-text)' }
              : undefined
          }
          title={
            isScreenShareOn
              ? 'Berhenti Share'
              : isPresentationMode
              ? 'Mulai Share Screen'
              : 'Bagikan Layar (Share Screen)'
          }
        >
          {isScreenShareOn ? (
            <Square className="w-4.5 h-4.5 fill-current shrink-0" />
          ) : (
            <MonitorUp className="w-5 h-5 shrink-0" />
          )}
          <span className="text-[10px] font-bold tracking-tight whitespace-nowrap">
            {isScreenShareOn
              ? 'Berhenti Share'
              : isPresentationMode
              ? 'Mulai Share Screen'
              : 'Layar'}
          </span>
        </button>
      ) : (
        <a
          href={presentationChromeUrl || '#'}
          target="_blank"
          rel="noopener noreferrer"
          onClick={onOpenChromePresentation}
          className="shrink-0 min-w-[48px] min-h-[46px] sm:min-w-[58px] sm:min-h-[50px] p-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer active:scale-95 bg-blue-600/90 hover:bg-blue-500 text-white shadow-sm"
          title="Presentasi via Chrome (Bebas-Echo — Mic Chrome dimatikan otomatis)"
        >
          <ExternalLink className="w-5 h-5 shrink-0" />
          <span className="text-[10px] font-bold tracking-tight whitespace-nowrap">Chrome</span>
        </a>
      )}

      {/* 5. CHAT */}
      <button
        type="button"
        onClick={onToggleChat}
        className={`relative min-w-[44px] min-h-[46px] sm:min-w-[54px] sm:min-h-[50px] p-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer active:scale-95 ${
          isChatOpen ? 'border shadow-sm' : 'hover:opacity-85'
        }`}
        style={{
          color: 'var(--color-text)',
          borderColor: isChatOpen ? 'var(--color-accent)' : 'transparent',
          backgroundColor: isChatOpen ? 'var(--color-surface-hover)' : 'transparent',
        }}
        title="Buka Chat Obrolan Rapat"
      >
        <MessageSquare className="w-5 h-5 shrink-0" />
        <span className="text-[10px] font-bold tracking-tight">Chat</span>
        {unreadChatCount > 0 && !isChatOpen && (
          <span
            className="absolute top-1 right-1 px-1.5 py-0.2 rounded-full text-[9px] font-bold text-white shadow"
            style={{ backgroundColor: 'var(--color-accent)' }}
          >
            {unreadChatCount}
          </span>
        )}
      </button>

      {/* 6. PESERTA */}
      <button
        type="button"
        onClick={onOpenParticipants}
        className="min-w-[44px] min-h-[46px] sm:min-w-[54px] sm:min-h-[50px] p-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer active:scale-95 hover:opacity-85"
        style={{ color: 'var(--color-text)' }}
        title="Daftar Peserta & Status Telemetri GPS"
      >
        <div className="relative">
          <Users className="w-5 h-5 shrink-0" />
          <span
            className="absolute -top-1 -right-2 px-1 rounded-full text-[9px] font-bold text-white"
            style={{ backgroundColor: 'var(--color-accent)' }}
          >
            {participantsCount}
          </span>
        </div>
        <span className="text-[10px] font-bold tracking-tight">Peserta</span>
      </button>

      {/* 7. PENGATURAN (SATU TOMBOL TERPADU) */}
      <button
        type="button"
        onClick={onOpenSettings}
        className="relative min-w-[48px] min-h-[46px] sm:min-w-[60px] sm:min-h-[50px] p-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer active:scale-95 hover:opacity-85"
        style={{ color: 'var(--color-text)' }}
        title="Pengaturan (Tema, Perangkat, Tampilan, Rekam, VTT, Keamanan)"
      >
        <Settings className="w-5 h-5 shrink-0" style={{ color: 'var(--color-accent)' }} />
        <span className="text-[10px] font-bold tracking-tight">Atur</span>
        {hasActiveFeature && (
          <span className="absolute top-1.5 right-2 w-2 h-2 rounded-full bg-red-500 animate-pulse" />
        )}
      </button>

      {/* 8. KELUAR (TOMBOL MERAH KHAS ZOOM) */}
      <button
        type="button"
        onClick={onLeaveCall}
        className="min-w-[48px] min-h-[46px] sm:min-w-[60px] sm:min-h-[50px] px-2 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white flex flex-col items-center justify-center gap-0.5 shadow-md transition-all cursor-pointer active:scale-95"
        title="Tinggalkan Rapat"
      >
        <PhoneOff className="w-5 h-5 shrink-0" />
        <span className="text-[10px] font-bold tracking-tight">Keluar</span>
      </button>
    </div>
  );
}

/**
 * ============================================================================
 * WORKSPACE UTAMA DI DALAM <LiveKitRoom> (STATE: IN_CALL)
 * ============================================================================
 */
function InCallWorkspace({
  roomName,
  activeChannel,
  sessionKey = '',
  isHost,
  isPresentationMode,
  presentationChromeUrl,
  participantName,
  onUpdateParticipantName,
  localGps,
  onLeave,
  onOpenQrModal,
  currentTheme,
  onSelectTheme,
  defaultViewMode = 'speaker',
  onChangeDefaultViewMode,
  onShareApp,
  shareLinkStatus,
}) {
  const room = useRoomContext();
  const participants = useParticipants();
  const { localParticipant, isCameraEnabled, isMicrophoneEnabled, isScreenShareEnabled } =
    useLocalParticipant();
  const connectionState = useConnectionState();
  const isMobileDevice = useIsMobileDevice();
  const canShareScreen = useMemo(() => isDisplayMediaSupported(), []);
  const [screenShareNotice, setScreenShareNotice] = useState('');
  const [chromeShareCopied, setChromeShareCopied] = useState(false);
  const [activePresenter, setActivePresenter] = useState(null); // { identity, name, startedAt }
  const localScreenShareStartedAtRef = useRef(0);
  const seenScreenShareSidsRef = useRef(new Set());
  const screenShareOrderRef = useRef(new Map());
  const screenShareSeqRef = useRef(0);
  const noticeTimerRef = useRef(null);

  // Mode Tampilan: 'speaker' (Default Zoom: 1 Besar di Tengah + Ribbon Thumbnail) atau 'gallery' (Grid Multi-Tile)
  const [viewMode, setViewMode] = useState(defaultViewMode || 'speaker');
  const [pinnedParticipantId, setPinnedParticipantId] = useState(null);

  const showScreenShareNotice = useCallback((msg, durationMs = 5000) => {
    setScreenShareNotice(msg);
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    if (msg) {
      noticeTimerRef.current = setTimeout(() => {
        setScreenShareNotice('');
      }, durationMs);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    };
  }, []);

  // Pagination Gallery View
  const [galleryPage, setGalleryPage] = useState(0);

  // State Modals & Overlays
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [showParticipantsModal, setShowParticipantsModal] = useState(false);
  const [showRenameModal, setShowRenameModal] = useState(false);
  const [isTranscriptOpen, setIsTranscriptOpen] = useState(false);
  const [showSettingsSheet, setShowSettingsSheet] = useState(false);

  const handleViewModeChange = useCallback(
    (nextMode) => {
      setViewMode(nextMode);
      if (onChangeDefaultViewMode) onChangeDefaultViewMode(nextMode);
    },
    [onChangeDefaultViewMode]
  );

  // Hook Rekam Audio Rapat Hemat Ukuran File (Opus 28 kbps)
  const audioRecorder = useMeetingAudioRecorder({ roomName, room });

  // Hook Transkripsi Suara ke Teks Bahasa Indonesia (id-ID)
  const voiceToText = useVoiceToText({ localCallsign: participantName, roomName });

  // State Switch Camera Depan/Belakang
  const [activeCameraId, setActiveCameraId] = useState('');
  const [cameraFacingMode, setCameraFacingMode] = useState('user');
  const [isSwitchingCamera, setIsSwitchingCamera] = useState(false);

  // Ambil seluruh track Camera & ScreenShare
  const allTracks = useTracks(
    [
      { source: Track.Source.Camera, withPlaceholder: true },
      { source: Track.Source.ScreenShare, withPlaceholder: false },
    ],
    { onlySubscribed: false }
  );

  // Refresh GPS saat masuk ruang rapat
  useEffect(() => {
    if (localGps?.refreshGps) {
      localGps.refreshGps();
    }
  }, [localGps?.refreshGps]);

  // Sinkronisasi Metadata Callsign & GPS ke seluruh klien
  useEffect(() => {
    if (!localParticipant || connectionState !== ConnectionState.Connected) return;

    const payloadObj = {
      callsign: participantName,
      lat:
        localGps?.available && typeof localGps.lat === 'number'
          ? localGps.lat
          : null,
      lng:
        localGps?.available && typeof localGps.lng === 'number'
          ? localGps.lng
          : null,
      latLng: localGps?.latLngText || '',
      location: localGps?.location || '',
    };

    const metadataString = JSON.stringify(payloadObj);

    const publishMetadata = async () => {
      try {
        if (
          typeof localParticipant.setMetadata === 'function' &&
          localParticipant.metadata !== metadataString
        ) {
          await localParticipant.setMetadata(metadataString);
        }

        if (
          typeof localParticipant.setName === 'function' &&
          localParticipant.name !== participantName
        ) {
          await localParticipant.setName(participantName);
        }
      } catch (err) {
        console.warn('Sinkronisasi metadata tertunda:', err);
      }
    };

    publishMetadata();
  }, [
    localParticipant,
    connectionState,
    participantName,
    localGps?.available,
    localGps?.lat,
    localGps?.lng,
    localGps?.latLngText,
    localGps?.location,
  ]);

  // Urutan Peserta dengan Prioritas: Screen Share -> Active Speaker -> Diam
  const sortedParticipants = useMemo(() => {
    return [...participants].sort((a, b) => {
      const aScreen = Boolean(a.isScreenShareEnabled);
      const bScreen = Boolean(b.isScreenShareEnabled);
      if (aScreen !== bScreen) return aScreen ? -1 : 1;

      const aSpeaking = Boolean(a.isSpeaking);
      const bSpeaking = Boolean(b.isSpeaking);
      if (aSpeaking !== bSpeaking) return aSpeaking ? -1 : 1;

      const aLastSpoke = a.lastSpokeAt ? a.lastSpokeAt.getTime() : 0;
      const bLastSpoke = b.lastSpokeAt ? b.lastSpokeAt.getTime() : 0;
      if (aLastSpoke !== bLastSpoke) return bLastSpoke - aLastSpoke;

      return String(a.identity).localeCompare(String(b.identity));
    });
  }, [participants]);

  // Menentukan Peserta Utama di Main Stage (Speaker View)
  const mainStageItem = useMemo(() => {
    // 1. Prioritaskan track screen share dari presenter terbaru (siapa pun, tidak hanya Host)
    const screenTracks = allTracks.filter((t) => t.source === Track.Source.ScreenShare);
    if (screenTracks.length > 0) {
      let chosenTrack = null;
      if (activePresenter?.identity) {
        chosenTrack = screenTracks.find(
          (t) => t.participant?.identity === activePresenter.identity
        );
      }
      if (!chosenTrack) {
        // Fallback: pilih track screen share yang paling terakhir mulai tayang
        chosenTrack = [...screenTracks].sort((a, b) => {
          const orderA = screenShareOrderRef.current.get(a.publication?.trackSid || a.participant?.identity) || 0;
          const orderB = screenShareOrderRef.current.get(b.publication?.trackSid || b.participant?.identity) || 0;
          return orderB - orderA;
        })[0];
      }
      return {
        trackRef: chosenTrack,
        participant: chosenTrack.participant,
        isScreenShare: true,
      };
    }

    // 2. Jika user menyematkan (pin) peserta tertentu
    if (pinnedParticipantId) {
      const pinned = sortedParticipants.find((p) => p.identity === pinnedParticipantId);
      if (pinned) {
        const camTrack = allTracks.find(
          (t) => t.participant?.identity === pinned.identity && t.source === Track.Source.Camera
        );
        return {
          trackRef: camTrack || { participant: pinned, source: Track.Source.Camera },
          participant: pinned,
          isPinned: true,
        };
      }
    }

    // 3. Active Speaker atau peserta paling atas di prioritas
    const activePerson = sortedParticipants[0] || localParticipant;
    if (activePerson) {
      const camTrack = allTracks.find(
        (t) => t.participant?.identity === activePerson.identity && t.source === Track.Source.Camera
      );
      return {
        trackRef: camTrack || { participant: activePerson, source: Track.Source.Camera },
        participant: activePerson,
        isPinned: false,
      };
    }

    return null;
  }, [allTracks, activePresenter, pinnedParticipantId, sortedParticipants, localParticipant]);

  // List Item untuk Gallery Grid
  const galleryItems = useMemo(() => {
    return sortedParticipants.map((p) => {
      const camTrack = allTracks.find(
        (t) => t.participant?.identity === p.identity && t.source === Track.Source.Camera
      );
      return {
        key: p.identity,
        participant: p,
        trackRef: camTrack || { participant: p, source: Track.Source.Camera },
      };
    });
  }, [sortedParticipants, allTracks]);

  const totalGalleryPages = Math.max(1, Math.ceil(galleryItems.length / MAX_GALLERY_TILES_PER_PAGE));
  const visibleGalleryItems = useMemo(() => {
    const start = galleryPage * MAX_GALLERY_TILES_PER_PAGE;
    return galleryItems.slice(start, start + MAX_GALLERY_TILES_PER_PAGE);
  }, [galleryItems, galleryPage]);

  // Ubah Nama di Tengah Rapat
  const executeParticipantRename = useCallback(
    async (rawNewName) => {
      const cleanNewName = String(rawNewName || '').trim();
      if (!cleanNewName) return;

      onUpdateParticipantName(cleanNewName);
      if (!localParticipant) return;

      const updatedMeta = JSON.stringify({
        callsign: cleanNewName,
        lat:
          localGps?.available && typeof localGps.lat === 'number'
            ? localGps.lat
            : null,
        lng:
          localGps?.available && typeof localGps.lng === 'number'
            ? localGps.lng
            : null,
        latLng: localGps?.latLngText || '',
        location: localGps?.location || '',
        updatedAt: Date.now(),
      });

      try {
        if (typeof localParticipant.updateName === 'function') {
          await localParticipant.updateName(cleanNewName);
        } else if (typeof localParticipant.setName === 'function') {
          await localParticipant.setName(cleanNewName);
        }

        if (typeof localParticipant.setMetadata === 'function') {
          await localParticipant.setMetadata(updatedMeta);
        }
      } catch (err) {
        console.warn('Gagal update nama di server:', err);
      }
    },
    [localParticipant, localGps, onUpdateParticipantName]
  );

  // Switch Camera Depan/Belakang
  const handleSwitchCamera = useCallback(async () => {
    if (!room || isSwitchingCamera) return;
    setIsSwitchingCamera(true);

    try {
      if (!isCameraEnabled && localParticipant) {
        await localParticipant.setCameraEnabled(true);
      }

      const nextFacing = cameraFacingMode === 'user' ? 'environment' : 'user';
      const camPub = localParticipant?.getTrackPublication(Track.Source.Camera);

      if (camPub?.track && typeof camPub.track.restartTrack === 'function') {
        try {
          await camPub.track.restartTrack({ facingMode: nextFacing });
          setCameraFacingMode(nextFacing);
          return;
        } catch {
          // Fallback enumerateDevices
        }
      }

      const allDevices = await navigator.mediaDevices.enumerateDevices();
      const videoInputs = allDevices.filter((d) => d.kind === 'videoinput');

      if (videoInputs.length > 1) {
        const currentSettingsId =
          camPub?.track?.mediaStreamTrack?.getSettings?.()?.deviceId || activeCameraId;
        const currentIndex = videoInputs.findIndex(
          (d) => d.deviceId === currentSettingsId
        );
        const nextIndex = (currentIndex + 1) % videoInputs.length;
        const targetDevice = videoInputs[nextIndex];

        if (targetDevice?.deviceId) {
          await room.switchActiveDevice('videoinput', targetDevice.deviceId);
          setActiveCameraId(targetDevice.deviceId);
          setCameraFacingMode(nextFacing);
        }
      }
    } catch (err) {
      console.error('Gagal menukar kamera:', err);
    } finally {
      setIsSwitchingCamera(false);
    }
  }, [
    room,
    localParticipant,
    isCameraEnabled,
    cameraFacingMode,
    activeCameraId,
    isSwitchingCamera,
  ]);

  const toggleMic = useCallback(async () => {
    if (localParticipant) {
      await localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled);
    }
  }, [localParticipant, isMicrophoneEnabled]);

  const toggleCam = useCallback(async () => {
    if (localParticipant) {
      await localParticipant.setCameraEnabled(!isCameraEnabled);
    }
  }, [localParticipant, isCameraEnabled]);

  // Dengarkan sinyal ambil alih Share Screen dari peserta lain (DataMessage + reliable topic)
  useEffect(() => {
    if (!room || !localParticipant) return;
    const decoder = new TextDecoder();

    const handleDataReceived = (payload, participant, _kind, topic) => {
      if (topic && topic !== 'zoomau-screenshare') return;
      try {
        const text = decoder.decode(payload);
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

        // Otomatis tampilkan layar presenter baru secara penuh (full screen) untuk semua peserta
        setPinnedParticipantId(null);
        setViewMode('speaker');

        // Jika peserta lain mengambil alih saat kita sedang berbagi layar, hentikan share kita otomatis
        if (nextIdentity !== myIdentity && localParticipant.isScreenShareEnabled) {
          const myStartedAt = localScreenShareStartedAtRef.current || 0;
          const shouldYield =
            nextStartedAt > myStartedAt ||
            (nextStartedAt === myStartedAt && nextIdentity.localeCompare(myIdentity) > 0);
          if (shouldYield) {
            localScreenShareStartedAtRef.current = 0;
            localParticipant.setScreenShareEnabled(false).catch(() => {});
            showScreenShareNotice(
              `Berbagi layar Anda dihentikan otomatis karena ${nextName} mulai berbagi layar.`
            );
          }
        }
      } catch {
        // Abaikan payload non-JSON (misal pesan chat lain)
      }
    };

    room.on(RoomEvent.DataReceived, handleDataReceived);
    return () => {
      room.off(RoomEvent.DataReceived, handleDataReceived);
    };
  }, [room, localParticipant, showScreenShareNotice]);

  // Fallback otomatis: bila track ScreenShare baru muncul dari peserta lain (misal Web/Android lama)
  useEffect(() => {
    if (!localParticipant) return;
    const screenTracks = allTracks.filter((t) => t.source === Track.Source.ScreenShare);
    const activeKeys = new Set();
    const myIdentity = String(localParticipant.identity || '');

    for (const t of screenTracks) {
      const trackKey = t.publication?.trackSid || `${t.participant?.identity}-screenshare`;
      activeKeys.add(trackKey);

      if (!seenScreenShareSidsRef.current.has(trackKey)) {
        seenScreenShareSidsRef.current.add(trackKey);
        screenShareSeqRef.current += 1;
        screenShareOrderRef.current.set(trackKey, screenShareSeqRef.current);

        const presenterId = String(t.participant?.identity || '');
        const presenterName = t.participant?.name || presenterId || 'Peserta';
        const now = Date.now();

        if (presenterId) {
          setActivePresenter({ identity: presenterId, name: presenterName, startedAt: now });
          setPinnedParticipantId(null);
          setViewMode('speaker');

          if (presenterId !== myIdentity && localParticipant.isScreenShareEnabled) {
            localScreenShareStartedAtRef.current = 0;
            localParticipant.setScreenShareEnabled(false).catch(() => {});
            showScreenShareNotice(
              `Berbagi layar Anda dihentikan otomatis karena ${presenterName} mulai berbagi layar.`
            );
          }
        }
      }
    }

    // Bersihkan track yang sudah berhenti tayang
    for (const oldKey of Array.from(seenScreenShareSidsRef.current)) {
      if (!activeKeys.has(oldKey)) {
        seenScreenShareSidsRef.current.delete(oldKey);
        screenShareOrderRef.current.delete(oldKey);
      }
    }

    if (screenTracks.length === 0) {
      setActivePresenter((prev) => (prev ? null : prev));
    }
  }, [allTracks, localParticipant, showScreenShareNotice]);

  const toggleScreenShare = useCallback(async () => {
    if (!localParticipant) return;
    setScreenShareNotice('');
    if (!isScreenShareEnabled) {
      const hasDisplayMedia =
        typeof navigator !== 'undefined' &&
        Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getDisplayMedia === 'function');
      if (!hasDisplayMedia) {
        showScreenShareNotice(
          'Browser ini belum mendukung berbagi layar. Buka tautan ini di Google Chrome terbaru.'
        );
        return;
      }
    }
    try {
      const nextEnabled = !isScreenShareEnabled;
      // Panggil langsung di dalam event klik pengguna agar izin Chrome/Android muncul
      await localParticipant.setScreenShareEnabled(nextEnabled);

      if (nextEnabled) {
        const startedAt = Date.now();
        localScreenShareStartedAtRef.current = startedAt;
        const myName = localParticipant.name || participantName || localParticipant.identity;
        setActivePresenter({
          identity: localParticipant.identity,
          name: myName,
          startedAt,
        });
        setPinnedParticipantId(null);
        setViewMode('speaker');

        // Beritahu semua peserta untuk menghentikan share sebelumnya & memfokuskan layar ini
        try {
          const payload = JSON.stringify({
            type: 'ZOOMAU_SCREEN_SHARE_TAKEOVER',
            presenterIdentity: localParticipant.identity,
            presenterName: myName,
            startedAt,
          });
          await localParticipant.publishData(new TextEncoder().encode(payload), {
            reliable: true,
            topic: 'zoomau-screenshare',
          });
        } catch (pubErr) {
          console.warn('[ScreenShare] Gagal mengirim sinyal ambil alih layar:', pubErr);
        }
      } else {
        localScreenShareStartedAtRef.current = 0;
        setActivePresenter((prev) =>
          prev?.identity === localParticipant.identity ? null : prev
        );
      }
    } catch (err) {
      console.warn('[ScreenShare]: Gagal mengatur berbagi layar:', err);
      if (!isScreenShareEnabled) {
        showScreenShareNotice(
          'Izin berbagi layar dibatalkan atau belum diberikan. Ketuk "Mulai Share Screen" untuk mencoba lagi.'
        );
      }
    }
  }, [localParticipant, isScreenShareEnabled, participantName, showScreenShareNotice]);

  const handleOpenChromePresentation = useCallback(() => {
    if (!presentationChromeUrl) return;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard
        .writeText(presentationChromeUrl)
        .then(() => {
          setChromeShareCopied(true);
          setTimeout(() => setChromeShareCopied(false), 3500);
        })
        .catch(() => {});
    }
  }, [presentationChromeUrl]);

  // Mode Presentasi Bebas-Echo (?mode=share&mic=off): matikan mic otomatis agar tidak echo.
  // JANGAN panggil setScreenShareEnabled(true) otomatis karena Chrome memblokir tanpa klik pengguna.
  useEffect(() => {
    if (
      !isPresentationMode ||
      !localParticipant ||
      connectionState !== ConnectionState.Connected
    ) {
      return;
    }

    const setupPresentationMode = async () => {
      try {
        await localParticipant.setMicrophoneEnabled(false);
      } catch (err) {
        console.warn('[Presentation Mode] Gagal mematikan mic otomatis:', err);
      }
    };

    setupPresentationMode();
  }, [isPresentationMode, localParticipant, connectionState]);

  return (
    <div
      className="flex flex-col h-full w-full overflow-hidden select-none relative"
      style={{
        background: 'var(--color-bg-gradient)',
        backgroundColor: 'var(--color-bg)',
        color: 'var(--color-text)',
      }}
    >
      {/* Saat Mode Presentasi aktif, seluruh audio masuk dibisukan agar 100% bebas-echo */}
      {!isPresentationMode && <RoomAudioRenderer />}

      {/* 1. HEADER ATAS (ZOOM HUD) */}
      <InCallHeaderBar
        roomName={roomName}
        activeChannel={activeChannel}
        sessionKey={sessionKey}
        isHost={isHost}
        isPresentationMode={isPresentationMode}
        participantName={participantName}
        recordingState={audioRecorder}
        voiceState={voiceToText}
        onOpenSettings={() => setShowSettingsSheet(true)}
      />

      {/* BANNER MODE PRESENTASI BEBAS-ECHO */}
      {isPresentationMode && (
        <div className="shrink-0 px-3 py-2 sm:px-5 bg-amber-500/20 border-b border-amber-400/50 text-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs z-20">
          <div className="flex items-start sm:items-center gap-2 font-semibold min-w-0 flex-1">
            <VolumeX className="w-4 h-4 text-amber-300 shrink-0 mt-0.5 sm:mt-0" />
            <span className="leading-snug break-words">
              Mode Presentasi: Mic Chrome dimatikan otomatis agar tidak echo
              {screenShareNotice ? ` · ${screenShareNotice}` : ''}
            </span>
          </div>
          {isScreenShareEnabled ? (
            <button
              type="button"
              onClick={toggleScreenShare}
              className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white font-bold text-[11px] flex items-center gap-1.5 cursor-pointer shadow transition shrink-0 whitespace-nowrap"
            >
              <Square className="w-3.5 h-3.5 fill-current shrink-0" />
              <span>Berhenti Share</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={toggleScreenShare}
              className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-bold text-[11px] flex items-center gap-1.5 cursor-pointer shadow transition shrink-0 whitespace-nowrap"
            >
              <MonitorUp className="w-3.5 h-3.5 shrink-0" />
              <span>Mulai Share Screen</span>
            </button>
          )}
        </div>
      )}

      {/* NOTIFIKASI SALIN LINK PRESENTASI CHROME DI APK */}
      {!isPresentationMode && chromeShareCopied && (
        <div className="shrink-0 px-3 py-1.5 bg-blue-600/20 border-b border-blue-400/40 text-blue-200 text-[11px] font-semibold flex items-center justify-center gap-2 z-20">
          <Check className="w-3.5 h-3.5 text-emerald-400" />
          <span>Link Presentasi Chrome tersalin! Buka di Chrome jika tidak berpindah otomatis.</span>
        </div>
      )}

      {/* NOTIFIKASI AMBIL ALIH / STATUS SHARE SCREEN (SEMUA PESERTA) */}
      {!isPresentationMode && screenShareNotice && (
        <div className="shrink-0 px-3 py-1.5 bg-amber-500/20 border-b border-amber-400/40 text-amber-200 text-[11px] font-semibold flex items-center justify-center gap-2 z-20 text-center">
          <MonitorUp className="w-3.5 h-3.5 text-amber-300 shrink-0" />
          <span>{screenShareNotice}</span>
        </div>
      )}

      {/* 2. AREA TENGAH: TAMPILAN PEMBICARA / TAMPILAN GALERI */}
      <div className="flex-1 min-h-0 w-full relative overflow-hidden flex flex-col p-2 pb-22">
        {/* ============================================================ */}
        {/* TAMPILAN PEMBICARA (SPEAKER VIEW - DEFAULT ZOOM ASLI) */}
        {/* ============================================================ */}
        {viewMode === 'speaker' && (
          <div className="flex-1 min-h-0 w-full flex flex-col gap-2">
            {/* Ribbon Thumbnail Strip Peserta (jika peserta > 1) */}
            {sortedParticipants.length > 1 && (
              <div className="h-18 sm:h-22 shrink-0 flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5 px-1">
                {sortedParticipants.map((p) => {
                  const camTrack = allTracks.find(
                    (t) => t.participant?.identity === p.identity && t.source === Track.Source.Camera
                  );
                  const isMain = mainStageItem?.participant?.identity === p.identity;
                  return (
                    <ThumbnailStripItem
                      key={p.identity}
                      participant={p}
                      trackRef={camTrack || { participant: p, source: Track.Source.Camera }}
                      isSelected={isMain}
                      onSelect={() => {
                        if (pinnedParticipantId === p.identity) {
                          setPinnedParticipantId(null); // Unpin
                        } else {
                          setPinnedParticipantId(p.identity); // Pin
                        }
                      }}
                    />
                  );
                })}
              </div>
            )}

            {/* Video Utama Besar di Tengah */}
            <div className="flex-1 min-h-0 w-full relative rounded-2xl overflow-hidden shadow-lg">
              {mainStageItem ? (
                <CustomParticipantTile
                  trackRef={mainStageItem.trackRef}
                  participant={mainStageItem.participant}
                  localGps={localGps}
                  localCallsign={participantName}
                  isMainStage={true}
                  isPinned={Boolean(pinnedParticipantId)}
                  onTogglePin={() =>
                    setPinnedParticipantId((prev) => (prev ? null : mainStageItem.participant?.identity))
                  }
                />
              ) : (
                <div
                  className="w-full h-full flex flex-col items-center justify-center p-6 text-center rounded-2xl border"
                  style={{
                    backgroundColor: 'var(--color-surface)',
                    borderColor: 'var(--color-border)',
                  }}
                >
                  <Users className="w-12 h-12 opacity-30 mb-2" />
                  <p className="text-sm font-bold">Menunggu Peserta Bergabung...</p>
                  <p className="text-xs opacity-75 mt-1">Bagikan link atau ID rapat untuk mengundang rekan.</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ============================================================ */}
        {/* TAMPILAN GALERI (GALLERY VIEW - GRID ZOOM ASLI) */}
        {/* ============================================================ */}
        {viewMode === 'gallery' && (
          <div className="flex-1 min-h-0 w-full flex flex-col gap-2 relative">
            <div
              className={`flex-1 min-h-0 w-full grid gap-2 ${
                visibleGalleryItems.length === 1
                  ? 'grid-cols-1 grid-rows-1'
                  : visibleGalleryItems.length === 2
                  ? 'grid-cols-1 sm:grid-cols-2 grid-rows-2 sm:grid-rows-1'
                  : visibleGalleryItems.length <= 4
                  ? 'grid-cols-2 grid-rows-2'
                  : visibleGalleryItems.length <= 6
                  ? 'grid-cols-2 sm:grid-cols-3 grid-rows-3 sm:grid-rows-2'
                  : 'grid-cols-2 sm:grid-cols-4 grid-rows-3 sm:grid-rows-2'
              }`}
            >
              {visibleGalleryItems.map((item) => (
                <CustomParticipantTile
                  key={item.key}
                  trackRef={item.trackRef}
                  participant={item.participant}
                  localGps={localGps}
                  localCallsign={participantName}
                  isMainStage={false}
                  onTogglePin={() => {
                    setPinnedParticipantId(item.participant.identity);
                    setViewMode('speaker');
                  }}
                />
              ))}
            </div>

            {/* Pagination Controls untuk Gallery View (jika peserta > batas layar) */}
            {galleryItems.length > MAX_GALLERY_TILES_PER_PAGE && (
              <div className="shrink-0 flex items-center justify-between px-2 pt-1 text-xs">
                <button
                  type="button"
                  onClick={() => setGalleryPage((p) => Math.max(0, p - 1))}
                  disabled={galleryPage === 0}
                  className="px-3 py-1.5 rounded-lg border font-bold flex items-center gap-1 disabled:opacity-30 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--color-surface)',
                    borderColor: 'var(--color-border)',
                  }}
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Sebelumnya</span>
                </button>

                <span className="font-bold text-[11px] opacity-80 uppercase tracking-normal">
                  Halaman {galleryPage + 1} / {totalGalleryPages} ({galleryItems.length} Peserta)
                </span>

                <button
                  type="button"
                  onClick={() => setGalleryPage((p) => Math.min(totalGalleryPages - 1, p + 1))}
                  disabled={galleryPage >= totalGalleryPages - 1}
                  className="px-3 py-1.5 rounded-lg border font-bold flex items-center gap-1 disabled:opacity-30 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--color-surface)',
                    borderColor: 'var(--color-border)',
                  }}
                >
                  <span>Berikutnya</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 3. FLOATING BOTTOM BAR BERGAYA ZOOM (8 KONTROL RINGKAS) */}
      <FloatingZoomControlBar
        isMicOn={isMicrophoneEnabled}
        onToggleMic={toggleMic}
        isCamOn={isCameraEnabled}
        onToggleCam={toggleCam}
        isScreenShareOn={isScreenShareEnabled}
        onToggleScreenShare={toggleScreenShare}
        canShareScreen={canShareScreen}
        presentationChromeUrl={presentationChromeUrl}
        onOpenChromePresentation={handleOpenChromePresentation}
        isPresentationMode={isPresentationMode}
        onSwitchCamera={handleSwitchCamera}
        isSwitchingCamera={isSwitchingCamera}
        hasActiveFeature={Boolean(audioRecorder.isRecording || voiceToText.isListening)}
        isChatOpen={isChatOpen}
        onToggleChat={() => setIsChatOpen((prev) => !prev)}
        unreadChatCount={unreadChatCount}
        participantsCount={participants.length}
        onOpenParticipants={() => setShowParticipantsModal(true)}
        onOpenSettings={() => setShowSettingsSheet(true)}
        onLeaveCall={onLeave}
      />

      <SettingsSheetModal
        isOpen={showSettingsSheet}
        onClose={() => setShowSettingsSheet(false)}
        currentTheme={currentTheme}
        onSelectTheme={onSelectTheme}
        viewMode={viewMode}
        onChangeViewMode={handleViewModeChange}
        inCall={true}
        room={room}
        audioRecorder={audioRecorder}
        voiceToText={voiceToText}
        onToggleVtt={() => setIsTranscriptOpen((prev) => !prev)}
        onOpenQrModal={onOpenQrModal}
        onShareApp={onShareApp}
        shareLinkStatus={shareLinkStatus}
        activeChannel={activeChannel}
        roomName={roomName}
        sessionKey={sessionKey}
        isHost={isHost}
        isPresentationMode={isPresentationMode}
      />

      {/* OVERLAY / DRAWER / MODAL */}
      <RealTimeChatOverlay
        isOpen={isChatOpen}
        onClose={() => setIsChatOpen(false)}
        localCallsign={participantName}
        onUnreadChange={setUnreadChatCount}
      />

      <RealTimeParticipantsModal
        isOpen={showParticipantsModal}
        onClose={() => setShowParticipantsModal(false)}
        roomName={roomName}
        localGps={localGps}
        localCallsign={participantName}
        onOpenRename={() => setShowRenameModal(true)}
      />

      <RenamePromptModal
        isOpen={showRenameModal}
        onClose={() => setShowRenameModal(false)}
        currentName={participantName}
        onConfirmRename={executeParticipantRename}
      />

      <AudioRecordingResultModal
        isOpen={audioRecorder.showResultModal}
        onClose={audioRecorder.dismissResultModal}
        recordedData={audioRecorder.recordedData}
      />

      <AudioRecorderErrorModal
        isOpen={Boolean(audioRecorder.recorderError)}
        onClose={() => audioRecorder.setRecorderError(null)}
        errorMessage={audioRecorder.recorderError}
      />

      <VoiceToTextDrawer
        isOpen={isTranscriptOpen}
        onClose={() => setIsTranscriptOpen(false)}
        voiceState={voiceToText}
        roomName={roomName}
      />
    </div>
  );
}

/**
 * ============================================================================
 * MODAL DAFTAR PERSONEL AKTIF & STATUS TELEMETRI GPS
 * ============================================================================
 */
function RealTimeParticipantsModal({
  isOpen,
  onClose,
  roomName,
  localGps,
  localCallsign,
  onOpenRename,
}) {
  const participants = useParticipants();

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div
        className="w-full max-w-lg max-h-[82dvh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden"
        style={{
          backgroundColor: 'var(--color-surface)',
          borderColor: 'var(--color-border)',
          color: 'var(--color-text)',
        }}
      >
        <div
          className="px-4 py-3 border-b flex items-center justify-between"
          style={{ borderColor: 'var(--color-border-subtle)' }}
        >
          <div>
            <h3 className="text-xs sm:text-sm font-bold uppercase tracking-wide">
              DAFTAR PESERTA ({participants.length})
            </h3>
            <p className="text-[10px] opacity-75">
              ROOM: {roomName} · ZOOMAU WEBRTC
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg border hover:opacity-80 cursor-pointer"
            style={{ borderColor: 'var(--color-border-subtle)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3.5 space-y-2">
          {participants.map((p) => {
            const meta = parseParticipantMetadata(p);
            const latLngCoord = p.isLocal
              ? localGps?.latLngText || meta?.latLng
              : meta?.latLng ||
                (typeof meta?.lat === 'number' && typeof meta?.lng === 'number'
                  ? `${Number(meta.lat).toFixed(4)},${Number(meta.lng).toFixed(4)}`
                  : '');
            const regionText = p.isLocal
              ? localGps?.location || meta?.location
              : meta?.location || meta?.region;
            const displayCallsign =
              meta?.callsign || p.name || (p.isLocal ? localCallsign : '') || p.identity;

            return (
              <ParticipantContextIfNeeded key={p.identity} participant={p}>
                <div
                  className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl border"
                  style={{
                    backgroundColor: 'var(--color-surface-subtle)',
                    borderColor: 'var(--color-border-subtle)',
                  }}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className="w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs shrink-0 text-white shadow-xs"
                      style={{ backgroundColor: 'var(--color-accent)' }}
                    >
                      {displayCallsign.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="text-xs font-bold truncate">
                          {displayCallsign} {p.isLocal ? '(Anda)' : ''}
                        </p>
                        {p.isLocal && onOpenRename && (
                          <button
                            type="button"
                            onClick={onOpenRename}
                            className="p-1 text-[10px] font-semibold underline opacity-75 hover:opacity-100 cursor-pointer"
                            title="Ubah nama Anda"
                          >
                            Ubah
                          </button>
                        )}
                      </div>
                      <p className="text-[10px] opacity-75 truncate">
                        {p.isScreenShareEnabled
                          ? 'Berbagi Layar'
                          : p.isSpeaking
                          ? 'Sedang Bicara'
                          : 'Tersambung'}
                        {latLngCoord ? ` · ${latLngCoord}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <ConnectionQualityIndicator />
                  </div>
                </div>
              </ParticipantContextIfNeeded>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/**
 * ============================================================================
 * MODAL UBAH NAMA DI TENGAH RAPAT
 * ============================================================================
 */
function RenamePromptModal({ isOpen, onClose, currentName, onConfirmRename }) {
  const [nameValue, setNameValue] = useState(currentName || '');

  useEffect(() => {
    if (isOpen) {
      setNameValue(currentName || '');
    }
  }, [isOpen, currentName]);

  if (!isOpen) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    const clean = nameValue.trim();
    if (!clean) return;
    onConfirmRename(clean);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div
        className="w-full max-w-sm rounded-2xl p-5 border shadow-2xl space-y-4"
        style={{
          backgroundColor: 'var(--color-surface)',
          borderColor: 'var(--color-border)',
          color: 'var(--color-text)',
        }}
      >
        <div className="flex items-center justify-between border-b pb-2.5" style={{ borderColor: 'var(--color-border-subtle)' }}>
          <div className="flex items-center gap-2">
            <Edit3 className="w-4 h-4" style={{ color: 'var(--color-accent)' }} />
            <div>
              <h3 className="text-xs sm:text-sm font-bold uppercase tracking-normal">
                UBAH NAMA / CALLSIGN
              </h3>
              <p className="text-[10px] opacity-75">Terapkan seketika ke seluruh peserta</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg border hover:opacity-80 cursor-pointer"
            style={{ borderColor: 'var(--color-border-subtle)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label htmlFor="rename-input" className="block text-xs font-bold uppercase mb-1 opacity-80">
              Nama Baru Anda
            </label>
            <input
              id="rename-input"
              type="text"
              required
              autoFocus
              value={nameValue}
              onChange={(e) => setNameValue(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm font-bold rounded-xl border focus:outline-none"
              style={{
                backgroundColor: 'var(--color-input-bg)',
                borderColor: 'var(--color-input-border)',
                color: 'var(--color-input-text)',
              }}
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="py-2.5 px-3 rounded-xl border text-xs font-bold uppercase cursor-pointer hover:opacity-80"
              style={{
                backgroundColor: 'var(--color-surface-subtle)',
                borderColor: 'var(--color-border-subtle)',
              }}
            >
              BATAL
            </button>
            <button
              type="submit"
              disabled={!nameValue.trim()}
              className="py-2.5 px-3 rounded-xl text-xs font-bold uppercase cursor-pointer disabled:opacity-40 transition active:scale-95"
              style={{
                backgroundColor: 'var(--color-accent)',
                color: 'var(--color-accent-text)',
              }}
            >
              SIMPAN
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/**
 * ============================================================================
 * KOMPONEN REAL-TIME CHAT PANEL (WEBRTC DATA CHANNEL)
 * ============================================================================
 */
function RealTimeChatOverlay({ isOpen, onClose, localCallsign, onUnreadChange }) {
  const { chatMessages, send, isSending } = useChat();
  const [inputMessage, setInputMessage] = useState('');
  const messagesEndRef = useRef(null);
  const lastSeenCountRef = useRef(0);

  useEffect(() => {
    if (isOpen) {
      lastSeenCountRef.current = chatMessages.length;
      onUnreadChange(0);
    } else {
      const unread = Math.max(0, chatMessages.length - lastSeenCountRef.current);
      onUnreadChange(unread);
    }
  }, [chatMessages.length, isOpen, onUnreadChange]);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatMessages.length, isOpen]);

  const handleSendMessage = async (e) => {
    e.preventDefault();
    const text = inputMessage.trim();
    if (!text || isSending) return;
    try {
      await send(text);
      setInputMessage('');
    } catch (err) {
      console.error('Gagal kirim pesan:', err);
    }
  };

  if (!isOpen) return null;

  return (
    <aside
      className="absolute top-2 right-2 bottom-20 z-50 w-[calc(100%-1rem)] sm:w-88 md:w-96 rounded-2xl shadow-2xl border flex flex-col overflow-hidden"
      style={{
        backgroundColor: 'var(--color-surface)',
        borderColor: 'var(--color-border)',
        color: 'var(--color-text)',
        backdropFilter: 'blur(16px)',
      }}
    >
      <div
        className="shrink-0 px-4 py-3 border-b flex items-center justify-between"
        style={{ borderColor: 'var(--color-border-subtle)' }}
      >
        <div className="flex items-center gap-2">
          <MessageSquare className="w-4 h-4" style={{ color: 'var(--color-accent)' }} />
          <div>
            <h3 className="text-xs sm:text-sm font-bold uppercase tracking-normal">
              OBROLAN RAPAT
            </h3>
            <p className="text-[10px] opacity-75">WebRTC Data Channel Real-time</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-lg border hover:opacity-80 cursor-pointer"
          style={{ borderColor: 'var(--color-border-subtle)' }}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-2.5">
        {chatMessages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-4 opacity-70">
            <MessageSquare className="w-8 h-8 opacity-40 mb-2" />
            <p className="text-xs font-bold">Belum Ada Pesan</p>
            <p className="text-[11px] opacity-75 mt-0.5">Kirim pesan real-time ke semua peserta rapat.</p>
          </div>
        ) : (
          chatMessages.map((msg, idx) => {
            const metaSender = parseParticipantMetadata(msg.from);
            const sender =
              metaSender?.callsign || msg.from?.name || msg.from?.identity || 'PESERTA';
            const isSelf =
              msg.from?.isLocal ||
              sender.toUpperCase() === String(localCallsign).toUpperCase();
            const timeStr = new Date(msg.timestamp).toLocaleTimeString('id-ID', {
              hour: '2-digit',
              minute: '2-digit',
            });

            return (
              <div
                key={msg.id || `${msg.timestamp}-${idx}`}
                className={`flex flex-col ${isSelf ? 'items-end' : 'items-start'}`}
              >
                <div className="flex items-center gap-1.5 mb-0.5 px-1 text-[10px] opacity-75">
                  <span className="font-bold">{isSelf ? `${sender} (Anda)` : sender}</span>
                  <span className="text-[9px]">{timeStr}</span>
                </div>
                <div
                  className={`max-w-[85%] rounded-2xl px-3 py-2 text-xs leading-relaxed break-words shadow-xs ${
                    isSelf ? 'text-white' : 'border'
                  }`}
                  style={{
                    backgroundColor: isSelf ? 'var(--color-accent)' : 'var(--color-surface-subtle)',
                    borderColor: isSelf ? undefined : 'var(--color-border-subtle)',
                    color: isSelf ? 'var(--color-accent-text)' : 'var(--color-text)',
                  }}
                >
                  {msg.message}
                </div>
              </div>
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      <form
        onSubmit={handleSendMessage}
        className="shrink-0 p-2.5 border-t flex items-center gap-2"
        style={{ borderColor: 'var(--color-border-subtle)' }}
      >
        <input
          type="text"
          value={inputMessage}
          onChange={(e) => setInputMessage(e.target.value)}
          placeholder="Ketik pesan..."
          className="flex-1 px-3 py-2 rounded-xl text-xs border focus:outline-none"
          style={{
            backgroundColor: 'var(--color-input-bg)',
            borderColor: 'var(--color-input-border)',
            color: 'var(--color-input-text)',
          }}
        />
        <button
          type="submit"
          disabled={!inputMessage.trim() || isSending}
          className="px-3.5 py-2 rounded-xl font-bold text-xs uppercase flex items-center gap-1 transition cursor-pointer disabled:opacity-40"
          style={{
            backgroundColor: 'var(--color-accent)',
            color: 'var(--color-accent-text)',
          }}
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
    </aside>
  );
}

/**
 * ============================================================================
 * HOOK PEREKAM AUDIO RAPAT HEMAT UKURAN (28 KBPS OPUS)
 * ============================================================================
 */
function useMeetingAudioRecorder({ roomName, room }) {
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [recordedData, setRecordedData] = useState(null);
  const [showResultModal, setShowResultModal] = useState(false);
  const [recorderError, setRecorderError] = useState(null);

  const mediaRecorderRef = useRef(null);
  const audioContextRef = useRef(null);
  const localMicStreamRef = useRef(null);
  const chunksRef = useRef([]);
  const timerIntervalRef = useRef(null);
  const startTimeRef = useRef(0);

  const getSupportedAudioMimeType = () => {
    if (typeof MediaRecorder === 'undefined') return { mime: '', ext: 'webm' };
    const candidates = [
      { mime: 'audio/webm;codecs=opus', ext: 'webm' },
      { mime: 'audio/webm', ext: 'webm' },
      { mime: 'audio/ogg;codecs=opus', ext: 'ogg' },
      { mime: 'audio/ogg', ext: 'ogg' },
      { mime: 'audio/mp4;codecs=mp4a.40.2', ext: 'm4a' },
      { mime: 'audio/mp4', ext: 'm4a' },
    ];
    for (const c of candidates) {
      if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(c.mime)) {
        return c;
      }
    }
    return { mime: '', ext: 'webm' };
  };

  const startRecording = useCallback(async () => {
    setRecorderError(null);

    if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') {
      setRecorderError('Browser Anda tidak mendukung perekaman audio MediaRecorder.');
      return;
    }

    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const audioCtx = new AudioCtx();
      audioContextRef.current = audioCtx;
      const dest = audioCtx.createMediaStreamDestination();

      const micStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      localMicStreamRef.current = micStream;
      const micSource = audioCtx.createMediaStreamSource(micStream);
      micSource.connect(dest);

      // Campur audio peserta lain dari DOM
      const remoteElements = document.querySelectorAll('audio, video');
      remoteElements.forEach((el) => {
        try {
          if (el.srcObject instanceof MediaStream) {
            const remoteSource = audioCtx.createMediaStreamSource(el.srcObject);
            remoteSource.connect(dest);
          }
        } catch {
          // Abaikan
        }
      });

      const { mime, ext } = getSupportedAudioMimeType();
      const options = {
        audioBitsPerSecond: 28000, // 28 kbps hemat bandwidth
      };
      if (mime) {
        options.mimeType = mime;
      }

      chunksRef.current = [];
      const recorder = new MediaRecorder(dest.stream, options);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      recorder.onstop = () => {
        const totalDuration = Math.round((Date.now() - startTimeRef.current) / 1000);
        const mimeType = recorder.mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: mimeType });
        const url = URL.createObjectURL(blob);
        const sizeKb = (blob.size / 1024).toFixed(1);
        const sizeMb = (blob.size / (1024 * 1024)).toFixed(2);
        const sizeText = blob.size > 1024 * 1024 ? `${sizeMb} MB` : `${sizeKb} KB`;

        const min = Math.floor(totalDuration / 60);
        const sec = totalDuration % 60;
        const durText = `${min < 10 ? '0' : ''}${min}:${sec < 10 ? '0' : ''}${sec}`;

        const timestampStr = new Date().toISOString().replace(/[:.]/g, '-');
        const fileName = `ZOOMAU_REKAMAN_${roomName || 'RAPAT'}_${timestampStr}.${ext}`;

        setRecordedData({
          blob,
          url,
          sizeText,
          durationText: durText,
          fileName,
        });

        setShowResultModal(true);
        setIsRecording(false);
        setRecordingSeconds(0);

        if (localMicStreamRef.current) {
          localMicStreamRef.current.getTracks().forEach((t) => t.stop());
        }
        if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
          audioContextRef.current.close().catch(() => {});
        }
      };

      recorder.start(1000);
      startTimeRef.current = Date.now();
      setIsRecording(true);
      setRecordingSeconds(0);

      timerIntervalRef.current = setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);
    } catch (err) {
      setRecorderError(
        err?.message || 'Izin mikrofon ditolak atau gagal menginisialisasi MediaRecorder.'
      );
      setIsRecording(false);
    }
  }, [roomName]);

  const stopRecording = useCallback(() => {
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Abaikan
      }
    }
  }, []);

  const dismissResultModal = useCallback(() => {
    setShowResultModal(false);
  }, []);

  const min = Math.floor(recordingSeconds / 60);
  const sec = recordingSeconds % 60;
  const durationText = `${min < 10 ? '0' : ''}${min}:${sec < 10 ? '0' : ''}${sec}`;
  const estimatedKb = Math.round((recordingSeconds * 28) / 8);
  const estimatedSizeText =
    estimatedKb > 1024
      ? `${(estimatedKb / 1024).toFixed(2)} MB`
      : `${estimatedKb} KB`;

  return {
    isRecording,
    recordingSeconds,
    durationText,
    estimatedSizeText,
    startRecording,
    stopRecording,
    recordedData,
    showResultModal,
    dismissResultModal,
    recorderError,
    setRecorderError,
  };
}

/**
 * ============================================================================
 * MODAL HASIL REKAMAN AUDIO RAPAT
 * ============================================================================
 */
function AudioRecordingResultModal({ isOpen, onClose, recordedData }) {
  if (!isOpen || !recordedData) return null;

  const handleDownload = () => {
    if (!recordedData.url) return;
    const a = document.createElement('a');
    a.href = recordedData.url;
    a.download = recordedData.fileName || 'ZOOMAU_AUDIO_REKAMAN.webm';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div
        className="w-full max-w-md rounded-2xl p-5 border shadow-2xl space-y-4"
        style={{
          backgroundColor: 'var(--color-surface)',
          borderColor: 'var(--color-border)',
          color: 'var(--color-text)',
        }}
      >
        <div className="flex items-center justify-between border-b pb-2.5" style={{ borderColor: 'var(--color-border-subtle)' }}>
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-400">
              <Mic className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-xs sm:text-sm font-bold uppercase tracking-normal">
                REKAMAN AUDIO SELESAI
              </h3>
              <p className="text-[10px] opacity-75 ">
                Hemat Ukuran · {recordedData.sizeText}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg border hover:opacity-80 cursor-pointer"
            style={{ borderColor: 'var(--color-border-subtle)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div
          className="p-3.5 rounded-xl border space-y-2"
          style={{
            backgroundColor: 'var(--color-surface-subtle)',
            borderColor: 'var(--color-border-subtle)',
          }}
        >
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold flex items-center gap-1.5">
              <Volume2 className="w-4 h-4" style={{ color: 'var(--color-accent)' }} />
              Dengarkan Rekaman:
            </span>
            <span className="font-bold" style={{ color: 'var(--color-accent)' }}>
              {recordedData.durationText}
            </span>
          </div>
          <audio src={recordedData.url} controls className="w-full rounded-lg" />
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs text-center">
          <div
            className="p-2 rounded-xl border"
            style={{
              backgroundColor: 'var(--color-surface-subtle)',
              borderColor: 'var(--color-border-subtle)',
            }}
          >
            <div className="text-[10px] opacity-75 font-bold uppercase">DURASI</div>
            <div className="font-bold mt-0.5">{recordedData.durationText}</div>
          </div>
          <div
            className="p-2 rounded-xl border"
            style={{
              backgroundColor: 'var(--color-surface-subtle)',
              borderColor: 'var(--color-border-subtle)',
            }}
          >
            <div className="text-[10px] opacity-75 font-bold uppercase">UKURAN FILE</div>
            <div className="font-bold mt-0.5">{recordedData.sizeText}</div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="py-2.5 px-3 rounded-xl border text-xs font-bold uppercase cursor-pointer hover:opacity-80"
            style={{
              backgroundColor: 'var(--color-surface-subtle)',
              borderColor: 'var(--color-border-subtle)',
            }}
          >
            TUTUP
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="py-2.5 px-3 rounded-xl text-xs font-bold uppercase flex items-center justify-center gap-1.5 cursor-pointer shadow-md transition active:scale-95"
            style={{
              backgroundColor: 'var(--color-accent)',
              color: 'var(--color-accent-text)',
            }}
          >
            <Download className="w-4 h-4" />
            <span>SIMPAN AUDIO</span>
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * ============================================================================
 * MODAL PERINGATAN KENDALA REKAM AUDIO
 * ============================================================================
 */
function AudioRecorderErrorModal({ isOpen, onClose, errorMessage }) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div
        className="w-full max-w-sm rounded-2xl p-5 border shadow-2xl space-y-4"
        style={{
          backgroundColor: 'var(--color-surface)',
          borderColor: 'var(--color-border)',
          color: 'var(--color-text)',
        }}
      >
        <div className="flex items-center gap-2.5 border-b pb-2.5" style={{ borderColor: 'var(--color-border-subtle)' }}>
          <AlertCircle className="w-5 h-5 text-amber-500 shrink-0" />
          <div>
            <h3 className="text-xs sm:text-sm font-bold uppercase tracking-normal">
              KENDALA REKAM AUDIO
            </h3>
            <p className="text-[10px] opacity-75">Izin Mikrofon / MediaRecorder</p>
          </div>
        </div>

        <p className="text-xs leading-relaxed opacity-90">{errorMessage}</p>

        <button
          type="button"
          onClick={onClose}
          className="w-full py-2.5 px-3 rounded-xl font-bold text-xs uppercase cursor-pointer transition active:scale-95"
          style={{
            backgroundColor: 'var(--color-accent)',
            color: 'var(--color-accent-text)',
          }}
        >
          SAYA PAHAM
        </button>
      </div>
    </div>
  );
}

/**
 * ============================================================================
 * HOOK VOICE-TO-TEXT (BAHASA INDONESIA id-ID)
 * ============================================================================
 */
function useVoiceToText({ localCallsign, roomName }) {
  const [isSupported, setIsSupported] = useState(true);
  const [isListening, setIsListening] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [transcriptList, setTranscriptList] = useState([]);
  const [copyStatus, setCopyStatus] = useState('');
  const [speechError, setSpeechError] = useState(null);

  const recognitionRef = useRef(null);
  const shouldListenRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setIsSupported(false);
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.lang = 'id-ID';
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        setIsListening(true);
        setSpeechError(null);
      };

      recognition.onerror = (event) => {
        if (event.error === 'no-speech' || event.error === 'aborted') {
          return;
        }
        if (event.error === 'not-allowed') {
          setSpeechError('Izin mikrofon untuk transkripsi suara ditolak di browser.');
          shouldListenRef.current = false;
          setIsListening(false);
        }
      };

      recognition.onresult = (event) => {
        let finalStr = '';
        let interimStr = '';

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const transcript = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            finalStr += transcript + ' ';
          } else {
            interimStr += transcript;
          }
        }

        setInterimText(interimStr);

        if (finalStr.trim()) {
          const newEntry = {
            id: `${Date.now()}-${Math.random()}`,
            speaker: localCallsign || 'PERSONEL',
            text: finalStr.trim(),
            timestamp: new Date().toLocaleTimeString('id-ID', {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            }),
          };

          setTranscriptList((prev) => [...prev, newEntry]);
          setInterimText('');
        }
      };

      recognition.onend = () => {
        if (shouldListenRef.current) {
          try {
            recognition.start();
          } catch {
            setIsListening(false);
          }
        } else {
          setIsListening(false);
        }
      };

      recognitionRef.current = recognition;
    } catch {
      setIsSupported(false);
    }

    return () => {
      shouldListenRef.current = false;
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Abaikan
        }
      }
    };
  }, [localCallsign]);

  const startListening = useCallback(() => {
    if (!recognitionRef.current) return;
    shouldListenRef.current = true;
    try {
      recognitionRef.current.start();
    } catch {
      // Abaikan
    }
  }, []);

  const stopListening = useCallback(() => {
    shouldListenRef.current = false;
    if (!recognitionRef.current) return;
    try {
      recognitionRef.current.stop();
      setIsListening(false);
    } catch {
      // Abaikan
    }
  }, []);

  const toggleListening = useCallback(() => {
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  }, [isListening, startListening, stopListening]);

  const clearTranscript = useCallback(() => {
    setTranscriptList([]);
    setInterimText('');
  }, []);

  const handleCopyTranscript = useCallback(async () => {
    if (transcriptList.length === 0) return;
    const fullText = transcriptList
      .map((t) => `[${t.timestamp}] ${t.speaker}: ${t.text}`)
      .join('\n');

    try {
      await navigator.clipboard.writeText(fullText);
      setCopyStatus('TERSALIN!');
      setTimeout(() => setCopyStatus(''), 2000);
    } catch {
      // Abaikan
    }
  }, [transcriptList]);

  const handleDownloadTranscript = useCallback(() => {
    if (transcriptList.length === 0) return;
    const header = `=== NOTULEN RAPAT ZOOMAU DISKOMLEKAU ===\nRoom: ${roomName}\nTanggal: ${new Date().toLocaleDateString('id-ID')}\n=========================================\n\n`;
    const fullText =
      header +
      transcriptList
        .map((t) => `[${t.timestamp}] ${t.speaker}:\n${t.text}\n`)
        .join('\n');

    const blob = new Blob([fullText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `NOTULEN_ZOOMAU_${roomName || 'RAPAT'}_${Date.now()}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [transcriptList, roomName]);

  return {
    isSupported,
    isListening,
    interimText,
    transcriptList,
    copyStatus,
    speechError,
    setSpeechError,
    startListening,
    stopListening,
    toggleListening,
    clearTranscript,
    handleCopyTranscript,
    handleDownloadTranscript,
  };
}

/**
 * ============================================================================
 * DRAWER / MODAL TRANSKRIPSI VOICE-TO-TEXT (id-ID)
 * ============================================================================
 */
function VoiceToTextDrawer({ isOpen, onClose, voiceState, roomName }) {
  const messagesEndRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [voiceState?.transcriptList?.length, voiceState?.interimText, isOpen]);

  if (!isOpen) return null;

  return (
    <aside
      className="absolute top-2 right-2 bottom-20 z-50 w-[calc(100%-1rem)] sm:w-96 md:w-[420px] rounded-2xl border shadow-2xl flex flex-col overflow-hidden"
      style={{
        backgroundColor: 'var(--color-surface)',
        borderColor: 'var(--color-border)',
        color: 'var(--color-text)',
        backdropFilter: 'blur(16px)',
      }}
    >
      <div
        className="shrink-0 px-4 py-3 border-b flex items-center justify-between"
        style={{ borderColor: 'var(--color-border-subtle)' }}
      >
        <div className="flex items-center gap-2">
          <FileText className="w-4 h-4" style={{ color: 'var(--color-accent)' }} />
          <div>
            <h3 className="text-xs sm:text-sm font-bold uppercase tracking-normal">
              TRANSKRIPSI UCAPAN (VTT)
            </h3>
            <p className="text-[10px] opacity-75">Bahasa Indonesia (id-ID)</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-lg border hover:opacity-80 cursor-pointer"
          style={{ borderColor: 'var(--color-border-subtle)' }}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div
        className="shrink-0 px-3 py-2 border-b flex flex-wrap items-center justify-between gap-2 text-xs"
        style={{ borderColor: 'var(--color-border-subtle)' }}
      >
        <button
          type="button"
          onClick={voiceState.toggleListening}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl font-bold uppercase transition cursor-pointer active:scale-95 ${
            voiceState.isListening
              ? 'bg-red-600 text-white animate-pulse'
              : 'text-white'
          }`}
          style={!voiceState.isListening ? { backgroundColor: 'var(--color-accent)' } : undefined}
        >
          <Mic className="w-3.5 h-3.5" />
          <span>{voiceState.isListening ? 'JEDA' : 'MENDENGAR'}</span>
        </button>

        <div className="flex items-center gap-1 ml-auto">
          <button
            type="button"
            onClick={voiceState.handleCopyTranscript}
            disabled={voiceState.transcriptList.length === 0}
            className="p-1.5 rounded-xl border hover:opacity-80 disabled:opacity-40 cursor-pointer"
            style={{ borderColor: 'var(--color-border-subtle)' }}
            title="Salin Transkrip"
          >
            {voiceState.copyStatus ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={voiceState.handleDownloadTranscript}
            disabled={voiceState.transcriptList.length === 0}
            className="p-1.5 rounded-xl border hover:opacity-80 disabled:opacity-40 cursor-pointer"
            style={{ borderColor: 'var(--color-border-subtle)' }}
            title="Unduh Berkas .TXT"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={voiceState.clearTranscript}
            disabled={voiceState.transcriptList.length === 0}
            className="p-1.5 rounded-xl border text-red-500 hover:opacity-80 disabled:opacity-40 cursor-pointer"
            style={{ borderColor: 'var(--color-border-subtle)' }}
            title="Hapus Semua"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-2">
        {voiceState.transcriptList.length === 0 && !voiceState.interimText ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-4 py-8 opacity-70">
            <Mic className="w-8 h-8 opacity-40 mb-2" />
            <p className="text-xs font-bold uppercase">Transkrip Siap</p>
            <p className="text-[11px] opacity-75 mt-0.5">
              Setiap ucapan dalam bahasa Indonesia otomatis dicatat dengan stempel waktu akurat.
            </p>
          </div>
        ) : (
          voiceState.transcriptList.map((item) => (
            <div
              key={item.id}
              className="p-2.5 rounded-xl border space-y-1"
              style={{
                backgroundColor: 'var(--color-surface-subtle)',
                borderColor: 'var(--color-border-subtle)',
              }}
            >
              <div className="flex items-center justify-between gap-2 text-[10px] opacity-80">
                <span className="font-bold">{item.speaker}</span>
                <span className="">[{item.timestamp}]</span>
              </div>
              <p className="text-xs leading-relaxed select-text">{item.text}</p>
            </div>
          ))
        )}

        {voiceState.interimText && (
          <div
            className="p-2.5 rounded-xl border text-xs flex items-center gap-2 animate-pulse"
            style={{
              backgroundColor: 'var(--color-surface-subtle)',
              borderColor: 'var(--color-accent)',
            }}
          >
            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: 'var(--color-accent)' }} />
            <span>{voiceState.interimText}...</span>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>
    </aside>
  );
}

/**
 * ============================================================================
 * KOMPONEN UTAMA APLIKASI (APP.JSX)
 * ============================================================================
 */
export default function App() {
  const [appState, setAppState] = useState('LOBBY'); // 'LOBBY' | 'IN_CALL'
  const { theme, setTheme, themes } = useAppTheme();

  // State Formulir Rapat Ramah Awam + Channel Fonetik Militer
  const [participantName, setParticipantName] = useState(DEFAULT_CALLSIGN);
  const [selectedChannel, setSelectedChannel] = useState(() => {
    if (typeof window !== 'undefined') {
      const ch = new URLSearchParams(window.location.search).get('channel');
      return normalizePhoneticChannel(ch) || 'alpha';
    }
    return 'alpha';
  });
  const [roomName, setRoomName] = useState(DEFAULT_ROOM_NAME);
  const [sandi, setSandi] = useState(DEFAULT_SANDI);

  // State Auto-Lock Session Key & Mode Presentasi Bebas-Echo (?mode=share&mic=off)
  const [inviteKey, setInviteKey] = useState(() => {
    if (typeof window !== 'undefined') {
      return (new URLSearchParams(window.location.search).get('key') || '').trim().toUpperCase();
    }
    return '';
  });
  const [inviteChannel, setInviteChannel] = useState(() => {
    if (typeof window !== 'undefined') {
      return normalizePhoneticChannel(
        new URLSearchParams(window.location.search).get('channel')
      );
    }
    return '';
  });
  const [manualChannelKey, setManualChannelKey] = useState(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const urlKey = (params.get('key') || '').trim().toUpperCase();
      if (urlKey) return urlKey;
      const ch = normalizePhoneticChannel(params.get('channel')) || 'alpha';
      return getSavedChannelKey(ch);
    }
    return '';
  });
  const [activeSessionKey, setActiveSessionKey] = useState('');
  const [activeChannel, setActiveChannel] = useState('alpha');
  const [activeFullRoomName, setActiveFullRoomName] = useState('');
  const [isHost, setIsHost] = useState(false);
  const [isPresentationMode, setIsPresentationMode] = useState(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      return (
        params.get('mode') === 'share' ||
        params.get('mic') === 'off'
      );
    }
    return false;
  });

  // Status Real-Time Channel dari /api/channel-status
  const [channelStatuses, setChannelStatuses] = useState({});
  const [isLoadingChannels, setIsLoadingChannels] = useState(false);
  const [channelStatusNote, setChannelStatusNote] = useState('');

  // Menu Pengaturan Lanjutan & Keamanan (Collapsible)
  const [showAdvancedSecurity, setShowAdvancedSecurity] = useState(false);
  const [isEncryptionEnabled, setIsEncryptionEnabled] = useState(true);
  const [customServerUrl, setCustomServerUrl] = useState(
    import.meta.env.VITE_LIVEKIT_URL || ''
  );

  // LiveKit Connection
  const [token, setToken] = useState('');
  const [serverUrl, setServerUrl] = useState(import.meta.env.VITE_LIVEKIT_URL || '');
  const [isLoading, setIsLoading] = useState(false);
  const [isDeepLinkJoining, setIsDeepLinkJoining] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Guard Refs untuk mencegah duplicate join / STATE_MISMATCH saat reconnect atau update GPS
  const hasAutoJoinedRef = useRef(false);
  const isJoiningRef = useRef(false);
  const isManualLeaveRef = useRef(false);
  const autoRejoinCountRef = useRef(0);
  const autoRejoinTimerRef = useRef(null);
  const latestCallParamsRef = useRef({
    roomName: '',
    participantName: '',
    sandi: '',
    channel: 'alpha',
    sessionKey: '',
  });

  // Opsi Room & Connect yang stabil (memoized) agar LiveKitRoom tidak re-init saat render ulang
  const livekitRoomOptions = useMemo(
    () => ({
      adaptiveStream: true,
      dynacast: true,
      stopLocalTrackOnUnpublish: true,
      disconnectOnPageLeave: true,
    }),
    []
  );

  const livekitConnectOptions = useMemo(
    () => ({
      autoSubscribe: true,
      maxRetries: 3,
      websocketTimeout: 20000,
      peerConnectionTimeout: 20000,
    }),
    []
  );

  // Modals & Preferensi Tampilan
  const [showQrModal, setShowQrModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [shareLinkStatus, setShareLinkStatus] = useState('');
  const [defaultViewMode, setDefaultViewMode] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('zoomau_view_mode') || 'speaker';
    }
    return 'speaker';
  });
  const handleChangeDefaultViewMode = useCallback((nextMode) => {
    setDefaultViewMode(nextMode);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('zoomau_view_mode', nextMode);
      } catch {
        // ignore storage errors
      }
    }
  }, []);

  // Hook Geolocation
  const localGps = useTacticalGpsLocation();
  const localGpsRef = useRef(localGps);
  useEffect(() => {
    localGpsRef.current = localGps;
  }, [localGps]);

  useEffect(() => {
    return () => {
      if (autoRejoinTimerRef.current) {
        clearTimeout(autoRejoinTimerRef.current);
        autoRejoinTimerRef.current = null;
      }
    };
  }, []);

  // Ambil status real-time seluruh 8 channel fonetik dari /api/channel-status
  const fetchChannelStatuses = useCallback(async () => {
    const endpoints = getChannelStatusEndpoints();
    setIsLoadingChannels(true);
    let succeeded = false;

    for (let i = 0; i < endpoints.length; i++) {
      const endpoint = endpoints[i];
      const isRemote = endpoint.startsWith('http://') || endpoint.startsWith('https://');
      try {
        const fetchOptions = {
          method: 'GET',
          headers: { Accept: 'application/json' },
        };
        if (isRemote) {
          fetchOptions.mode = 'cors';
          fetchOptions.credentials = 'omit';
        }
        const res = await fetch(endpoint, fetchOptions);
        const contentType = res.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) continue;
        const data = await res.json();
        if (res.ok && data?.channels) {
          setChannelStatuses(data.channels);
          setChannelStatusNote('');
          succeeded = true;
          break;
        }
        if (data?.missingCredentials && i < endpoints.length - 1) {
          continue;
        }
      } catch {
        // Lanjut ke fallback berikutnya
      }
    }

    if (!succeeded) {
      setChannelStatusNote('Status channel akan diperbarui otomatis saat backend online.');
    }
    setIsLoadingChannels(false);
  }, []);

  // Poll status channel real-time setiap 5 detik selama di halaman Lobby
  useEffect(() => {
    if (appState !== 'LOBBY') return;
    fetchChannelStatuses();
    const intervalId = setInterval(fetchChannelStatuses, 5000);
    return () => clearInterval(intervalId);
  }, [appState, fetchChannelStatuses]);

  const cleanRoomParam = (activeFullRoomName || formatChannelRoomName(selectedChannel, roomName)).trim();
  const cleanChannelParam =
    appState === 'IN_CALL'
      ? normalizePhoneticChannel(activeChannel) || selectedChannel
      : selectedChannel;
  const cleanSessionKeyParam =
    appState === 'IN_CALL'
      ? activeSessionKey
      : String(
          manualChannelKey ||
            (inviteChannel === selectedChannel ? inviteKey : '') ||
            getSavedChannelKey(selectedChannel) ||
            ''
        )
          .trim()
          .toUpperCase();
  const cleanSandiParam = (sandi || DEFAULT_SANDI).trim();

  const deepLinkUrl = buildMeetingUrl({
    baseOrigin: getExternalWebOrigin(),
    room: cleanRoomParam,
    channel: cleanChannelParam,
    sessionKey: cleanSessionKeyParam,
    sandi: cleanSandiParam,
    presentationMode: false,
  });

  const presentationChromeUrl = buildMeetingUrl({
    baseOrigin: getExternalWebOrigin(),
    room: cleanRoomParam,
    channel: cleanChannelParam,
    sessionKey: cleanSessionKeyParam,
    sandi: cleanSandiParam,
    presentationMode: true,
  });

  const selectedChannelStatus = channelStatuses[selectedChannel];
  const isSelectedChannelLocked = Boolean(selectedChannelStatus?.locked);

  // Sinkronkan input Key manual otomatis dari URL undangan atau localStorage saat ganti channel
  const handleSelectChannel = useCallback(
    (nextCh) => {
      const clean = normalizePhoneticChannel(nextCh) || 'alpha';
      setSelectedChannel(clean);
      setErrorMsg('');
      const matchingInvite =
        inviteKey && (!inviteChannel || inviteChannel === clean) ? inviteKey : '';
      const storedKey = getSavedChannelKey(clean);
      setManualChannelKey((matchingInvite || storedKey || '').toUpperCase());
    },
    [inviteKey, inviteChannel]
  );

  // Selalu buka modal/bottom-sheet Bagikan (WhatsApp, Telegram, SMS, Salin Link)
  const handleShareVtcLink = useCallback(() => {
    setShowShareModal(true);
  }, []);

  const handleCopyLinkSuccess = useCallback((msg = 'Link disalin!') => {
    setShareLinkStatus(msg);
    setTimeout(() => setShareLinkStatus(''), 2800);
  }, []);

  // Request Token & Masuk Ruang Rapat (dengan isolasi channel & auto-lock sessionKey)
  const requestTokenAndJoin = useCallback(
    async (targetRoom, targetCallsign, targetSandi, targetChannel, targetSessionKey) => {
      setErrorMsg('');
      const finalRoom = String(targetRoom || '').trim();
      const finalCallsign = String(targetCallsign || '').trim();
      const finalSandi = String(targetSandi ?? '').trim();

      if (!finalCallsign) {
        setErrorMsg('Silakan masukkan Nama Anda / Callsign sebelum bergabung.');
        return false;
      }

      if (!finalRoom) {
        setErrorMsg('Nama atau ID Room wajib diisi.');
        return false;
      }

      if (!finalSandi) {
        setErrorMsg('Sandi Gabung rapat wajib diisi.');
        return false;
      }

      if (isJoiningRef.current) {
        return false;
      }

      const finalChannel = normalizePhoneticChannel(targetChannel || selectedChannel) || 'alpha';
      const formattedRoom = formatChannelRoomName(finalChannel, finalRoom);
      const finalSessionKey = String(targetSessionKey ?? '').trim();

      const gps = localGpsRef.current;
      const initialMetadata = JSON.stringify({
        callsign: finalCallsign,
        channel: finalChannel,
        lat: gps?.available && typeof gps.lat === 'number' ? gps.lat : null,
        lng: gps?.available && typeof gps.lng === 'number' ? gps.lng : null,
        latLng: gps?.latLngText || '',
        location: gps?.location || '',
      });

      isJoiningRef.current = true;
      isManualLeaveRef.current = false;
      latestCallParamsRef.current = {
        roomName: formattedRoom,
        participantName: finalCallsign,
        sandi: finalSandi,
        channel: finalChannel,
        sessionKey: finalSessionKey,
      };
      setIsLoading(true);
      setErrorMsg('');

      const endpoints = getLiveKitTokenEndpoints();
      const payload = {
        roomName: formattedRoom,
        participantName: finalCallsign,
        displayName: finalCallsign,
        metadata: initialMetadata,
        sandi: finalSandi,
        pwd: finalSandi,
        channel: finalChannel,
        sessionKey: finalSessionKey || undefined,
        key: finalSessionKey || undefined,
      };

      let successData = null;
      let lastErrorMessage = '';
      let lastHttpStatus = 0;
      let attemptedPrimaryUrl = `${API_BASE_URL}/api/livekit-token`;

      for (let i = 0; i < endpoints.length; i++) {
        const endpoint = endpoints[i];
        const isRemote = endpoint.startsWith('http://') || endpoint.startsWith('https://');

        try {
          const fetchOptions = {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json',
            },
            body: JSON.stringify(payload),
          };

          if (isRemote) {
            fetchOptions.mode = 'cors';
            fetchOptions.credentials = 'omit';
          }

          const response = await fetch(endpoint, fetchOptions);
          lastHttpStatus = response.status;

          const contentType = response.headers.get('content-type') || '';
          if (!contentType.includes('application/json')) {
            // Jika bukan JSON (misal SPA rewrite 404/405 yang mengembalikan HTML), lewati ke fallback berikutnya
            lastErrorMessage = `Respons dari ${endpoint} bukan format JSON (HTTP ${response.status}).`;
            continue;
          }

          const data = await response.json();

          if (response.ok && data?.token) {
            successData = data;
            break;
          }

          // Jika server dev lokal sandbox belum memiliki konfigurasi LIVEKIT_API_KEY, lewati ke endpoint Vercel
          if (data?.missingCredentials && i < endpoints.length - 1) {
            continue;
          }

          if (data?.invalidKey || (response.status === 403 && data?.channelLocked)) {
            lastErrorMessage = 'Key salah atau belum diisi.';
            fetchChannelStatuses();
            break;
          }

          lastErrorMessage = data?.error
            ? `${data.error} (HTTP ${response.status})`
            : `Gagal mendapatkan token dari ${endpoint} (HTTP ${response.status})`;

          // Jika sandi salah (HTTP 401) atau channel terkunci (HTTP 403), hentikan retry segera
          if (response.status === 401 || response.status === 403 || data?.channelLocked) {
            if (data?.channelLocked) {
              fetchChannelStatuses();
            }
            break;
          }
        } catch (fetchErr) {
          console.warn(`[LiveKit Token]: Gagal menghubungi ${endpoint}:`, fetchErr);
          lastErrorMessage = fetchErr instanceof Error ? fetchErr.message : 'Koneksi backend gagal.';
        }
      }

      try {
        if (!successData || !successData.token) {
          let finalErrorMsg = lastErrorMessage || 'Gagal menghubungi server token LiveKit.';
          if (finalErrorMsg.includes('LIVEKIT_API_KEY') && API_BASE_URL) {
            finalErrorMsg = `Gagal mengambil token dari ${attemptedPrimaryUrl}${
              lastHttpStatus ? ` (HTTP ${lastHttpStatus})` : ''
            }. Pastikan koneksi internet aktif.`;
          } else if (!finalErrorMsg.includes('HTTP') && lastHttpStatus) {
            finalErrorMsg = `${finalErrorMsg} (HTTP ${lastHttpStatus})`;
          }
          throw new Error(finalErrorMsg);
        }

        const resolvedWssUrl =
          customServerUrl.trim() ||
          successData.serverUrl ||
          import.meta.env.VITE_LIVEKIT_URL ||
          '';

        if (!resolvedWssUrl) {
          throw new Error(
            'URL Server LiveKit (WSS) belum dikonfigurasi pada environment server (LIVEKIT_URL / VITE_LIVEKIT_URL).'
          );
        }

        const confirmedRoom = successData.roomName || formattedRoom;
        const confirmedChannel = normalizePhoneticChannel(successData.channel) || finalChannel;
        const confirmedSessionKey = String(successData.sessionKey || finalSessionKey || '')
          .trim()
          .toUpperCase();
        const confirmedIsHost = Boolean(successData.isHost);

        if (confirmedSessionKey) {
          saveChannelKey(confirmedChannel, confirmedSessionKey);
          setManualChannelKey(confirmedSessionKey);
        }

        setParticipantName(finalCallsign);
        setRoomName(finalRoom);
        setSelectedChannel(confirmedChannel);
        setActiveChannel(confirmedChannel);
        setActiveFullRoomName(confirmedRoom);
        setActiveSessionKey(confirmedSessionKey);
        setIsHost(confirmedIsHost);
        latestCallParamsRef.current = {
          roomName: confirmedRoom,
          participantName: finalCallsign,
          sandi: finalSandi,
          channel: confirmedChannel,
          sessionKey: confirmedSessionKey,
        };
        setSandi(finalSandi);
        setToken(successData.token);
        setServerUrl(resolvedWssUrl);
        setAppState('IN_CALL');
        return true;
      } catch (err) {
        setErrorMsg(err.message || 'Gagal menghubungi server token.');
        return false;
      } finally {
        isJoiningRef.current = false;
        setIsLoading(false);
        setIsDeepLinkJoining(false);
      }
    },
    [customServerUrl, selectedChannel, fetchChannelStatuses]
  );

  // Auto-Join jika dibuka via Deep Link URL (?room=yes&channel=alpha&key=...&sandi=yes&mode=share&mic=off)
  useEffect(() => {
    if (typeof window === 'undefined' || hasAutoJoinedRef.current) return;
    const params = new URLSearchParams(window.location.search);
    const roomFromUrl = params.get('room');
    const sandiFromUrl = params.get('sandi') || params.get('pwd') || DEFAULT_SANDI;
    const callsignFromUrl = params.get('callsign');
    const channelFromUrl = normalizePhoneticChannel(params.get('channel')) || 'alpha';
    const keyFromUrl = (params.get('key') || '').trim();
    const isShareMode = params.get('mode') === 'share' || params.get('mic') === 'off';

    if (isShareMode) {
      setIsPresentationMode(true);
    }

    if (channelFromUrl) {
      setSelectedChannel(channelFromUrl);
    }

    if (keyFromUrl) {
      const upperKey = keyFromUrl.toUpperCase();
      setInviteKey(upperKey);
      setInviteChannel(channelFromUrl);
      setManualChannelKey(upperKey);
      saveChannelKey(channelFromUrl, upperKey);
    }

    if (roomFromUrl && (params.get('sandi') || params.get('pwd') || keyFromUrl)) {
      hasAutoJoinedRef.current = true;
      const autoCallsign = callsignFromUrl
        ? callsignFromUrl.trim()
        : isShareMode
        ? `PRESENTER-${Math.floor(10 + Math.random() * 90)}`
        : generateRandomCallsign();

      setRoomName(roomFromUrl.trim());
      setSandi(sandiFromUrl.trim());
      setParticipantName(autoCallsign);
      setIsDeepLinkJoining(true);

      requestTokenAndJoin(roomFromUrl, autoCallsign, sandiFromUrl, channelFromUrl, keyFromUrl);
    }
  }, [requestTokenAndJoin]);

  const handleJoinSubmit = async (e) => {
    e.preventDefault();
    if (!participantName.trim()) return;
    const keyToUse = String(
      manualChannelKey ||
        (inviteChannel === selectedChannel ? inviteKey : '') ||
        ''
    )
      .trim()
      .toUpperCase();
    if (isSelectedChannelLocked && !keyToUse) {
      setErrorMsg('Key salah atau belum diisi.');
      return;
    }
    autoRejoinCountRef.current = 0;
    await requestTokenAndJoin(roomName, participantName, sandi, selectedChannel, keyToUse);
  };

  const handleLeaveCall = useCallback(() => {
    isManualLeaveRef.current = true;
    autoRejoinCountRef.current = 0;
    if (autoRejoinTimerRef.current) {
      clearTimeout(autoRejoinTimerRef.current);
      autoRejoinTimerRef.current = null;
    }
    setToken('');
    setActiveSessionKey('');
    setActiveFullRoomName('');
    setIsHost(false);
    setAppState('LOBBY');
    fetchChannelStatuses();
    if (typeof window !== 'undefined' && window.location.search) {
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, [fetchChannelStatuses]);

  const handleRoomConnected = useCallback(() => {
    autoRejoinCountRef.current = 0;
    isManualLeaveRef.current = false;
    setErrorMsg('');
  }, []);

  const handleRoomDisconnected = useCallback(
    (reason) => {
      if (isManualLeaveRef.current || reason === DisconnectReason.CLIENT_INITIATED) {
        handleLeaveCall();
        return;
      }

      const isRecoverableSessionReset =
        reason === DisconnectReason.STATE_MISMATCH ||
        reason === DisconnectReason.SIGNAL_CLOSE ||
        reason === DisconnectReason.CONNECTION_TIMEOUT;

      if (isRecoverableSessionReset && autoRejoinCountRef.current < 1) {
        const last = latestCallParamsRef.current;
        if (last.roomName && last.participantName && last.sandi) {
          autoRejoinCountRef.current += 1;
          console.warn(
            `[LiveKit] Sesi terputus (reason=${reason}). Melakukan sambung ulang bersih otomatis...`
          );
          setToken('');
          setAppState('LOBBY');
          setIsDeepLinkJoining(true);
          if (autoRejoinTimerRef.current) {
            clearTimeout(autoRejoinTimerRef.current);
          }
          autoRejoinTimerRef.current = setTimeout(() => {
            requestTokenAndJoin(
              last.roomName,
              last.participantName,
              last.sandi,
              last.channel,
              last.sessionKey
            );
          }, 800);
          return;
        }
      }

      setToken('');
      setAppState('LOBBY');

      if (reason === DisconnectReason.DUPLICATE_IDENTITY) {
        setErrorMsg(
          'Nama/Callsign ini sedang digunakan di perangkat atau tab lain. Silakan gunakan Callsign berbeda.'
        );
      } else if (reason === DisconnectReason.STATE_MISMATCH) {
        setErrorMsg(
          'Sesi koneksi LiveKit tidak sinkron (STATE_MISMATCH). Silakan klik "GABUNG RAPAT" kembali.'
        );
      } else if (reason === DisconnectReason.PARTICIPANT_REMOVED) {
        setErrorMsg('Anda dikeluarkan dari ruang rapat oleh host.');
      } else if (
        reason === DisconnectReason.ROOM_DELETED ||
        reason === DisconnectReason.ROOM_CLOSED
      ) {
        setErrorMsg('Ruang rapat telah ditutup.');
      } else if (reason === DisconnectReason.SERVER_SHUTDOWN) {
        setErrorMsg('Server LiveKit sedang melakukan pemeliharaan. Silakan gabung kembali sesaat lagi.');
      } else if (
        reason === DisconnectReason.SIGNAL_CLOSE ||
        reason === DisconnectReason.CONNECTION_TIMEOUT
      ) {
        setErrorMsg(
          'Koneksi sinyal WebSocket ke LiveKit terputus. Periksa jaringan internet lalu gabung kembali.'
        );
      }
    },
    [handleLeaveCall, requestTokenAndJoin]
  );

  const handleRoomError = useCallback((err) => {
    const errName = err?.name || '';
    const errMsg = err?.message || '';
    const isTransientSignalError =
      errName === 'ConnectionError' &&
      (errMsg.includes('signal stream') ||
        errMsg.includes('leave request') ||
        errMsg.includes('WebSocket') ||
        errMsg.includes('STATE_MISMATCH') ||
        err?.reasonName === 'WebSocket' ||
        err?.reasonName === 'LeaveRequest');

    if (isTransientSignalError) {
      console.warn('[LiveKit Signal Notice]:', errMsg || errName);
      return;
    }

    console.warn('[LiveKit Room Warning]:', err);
    setErrorMsg(errMsg || 'Koneksi ke server LiveKit mengalami gangguan.');
  }, []);

  const isCallsignEmpty = !participantName.trim();

  return (
    <div
      className={`flex flex-col h-[100dvh] w-full overflow-hidden select-none transition-colors duration-200 ${
        theme === 'camo' ? 'theme-camo-bg' : ''
      }`}
      style={{
        background: 'var(--color-bg-gradient)',
        backgroundColor: 'var(--color-bg)',
        color: 'var(--color-text)',
      }}
    >
      {/* ============================================================ */}
      {/* 1. LOADING PROSES DEEP LINK */}
      {/* ============================================================ */}
      {isDeepLinkJoining && appState === 'LOBBY' && (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
          <div className="flex items-center gap-3 mb-4">
            <ZoomAuLightningLogo className="w-14 h-14 animate-pulse" />
            <TniAuLogo className="w-14 h-14 animate-pulse" />
          </div>
          <h2 className="text-base sm:text-xl font-bold uppercase tracking-normal">
            MEMPROSES TAUTAN RAPAT...
          </h2>
          <p className="text-xs sm:text-sm opacity-80 mt-1 ">
            ROOM: {roomName} · {participantName}
          </p>
        </div>
      )}

      {/* ============================================================ */}
      {/* 2. LOBBY (HALAMAN AWAL ZOOMAU: RINGKAS, RAMAH AWAM & BERSIH) */}
      {/* ============================================================ */}
      {!isDeepLinkJoining && appState === 'LOBBY' && (
        <>
          {/* Top Header Lobby */}
          <header
            className="theme-glass shrink-0 border-b px-4 py-3 sm:px-6 flex items-center justify-between gap-3 shadow-xs"
            style={{
              backgroundColor: 'var(--color-bar-bg)',
              borderColor: 'var(--color-bar-border)',
            }}
          >
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <ZoomAuLightningLogo className="w-9 h-9 sm:w-10 sm:h-10 shrink-0" />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="text-sm sm:text-base font-extrabold tracking-tight truncate">
                    ZoomAU
                  </h1>
                  <span
                    className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase shrink-0"
                    style={{
                      backgroundColor: 'var(--color-badge-bg)',
                      color: 'var(--color-badge-text)',
                    }}
                  >
                    DISKOMLEKAU
                  </span>
                </div>
                <p className="text-[10px] sm:text-xs opacity-75 truncate">
                  Video Teleconference Komando & Operasi
                </p>
              </div>
            </div>

            {/* Quick Actions Header — Satu Tombol Pengaturan + Instal + Bagikan */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowSettingsModal(true)}
                className="px-2.5 py-1.5 min-h-[36px] rounded-xl border text-xs font-bold flex items-center gap-1.5 transition cursor-pointer hover:opacity-85 shadow-xs"
                style={{
                  backgroundColor: 'var(--color-surface)',
                  borderColor: 'var(--color-border)',
                  color: 'var(--color-text)',
                }}
                title="Pengaturan (Tema, Perangkat, Tampilan, Keamanan)"
              >
                <Settings className="w-4 h-4" style={{ color: 'var(--color-accent)' }} />
                <span className="hidden sm:inline">Pengaturan</span>
              </button>

              <PWAInstallButton />

              <button
                type="button"
                onClick={handleShareVtcLink}
                className="px-2.5 sm:px-3 py-1.5 min-h-[36px] rounded-xl border text-xs font-bold flex items-center gap-1.5 transition cursor-pointer hover:opacity-85 shadow-xs"
                style={{
                  backgroundColor: 'var(--color-surface)',
                  borderColor: 'var(--color-border)',
                  color: 'var(--color-text)',
                }}
                title="Share APK / Bagikan Aplikasi & Tautan"
              >
                <Share2 className="w-4 h-4 shrink-0" />
                <span className="hidden md:inline">Share</span>
              </button>
            </div>
          </header>

          {/* Main Card Lobby (Ramah Awam) */}
          <main className="flex-1 min-h-0 flex items-center justify-center p-3 sm:p-6 overflow-y-auto relative">
            <div className="w-full max-w-md my-auto flex flex-col gap-4">
              <div
                className="theme-glass w-full rounded-2xl border p-5 sm:p-7 shadow-2xl space-y-4"
                style={{
                  backgroundColor: 'var(--color-surface)',
                  borderColor: 'var(--color-border)',
                }}
              >
                {/* Brand Title In Card */}
                <div className="flex items-center gap-3 border-b pb-3.5" style={{ borderColor: 'var(--color-border-subtle)' }}>
                  <ZoomAuLightningLogo className="w-11 h-11 shrink-0" />
                  <div>
                    <h2 className="text-base sm:text-lg font-bold tracking-tight">
                      Gabung Rapat
                    </h2>
                    <p className="text-xs opacity-75">
                      Masukkan ID Rapat dan Nama Anda untuk bergabung
                    </p>
                  </div>
                </div>

                {/* FORM UTAMA: CHANNEL FONETIK, ID ROOM, NAMA, GABUNG */}
                <form onSubmit={handleJoinSubmit} className="space-y-3.5">
                  {/* 0. DROPDOWN CHANNEL FONETIK MILITER + STATUS AUTO-LOCK REAL-TIME */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label
                        htmlFor="channel-select"
                        className="block text-xs font-bold uppercase tracking-normal opacity-80"
                      >
                        Channel Fonetik
                      </label>
                      <button
                        type="button"
                        onClick={fetchChannelStatuses}
                        className="text-[10px] font-bold flex items-center gap-1 opacity-75 hover:opacity-100 cursor-pointer"
                        title="Perbarui status ketersediaan channel"
                      >
                        <RefreshCw className={`w-3 h-3 ${isLoadingChannels ? 'animate-spin' : ''}`} />
                        <span>Cek Status</span>
                      </button>
                    </div>
                    <select
                      id="channel-select"
                      value={selectedChannel}
                      onChange={(e) => handleSelectChannel(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm font-bold rounded-xl border focus:outline-none focus:ring-2 cursor-pointer"
                      style={{
                        backgroundColor: 'var(--color-input-bg)',
                        borderColor: isSelectedChannelLocked
                          ? '#ef4444'
                          : 'var(--color-input-border)',
                        color: 'var(--color-input-text)',
                      }}
                    >
                      {PHONETIC_CHANNELS.map((ch) => {
                        const info = channelStatuses[ch];
                        const locked = Boolean(info?.locked);
                        const hasSavedKey = Boolean(
                          getSavedChannelKey(ch) ||
                            (inviteKey && (!inviteChannel || inviteChannel === ch))
                        );
                        const labelText = locked
                          ? hasSavedKey
                            ? `${ch.toUpperCase()} — TERKUNCI (KEY TERSIMPAN)`
                            : `${ch.toUpperCase()} — TERKUNCI / DIPAKAI`
                          : `${ch.toUpperCase()} — TERSEDIA`;
                        return (
                          <option
                            key={ch}
                            value={ch}
                            style={{
                              backgroundColor: 'var(--color-bg)',
                              color: locked ? (hasSavedKey ? '#fbbf24' : '#f87171') : '#34d399',
                              fontWeight: 700,
                            }}
                          >
                            {labelText}
                          </option>
                        );
                      })}
                    </select>

                    {/* Ringkasan Status Real-Time 8 Channel (Tetap Bisa Diklik Meski Terkunci) */}
                    <div className="mt-2 grid grid-cols-4 gap-1.5">
                      {PHONETIC_CHANNELS.map((ch) => {
                        const info = channelStatuses[ch];
                        const locked = Boolean(info?.locked);
                        const isSelected = selectedChannel === ch;
                        return (
                          <button
                            key={ch}
                            type="button"
                            onClick={() => handleSelectChannel(ch)}
                            className={`px-1.5 py-1 rounded-lg border text-[9.5px] font-bold uppercase flex items-center justify-center gap-1 transition cursor-pointer ${
                              isSelected ? 'ring-1 ring-current shadow-xs' : 'opacity-85 hover:opacity-100'
                            }`}
                            style={{
                              backgroundColor: locked
                                ? 'rgba(239, 68, 68, 0.16)'
                                : 'rgba(16, 185, 129, 0.16)',
                              borderColor: locked
                                ? 'rgba(239, 68, 68, 0.55)'
                                : 'rgba(16, 185, 129, 0.55)',
                              color: locked ? '#f87171' : '#34d399',
                            }}
                            title={
                              locked
                                ? `${ch.toUpperCase()}: TERKUNCI / DIPAKAI (${info?.numParticipants || 0} peserta) — klik untuk masukkan Key`
                                : `${ch.toUpperCase()}: TERSEDIA`
                            }
                          >
                            <span
                              className="w-1.5 h-1.5 rounded-full shrink-0"
                              style={{ backgroundColor: locked ? '#ef4444' : '#10b981' }}
                            />
                            <span className="truncate">{ch.toUpperCase()}</span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Input Key Channel Manual bila Channel Berstatus TERKUNCI / DIPAKAI */}
                    {isSelectedChannelLocked && (
                      <div className="mt-2.5 p-3 rounded-xl bg-red-500/12 border border-red-400/45 space-y-2">
                        <div className="flex items-start gap-2 text-[11px] font-semibold text-red-200">
                          <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5 text-red-400" />
                          <span>
                            Channel sedang aktif. Masukkan Key dari Host atau masuk lewat QR/link undangan.
                          </span>
                        </div>
                        <div>
                          <label
                            htmlFor="channel-key-input"
                            className="block text-[10px] font-bold uppercase tracking-normal opacity-85 mb-1"
                          >
                            Masukkan Key Channel
                          </label>
                          <div className="relative">
                            <KeyRound className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-70" />
                            <input
                              id="channel-key-input"
                              type="text"
                              value={manualChannelKey}
                              onChange={(e) => {
                                setManualChannelKey(e.target.value.toUpperCase().replace(/\s+/g, ''));
                                setErrorMsg('');
                              }}
                              placeholder="Contoh: K7M2P9"
                              maxLength={24}
                              autoComplete="off"
                              className="w-full pl-9 pr-3 py-2 text-sm font-key-code font-bold uppercase rounded-xl border focus:outline-none focus:ring-2"
                              style={{
                                backgroundColor: 'var(--color-input-bg)',
                                borderColor: manualChannelKey
                                  ? 'var(--color-accent)'
                                  : 'rgba(248, 113, 113, 0.7)',
                                color: 'var(--color-input-text)',
                              }}
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    {channelStatusNote && (
                      <p className="mt-1 text-[10px] opacity-60">{channelStatusNote}</p>
                    )}
                  </div>

                  {/* 1. ROOM ID */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label
                        htmlFor="room-id-input"
                        className="block text-xs font-bold uppercase tracking-normal opacity-80"
                      >
                        ID Rapat (Room ID)
                      </label>
                      <span className="text-[10px] opacity-65">
                        {formatChannelRoomName(selectedChannel, roomName)}
                      </span>
                    </div>
                    <div className="relative">
                      <input
                        id="room-id-input"
                        type="text"
                        required
                        value={roomName}
                        onChange={(e) => setRoomName(e.target.value)}
                        placeholder="Contoh: koordinasi"
                        className="w-full px-3.5 py-2.5 text-sm font-semibold rounded-xl border focus:outline-none focus:ring-2"
                        style={{
                          backgroundColor: 'var(--color-input-bg)',
                          borderColor: 'var(--color-input-border)',
                          color: 'var(--color-input-text)',
                        }}
                      />
                    </div>
                  </div>

                  {/* 2. CALLSIGN / NAMA ANDA */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label
                        htmlFor="callsign-input"
                        className="block text-xs font-bold uppercase tracking-normal opacity-80"
                      >
                        Nama Anda / Callsign
                      </label>
                      {isCallsignEmpty && (
                        <span className="text-[10px] text-amber-400 font-bold">
                          * Wajib diisi
                        </span>
                      )}
                    </div>
                    <div className="relative">
                      <input
                        id="callsign-input"
                        type="text"
                        required
                        autoFocus
                        value={participantName}
                        onChange={(e) => setParticipantName(e.target.value)}
                        placeholder="Contoh: Letda Budi / Tamu"
                        autoComplete="name"
                        className="w-full px-3.5 py-2.5 text-sm font-semibold rounded-xl border focus:outline-none focus:ring-2"
                        style={{
                          backgroundColor: 'var(--color-input-bg)',
                          borderColor: 'var(--color-input-border)',
                          color: 'var(--color-input-text)',
                        }}
                      />
                    </div>
                  </div>

                  {/* 3. TOMBOL UTAMA "GABUNG RAPAT" */}
                  <button
                    type="submit"
                    disabled={isLoading || isCallsignEmpty}
                    className="w-full h-12 rounded-xl font-bold text-sm uppercase tracking-normal flex items-center justify-center gap-2 shadow-lg transition cursor-pointer active:scale-98 disabled:opacity-40 disabled:cursor-not-allowed"
                    style={{
                      backgroundColor: 'var(--color-accent)',
                      color: 'var(--color-accent-text)',
                    }}
                  >
                    {isLoading ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>MENGHUBUNGKAN...</span>
                      </>
                    ) : (
                      <>
                        <Video className="w-4 h-4" />
                        <span>GABUNG RAPAT</span>
                      </>
                    )}
                  </button>

                  {errorMsg && (
                    <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/40 text-red-500 text-xs flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{errorMsg}</span>
                    </div>
                  )}

                  {/* ============================================================ */}
                  {/* PENGATURAN LANJUTAN & KEAMANAN (COLLAPSIBLE / TERSEMBUNYI)   */}
                  {/* ============================================================ */}
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => setShowAdvancedSecurity((prev) => !prev)}
                      className="w-full py-2 px-3 rounded-xl border flex items-center justify-between text-xs font-bold transition hover:opacity-85 cursor-pointer"
                      style={{
                        backgroundColor: 'var(--color-surface-subtle)',
                        borderColor: 'var(--color-border-subtle)',
                        color: 'var(--color-text)',
                      }}
                    >
                      <span className="flex items-center gap-1.5">
                        <Shield className="w-3.5 h-3.5" style={{ color: 'var(--color-accent)' }} />
                        <span>Pengaturan Lanjutan & Keamanan</span>
                      </span>
                      {showAdvancedSecurity ? (
                        <ChevronUp className="w-4 h-4 opacity-75" />
                      ) : (
                        <ChevronDown className="w-4 h-4 opacity-75" />
                      )}
                    </button>

                    {showAdvancedSecurity && (
                      <div
                        className="mt-2.5 p-3 rounded-xl border space-y-3 text-xs"
                        style={{
                          backgroundColor: 'var(--color-surface-subtle)',
                          borderColor: 'var(--color-border-subtle)',
                        }}
                      >
                        {/* Sandi Rapat */}
                        <div>
                          <label
                            htmlFor="sandi-input"
                            className="block text-[11px] font-bold uppercase mb-1 opacity-80"
                          >
                            Sandi Rapat (Security Password)
                          </label>
                          <input
                            id="sandi-input"
                            type="text"
                            value={sandi}
                            onChange={(e) => setSandi(e.target.value)}
                            className="w-full px-3 py-1.5 text-xs rounded-lg border focus:outline-none"
                            style={{
                              backgroundColor: 'var(--color-input-bg)',
                              borderColor: 'var(--color-input-border)',
                              color: 'var(--color-input-text)',
                            }}
                          />
                        </div>

                        {/* Enkripsi AES-256-GCM Opsional */}
                        <div className="flex items-center justify-between gap-2 pt-1 border-t" style={{ borderColor: 'var(--color-border-subtle)' }}>
                          <div>
                            <p className="font-bold text-[11px]">Enkripsi AES-256-GCM</p>
                            <p className="text-[10px] opacity-75">DTLS-SRTP 256-bit Opsional (Data & File Transfer)</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setIsEncryptionEnabled(!isEncryptionEnabled)}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase transition ${
                              isEncryptionEnabled
                                ? 'bg-emerald-500 text-white shadow-xs'
                                : 'border opacity-60'
                            }`}
                          >
                            {isEncryptionEnabled ? 'AKTIF' : 'NONAKTIF'}
                          </button>
                        </div>

                        {/* Status GPS Telemetri */}
                        <div className="flex items-start gap-2 pt-1 border-t" style={{ borderColor: 'var(--color-border-subtle)' }}>
                          <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: 'var(--color-accent)' }} />
                          <div className="min-w-0 flex-1 text-[10px]">
                            <div className="flex items-center justify-between font-bold">
                              <span>HUD Telemetri GPS:</span>
                              <span style={{ color: localGps.available ? 'var(--color-accent)' : undefined }}>
                                {localGps.available ? 'AKTIF' : localGps.status}
                              </span>
                            </div>
                            {localGps.latLngText && (
                              <p className="mt-0.5 truncate">{localGps.latLngText} ({localGps.location || 'Lokasi terdeteksi'})</p>
                            )}
                          </div>
                        </div>

                        {/* Server URL Kustom */}
                        <div className="pt-1 border-t" style={{ borderColor: 'var(--color-border-subtle)' }}>
                          <label
                            htmlFor="server-url-input"
                            className="block text-[10px] font-bold uppercase mb-1 opacity-80"
                          >
                            Server LiveKit WSS (Opsional)
                          </label>
                          <input
                            id="server-url-input"
                            type="text"
                            value={customServerUrl}
                            onChange={(e) => setCustomServerUrl(e.target.value)}
                            placeholder="wss://proyek-anda.livekit.cloud"
                            className="w-full px-2.5 py-1.5 text-[11px] rounded-lg border focus:outline-none"
                            style={{
                              backgroundColor: 'var(--color-input-bg)',
                              borderColor: 'var(--color-input-border)',
                              color: 'var(--color-input-text)',
                            }}
                          />
                        </div>

                        {/* Info Backend Vercel LiveKit Token */}
                        <div className="pt-2 border-t text-[10px] space-y-1" style={{ borderColor: 'var(--color-border-subtle)' }}>
                          <div className="flex items-center justify-between font-bold">
                            <span className="flex items-center gap-1 opacity-80">
                              <Radio className="w-3 h-3" style={{ color: 'var(--color-accent)' }} />
                              <span>Backend Token LiveKit:</span>
                            </span>
                            <span className="text-[9px] px-1.5 py-0.5 rounded-md font-semibold" style={{ backgroundColor: 'var(--color-surface)', color: 'var(--color-accent)' }}>
                              Vercel Production
                            </span>
                          </div>
                          <p className="opacity-75 text-[9.5px] truncate">
                            {API_BASE_URL}/api/livekit-token
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                </form>

                {/* Quick Info Footer */}
                <div
                  className="pt-3 border-t flex items-center justify-between text-[11px] opacity-75"
                  style={{ borderColor: 'var(--color-border-subtle)' }}
                >
                  <span className="flex items-center gap-1 font-semibold">
                    <Lock className="w-3 h-3" />
                    <span>WSS TLS 1.3 · SRTP</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowQrModal(true)}
                    className="flex items-center gap-1 font-semibold hover:underline cursor-pointer"
                  >
                    <QrCode className="w-3 h-3" />
                    <span>Scan QR Rapat</span>
                  </button>
                </div>
              </div>

              {/* Banner Pasang APK */}
              <PWAInstallBanner />
            </div>
          </main>
        </>
      )}

      {/* ============================================================ */}
      {/* 3. RUANG RAPAT AKTIF (<LiveKitRoom> DENGAN VIDEO LANGSUNG AKTIF) */}
      {/* ============================================================ */}
      {appState === 'IN_CALL' && token && serverUrl && (
        <LiveKitRoom
          video={!isPresentationMode} // Video langsung aktif otomatis (kecuali mode presentasi Chrome)
          audio={!isPresentationMode} // Mode presentasi otomatis matikan mic agar bebas-echo
          token={token}
          serverUrl={serverUrl}
          connect={true}
          options={livekitRoomOptions}
          connectOptions={livekitConnectOptions}
          data-lk-theme="default"
          onConnected={handleRoomConnected}
          onDisconnected={handleRoomDisconnected}
          onError={handleRoomError}
          className="!h-full !w-full !overflow-hidden flex flex-col"
        >
          <InCallWorkspace
            roomName={activeFullRoomName || formatChannelRoomName(activeChannel, roomName)}
            activeChannel={activeChannel}
            sessionKey={activeSessionKey}
            isHost={isHost}
            isPresentationMode={isPresentationMode}
            presentationChromeUrl={presentationChromeUrl}
            participantName={participantName}
            onUpdateParticipantName={setParticipantName}
            localGps={localGps}
            onLeave={handleLeaveCall}
            onOpenQrModal={() => setShowQrModal(true)}
            currentTheme={theme}
            onSelectTheme={setTheme}
            defaultViewMode={defaultViewMode}
            onChangeDefaultViewMode={handleChangeDefaultViewMode}
            onShareApp={handleShareVtcLink}
            shareLinkStatus={shareLinkStatus}
          />
        </LiveKitRoom>
      )}

      {/* NOTIFIKASI TOAST BAGIKAN TAUTAN */}
      {shareLinkStatus && (
        <div
          className="theme-glass fixed top-16 left-1/2 -translate-x-1/2 z-[60] px-4 py-2.5 rounded-xl border shadow-2xl flex items-center gap-2 text-xs font-bold pointer-events-none"
          style={{
            backgroundColor: 'var(--color-surface)',
            borderColor: 'var(--color-accent)',
            color: 'var(--color-text)',
          }}
        >
          <Check className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{shareLinkStatus}</span>
        </div>
      )}

      {/* PANEL PENGATURAN TERPADU (LOBBY) */}
      <SettingsSheetModal
        isOpen={showSettingsModal}
        onClose={() => setShowSettingsModal(false)}
        currentTheme={theme}
        onSelectTheme={setTheme}
        viewMode={defaultViewMode}
        onChangeViewMode={handleChangeDefaultViewMode}
        inCall={false}
        onShareApp={handleShareVtcLink}
        shareLinkStatus={shareLinkStatus}
        activeChannel={selectedChannel}
        roomName={cleanRoomParam}
        sessionKey={cleanSessionKeyParam}
      />

      {/* BOTTOM-SHEET BAGIKAN LANGSUNG (WHATSAPP, TELEGRAM, SMS, SALIN LINK) */}
      <ShareSheetModal
        isOpen={showShareModal}
        onClose={() => setShowShareModal(false)}
        channelName={cleanChannelParam}
        sessionKey={cleanSessionKeyParam}
        linkRapat={deepLinkUrl || API_BASE_URL}
        onCopySuccess={handleCopyLinkSuccess}
      />

      {/* MODAL QR CODE UNDANGAN DEEP LINK */}
      {showQrModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div
            className="theme-glass w-full max-w-sm rounded-2xl p-5 border shadow-2xl flex flex-col items-center text-center gap-3.5"
            style={{
              backgroundColor: 'var(--color-surface)',
              borderColor: 'var(--color-border)',
              color: 'var(--color-text)',
            }}
          >
            <div className="w-full flex items-center justify-between border-b pb-2.5" style={{ borderColor: 'var(--color-border-subtle)' }}>
              <div className="text-left">
                <h3 className="text-xs sm:text-sm font-bold uppercase tracking-normal">
                  QR UNDANGAN RAPAT
                </h3>
                <p className="text-[10px] opacity-75">
                  Scan dengan kamera HP untuk langsung bergabung
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowQrModal(false)}
                className="p-1 rounded-lg border hover:opacity-80 cursor-pointer"
                style={{ borderColor: 'var(--color-border-subtle)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 bg-white rounded-2xl shadow-inner border border-slate-200 flex items-center justify-center">
              <QRCodeSVG
                value={deepLinkUrl || API_BASE_URL}
                size={192}
                level="M"
                includeMargin={false}
              />
            </div>

            <div
              className="text-[11px] break-all opacity-85 px-2.5 py-2 rounded-lg border w-full text-center space-y-1"
              style={{
                backgroundColor: 'var(--color-surface-subtle)',
                borderColor: 'var(--color-border-subtle)',
              }}
            >
              <div className="font-bold" style={{ color: 'var(--color-accent)' }}>
                CHANNEL: {cleanChannelParam.toUpperCase()}
              </div>
              <div>Room: {cleanRoomParam}</div>
              {cleanSessionKeyParam && (
                <div className="pt-1 flex flex-col items-center gap-1">
                  <div className="text-xs font-key-code font-bold flex items-center gap-1.5" style={{ color: 'var(--color-text)' }}>
                    <KeyRound className="w-3.5 h-3.5" style={{ color: 'var(--color-accent)' }} />
                    <span>Key: {cleanSessionKeyParam}</span>
                  </div>
                  <div className="text-[10px] text-emerald-400 font-bold flex items-center justify-center gap-1">
                    <Lock className="w-3 h-3" />
                    <span>Terkunci Otomatis · Kunci sesi terlampir di QR</span>
                  </div>
                </div>
              )}
            </div>

            <div className="w-full flex flex-col gap-2">
              <button
                type="button"
                onClick={handleShareVtcLink}
                className="w-full py-2.5 rounded-xl font-bold text-xs uppercase tracking-normal flex items-center justify-center gap-2 cursor-pointer shadow-md transition active:scale-95"
                style={{
                  backgroundColor: 'var(--color-accent)',
                  color: 'var(--color-accent-text)',
                }}
              >
                <Share2 className="w-4 h-4" />
                <span>BAGIKAN LINK RAPAT</span>
              </button>

              <a
                href={presentationChromeUrl || '#'}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-2 rounded-xl font-bold text-[11px] uppercase tracking-normal flex items-center justify-center gap-1.5 cursor-pointer bg-blue-600 hover:bg-blue-500 text-white shadow transition active:scale-95"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Presentasi via Chrome (Bebas-Echo)</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
