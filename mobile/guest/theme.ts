import { Platform, ViewStyle } from 'react-native';

export const colors = {
  bg: '#fffcf8',
  surface: '#ffffff',
  surfaceWarm: '#f7f1e8',
  surfaceMuted: '#f1e9dc',
  ink: '#29251f',
  inkSecondary: '#645a4e',
  inkMuted: '#8a7e6f',
  border: '#ebe2d5',
  borderStrong: '#ddd1c0',
  primary: '#ac482e',
  primaryPressed: '#8e3923',
  primarySoft: '#fdf1ec',
  primaryBorder: '#f0cfc3',
  white: '#ffffff',
  overlay: 'rgba(41, 37, 31, 0.45)',
  badgeDark: 'rgba(41, 37, 31, 0.72)',

  goodBg: '#eaf4ec',
  goodText: '#266138',
  warnBg: '#fbf1de',
  warnText: '#8a5715',
  badBg: '#fbeae8',
  badText: '#a53125',
  infoBg: '#eaf1f8',
  infoText: '#2b5782',
  neutralBg: '#f0ebe3',
  neutralText: '#665c50',
} as const;

export const radius = {
  sm: 10,
  md: 14,
  lg: 20,
  xl: 24,
  pill: 999,
} as const;

export const cardShadow: ViewStyle = Platform.select({
  ios: {
    shadowColor: '#29251f',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 16,
  },
  android: {
    elevation: 2,
  },
  default: {},
}) as ViewStyle;

export const floatingShadow: ViewStyle = Platform.select({
  ios: {
    shadowColor: '#29251f',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
  },
  android: {
    elevation: 4,
  },
  default: {},
}) as ViewStyle;

export type Tone = 'good' | 'warn' | 'bad' | 'info' | 'neutral';

export function statusTone(label: string): Tone {
  const s = label.toLowerCase();
  if (/paid|occupied|approved|resolved|active|available|cleared/.test(s)) return 'good';
  if (/urgent|overdue|rejected|returned/.test(s)) return 'bad';
  if (/open|pending|vacant|normal|^due$|received/.test(s)) return 'warn';
  if (/progress|reserved|scheduled|upcoming|checkout|deposited/.test(s)) return 'info';
  return 'neutral';
}

export function toneStyle(tone: Tone): { bg: string; text: string } {
  switch (tone) {
    case 'good':
      return { bg: colors.goodBg, text: colors.goodText };
    case 'warn':
      return { bg: colors.warnBg, text: colors.warnText };
    case 'bad':
      return { bg: colors.badBg, text: colors.badText };
    case 'info':
      return { bg: colors.infoBg, text: colors.infoText };
    default:
      return { bg: colors.neutralBg, text: colors.neutralText };
  }
}
