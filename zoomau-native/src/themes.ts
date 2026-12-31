import { Platform } from 'react-native';

export type ThemeId = 'camo' | 'tactical' | 'blue' | 'pink' | 'greystone' | 'emerald';

export interface ZoomAuTheme {
  id: ThemeId;
  name: string;
  subtitle: string;
  gradientColors: readonly [string, string, string];
  swatchColors: readonly [string, string];
  bg: string;
  surface: string;
  surfaceSubtle: string;
  surfaceElevated: string;
  border: string;
  borderSubtle: string;
  text: string;
  textMuted: string;
  accent: string;
  accentText: string;
  barBg: string;
  barBorder: string;
  tileBg: string;
  tileBorder: string;
  speakingBorder: string;
  badgeBg: string;
  badgeText: string;
  inputBg: string;
  inputBorder: string;
}

/**
 * 6 Tema Gradasi Satu Warna Pokok ZoomAU
 * Selaras dengan palet web ZoomAU (Loreng Militer, Tactical Black, Biru Putih, Pink, Grey Stone, Emerald Gold)
 */
export const THEMES: Record<ThemeId, ZoomAuTheme> = {
  tactical: {
    id: 'tactical',
    name: 'Tactical Black',
    subtitle: 'Hitam slate pekat & aksen merah taktis',
    gradientColors: ['#0A0C0F', '#161A20', '#050608'],
    swatchColors: ['#161A20', '#EF4444'],
    bg: '#0A0C0F',
    surface: 'rgba(22, 26, 32, 0.90)',
    surfaceSubtle: 'rgba(12, 15, 19, 0.82)',
    surfaceElevated: 'rgba(30, 36, 44, 0.96)',
    border: '#2E343E',
    borderSubtle: 'rgba(248, 250, 252, 0.12)',
    text: '#F8FAFC',
    textMuted: '#9CA3AF',
    accent: '#EF4444',
    accentText: '#FFFFFF',
    barBg: 'rgba(10, 12, 15, 0.88)',
    barBorder: 'rgba(46, 52, 62, 0.90)',
    tileBg: '#090B0E',
    tileBorder: '#2E343E',
    speakingBorder: '#EF4444',
    badgeBg: 'rgba(46, 52, 62, 0.65)',
    badgeText: '#E5E7EB',
    inputBg: 'rgba(5, 6, 8, 0.78)',
    inputBorder: '#2E343E',
  },
  camo: {
    id: 'camo',
    name: 'Loreng Militer',
    subtitle: 'Gradasi zaitun militer & aksen hijau khaki',
    gradientColors: ['#1A2416', '#26331E', '#0F160C'],
    swatchColors: ['#26331E', '#8EA66B'],
    bg: '#1A2416',
    surface: 'rgba(38, 51, 30, 0.88)',
    surfaceSubtle: 'rgba(22, 31, 18, 0.80)',
    surfaceElevated: 'rgba(48, 64, 38, 0.96)',
    border: '#4A5D3B',
    borderSubtle: 'rgba(243, 246, 238, 0.14)',
    text: '#F3F6EE',
    textMuted: '#C8D4BD',
    accent: '#8EA66B',
    accentText: '#0F160C',
    barBg: 'rgba(26, 36, 22, 0.86)',
    barBorder: 'rgba(74, 93, 59, 0.88)',
    tileBg: '#141D11',
    tileBorder: '#4A5D3B',
    speakingBorder: '#A3BD7E',
    badgeBg: 'rgba(74, 93, 59, 0.45)',
    badgeText: '#F3F6EE',
    inputBg: 'rgba(15, 22, 12, 0.76)',
    inputBorder: '#4A5D3B',
  },
  blue: {
    id: 'blue',
    name: 'Biru Putih',
    subtitle: 'Gradasi biru langit kedinasan & teks putih',
    gradientColors: ['#0B1F3A', '#163A6B', '#071426'],
    swatchColors: ['#163A6B', '#60A5FA'],
    bg: '#0B1F3A',
    surface: 'rgba(22, 58, 107, 0.86)',
    surfaceSubtle: 'rgba(11, 31, 58, 0.78)',
    surfaceElevated: 'rgba(28, 70, 128, 0.96)',
    border: '#3B6BA5',
    borderSubtle: 'rgba(255, 255, 255, 0.15)',
    text: '#FFFFFF',
    textMuted: '#CBD5E1',
    accent: '#60A5FA',
    accentText: '#071426',
    barBg: 'rgba(11, 31, 58, 0.86)',
    barBorder: 'rgba(59, 107, 165, 0.85)',
    tileBg: '#071426',
    tileBorder: '#3B6BA5',
    speakingBorder: '#60A5FA',
    badgeBg: 'rgba(59, 107, 165, 0.45)',
    badgeText: '#EFF6FF',
    inputBg: 'rgba(7, 20, 38, 0.74)',
    inputBorder: '#3B6BA5',
  },
  pink: {
    id: 'pink',
    name: 'Pink',
    subtitle: 'Gradasi plum rose lembut & aksen magenta',
    gradientColors: ['#3A1024', '#5E1D3C', '#240816'],
    swatchColors: ['#5E1D3C', '#F472B6'],
    bg: '#3A1024',
    surface: 'rgba(94, 29, 60, 0.86)',
    surfaceSubtle: 'rgba(58, 16, 36, 0.78)',
    surfaceElevated: 'rgba(112, 35, 72, 0.96)',
    border: '#9D4A71',
    borderSubtle: 'rgba(255, 241, 245, 0.16)',
    text: '#FFF1F5',
    textMuted: '#FBCFE8',
    accent: '#F472B6',
    accentText: '#240816',
    barBg: 'rgba(58, 16, 36, 0.86)',
    barBorder: 'rgba(157, 74, 113, 0.84)',
    tileBg: '#240816',
    tileBorder: '#9D4A71',
    speakingBorder: '#F472B6',
    badgeBg: 'rgba(157, 74, 113, 0.45)',
    badgeText: '#FFF1F5',
    inputBg: 'rgba(36, 8, 22, 0.74)',
    inputBorder: '#9D4A71',
  },
  greystone: {
    id: 'greystone',
    name: 'Grey Stone',
    subtitle: 'Gradasi abu-abu batu profesional & baja halus',
    gradientColors: ['#1F242B', '#343B45', '#14171C'],
    swatchColors: ['#343B45', '#94A3B8'],
    bg: '#1F242B',
    surface: 'rgba(52, 59, 69, 0.88)',
    surfaceSubtle: 'rgba(31, 36, 43, 0.80)',
    surfaceElevated: 'rgba(64, 73, 85, 0.96)',
    border: '#5A6473',
    borderSubtle: 'rgba(243, 244, 246, 0.14)',
    text: '#F3F4F6',
    textMuted: '#CBD5E1',
    accent: '#94A3B8',
    accentText: '#14171C',
    barBg: 'rgba(31, 36, 43, 0.86)',
    barBorder: 'rgba(90, 100, 115, 0.84)',
    tileBg: '#14171C',
    tileBorder: '#5A6473',
    speakingBorder: '#CBD5E1',
    badgeBg: 'rgba(90, 100, 115, 0.42)',
    badgeText: '#F3F4F6',
    inputBg: 'rgba(20, 23, 28, 0.75)',
    inputBorder: '#5A6473',
  },
  emerald: {
    id: 'emerald',
    name: 'Emerald Gold',
    subtitle: 'Gradasi hijau zamrud gelap & aksen emas elegan',
    gradientColors: ['#05261D', '#0C4737', '#031A14'],
    swatchColors: ['#0C4737', '#D4AF37'],
    bg: '#05261D',
    surface: 'rgba(12, 71, 55, 0.88)',
    surfaceSubtle: 'rgba(5, 38, 29, 0.80)',
    surfaceElevated: 'rgba(16, 89, 69, 0.96)',
    border: 'rgba(212, 175, 55, 0.50)',
    borderSubtle: 'rgba(212, 175, 55, 0.24)',
    text: '#F8FAFC',
    textMuted: '#CBD5E1',
    accent: '#D4AF37',
    accentText: '#031A14',
    barBg: 'rgba(5, 38, 29, 0.86)',
    barBorder: 'rgba(212, 175, 55, 0.46)',
    tileBg: '#031A14',
    tileBorder: 'rgba(212, 175, 55, 0.44)',
    speakingBorder: '#F3D06B',
    badgeBg: 'rgba(212, 175, 55, 0.22)',
    badgeText: '#F3D06B',
    inputBg: 'rgba(3, 26, 20, 0.76)',
    inputBorder: 'rgba(212, 175, 55, 0.48)',
  },
};

export const THEME_LIST: ZoomAuTheme[] = [
  THEMES.camo,
  THEMES.tactical,
  THEMES.blue,
  THEMES.pink,
  THEMES.greystone,
  THEMES.emerald,
];

export const DEFAULT_THEME_ID: ThemeId = 'tactical';

/** Tipografi formal, tegas, dan rapi (Arial / sans-serif); monospace khusus kode Key */
export const FONT_SANS = Platform.select({
  android: 'sans-serif',
  ios: 'Helvetica Neue',
  default: 'Arial',
});

export const FONT_SANS_MEDIUM = Platform.select({
  android: 'sans-serif-medium',
  ios: 'Helvetica Neue',
  default: 'Arial',
});

export const FONT_MONO = Platform.select({
  android: 'monospace',
  ios: 'Courier New',
  default: 'monospace',
});
