import { stripeCheckout } from '../client';
import React, { useEffect, useState } from 'react';
import {
  Linking,
  Modal,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { date, money } from '../shared';
import {
  DetailHeader,
  ErrorBanner,
  InfoRow,
  PrimaryButton,
  PropertyPhoto,
  SecondaryButton,
  StatusBadge,
  SuccessBanner,
} from './components';
import { cardShadow, colors, radius } from './theme';
import {
  agencyDue,
  CheckStatus,
  errorMessage,
  guestPaymentState,
  PaymentCharge,
  PaymentReceipt,
  RentalProperty,
  roundMoney,
} from './types';

interface PaymentDetailModalProps {
  payment: PaymentCharge | null;
  property?: RentalProperty;
  checkStatus: CheckStatus[];
  today: string;
  isDemo: boolean;
  stripeEnabled: boolean;
  busy: boolean;
  mutate: (path: string, body: object) => Promise<any>;
  message: (propertyId: string, to: string, name: string) => void;
  onClose: () => void;
}

export function PaymentDetailModal({
  payment,
  property,
  checkStatus,
  today,
  isDemo,
  stripeEnabled,
  busy,
  mutate,
  message,
  onClose,
}: PaymentDetailModalProps) {
  const [error, setError] = useState<string>('');
  const [notice, setNotice] = useState<string>('');

  useEffect(() => {
    setError('');
    setNotice('');
  }, [payment?.payment_id]);

  if (!payment) return null;

  const stateLabel = guestPaymentState(payment, today);
  const due = roundMoney(payment.resident_due);
  const yourShare = roundMoney(Number(payment.amount || 0) - Number(payment.assistance || 0));
  const held = roundMoney(
    (payment.receipts || []).reduce((acc: number, r: PaymentReceipt) => acc + Number(r.amount || 0), 0),
  );
  const checks = checkStatus.filter((c: CheckStatus) => c.payment_id === payment.payment_id);
  const chargeTitle = payment.carried ? 'Prior rent' : payment.payment_type;

  async function handleSimulatePay() {
    if (!payment) return;
    setError('');
    setNotice('');
    try {
      await mutate('pay', {
        property: payment.property_id,
        id: payment.payment_id,
        method: 'Simulation',
        revision: payment.revision,
      });
      setNotice('Demo payment recorded.');
    } catch (err: unknown) {
      setError(errorMessage(err));
    }
  }

  async function handleStripeCheckout() {
    if (!payment) return;
    setError('');
    setNotice('');
    try {
      const res: any = await mutate('checkout', {
        property: payment.property_id,
        id: payment.payment_id,
      });
      const url = typeof res?.url === 'string' ? res.url : '';
      if (!stripeCheckout(url)) throw Error('Unexpected checkout address. Refresh your payments.');
      await Linking.openURL(url);
      setNotice('Stripe checkout opened in your browser.');
    } catch (err: unknown) {
      const msg = errorMessage(err);
      if (/unavailable/i.test(msg)) {
        setError(
          'Online card checkout is not enabled for this host yet. Message your host to arrange payment.',
        );
      } else {
        setError(msg);
      }
    }
  }

  return (
    <Modal
      visible={Boolean(payment)}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.safe}>
        <DetailHeader
          title="Payment details"
          subtitle={property?.name || chargeTitle}
          onBack={onClose}
          right={<StatusBadge label={stateLabel} />}
        />

        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={styles.heroCard}>
            <View style={styles.heroTop}>
              <PropertyPhoto property={property} style={styles.thumb} iconSize={20} />
              <View style={styles.heroMeta}>
                <Text style={styles.heroProperty} numberOfLines={1}>
                  {property?.name || 'Rental home'}
                </Text>
                <Text style={styles.heroSub}>
                  {chargeTitle} · Due {date(payment.payment_date)}
                </Text>
              </View>
            </View>

            <View style={styles.amountBlock}>
              <Text style={styles.amountLabel}>
                {due > 0 ? 'Your balance due' : 'Balance settled'}
              </Text>
              <Text style={styles.amountValue}>{money(due > 0 ? due : yourShare)}</Text>
            </View>
          </View>

          {payment.carried ? (
            <View style={styles.infoBox}>
              <Ionicons name="information-circle-outline" size={18} color={colors.infoText} />
              <Text style={styles.infoBoxText}>
                Balance brought forward from the previous ledger. Amounts below show the
                unpaid portion at import and subsequent activity in Glen.
              </Text>
            </View>
          ) : null}

          <ErrorBanner message={error} onDismiss={() => setError('')} />
          <SuccessBanner message={notice} onDismiss={() => setNotice('')} />

          {due > 0 ? (
            <View style={styles.actionCard}>
              {payment.payment_status === 'CHECKOUT' ? (
                <>
                  <View style={styles.checkoutNote}>
                    <Ionicons name="time-outline" size={18} color={colors.infoText} />
                    <Text style={styles.checkoutNoteText}>
                      Awaiting Stripe confirmation or session expiry.
                    </Text>
                  </View>
                  {stripeEnabled ? (
                    <PrimaryButton
                      label="Resume Stripe checkout"
                      icon="open-outline"
                      onPress={handleStripeCheckout}
                      loading={busy}
                    />
                  ) : null}
                </>
              ) : stripeEnabled ? (
                <PrimaryButton
                  label={`Pay ${money(due)} with Stripe`}
                  icon="card-outline"
                  onPress={handleStripeCheckout}
                  loading={busy}
                />
              ) : isDemo ? (
                <>
                  <View style={styles.demoNote}>
                    <Ionicons name="sparkles-outline" size={17} color={colors.primary} />
                    <Text style={styles.demoNoteText}>
                      Demo only. Simulated payment — no real money will move.
                    </Text>
                  </View>
                  <PrimaryButton
                    label={`Simulate payment · ${money(due)}`}
                    icon="card-outline"
                    onPress={handleSimulatePay}
                    loading={busy}
                  />
                </>
              ) : (
                <View style={styles.checkoutNote}>
                  <Ionicons name="chatbubble-ellipses-outline" size={18} color={colors.infoText} />
                  <Text style={styles.checkoutNoteText}>
                    Contact your host to arrange payment for this balance.
                  </Text>
                </View>
              )}
            </View>
          ) : null}

          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Charge breakdown</Text>
            <InfoRow
              label={payment.carried ? 'Opening balance' : 'Total charge'}
              value={money(payment.amount)}
            />
            {payment.payment_type === 'Deposit' ? (
              <InfoRow label="Deposit held" value={money(held)} />
            ) : null}
            <InfoRow label="Your share" value={money(yourShare)} />
            {Number(payment.prepaid || 0) > 0 ? (
              <InfoRow label="Prepaid before import" value={money(payment.prepaid)} />
            ) : null}
            <InfoRow label="You paid" value={money(payment.resident_paid)} />
            <InfoRow
              label="You owe"
              value={money(due)}
              emphasize={due > 0 ? 'accent' : 'strong'}
            />
            {Number(payment.assistance || 0) > 0 ? (
              <>
                <InfoRow
                  label={payment.authority || 'Housing assistance'}
                  value={money(payment.assistance)}
                />
                <InfoRow label="Agency cleared" value={money(payment.agency_paid)} />
                {Number(payment.pending_check || 0) > 0 ? (
                  <InfoRow label="Checks pending" value={money(payment.pending_check)} />
                ) : null}
                <InfoRow label="Agency remaining" value={money(agencyDue(payment))} />
              </>
            ) : null}
          </View>

          {checks.length > 0 ? (
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>Housing assistance checks</Text>
              {checks.map((c: CheckStatus, idx: number) => {
                const milestone = c.returned
                  ? `Returned ${date(c.returned)}`
                  : c.cleared
                    ? `Cleared ${date(c.cleared)}`
                    : c.deposited
                      ? `Deposited ${date(c.deposited)}`
                      : `Received ${date(c.received)}`;
                return (
                  <View key={`${c.payment_id}-${idx}`} style={styles.checkRow}>
                    <View style={styles.checkMeta}>
                      <Text style={styles.checkAmount}>{money(c.amount)}</Text>
                      <Text style={styles.checkSub}>{milestone}</Text>
                    </View>
                    <StatusBadge
                      label={
                        c.returned
                          ? 'Returned'
                          : c.cleared
                            ? 'Cleared'
                            : c.deposited
                              ? 'Deposited'
                              : 'Received'
                      }
                    />
                  </View>
                );
              })}
            </View>
          ) : null}

          {payment.receipts && payment.receipts.length > 0 ? (
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>Payment history</Text>
              {payment.receipts.map((r: PaymentReceipt) => (
                <View key={r.id} style={styles.receiptRow}>
                  <View style={styles.receiptIcon}>
                    <Ionicons name="receipt-outline" size={16} color={colors.primary} />
                  </View>
                  <View style={styles.receiptBody}>
                    <Text style={styles.receiptTitle}>
                      {r.kind} · {r.method}
                    </Text>
                    <Text style={styles.receiptSub}>
                      {date(r.posted)}
                      {r.reversed ? ' · Reversed' : ''}
                    </Text>
                  </View>
                  <Text style={styles.receiptAmount}>{money(r.amount)}</Text>
                </View>
              ))}
            </View>
          ) : null}

          {property ? (
            <SecondaryButton
              label={`Message ${property.owner || 'host'}`}
              icon="chatbubble-outline"
              onPress={() => {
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
  heroCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 18,
    gap: 16,
    ...cardShadow,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  thumb: {
    width: 50,
    height: 50,
    borderRadius: radius.md,
  },
  heroMeta: {
    flex: 1,
  },
  heroProperty: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.ink,
  },
  heroSub: {
    fontSize: 13.5,
    color: colors.inkSecondary,
    marginTop: 2,
  },
  amountBlock: {
    backgroundColor: colors.surfaceWarm,
    borderRadius: radius.md,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  amountLabel: {
    fontSize: 12.5,
    fontWeight: '600',
    color: colors.inkMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  amountValue: {
    fontSize: 30,
    fontWeight: '800',
    color: colors.ink,
    marginTop: 4,
    letterSpacing: -0.6,
  },
  infoBox: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: colors.infoBg,
    borderRadius: radius.md,
    padding: 14,
  },
  infoBoxText: {
    flex: 1,
    fontSize: 13.5,
    lineHeight: 19,
    color: colors.infoText,
  },
  actionCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    gap: 12,
    ...cardShadow,
  },
  checkoutNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.infoBg,
    padding: 12,
    borderRadius: radius.md,
  },
  checkoutNoteText: {
    flex: 1,
    fontSize: 13.5,
    color: colors.infoText,
    fontWeight: '500',
  },
  demoNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.primarySoft,
    padding: 12,
    borderRadius: radius.md,
  },
  demoNoteText: {
    flex: 1,
    fontSize: 13,
    color: colors.primary,
    fontWeight: '500',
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
    fontSize: 15,
    fontWeight: '700',
    color: colors.ink,
    marginBottom: 8,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  checkMeta: {
    flex: 1,
  },
  checkAmount: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.ink,
  },
  checkSub: {
    fontSize: 13,
    color: colors.inkSecondary,
    marginTop: 2,
  },
  receiptRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  receiptIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  receiptBody: {
    flex: 1,
  },
  receiptTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.ink,
  },
  receiptSub: {
    fontSize: 12.5,
    color: colors.inkMuted,
    marginTop: 2,
  },
  receiptAmount: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.ink,
  },
});
