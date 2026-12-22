import React from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type KeyboardTypeOptions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { asset } from '../shared';

export const C = {
  bg: '#fffcf8',
  surface: '#ffffff',
  surfaceWarm: '#f7f1e8',
  surfaceAlt: '#efe6da',
  ink: '#29251f',
  inkMuted: '#6a6054',
  inkSubtle: '#8f8476',
  primary: '#ac482e',
  primaryDark: '#8c3721',
  primarySoft: '#f9ebe7',
  border: '#ebe2d6',
  borderStrong: '#d8cbb9',
  good: '#286646',
  goodBg: '#e7f3ec',
  warn: '#995f14',
  warnBg: '#fcf2e0',
  bad: '#b33827',
  badBg: '#fbe9e6',
  info: '#355c78',
  infoBg: '#e8eff5',
  white: '#ffffff',
};

export const toneForStatus = (raw: string): { bg: string; fg: string } => {
  const s = String(raw || '').toLowerCase();
  if (/paid|occupied|approved|resolved|active|cleared|matched/.test(s)) {
    return { bg: C.goodBg, fg: C.good };
  }
  if (/urgent|overdue|rejected|returned|void/.test(s)) {
    return { bg: C.badBg, fg: C.bad };
  }
  if (/progress|reserved|scheduled|deposited|upcoming|agency/.test(s)) {
    return { bg: C.infoBg, fg: C.info };
  }
  if (/open|pending|vacant|normal|^due$|received|unmatched/.test(s)) {
    return { bg: C.warnBg, fg: C.warn };
  }
  return { bg: C.surfaceWarm, fg: C.inkMuted };
};

export function StatusPill({ label }: { label: string }) {
  const tone = toneForStatus(label);
  return (
    <View style={[S.pill, { backgroundColor: tone.bg }]}>
      <Text style={[S.pillText, { color: tone.fg }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const FALLBACK_TONES = [
  { bg: '#efe4d7', accent: '#c98a67', roof: '#9b563a' },
  { bg: '#e5ebe0', accent: '#8ca181', roof: '#516649' },
  { bg: '#f2eadb', accent: '#c99c58', roof: '#8a6428' },
  { bg: '#eae4de', accent: '#9e8c7b', roof: '#605246' },
  { bg: '#e3eaec', accent: '#75929f', roof: '#415b68' },
];

export function PhotoHero({
  uri,
  height = 196,
  radius = 18,
  seed = 0,
  badge,
  photoCount,
}: {
  uri?: string | null;
  height?: number;
  radius?: number;
  seed?: number;
  badge?: string;
  photoCount?: number;
}) {
  const palette = FALLBACK_TONES[Math.abs(seed) % FALLBACK_TONES.length];
  return (
    <View
      style={{
        height,
        borderRadius: radius,
        overflow: 'hidden',
        backgroundColor: palette.bg,
        position: 'relative',
      }}
    >
      {uri ? (
        <Image
          source={{ uri: asset(uri) }}
          style={{ width: '100%', height: '100%' }}
          resizeMode="cover"
        />
      ) : (
        <View
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: palette.bg,
          }}
        >
          <View
            style={{
              width: 64,
              height: 64,
              borderRadius: 32,
              backgroundColor: 'rgba(255,252,248,0.72)',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="business-outline" size={30} color={palette.roof} />
          </View>
          <View
            style={{
              position: 'absolute',
              bottom: 0,
              left: 0,
              right: 0,
              height: 10,
              backgroundColor: palette.accent,
              opacity: 0.35,
            }}
          />
        </View>
      )}
      {badge ? (
        <View style={S.heroBadge}>
          <Text style={S.heroBadgeText}>{badge}</Text>
        </View>
      ) : null}
      {photoCount && photoCount > 1 ? (
        <View style={S.heroPhotoCount}>
          <Ionicons name="images-outline" size={12} color={C.white} />
          <Text style={S.heroPhotoCountText}>{photoCount}</Text>
        </View>
      ) : null}
    </View>
  );
}

export function SectionHeader({
  title,
  subtitle,
  actionLabel,
  onAction,
}: {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View style={S.sectionHead}>
      <View style={{ flex: 1 }}>
        <Text style={S.sectionTitle}>{title}</Text>
        {subtitle ? <Text style={S.sectionSub}>{subtitle}</Text> : null}
      </View>
      {actionLabel && onAction ? (
        <Pressable onPress={onAction} hitSlop={8} style={S.linkBtn}>
          <Text style={S.linkBtnText}>{actionLabel}</Text>
          <Ionicons name="chevron-forward" size={14} color={C.primary} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function EmptyState({
  icon = 'home-outline',
  title,
  subtitle,
  actionLabel,
  onAction,
}: {
  icon?: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View style={S.emptyBox}>
      <View style={S.emptyIconWrap}>
        <Ionicons name={icon} size={24} color={C.inkMuted} />
      </View>
      <Text style={S.emptyTitle}>{title}</Text>
      {subtitle ? <Text style={S.emptySub}>{subtitle}</Text> : null}
      {actionLabel && onAction ? (
        <Pressable onPress={onAction} style={[S.btnPrimary, { marginTop: 14, paddingHorizontal: 18 }]}>
          <Text style={S.btnPrimaryText}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function ErrorBanner({
  message,
  onDismiss,
}: {
  message: string;
  onDismiss?: () => void;
}) {
  if (!message) return null;
  return (
    <View style={S.errorBanner}>
      <Ionicons name="alert-circle" size={18} color={C.bad} />
      <Text style={S.errorBannerText}>{message}</Text>
      {onDismiss ? (
        <Pressable onPress={onDismiss} hitSlop={8}>
          <Ionicons name="close" size={16} color={C.bad} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function FieldInput({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType,
  multiline,
  editable = true,
  helper,
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  keyboardType?: KeyboardTypeOptions;
  multiline?: boolean;
  editable?: boolean;
  helper?: string;
}) {
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={S.fieldLabel}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={C.inkSubtle}
        keyboardType={keyboardType}
        multiline={multiline}
        editable={editable}
        style={[
          S.input,
          multiline ? { minHeight: 86, textAlignVertical: 'top', paddingTop: 12 } : null,
          !editable ? { backgroundColor: C.surfaceWarm, color: C.inkMuted } : null,
        ]}
      />
      {helper ? <Text style={S.fieldHelper}>{helper}</Text> : null}
    </View>
  );
}

export function ChipPicker({
  options,
  selected,
  onSelect,
  scrollable = true,
}: {
  options: Array<{ key: string; label: string }>;
  selected: string;
  onSelect: (key: string) => void;
  scrollable?: boolean;
}) {
  const chips = options.map((opt) => {
    const active = opt.key === selected;
    return (
      <Pressable
        key={opt.key}
        onPress={() => onSelect(opt.key)}
        style={[S.chip, active ? S.chipActive : null]}
      >
        <Text style={[S.chipText, active ? S.chipTextActive : null]}>
          {opt.label}
        </Text>
      </Pressable>
    );
  });

  if (!scrollable) {
    return <View style={S.chipWrap}>{chips}</View>;
  }
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={S.chipRow}
    >
      {chips}
    </ScrollView>
  );
}

export function SegmentedBar({
  options,
  selected,
  onSelect,
}: {
  options: Array<{ key: string; label: string }>;
  selected: string;
  onSelect: (key: string) => void;
}) {
  return (
    <View style={S.segmentTrack}>
      {options.map((opt) => {
        const active = opt.key === selected;
        return (
          <Pressable
            key={opt.key}
            onPress={() => onSelect(opt.key)}
            style={[S.segmentBtn, active ? S.segmentBtnActive : null]}
          >
            <Text style={[S.segmentText, active ? S.segmentTextActive : null]}>
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function DetailHeader({
  title,
  subtitle,
  onBack,
  rightAction,
}: {
  title: string;
  subtitle?: string;
  onBack: () => void;
  rightAction?: React.ReactNode;
}) {
  return (
    <View style={S.detailHeader}>
      <Pressable onPress={onBack} hitSlop={10} style={S.backBtn}>
        <Ionicons name="arrow-back" size={20} color={C.ink} />
      </Pressable>
      <View style={{ flex: 1 }}>
        <Text style={S.detailTitle} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={S.detailSub} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {rightAction}
    </View>
  );
}

export function InfoRow({ label, value }: { label: string; value?: string | null }) {
  return (
    <View style={S.infoRow}>
      <Text style={S.infoLabel}>{label}</Text>
      <Text style={S.infoValue}>{value || '—'}</Text>
    </View>
  );
}

export const S = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: C.bg,
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 36,
  },
  pageHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginBottom: 16,
    gap: 12,
  },
  pageEyebrow: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: C.inkSubtle,
    marginBottom: 3,
  },
  pageTitle: {
    fontSize: 27,
    fontWeight: '700',
    color: C.ink,
    letterSpacing: -0.5,
  },
  card: {
    backgroundColor: C.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: C.border,
    padding: 16,
    shadowColor: '#29251f',
    shadowOpacity: 0.04,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 1,
  },
  cardTight: {
    backgroundColor: C.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: C.border,
    overflow: 'hidden',
  },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 22,
    marginBottom: 10,
    gap: 8,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: C.ink,
    letterSpacing: -0.2,
  },
  sectionSub: {
    fontSize: 13,
    color: C.inkMuted,
    marginTop: 2,
  },
  linkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  linkBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: C.primary,
  },
  pill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    alignSelf: 'flex-start',
  },
  pillText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  heroBadge: {
    position: 'absolute',
    top: 12,
    left: 12,
    backgroundColor: 'rgba(255,252,248,0.94)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  heroBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: C.ink,
  },
  heroPhotoCount: {
    position: 'absolute',
    bottom: 10,
    right: 10,
    backgroundColor: 'rgba(41,37,31,0.72)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  heroPhotoCountText: {
    fontSize: 11,
    fontWeight: '600',
    color: C.white,
  },
  btnPrimary: {
    backgroundColor: C.primary,
    borderRadius: 12,
    paddingVertical: 13,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  btnPrimaryText: {
    color: C.white,
    fontSize: 15,
    fontWeight: '700',
  },
  btnSecondary: {
    backgroundColor: C.surfaceWarm,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.borderStrong,
    paddingVertical: 12,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  btnSecondaryText: {
    color: C.ink,
    fontSize: 14,
    fontWeight: '600',
  },
  btnDanger: {
    backgroundColor: C.badBg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#ecc5be',
    paddingVertical: 12,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  btnDangerText: {
    color: C.bad,
    fontSize: 14,
    fontWeight: '700',
  },
  btnSmallPrimary: {
    backgroundColor: C.primary,
    borderRadius: 999,
    paddingVertical: 8,
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  btnSmallPrimaryText: {
    color: C.white,
    fontSize: 13,
    fontWeight: '700',
  },
  btnSmallSecondary: {
    backgroundColor: C.surfaceWarm,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: C.border,
    paddingVertical: 7,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  btnSmallSecondaryText: {
    color: C.ink,
    fontSize: 13,
    fontWeight: '600',
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: C.ink,
    marginBottom: 6,
  },
  fieldHelper: {
    fontSize: 12,
    color: C.inkSubtle,
    marginTop: 5,
  },
  input: {
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.borderStrong,
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 15,
    color: C.ink,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.borderStrong,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
    marginBottom: 12,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: C.ink,
    padding: 0,
  },
  chipRow: {
    gap: 8,
    paddingVertical: 2,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.borderStrong,
  },
  chipActive: {
    backgroundColor: C.ink,
    borderColor: C.ink,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
    color: C.inkMuted,
  },
  chipTextActive: {
    color: C.white,
  },
  segmentTrack: {
    flexDirection: 'row',
    backgroundColor: C.surfaceWarm,
    borderRadius: 14,
    padding: 4,
    borderWidth: 1,
    borderColor: C.border,
    marginBottom: 14,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    alignItems: 'center',
  },
  segmentBtnActive: {
    backgroundColor: C.surface,
    shadowColor: '#29251f',
    shadowOpacity: 0.06,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  segmentText: {
    fontSize: 13,
    fontWeight: '600',
    color: C.inkMuted,
  },
  segmentTextActive: {
    color: C.ink,
    fontWeight: '700',
  },
  detailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderColor: C.border,
    backgroundColor: C.bg,
    gap: 10,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: C.surfaceWarm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: C.ink,
  },
  detailSub: {
    fontSize: 12,
    color: C.inkMuted,
    marginTop: 1,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 15,
    paddingVertical: 13,
    gap: 12,
  },
  rowDivider: {
    borderTopWidth: 1,
    borderColor: C.border,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: C.ink,
  },
  rowSub: {
    fontSize: 13,
    color: C.inkMuted,
    marginTop: 2,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderColor: C.border,
    gap: 14,
  },
  infoLabel: {
    fontSize: 13,
    color: C.inkMuted,
    flexShrink: 0,
  },
  infoValue: {
    fontSize: 14,
    fontWeight: '600',
    color: C.ink,
    textAlign: 'right',
    flex: 1,
  },
  emptyBox: {
    backgroundColor: C.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: C.border,
    padding: 26,
    alignItems: 'center',
  },
  emptyIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: C.surfaceWarm,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: C.ink,
    textAlign: 'center',
  },
  emptySub: {
    fontSize: 13,
    color: C.inkMuted,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 19,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.badBg,
    borderWidth: 1,
    borderColor: '#ecc5be',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
    marginBottom: 12,
  },
  errorBannerText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: C.bad,
  },
  progressTrack: {
    height: 6,
    borderRadius: 999,
    backgroundColor: C.surfaceAlt,
    overflow: 'hidden',
    flexDirection: 'row',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: C.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 13,
    fontWeight: '700',
    color: C.primary,
  },
  pairRow: {
    flexDirection: 'row',
    gap: 10,
  },
});
