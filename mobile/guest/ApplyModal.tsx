import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { date, money } from '../shared';
import {
  DetailHeader,
  ErrorBanner,
  PrimaryButton,
  PropertyPhoto,
} from './components';
import { cardShadow, colors, radius } from './theme';
import {
  addDaysISO,
  errorMessage,
  firstOfNextMonthISO,
  isValidISODate,
  RentalProperty,
  UserProfile,
} from './types';

interface ApplyModalProps {
  property: RentalProperty | null;
  me: UserProfile;
  today: string;
  busy: boolean;
  mutate: (path: string, body: object) => Promise<any>;
  onClose: () => void;
  onSubmitted: (propertyName: string) => void;
}

export function ApplyModal({
  property,
  me,
  today,
  busy,
  mutate,
  onClose,
  onSubmitted,
}: ApplyModalProps) {
  const [phone, setPhone] = useState<string>(me.phone_number || '');
  const [move, setMove] = useState<string>(today);
  const [history, setHistory] = useState<string>('');
  const [employment, setEmployment] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [error, setError] = useState<string>('');

  useEffect(() => {
    if (property) {
      setPhone(me.phone_number || '');
      setMove(firstOfNextMonthISO(today));
      setHistory('');
      setEmployment('');
      setNotes('');
      setError('');
    }
  }, [property?.property_id, me.phone_number, today]);

  if (!property) return null;

  const quickDates: Array<{ label: string; value: string }> = [
    { label: 'Today', value: today },
    { label: '+14 days', value: addDaysISO(today, 14) },
    { label: '1st next mo', value: firstOfNextMonthISO(today) },
    { label: '+30 days', value: addDaysISO(today, 30) },
  ];

  async function handleSubmit() {
    if (!property) return;
    setError('');
    const trimmedPhone = phone.trim();
    const trimmedMove = move.trim();
    const trimmedHistory = history.trim();
    const trimmedEmployment = employment.trim();

    if (!trimmedPhone) {
      setError('Enter your phone number so the host can reach you.');
      return;
    }
    if (!isValidISODate(trimmedMove) || trimmedMove < today) {
      setError(`Enter a move-in date on or after ${today} (YYYY-MM-DD).`);
      return;
    }
    if (!trimmedHistory) {
      setError('Include your recent rental history.');
      return;
    }
    if (!trimmedEmployment) {
      setError('Include your current employment or income details.');
      return;
    }

    try {
      await mutate('apply', {
        property: property.property_id,
        phone: trimmedPhone,
        move: trimmedMove,
        history: trimmedHistory,
        employment: trimmedEmployment,
        notes: notes.trim(),
      });
      onSubmitted(property.name);
    } catch (err: unknown) {
      setError(errorMessage(err));
    }
  }

  return (
    <Modal
      visible={Boolean(property)}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.safe}>
        <DetailHeader
          title="Apply for rental"
          subtitle={property.name}
          onBack={onClose}
        />
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            contentContainerStyle={styles.scroll}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.previewCard}>
              <PropertyPhoto property={property} style={styles.previewPhoto} iconSize={22} />
              <View style={styles.previewBody}>
                <Text style={styles.previewTitle} numberOfLines={1}>
                  {property.name}
                </Text>
                <Text style={styles.previewSub} numberOfLines={1}>
                  {property.address_line1}, {property.city}
                </Text>
                <Text style={styles.previewPrice}>
                  {money(property.rent_amount)}
                  <Text style={styles.previewPriceUnit}> / month</Text>
                </Text>
              </View>
            </View>

            <View style={styles.applicantStrip}>
              <Text style={styles.applicantLabel}>Applying as</Text>
              <Text style={styles.applicantValue}>
                {me.name} · {me.email}
              </Text>
            </View>

            <ErrorBanner message={error} onDismiss={() => setError('')} />

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Phone number *</Text>
              <TextInput
                style={styles.input}
                value={phone}
                onChangeText={setPhone}
                placeholder="(555) 123-4567"
                placeholderTextColor={colors.inkMuted}
                keyboardType="phone-pad"
                autoComplete="tel"
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Preferred move-in date *</Text>
              <TextInput
                style={styles.input}
                value={move}
                onChangeText={setMove}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={colors.inkMuted}
                autoCapitalize="none"
                autoCorrect={false}
              />
              <Text style={styles.helper}>
                {isValidISODate(move) ? `Selected: ${date(move)}` : 'Use YYYY-MM-DD format'}
              </Text>
              <View style={styles.quickRow}>
                {quickDates.map((opt: { label: string; value: string }) => {
                  const active = move === opt.value;
                  return (
                    <Pressable
                      key={opt.label}
                      onPress={() => setMove(opt.value)}
                      style={[styles.quickChip, active && styles.quickChipActive]}
                    >
                      <Text
                        style={[
                          styles.quickChipText,
                          active && styles.quickChipTextActive,
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Rental history *</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                value={history}
                onChangeText={setHistory}
                placeholder="Current address, length of stay, and previous landlord reference"
                placeholderTextColor={colors.inkMuted}
                multiline
                textAlignVertical="top"
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Employment & income *</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                value={employment}
                onChangeText={setEmployment}
                placeholder="Employer, role, and approximate monthly income or voucher"
                placeholderTextColor={colors.inkMuted}
                multiline
                textAlignVertical="top"
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Message to host (optional)</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                value={notes}
                onChangeText={setNotes}
                placeholder="Introduce yourself, household members, or questions for the host"
                placeholderTextColor={colors.inkMuted}
                multiline
                textAlignVertical="top"
              />
            </View>

            <View style={styles.submitWrap}>
              <PrimaryButton
                label="Submit application"
                onPress={handleSubmit}
                loading={busy}
                icon="checkmark-circle-outline"
              />
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  flex: {
    flex: 1,
  },
  scroll: {
    padding: 20,
    gap: 16,
    paddingBottom: 40,
  },
  previewCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    ...cardShadow,
  },
  previewPhoto: {
    width: 68,
    height: 68,
    borderRadius: radius.md,
  },
  previewBody: {
    flex: 1,
  },
  previewTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.ink,
  },
  previewSub: {
    fontSize: 13,
    color: colors.inkSecondary,
    marginTop: 2,
  },
  previewPrice: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.primary,
    marginTop: 4,
  },
  previewPriceUnit: {
    fontSize: 13,
    fontWeight: '500',
    color: colors.inkMuted,
  },
  applicantStrip: {
    backgroundColor: colors.surfaceWarm,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: colors.border,
  },
  applicantLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    color: colors.inkMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  applicantValue: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.ink,
    marginTop: 2,
  },
  fieldGroup: {
    gap: 7,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.ink,
  },
  input: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: colors.ink,
  },
  textArea: {
    minHeight: 88,
    paddingTop: 12,
  },
  helper: {
    fontSize: 12.5,
    color: colors.inkMuted,
  },
  quickRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 2,
  },
  quickChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceWarm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  quickChipActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primaryBorder,
  },
  quickChipText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: colors.inkSecondary,
  },
  quickChipTextActive: {
    color: colors.primary,
  },
  submitWrap: {
    marginTop: 8,
  },
});
