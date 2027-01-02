import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Pressable,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import { LinearGradient } from 'expo-linear-gradient';
import {
  type PhoneticChannel,
  buildFullShareMessage,
  formatDisplayJoinCode,
} from './constants';
import {
  FONT_MONO,
  FONT_SANS,
  FONT_SANS_MEDIUM,
  THEME_LIST,
  type ThemeId,
  type ZoomAuTheme,
} from './themes';

/* ============================================================================
 * 1. MODAL PENGATURAN TUNGGAL (IKON GEAR)
 * Berisi 6 tema gradasi monokromatik, toggle Fokus/Galeri, info Key & tombol Share
 * ============================================================================ */
export interface SettingsModalProps {
  visible: boolean;
  onClose: () => void;
  theme: ZoomAuTheme;
  onSelectTheme: (themeId: ThemeId) => void;
  inCall?: boolean;
  viewMode?: 'speaker' | 'gallery';
  onChangeViewMode?: (mode: 'speaker' | 'gallery') => void;
  activeChannel: PhoneticChannel;
  roomName: string;
  sessionKey?: string;
  isHost?: boolean;
  isScreenSharing?: boolean;
  onOpenShare?: () => void;
}

export function SettingsModal({
  visible,
  onClose,
  theme,
  onSelectTheme,
  inCall = false,
  viewMode = 'speaker',
  onChangeViewMode,
  activeChannel,
  roomName,
  sessionKey = '',
  isHost = false,
  isScreenSharing = false,
  onOpenShare,
}: SettingsModalProps) {
  const [keyCopied, setKeyCopied] = useState(false);
  const cleanKey = formatDisplayJoinCode(activeChannel, sessionKey);

  const handleCopyKey = async () => {
    if (!cleanKey) return;
    await Clipboard.setStringAsync(cleanKey);
    setKeyCopied(true);
    setTimeout(() => setKeyCopied(false), 2000);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.modalBackdrop} onPress={onClose}>
        <Pressable
          style={[
            styles.sheetContainer,
            {
              backgroundColor: theme.surfaceElevated,
              borderColor: theme.border,
            },
          ]}
          onPress={(e) => e.stopPropagation()}
        >
          {/* Header Sheet */}
          <View style={[styles.sheetHeader, { borderBottomColor: theme.borderSubtle }]}>
            <View style={styles.rowCenter}>
              <Ionicons name="settings-sharp" size={20} color={theme.accent} />
              <Text style={[styles.sheetTitle, { color: theme.text }]}>Pengaturan</Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={[
                styles.closeBtn,
                { backgroundColor: theme.surfaceSubtle, borderColor: theme.borderSubtle },
              ]}
              hitSlop={8}
            >
              <Ionicons name="close" size={20} color={theme.text} />
            </TouchableOpacity>
          </View>

          <ScrollView
            contentContainerStyle={styles.sheetScroll}
            showsVerticalScrollIndicator={false}
          >
            {/* 6 Pilihan Tema Gradasi Satu Warna Pokok */}
            <Text style={[styles.sectionLabel, { color: theme.textMuted }]}>
              TEMA WARNA (6 GRADASI)
            </Text>
            <View style={styles.themeGrid}>
              {THEME_LIST.map((item) => {
                const selected = item.id === theme.id;
                return (
                  <TouchableOpacity
                    key={item.id}
                    activeOpacity={0.85}
                    onPress={() => onSelectTheme(item.id)}
                    style={[
                      styles.themeCard,
                      {
                        backgroundColor: theme.surfaceSubtle,
                        borderColor: selected ? theme.accent : theme.borderSubtle,
                        borderWidth: selected ? 2 : 1,
                      },
                    ]}
                  >
                    <LinearGradient
                      colors={[item.gradientColors[0], item.gradientColors[1], item.gradientColors[2]]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={styles.themeSwatch}
                    >
                      <View
                        style={[
                          styles.themeAccentDot,
                          { backgroundColor: item.accent },
                        ]}
                      />
                    </LinearGradient>
                    <View style={styles.themeTextWrap}>
                      <Text
                        style={[styles.themeName, { color: theme.text }]}
                        numberOfLines={1}
                      >
                        {item.name}
                      </Text>
                      <Text
                        style={[styles.themeSubtitle, { color: theme.textMuted }]}
                        numberOfLines={1}
                      >
                        {selected ? 'Aktif' : 'Pilih'}
                      </Text>
                    </View>
                    {selected && (
                      <Ionicons
                        name="checkmark-circle"
                        size={18}
                        color={theme.accent}
                        style={{ marginLeft: 4 }}
                      />
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Tampilan Rapat (saat sedang di dalam panggilan) */}
            {inCall && onChangeViewMode && (
              <>
                <Text style={[styles.sectionLabel, { color: theme.textMuted, marginTop: 18 }]}>
                  TAMPILAN RAPAT
                </Text>
                <View style={styles.rowGap}>
                  <TouchableOpacity
                    activeOpacity={0.85}
                    onPress={() => onChangeViewMode('speaker')}
                    style={[
                      styles.layoutOption,
                      {
                        backgroundColor:
                          viewMode === 'speaker' ? theme.accent : theme.surfaceSubtle,
                        borderColor: viewMode === 'speaker' ? theme.accent : theme.borderSubtle,
                      },
                    ]}
                  >
                    <MaterialCommunityIcons
                      name="account-box-outline"
                      size={18}
                      color={viewMode === 'speaker' ? theme.accentText : theme.text}
                    />
                    <Text
                      style={[
                        styles.layoutOptionText,
                        { color: viewMode === 'speaker' ? theme.accentText : theme.text },
                      ]}
                    >
                      Fokus
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    activeOpacity={0.85}
                    onPress={() => onChangeViewMode('gallery')}
                    style={[
                      styles.layoutOption,
                      {
                        backgroundColor:
                          viewMode === 'gallery' ? theme.accent : theme.surfaceSubtle,
                        borderColor: viewMode === 'gallery' ? theme.accent : theme.borderSubtle,
                      },
                    ]}
                  >
                    <Ionicons
                      name="grid-outline"
                      size={18}
                      color={viewMode === 'gallery' ? theme.accentText : theme.text}
                    />
                    <Text
                      style={[
                        styles.layoutOptionText,
                        { color: viewMode === 'gallery' ? theme.accentText : theme.text },
                      ]}
                    >
                      Galeri
                    </Text>
                  </TouchableOpacity>
                </View>
              </>
            )}

            {/* Info Sesi, Channel, Key & Keamanan */}
            <Text style={[styles.sectionLabel, { color: theme.textMuted, marginTop: 18 }]}>
              INFORMASI SESI & KEAMANAN
            </Text>
            <View
              style={[
                styles.infoBox,
                { backgroundColor: theme.surfaceSubtle, borderColor: theme.borderSubtle },
              ]}
            >
              <View style={styles.infoRow}>
                <Text style={[styles.infoKey, { color: theme.textMuted }]}>Channel Aktif</Text>
                <Text style={[styles.infoVal, { color: theme.accent }]}>
                  {activeChannel.toUpperCase()}
                  {isHost ? ' (HOST)' : ''}
                </Text>
              </View>
              <View style={styles.infoRow}>
                <Text style={[styles.infoKey, { color: theme.textMuted }]}>Ruang</Text>
                <Text style={[styles.infoVal, { color: theme.text }]} numberOfLines={1}>
                  {roomName}
                </Text>
              </View>
              {cleanKey ? (
                <View style={styles.infoRow}>
                  <Text style={[styles.infoKey, { color: theme.textMuted }]}>Kode Rapat</Text>
                  <TouchableOpacity
                    onPress={handleCopyKey}
                    style={[
                      styles.keyCopyPill,
                      { backgroundColor: theme.badgeBg, borderColor: theme.accent },
                    ]}
                  >
                    <Text style={[styles.keyCodeText, { color: theme.badgeText }]}>
                      {cleanKey}
                    </Text>
                    <Ionicons
                      name={keyCopied ? 'checkmark' : 'copy-outline'}
                      size={14}
                      color={keyCopied ? '#22C55E' : theme.badgeText}
                    />
                  </TouchableOpacity>
                </View>
              ) : null}
              <View style={styles.infoRow}>
                <Text style={[styles.infoKey, { color: theme.textMuted }]}>Share Screen</Text>
                <Text style={[styles.infoVal, { color: isScreenSharing ? '#22C55E' : theme.text }]}>
                  {isScreenSharing ? 'Aktif (MediaProjection)' : 'Siap (Native Android)'}
                </Text>
              </View>
              <View style={styles.infoRow}>
                <Text style={[styles.infoKey, { color: theme.textMuted }]}>Enkripsi Media</Text>
                <Text style={[styles.infoVal, { color: '#22C55E' }]}>
                  WSS / DTLS-SRTP 256-bit
                </Text>
              </View>
            </View>

            {/* Tombol Bagikan Undangan Rapat */}
            {onOpenShare && (
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => {
                  onClose();
                  onOpenShare();
                }}
                style={[styles.primaryShareBtn, { backgroundColor: theme.accent }]}
              >
                <Ionicons name="share-social-outline" size={18} color={theme.accentText} />
                <Text style={[styles.primaryShareBtnText, { color: theme.accentText }]}>
                  Bagikan Kode & Link Rapat
                </Text>
              </TouchableOpacity>
            )}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/* ============================================================================
 * 2. MODAL SHARE 4 TOMBOL LANGSUNG
 * WhatsApp (wa.me), Telegram (t.me/share/url), SMS, dan Salin Link
 * ============================================================================ */
export interface ShareModalProps {
  visible: boolean;
  onClose: () => void;
  theme: ZoomAuTheme;
  room: string;
  channel: PhoneticChannel;
  sessionKey?: string;
  sandi?: string;
}

export function ShareModal({
  visible,
  onClose,
  theme,
  room,
  channel,
  sessionKey = '',
  sandi = '',
}: ShareModalProps) {
  const [copied, setCopied] = useState(false);
  const { url, text, fullMessage, displayCode } = buildFullShareMessage({
    room,
    channel,
    sessionKey,
    sandi,
  });
  const cleanKey = displayCode;

  const openWhatsApp = () => {
    const waUrl = `https://wa.me/?text=${encodeURIComponent(fullMessage)}`;
    Linking.openURL(waUrl).catch(() => {});
  };

  const openTelegram = () => {
    const tgUrl = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
    Linking.openURL(tgUrl).catch(() => {});
  };

  const openSms = () => {
    const smsUrl = `sms:?body=${encodeURIComponent(fullMessage)}`;
    Linking.openURL(smsUrl).catch(() => {});
  };

  const handleCopyLink = async () => {
    await Clipboard.setStringAsync(fullMessage);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.modalBackdrop} onPress={onClose}>
        <Pressable
          style={[
            styles.sheetContainer,
            { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
          ]}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={[styles.sheetHeader, { borderBottomColor: theme.borderSubtle }]}>
            <View style={styles.rowCenter}>
              <Ionicons name="share-social" size={20} color={theme.accent} />
              <Text style={[styles.sheetTitle, { color: theme.text }]}>Bagikan Rapat</Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={[
                styles.closeBtn,
                { backgroundColor: theme.surfaceSubtle, borderColor: theme.borderSubtle },
              ]}
              hitSlop={8}
            >
              <Ionicons name="close" size={20} color={theme.text} />
            </TouchableOpacity>
          </View>

          <View style={styles.sheetScroll}>
            <View
              style={[
                styles.previewBox,
                { backgroundColor: theme.surfaceSubtle, borderColor: theme.borderSubtle },
              ]}
            >
              <Text style={[styles.previewLabel, { color: theme.textMuted }]}>
                {cleanKey ? (
                  <>
                    KODE:{' '}
                    <Text style={[styles.keyCodeText, { color: theme.accent }]}>{cleanKey}</Text>
                    {'  ·  '}
                  </>
                ) : null}
                CHANNEL {channel.toUpperCase()}
              </Text>
              <Text style={[styles.previewMessage, { color: theme.text }]} selectable>
                {fullMessage}
              </Text>
            </View>

            <View style={styles.shareButtonsCol}>
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={openWhatsApp}
                style={[styles.shareActionBtn, { backgroundColor: '#16A34A' }]}
              >
                <Ionicons name="logo-whatsapp" size={20} color="#FFFFFF" />
                <Text style={styles.shareActionBtnText}>Kirim via WhatsApp</Text>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={openTelegram}
                style={[styles.shareActionBtn, { backgroundColor: '#0284C7' }]}
              >
                <MaterialCommunityIcons name="send" size={20} color="#FFFFFF" />
                <Text style={styles.shareActionBtnText}>Kirim via Telegram</Text>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={openSms}
                style={[styles.shareActionBtn, { backgroundColor: '#475569' }]}
              >
                <Ionicons name="chatbox-ellipses-outline" size={20} color="#FFFFFF" />
                <Text style={styles.shareActionBtnText}>Kirim via SMS</Text>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={handleCopyLink}
                style={[
                  styles.shareActionBtn,
                  {
                    backgroundColor: copied ? '#15803D' : theme.surfaceSubtle,
                    borderWidth: 1,
                    borderColor: copied ? '#22C55E' : theme.accent,
                  },
                ]}
              >
                <Ionicons
                  name={copied ? 'checkmark-circle' : 'copy-outline'}
                  size={20}
                  color={copied ? '#FFFFFF' : theme.text}
                />
                <Text
                  style={[
                    styles.shareActionBtnText,
                    { color: copied ? '#FFFFFF' : theme.text },
                  ]}
                >
                  {copied ? 'Link disalin!' : 'Salin Link'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/* ============================================================================
 * 3. MODAL DAFTAR PESERTA
 * ============================================================================ */
export interface ParticipantItemInfo {
  identity: string;
  name: string;
  isLocal: boolean;
  isMicOn: boolean;
  isCamOn: boolean;
  isScreenSharing: boolean;
  isSpeaking: boolean;
}

export interface ParticipantsModalProps {
  visible: boolean;
  onClose: () => void;
  theme: ZoomAuTheme;
  participants: ParticipantItemInfo[];
  channel: PhoneticChannel;
  onOpenShare: () => void;
}

export function ParticipantsModal({
  visible,
  onClose,
  theme,
  participants,
  channel,
  onOpenShare,
}: ParticipantsModalProps) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.modalBackdrop} onPress={onClose}>
        <Pressable
          style={[
            styles.sheetContainer,
            { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
          ]}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={[styles.sheetHeader, { borderBottomColor: theme.borderSubtle }]}>
            <View style={styles.rowCenter}>
              <Ionicons name="people" size={20} color={theme.accent} />
              <Text style={[styles.sheetTitle, { color: theme.text }]}>
                Peserta ({participants.length}) · {channel.toUpperCase()}
              </Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={[
                styles.closeBtn,
                { backgroundColor: theme.surfaceSubtle, borderColor: theme.borderSubtle },
              ]}
              hitSlop={8}
            >
              <Ionicons name="close" size={20} color={theme.text} />
            </TouchableOpacity>
          </View>

          <ScrollView
            contentContainerStyle={styles.sheetScroll}
            showsVerticalScrollIndicator={false}
          >
            {participants.map((p) => (
              <View
                key={p.identity}
                style={[
                  styles.participantRow,
                  {
                    backgroundColor: theme.surfaceSubtle,
                    borderColor: p.isSpeaking ? theme.speakingBorder : theme.borderSubtle,
                  },
                ]}
              >
                <View style={[styles.participantAvatar, { backgroundColor: theme.badgeBg }]}>
                  <Text style={[styles.participantInitial, { color: theme.text }]}>
                    {(p.name || p.identity).slice(0, 2).toUpperCase()}
                  </Text>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text
                    style={[styles.participantName, { color: theme.text }]}
                    numberOfLines={1}
                  >
                    {p.name || p.identity}
                    {p.isLocal ? ' (Anda)' : ''}
                  </Text>
                  <Text style={[styles.participantMeta, { color: theme.textMuted }]}>
                    {p.isScreenSharing
                      ? 'Sedang membagikan layar'
                      : p.isSpeaking
                      ? 'Sedang berbicara'
                      : p.identity}
                  </Text>
                </View>
                <View style={styles.rowGapSmall}>
                  {p.isScreenSharing && (
                    <MaterialCommunityIcons name="monitor-share" size={18} color="#38BDF8" />
                  )}
                  <Ionicons
                    name={p.isCamOn ? 'videocam' : 'videocam-off'}
                    size={18}
                    color={p.isCamOn ? '#22C55E' : '#EF4444'}
                  />
                  <Ionicons
                    name={p.isMicOn ? 'mic' : 'mic-off'}
                    size={18}
                    color={p.isMicOn ? '#22C55E' : '#EF4444'}
                  />
                </View>
              </View>
            ))}

            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => {
                onClose();
                onOpenShare();
              }}
              style={[styles.primaryShareBtn, { backgroundColor: theme.accent, marginTop: 12 }]}
            >
              <Ionicons name="person-add-outline" size={18} color={theme.accentText} />
              <Text style={[styles.primaryShareBtnText, { color: theme.accentText }]}>
                Undang Peserta Lain
              </Text>
            </TouchableOpacity>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  sheetContainer: {
    width: '100%',
    maxWidth: 580,
    maxHeight: '85%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderBottomWidth: 0,
    overflow: 'hidden',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  rowCenter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  rowGap: {
    flexDirection: 'row',
    gap: 10,
  },
  rowGapSmall: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sheetTitle: {
    fontFamily: FONT_SANS_MEDIUM,
    fontSize: 16,
    fontWeight: '700',
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetScroll: {
    padding: 18,
    paddingBottom: 30,
  },
  sectionLabel: {
    fontFamily: FONT_SANS_MEDIUM,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
    marginBottom: 10,
  },
  themeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  themeCard: {
    width: '48%',
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 12,
    gap: 10,
  },
  themeSwatch: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'flex-end',
    justifyContent: 'flex-end',
    padding: 4,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  themeAccentDot: {
    width: 11,
    height: 11,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.55)',
  },
  themeTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  themeName: {
    fontFamily: FONT_SANS_MEDIUM,
    fontSize: 13,
    fontWeight: '700',
  },
  themeSubtitle: {
    fontFamily: FONT_SANS,
    fontSize: 11,
    marginTop: 1,
  },
  layoutOption: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
  },
  layoutOptionText: {
    fontFamily: FONT_SANS_MEDIUM,
    fontSize: 13,
    fontWeight: '700',
  },
  infoBox: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  infoKey: {
    fontFamily: FONT_SANS,
    fontSize: 12,
  },
  infoVal: {
    fontFamily: FONT_SANS_MEDIUM,
    fontSize: 12,
    fontWeight: '700',
    flexShrink: 1,
    textAlign: 'right',
  },
  keyCopyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  keyCodeText: {
    fontFamily: FONT_MONO,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.5,
  },
  primaryShareBtn: {
    marginTop: 18,
    minHeight: 48,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryShareBtnText: {
    fontFamily: FONT_SANS_MEDIUM,
    fontSize: 14,
    fontWeight: '700',
  },
  previewBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    marginBottom: 14,
    gap: 6,
  },
  previewLabel: {
    fontFamily: FONT_SANS_MEDIUM,
    fontSize: 11,
    fontWeight: '700',
  },
  previewMessage: {
    fontFamily: FONT_SANS,
    fontSize: 13,
    lineHeight: 19,
  },
  shareButtonsCol: {
    gap: 10,
  },
  shareActionBtn: {
    minHeight: 48,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  shareActionBtnText: {
    fontFamily: FONT_SANS_MEDIUM,
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  participantRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 8,
  },
  participantAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  participantInitial: {
    fontFamily: FONT_SANS_MEDIUM,
    fontSize: 13,
    fontWeight: '700',
  },
  participantName: {
    fontFamily: FONT_SANS_MEDIUM,
    fontSize: 13,
    fontWeight: '700',
  },
  participantMeta: {
    fontFamily: FONT_SANS,
    fontSize: 11,
    marginTop: 1,
  },
});
