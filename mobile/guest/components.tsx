import React from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { asset } from '../shared';
import { cardShadow, colors, radius, statusTone, Tone, toneStyle } from './theme';
import { initials, RentalProperty } from './types';

export type IconName = React.ComponentProps<typeof Ionicons>['name'];

export function StatusBadge({
  label,
  tone,
}: {
  label: string;
  tone?: Tone;
}) {
  const palette = toneStyle(tone ?? statusTone(label));
  return (
    <View style={[styles.badge, { backgroundColor: palette.bg }]}>
      <Text style={[styles.badgeText, { color: palette.text }]}>{label}</Text>
    </View>
  );
}

export function PropertyPhoto({
  property,
  style,
  imageIndex = 0,
  iconSize = 32,
}: {
  property?: Partial<RentalProperty> | null;
  style?: StyleProp<ViewStyle>;
  imageIndex?: number;
  iconSize?: number;
}) {
  const rawUrl = property?.images?.[imageIndex]?.url || property?.images?.[0]?.url || '';
  const resolved = rawUrl ? asset(rawUrl) : '';

  if (resolved) {
    return (
      <View style={[styles.photoWrap, style]}>
        <Image source={{ uri: resolved }} style={styles.photoImg} resizeMode="cover" />
      </View>
    );
  }

  return (
    <View style={[styles.photoWrap, styles.photoFallback, style]}>
      <Ionicons name="home-outline" size={iconSize} color={colors.primary} />
    </View>
  );
}

export function EmptyState({
  icon,
  title,
  body,
  actionLabel,
  onAction,
}: {
  icon: IconName;
  title: string;
  body?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.emptyCard}>
      <View style={styles.emptyIconWrap}>
        <Ionicons name={icon} size={26} color={colors.primary} />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      {body ? <Text style={styles.emptyBody}>{body}</Text> : null}
      {actionLabel && onAction ? (
        <View style={styles.emptyAction}>
          <SecondaryButton label={actionLabel} onPress={onAction} />
        </View>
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
    <View style={styles.errorBanner} accessibilityRole="alert">
      <Ionicons name="alert-circle-outline" size={18} color={colors.badText} />
      <Text style={styles.errorText}>{message}</Text>
      {onDismiss ? (
        <Pressable onPress={onDismiss} hitSlop={8} accessibilityLabel="Dismiss error">
          <Ionicons name="close" size={18} color={colors.badText} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function SuccessBanner({
  message,
  onDismiss,
}: {
  message: string;
  onDismiss?: () => void;
}) {
  if (!message) return null;
  return (
    <View style={styles.successBanner}>
      <Ionicons name="checkmark-circle-outline" size={18} color={colors.goodText} />
      <Text style={styles.successText}>{message}</Text>
      {onDismiss ? (
        <Pressable onPress={onDismiss} hitSlop={8} accessibilityLabel="Dismiss notice">
          <Ionicons name="close" size={18} color={colors.goodText} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function DetailHeader({
  title,
  subtitle,
  onBack,
  right,
}: {
  title: string;
  subtitle?: string;
  onBack: () => void;
  right?: React.ReactNode;
}) {
  return (
    <View style={styles.detailHeader}>
      <Pressable
        onPress={onBack}
        style={({ pressed }: { pressed: boolean }) => [
          styles.iconCircleBtn,
          pressed && styles.iconCirclePressed,
        ]}
        accessibilityLabel="Back"
      >
        <Ionicons name="chevron-back" size={20} color={colors.ink} />
      </Pressable>
      <View style={styles.detailHeaderCenter}>
        <Text style={styles.detailHeaderTitle} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={styles.detailHeaderSub} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      <View style={styles.detailHeaderRight}>{right}</View>
    </View>
  );
}

export function InfoRow({
  label,
  value,
  emphasize = 'normal',
}: {
  label: string;
  value?: string | null;
  emphasize?: 'normal' | 'strong' | 'accent';
}) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text
        style={[
          styles.infoValue,
          emphasize === 'strong' && styles.infoValueStrong,
          emphasize === 'accent' && styles.infoValueAccent,
        ]}
      >
        {value && value.trim() ? value : '—'}
      </Text>
    </View>
  );
}

export function FilterPill({
  label,
  icon,
  selected,
  onPress,
}: {
  label: string;
  icon?: IconName;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }: { pressed: boolean }) => [
        styles.pill,
        selected ? styles.pillSelected : styles.pillDefault,
        pressed && styles.pressedOpacity,
      ]}
    >
      {icon ? (
        <Ionicons
          name={icon}
          size={15}
          color={selected ? colors.white : colors.inkSecondary}
        />
      ) : null}
      <Text style={[styles.pillText, selected && styles.pillTextSelected]}>{label}</Text>
    </Pressable>
  );
}

export function PrimaryButton({
  label,
  onPress,
  disabled,
  loading,
  icon,
  variant = 'primary',
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  icon?: IconName;
  variant?: 'primary' | 'danger';
}) {
  const isDisabled = Boolean(disabled || loading);
  const bg = variant === 'danger' ? colors.badText : colors.primary;
  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      style={({ pressed }: { pressed: boolean }) => [
        styles.primaryBtn,
        { backgroundColor: bg },
        pressed && !isDisabled && styles.pressedScale,
        isDisabled && styles.disabledBtn,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={colors.white} />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={17} color={colors.white} /> : null}
          <Text style={styles.primaryBtnText}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

export function SecondaryButton({
  label,
  onPress,
  disabled,
  icon,
  tone = 'default',
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  icon?: IconName;
  tone?: 'default' | 'danger';
}) {
  const textColor = tone === 'danger' ? colors.badText : colors.ink;
  const borderColor = tone === 'danger' ? '#ecc7c3' : colors.borderStrong;
  const bgColor = tone === 'danger' ? '#fdf6f5' : colors.surface;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }: { pressed: boolean }) => [
        styles.secondaryBtn,
        { borderColor, backgroundColor: bgColor },
        pressed && !disabled && styles.pressedOpacity,
        disabled && styles.disabledBtn,
      ]}
    >
      {icon ? <Ionicons name={icon} size={17} color={textColor} /> : null}
      <Text style={[styles.secondaryBtnText, { color: textColor }]}>{label}</Text>
    </Pressable>
  );
}

export function HostRow({
  hostName,
  subtitle = 'Property host',
  onMessage,
}: {
  hostName: string;
  subtitle?: string;
  onMessage: () => void;
}) {
  return (
    <View style={styles.hostCard}>
      <View style={styles.hostAvatar}>
        <Text style={styles.hostAvatarText}>{initials(hostName)}</Text>
      </View>
      <View style={styles.hostMeta}>
        <Text style={styles.hostName} numberOfLines={1}>
          Hosted by {hostName || 'Glen host'}
        </Text>
        <Text style={styles.hostSub}>{subtitle}</Text>
      </View>
      <Pressable
        onPress={onMessage}
        style={({ pressed }: { pressed: boolean }) => [
          styles.hostMessageBtn,
          pressed && styles.pressedOpacity,
        ]}
      >
        <Ionicons name="chatbubble-outline" size={16} color={colors.primary} />
        <Text style={styles.hostMessageText}>Message</Text>
      </Pressable>
    </View>
  );
}

export function amenityIcon(amenity: string): IconName {
  const s = amenity.toLowerCase();
  if (s.includes('park')) return 'car-outline';
  if (s.includes('laundry') || s.includes('washer')) return 'shirt-outline';
  if (s.includes('air') || s.includes('ac') || s.includes('cool')) return 'snow-outline';
  if (s.includes('pet')) return 'paw-outline';
  if (s.includes('balcony') || s.includes('patio')) return 'sunny-outline';
  if (s.includes('gym') || s.includes('fitness')) return 'barbell-outline';
  return 'sparkles-outline';
}

export function repairIcon(title: string): IconName {
  if (/water|leak|faucet|plumb|sink|drain|pipe/i.test(title)) return 'water-outline';
  if (/ac\b|cool|heat|hvac|thermostat|furnace/i.test(title)) return 'snow-outline';
  return 'construct-outline';
}

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    alignSelf: 'flex-start',
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.1,
  },
  photoWrap: {
    overflow: 'hidden',
    backgroundColor: colors.surfaceWarm,
  },
  photoImg: {
    width: '100%',
    height: '100%',
  },
  photoFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 36,
    paddingHorizontal: 24,
    alignItems: 'center',
    ...cardShadow,
  },
  emptyIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.ink,
    textAlign: 'center',
  },
  emptyBody: {
    marginTop: 6,
    fontSize: 14,
    lineHeight: 20,
    color: colors.inkSecondary,
    textAlign: 'center',
  },
  emptyAction: {
    marginTop: 18,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.badBg,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: '#f1cbc6',
  },
  errorText: {
    flex: 1,
    fontSize: 13.5,
    lineHeight: 19,
    color: colors.badText,
    fontWeight: '500',
  },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.goodBg,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: '#cae4cf',
  },
  successText: {
    flex: 1,
    fontSize: 13.5,
    lineHeight: 19,
    color: colors.goodText,
    fontWeight: '500',
  },
  detailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.bg,
    gap: 12,
  },
  iconCircleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconCirclePressed: {
    backgroundColor: colors.surfaceWarm,
  },
  detailHeaderCenter: {
    flex: 1,
  },
  detailHeaderTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.ink,
    letterSpacing: -0.2,
  },
  detailHeaderSub: {
    fontSize: 12.5,
    color: colors.inkMuted,
    marginTop: 1,
  },
  detailHeaderRight: {
    minWidth: 38,
    alignItems: 'flex-end',
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: 16,
  },
  infoLabel: {
    fontSize: 14,
    color: colors.inkSecondary,
    flexShrink: 0,
  },
  infoValue: {
    fontSize: 14,
    color: colors.ink,
    fontWeight: '500',
    textAlign: 'right',
    flex: 1,
  },
  infoValueStrong: {
    fontWeight: '700',
    fontSize: 15,
  },
  infoValueAccent: {
    fontWeight: '700',
    fontSize: 15,
    color: colors.primary,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  pillDefault: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
  },
  pillSelected: {
    backgroundColor: colors.ink,
    borderColor: colors.ink,
  },
  pillText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: colors.inkSecondary,
  },
  pillTextSelected: {
    color: colors.white,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: radius.md,
    minHeight: 48,
  },
  primaryBtnText: {
    color: colors.white,
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.1,
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    paddingHorizontal: 18,
    borderRadius: radius.md,
    borderWidth: 1,
    minHeight: 46,
  },
  secondaryBtnText: {
    fontSize: 14.5,
    fontWeight: '600',
  },
  pressedOpacity: {
    opacity: 0.72,
  },
  pressedScale: {
    opacity: 0.88,
  },
  disabledBtn: {
    opacity: 0.5,
  },
  hostCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    ...cardShadow,
  },
  hostAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hostAvatarText: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.primary,
  },
  hostMeta: {
    flex: 1,
  },
  hostName: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.ink,
  },
  hostSub: {
    fontSize: 12.5,
    color: colors.inkMuted,
    marginTop: 2,
  },
  hostMessageBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
  },
  hostMessageText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: colors.primary,
  },
});
