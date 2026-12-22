import React, { useCallback, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ScreenProps } from '../shared';
import { ApplicationDetailModal } from './ApplicationDetailModal';
import { ApplyModal } from './ApplyModal';
import { ExploreTab } from './ExploreTab';
import { MyHomeTab } from './MyHomeTab';
import { PaymentDetailModal } from './PaymentDetailModal';
import { PaymentsTab } from './PaymentsTab';
import { colors } from './theme';
import {
  Application,
  CheckStatus,
  GlenState,
  Lease,
  PaymentCharge,
  RentalProperty,
  RepairRequest,
  UserProfile,
} from './types';

export default function GuestScreens({
  tab,
  data,
  mutate,
  busy,
  message,
}: ScreenProps) {
  const state = (data || {}) as Partial<GlenState>;
  const me: UserProfile = state.me?.[0] || {
    user_id: '',
    name: 'Guest',
    email: '',
    today: new Date().toISOString().slice(0, 10),
  };
  const userId = me.user_id;
  const today = me.today || new Date().toISOString().slice(0, 10);
  const stripeEnabled = Boolean(state.config?.stripe);
  const isDemo = Boolean(
    state.config?.demo ?? (me.email && me.email.endsWith('@demo.glen.invalid')),
  );

  const allProperties: RentalProperty[] = useMemo(
    () => (Array.isArray(state.properties) ? state.properties : []),
    [state.properties],
  );

  const propertyMap = useMemo<Map<string, RentalProperty>>(() => {
    const map = new Map<string, RentalProperty>();
    for (const p of allProperties) {
      map.set(p.property_id, p);
    }
    return map;
  }, [allProperties]);

  const propertyFor = useCallback(
    (propertyId: string): RentalProperty | undefined => propertyMap.get(propertyId),
    [propertyMap],
  );

  const listings = useMemo<RentalProperty[]>(
    () =>
      allProperties.filter(
        (p: RentalProperty) => p.host_id !== userId && p.is_available && !p.booked,
      ),
    [allProperties, userId],
  );

  const applications = useMemo<Application[]>(
    () =>
      (Array.isArray(state.applications) ? state.applications : []).filter(
        (a: Application) => a.guest_id === userId,
      ),
    [state.applications, userId],
  );

  const leases = useMemo<Lease[]>(
    () =>
      (Array.isArray(state.leases) ? state.leases : []).filter(
        (l: Lease) => l.guest_id === userId,
      ),
    [state.leases, userId],
  );

  const charges = useMemo<PaymentCharge[]>(
    () =>
      (Array.isArray(state.payments) ? state.payments : []).filter(
        (p: PaymentCharge) => p.guest_id === userId,
      ),
    [state.payments, userId],
  );

  const checkStatus = useMemo<CheckStatus[]>(
    () => (Array.isArray(state.checkStatus) ? state.checkStatus : []),
    [state.checkStatus],
  );

  const repairs = useMemo<RepairRequest[]>(
    () =>
      (Array.isArray(state.repairs) ? state.repairs : []).filter(
        (r: RepairRequest) => r.reporter === userId && r.host_id !== userId,
      ),
    [state.repairs, userId],
  );

  const [applyProperty, setApplyProperty] = useState<RentalProperty | null>(null);
  const [selectedPaymentId, setSelectedPaymentId] = useState<string | null>(null);
  const [banner, setBanner] = useState<string>('');
  const [selectedAppId, setSelectedAppId] = useState<string | null>(null);

  const selectedPayment = useMemo<PaymentCharge | null>(() => {
    if (!selectedPaymentId) return null;
    return charges.find((c: PaymentCharge) => c.payment_id === selectedPaymentId) || null;
  }, [charges, selectedPaymentId]);

  const selectedApplication = useMemo<Application | null>(() => {
    if (!selectedAppId) return null;
    return applications.find((a: Application) => a.application_id === selectedAppId) || null;
  }, [applications, selectedAppId]);

  return (
    <View style={styles.container}>
      {tab === 'My home' ? (
        <MyHomeTab
          leases={leases}
          applications={applications}
          repairs={repairs}
          charges={charges}
          today={today}
          busy={busy}
          propertyFor={propertyFor}
          mutate={mutate}
          message={message}
          onSelectPayment={(charge: PaymentCharge) => setSelectedPaymentId(charge.payment_id)}
          onSelectApplication={(application: Application) =>
            setSelectedAppId(application.application_id)
          }
          banner={banner}
          onDismissBanner={() => setBanner('')}
        />
      ) : tab === 'Payments' ? (
        <PaymentsTab
          charges={charges}
          today={today}
          propertyFor={propertyFor}
          onSelectPayment={(charge: PaymentCharge) => setSelectedPaymentId(charge.payment_id)}
        />
      ) : (
        <ExploreTab
          listings={listings}
          applications={applications}
          message={message}
          onApply={(property: RentalProperty) => setApplyProperty(property)}
          onViewApplication={(application: Application) =>
            setSelectedAppId(application.application_id)
          }
          banner={banner}
          onDismissBanner={() => setBanner('')}
        />
      )}

      <ApplyModal
        property={applyProperty}
        me={me}
        today={today}
        busy={busy}
        mutate={mutate}
        onClose={() => setApplyProperty(null)}
        onSubmitted={(propertyName: string) => {
          setApplyProperty(null);
          setBanner(`Application submitted for ${propertyName}.`);
        }}
      />

      <PaymentDetailModal
        payment={selectedPayment}
        property={selectedPayment ? propertyFor(selectedPayment.property_id) : undefined}
        checkStatus={checkStatus}
        today={today}
        isDemo={isDemo}
        stripeEnabled={stripeEnabled}
        busy={busy}
        mutate={mutate}
        message={message}
        onClose={() => setSelectedPaymentId(null)}
      />

      <ApplicationDetailModal
        application={selectedApplication}
        property={
          selectedApplication ? propertyFor(selectedApplication.property_id) : undefined
        }
        busy={busy}
        mutate={mutate}
        message={message}
        onReapply={(property: RentalProperty) => setApplyProperty(property)}
        onWithdrawn={(propertyName: string) => {
          setSelectedAppId(null);
          setBanner(`Application for ${propertyName} withdrawn.`);
        }}
        onClose={() => setSelectedAppId(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
});
