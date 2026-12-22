import React, { useEffect, useState } from 'react';
import {
  Modal,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { date, money } from '../shared';
import {
  DetailHeader,
  ErrorBanner,
  HostRow,
  InfoRow,
  PrimaryButton,
  PropertyPhoto,
  SecondaryButton,
  StatusBadge,
} from './components';
import { cardShadow, colors, radius } from './theme';
import { Application, errorMessage, RentalProperty } from './types';

interface ApplicationDetailModalProps {
  application: Application | null;
  property?: RentalProperty;
  busy: boolean;
  mutate: (path: string, body: object) => Promise<any>;
  message: (propertyId: string, to: string, name: string) => void;
  onReapply: (property: RentalProperty) => void;
  onWithdrawn: (propertyName: string) => void;
  onClose: () => void;
}

export function ApplicationDetailModal({
  application,
  property,
  busy,
  mutate,
  message,
  onReapply,
  onWithdrawn,
  onClose,
}: ApplicationDetailModalProps) {
  const [confirmWithdraw, setConfirmWithdraw] = useState<boolean>(false);
  const [error, setError] = useState<string>('');

  useEffect(() => {
    setConfirmWithdraw(false);
    setError('');
  }, [application?.application_id]);

  if (!application) return null;

  const statusLabel =
    application.status.charAt(0).toUpperCase() + application.status.slice(1).toLowerCase();

  async function handleWithdraw() {
    if (!application) return;
    setError('');
    try {
      await mutate('decision', {
        property: application.property_id,
        id: application.application_id,
        status: 'WITHDRAWN',
      });
      setConfirmWithdraw(false);
      onWithdrawn(property?.name || 'this home');
    } catch (err: unknown) {
      setError(errorMessage(err));
    }
  }

  return (
    <Modal
      visible={Boolean(application)}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.safe}>
        <DetailHeader
          title="Application"
          subtitle={property?.name}
          onBack={onClose}
          right={<StatusBadge label={statusLabel} />}
        />
        <ScrollView contentContainerStyle={styles.scroll}>
          {property ? (
            <View style={styles.previewStrip}>
              <PropertyPhoto property={property} style={styles.thumb} iconSize={20} />
              <View style={styles.previewBody}>
                <Text style={styles.previewTitle}>{property.name}</Text>
                <Text style={styles.previewSub}>
                  {property.address_line1}, {property.city}
                </Text>
                <Text style={styles.previewMeta}>{money(property.rent_amount)} / month</Text>
              </View>
            </View>
          ) : null}

          <ErrorBanner message={error} onDismiss={() => setError('')} />

          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Submitted details</Text>
            <InfoRow label="Applicant" value={application.name} />
            <InfoRow label="Email" value={application.email} />
            <InfoRow label="Phone" value={application.personal_info?.phone} />
            <InfoRow label="Submitted" value={date(application.submitted_at)} />
            <InfoRow label="Move-in date" value={date(application.personal_info?.move)} />
            <InfoRow label="Rental history" value={application.rental_history} />
            <InfoRow label="Employment" value={application.employment_details} />
            {application.personal_info?.notes ? (
              <InfoRow label="Notes" value={application.personal_info.notes} />
            ) : null}
          </View>

          {application.status === 'PENDING' ? (
            confirmWithdraw ? (
              <View style={styles.confirmBox}>
                <Text style={styles.confirmTitle}>Withdraw this application?</Text>
                <Text style={styles.confirmBody}>
                  Your host will be notified. You can apply again later if the home is still
                  available.
                </Text>
                <View style={styles.confirmRow}>
                  <View style={styles.half}>
                    <SecondaryButton
                      label="Keep it"
                      onPress={() => setConfirmWithdraw(false)}
                      disabled={busy}
                    />
                  </View>
                  <View style={styles.half}>
                    <PrimaryButton
                      label="Confirm withdraw"
                      variant="danger"
                      loading={busy}
                      onPress={handleWithdraw}
                    />
                  </View>
                </View>
              </View>
            ) : (
              <SecondaryButton
                label="Withdraw application"
                icon="close-circle-outline"
                tone="danger"
                onPress={() => setConfirmWithdraw(true)}
              />
            )
          ) : null}

          {application.status === 'WITHDRAWN' &&
          property &&
          property.is_available &&
          !property.booked ? (
            <PrimaryButton
              label="Apply again"
              icon="checkmark-circle-outline"
              onPress={() => {
                onClose();
                onReapply(property);
              }}
            />
          ) : null}

          {property ? (
            <HostRow
              hostName={property.owner}
              subtitle="Contact host about your application"
              onMessage={() => {
                onClose();
                message(property.property_id, property.host_id, property.owner || 'Host');
              }}
            />
          ) : null}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  scroll: {
    padding: 20,
    gap: 16,
    paddingBottom: 40,
  },
  previewStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    ...cardShadow,
  },
  thumb: {
    width: 54,
    height: 54,
    borderRadius: radius.md,
  },
  previewBody: {
    flex: 1,
  },
  previewTitle: {
    fontSize: 15.5,
    fontWeight: '700',
    color: colors.ink,
  },
  previewSub: {
    fontSize: 13,
    color: colors.inkSecondary,
    marginTop: 2,
  },
  previewMeta: {
    fontSize: 12.5,
    fontWeight: '600',
    color: colors.inkMuted,
    marginTop: 3,
  },
  sectionCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 18,
    ...cardShadow,
  },
  sectionTitle: {
    fontSize: 15.5,
    fontWeight: '700',
    color: colors.ink,
    marginBottom: 8,
  },
  confirmBox: {
    backgroundColor: '#fdf6f5',
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: '#ecc7c3',
    padding: 16,
    gap: 10,
  },
  confirmTitle: {
    fontSize: 15.5,
    fontWeight: '700',
    color: colors.badText,
  },
  confirmBody: {
    fontSize: 13.5,
    lineHeight: 19,
    color: colors.inkSecondary,
  },
  confirmRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  half: {
    flex: 1,
  },
});
