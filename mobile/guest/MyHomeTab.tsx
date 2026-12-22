import React, { useMemo, useState } from 'react';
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
import { Ionicons } from '@expo/vector-icons';
import { date, money } from '../shared';
import {
  DetailHeader,
  EmptyState,
  ErrorBanner,
  FilterPill,
  HostRow,
  InfoRow,
  PrimaryButton,
  PropertyPhoto,
  repairIcon,
  SecondaryButton,
  StatusBadge,
  SuccessBanner,
} from './components';
import { cardShadow, colors, radius } from './theme';
import {
  Application,
  errorMessage,
  guestPaymentState,
  isLeaseExpiring,
  Lease,
  leaseState,
  PaymentCharge,
  RentalProperty,
  RepairRequest,
} from './types';

type SectionKey = 'Leases' | 'Applications' | 'Maintenance';
type LeaseFilter = 'All' | 'Active' | 'Upcoming' | 'Expiring' | 'Expired';
type AppFilter = 'All' | 'Pending' | 'Approved' | 'Rejected' | 'Withdrawn';
type RepairFilter = 'All' | 'Open' | 'Resolved';
type Priority = 'Normal' | 'Urgent' | 'Low';

interface MyHomeTabProps {
  leases: Lease[];
  applications: Application[];
  repairs: RepairRequest[];
  charges: PaymentCharge[];
  today: string;
  busy: boolean;
  propertyFor: (propertyId: string) => RentalProperty | undefined;
  mutate: (path: string, body: object) => Promise<any>;
  message: (propertyId: string, to: string, name: string) => void;
  onSelectPayment: (charge: PaymentCharge) => void;
  onSelectApplication: (application: Application) => void;
  banner: string;
  onDismissBanner: () => void;
}

const LEASE_FILTERS: LeaseFilter[] = ['All', 'Active', 'Upcoming', 'Expiring', 'Expired'];
const APP_FILTERS: AppFilter[] = ['All', 'Pending', 'Approved', 'Rejected', 'Withdrawn'];
const REPAIR_FILTERS: RepairFilter[] = ['All', 'Open', 'Resolved'];
const PRIORITIES: Priority[] = ['Normal', 'Urgent', 'Low'];

export function MyHomeTab({
  leases,
  applications,
  repairs,
  charges,
  today,
  busy,
  propertyFor,
  mutate,
  message,
  onSelectPayment,
  onSelectApplication,
  banner: externalBanner,
  onDismissBanner: onDismissExternalBanner,
}: MyHomeTabProps) {
  const [section, setSection] = useState<SectionKey>(() =>
    leases.length > 0 ? 'Leases' : applications.length > 0 ? 'Applications' : 'Leases',
  );
  const [leaseFilter, setLeaseFilter] = useState<LeaseFilter>('All');
  const [appFilter, setAppFilter] = useState<AppFilter>('All');
  const [repairFilter, setRepairFilter] = useState<RepairFilter>('All');

  const [selectedLeaseId, setSelectedLeaseId] = useState<string | null>(null);
  const [selectedRepairId, setSelectedRepairId] = useState<string | null>(null);

  const [newRepairOpen, setNewRepairOpen] = useState<boolean>(false);
  const [repairPropertyId, setRepairPropertyId] = useState<string>('');
  const [repairTitle, setRepairTitle] = useState<string>('');
  const [repairPriority, setRepairPriority] = useState<Priority>('Normal');
  const [repairNotes, setRepairNotes] = useState<string>('');

  const [modalError, setModalError] = useState<string>('');
  const [localBanner, setLocalBanner] = useState<string>('');
  const activeBanner = localBanner || externalBanner;

  const activeLeases = useMemo<Lease[]>(
    () => leases.filter((l: Lease) => leaseState(l, today) === 'Active'),
    [leases, today],
  );

  const primaryLease = useMemo<Lease | undefined>(() => {
    const active = activeLeases[0];
    if (active) return active;
    return leases.find((l: Lease) => leaseState(l, today) === 'Upcoming');
  }, [activeLeases, leases, today]);

  const filteredLeases = useMemo<Lease[]>(() => {
    return leases.filter((l: Lease) => {
      const st = leaseState(l, today);
      if (leaseFilter === 'All') return true;
      if (leaseFilter === 'Expiring') return isLeaseExpiring(l, today);
      return st === leaseFilter;
    });
  }, [leases, leaseFilter, today]);

  const filteredApps = useMemo<Application[]>(() => {
    return applications.filter((a: Application) => {
      if (appFilter === 'All') return true;
      return a.status.toUpperCase() === appFilter.toUpperCase();
    });
  }, [applications, appFilter]);

  const filteredRepairs = useMemo<RepairRequest[]>(() => {
    return repairs.filter((r: RepairRequest) => {
      if (repairFilter === 'All') return true;
      if (repairFilter === 'Open') return r.status !== 'Resolved';
      return r.status === 'Resolved';
    });
  }, [repairs, repairFilter]);

  const selectedLease = useMemo<Lease | null>(
    () => leases.find((l: Lease) => l.lease_id === selectedLeaseId) || null,
    [leases, selectedLeaseId],
  );

  const selectedRepair = useMemo<RepairRequest | null>(
    () => repairs.find((r: RepairRequest) => r.id === selectedRepairId) || null,
    [repairs, selectedRepairId],
  );

  const openRepairCount = repairs.filter((r: RepairRequest) => r.status !== 'Resolved').length;

  function openNewRepair(preferredPropertyId?: string) {
    const fallbackId = preferredPropertyId || activeLeases[0]?.property_id || '';
    setRepairPropertyId(fallbackId);
    setRepairTitle('');
    setRepairPriority('Normal');
    setRepairNotes('');
    setModalError('');
    setNewRepairOpen(true);
  }

  async function handleSubmitRepair() {
    setModalError('');
    const title = repairTitle.trim();
    if (!repairPropertyId) {
      setModalError('Choose a home with an active lease.');
      return;
    }
    if (!title) {
      setModalError('Describe the maintenance issue.');
      return;
    }
    try {
      await mutate('repair', {
        property: repairPropertyId,
        title,
        priority: repairPriority,
        notes: repairNotes.trim(),
      });
      setNewRepairOpen(false);
      setSection('Maintenance');
      setLocalBanner('Maintenance request sent to your host.');
    } catch (err: unknown) {
      setModalError(errorMessage(err));
    }
  }

  const primaryProp = primaryLease ? propertyFor(primaryLease.property_id) : undefined;
  const selectedLeaseProp = selectedLease ? propertyFor(selectedLease.property_id) : undefined;
  const selectedLeaseCharges = selectedLease
    ? [...charges.filter((c: PaymentCharge) => c.lease_id === selectedLease.lease_id)].reverse()
    : [];
  const selectedRepairProp = selectedRepair ? propertyFor(selectedRepair.property_id) : undefined;

  return (
    <View style={styles.root}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerBlock}>
          <Text style={styles.pageTitle}>My home</Text>
          <Text style={styles.pageSub}>
            {activeLeases.length} active {activeLeases.length === 1 ? 'lease' : 'leases'} ·{' '}
            {applications.length} {applications.length === 1 ? 'application' : 'applications'} ·{' '}
            {openRepairCount} open {openRepairCount === 1 ? 'request' : 'requests'}
          </Text>
        </View>

        {activeBanner ? (
          <View style={styles.bannerWrap}>
            <SuccessBanner
              message={activeBanner}
              onDismiss={() => {
                setLocalBanner('');
                onDismissExternalBanner();
              }}
            />
          </View>
        ) : null}

        {primaryLease && primaryProp ? (
          <Pressable
            onPress={() => setSelectedLeaseId(primaryLease.lease_id)}
            style={({ pressed }: { pressed: boolean }) => [
              styles.heroCard,
              pressed && styles.cardPressed,
            ]}
          >
            <View style={styles.heroMediaWrap}>
              <PropertyPhoto property={primaryProp} style={styles.heroPhoto} iconSize={34} />
              <View style={styles.heroBadgePos}>
                <StatusBadge label={leaseState(primaryLease, today)} />
              </View>
            </View>
            <View style={styles.heroBody}>
              <Text style={styles.heroName} numberOfLines={1}>
                {primaryProp.name}
              </Text>
              <Text style={styles.heroAddress} numberOfLines={1}>
                {primaryProp.address_line1}, {primaryProp.city}
              </Text>
              <Text style={styles.heroTerm}>
                {date(primaryLease.start_date)} – {date(primaryLease.end_date)} ·{' '}
                {money(primaryLease.rent_amount)}/mo
              </Text>
              <View style={styles.heroActions}>
                <View style={styles.heroActionHalf}>
                  <SecondaryButton
                    label="Message host"
                    icon="chatbubble-outline"
                    onPress={() =>
                      message(
                        primaryProp.property_id,
                        primaryProp.host_id,
                        primaryProp.owner || 'Host',
                      )
                    }
                  />
                </View>
                {leaseState(primaryLease, today) === 'Active' ? (
                  <View style={styles.heroActionHalf}>
                    <PrimaryButton
                      label="New repair"
                      icon="construct-outline"
                      onPress={() => openNewRepair(primaryLease.property_id)}
                    />
                  </View>
                ) : null}
              </View>
            </View>
          </Pressable>
        ) : null}

        <View style={styles.segmentWrap}>
          {(
            [
              { key: 'Leases', count: leases.length },
              { key: 'Applications', count: applications.length },
              { key: 'Maintenance', count: repairs.length },
            ] as Array<{ key: SectionKey; count: number }>
          ).map((item: { key: SectionKey; count: number }) => {
            const active = section === item.key;
            return (
              <Pressable
                key={item.key}
                onPress={() => setSection(item.key)}
                style={[styles.segmentBtn, active && styles.segmentBtnActive]}
              >
                <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                  {item.key}
                </Text>
                <View style={[styles.segmentCount, active && styles.segmentCountActive]}>
                  <Text
                    style={[
                      styles.segmentCountText,
                      active && styles.segmentCountTextActive,
                    ]}
                  >
                    {item.count}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>

        {section === 'Leases' ? (
          <>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.pillRow}
            >
              {LEASE_FILTERS.map((f: LeaseFilter) => (
                <FilterPill
                  key={f}
                  label={f}
                  selected={leaseFilter === f}
                  onPress={() => setLeaseFilter(f)}
                />
              ))}
            </ScrollView>

            <View style={styles.listWrap}>
              {filteredLeases.length === 0 ? (
                <EmptyState
                  icon="document-text-outline"
                  title={leases.length === 0 ? 'No leases yet' : 'No matching leases'}
                  body={
                    leases.length === 0
                      ? 'Once a host approves your application and sets lease terms, your agreement appears here.'
                      : 'Try switching the lease status filter.'
                  }
                  actionLabel={leaseFilter !== 'All' ? 'Show all leases' : undefined}
                  onAction={leaseFilter !== 'All' ? () => setLeaseFilter('All') : undefined}
                />
              ) : (
                filteredLeases.map((l: Lease) => {
                  const p = propertyFor(l.property_id);
                  const st = leaseState(l, today);
                  return (
                    <Pressable
                      key={l.lease_id}
                      onPress={() => setSelectedLeaseId(l.lease_id)}
                      style={({ pressed }: { pressed: boolean }) => [
                        styles.rowCard,
                        pressed && styles.cardPressed,
                      ]}
                    >
                      <PropertyPhoto property={p} style={styles.rowThumb} iconSize={20} />
                      <View style={styles.rowBody}>
                        <Text style={styles.rowTitle} numberOfLines={1}>
                          {p?.name || 'Rental home'}
                        </Text>
                        <Text style={styles.rowSub} numberOfLines={1}>
                          {date(l.start_date)} – {date(l.end_date)}
                        </Text>
                        <Text style={styles.rowMeta}>
                          {money(l.rent_amount)} / mo{l.pdf ? ' · Signed PDF' : ''}
                        </Text>
                      </View>
                      <View style={styles.rowRight}>
                        <StatusBadge label={st} />
                        <Ionicons name="chevron-forward" size={16} color={colors.inkMuted} />
                      </View>
                    </Pressable>
                  );
                })
              )}
            </View>
          </>
        ) : null}

        {section === 'Applications' ? (
          <>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.pillRow}
            >
              {APP_FILTERS.map((f: AppFilter) => (
                <FilterPill
                  key={f}
                  label={f}
                  selected={appFilter === f}
                  onPress={() => setAppFilter(f)}
                />
              ))}
            </ScrollView>

            <View style={styles.listWrap}>
              {filteredApps.length === 0 ? (
                <EmptyState
                  icon="folder-open-outline"
                  title={
                    applications.length === 0
                      ? 'No applications yet'
                      : 'No matching applications'
                  }
                  body={
                    applications.length === 0
                      ? 'Explore available homes and apply directly to track your status here.'
                      : 'Try switching the application status filter.'
                  }
                  actionLabel={appFilter !== 'All' ? 'Show all applications' : undefined}
                  onAction={appFilter !== 'All' ? () => setAppFilter('All') : undefined}
                />
              ) : (
                filteredApps.map((a: Application) => {
                  const p = propertyFor(a.property_id);
                  return (
                    <Pressable
                      key={a.application_id}
                      onPress={() => onSelectApplication(a)}
                      style={({ pressed }: { pressed: boolean }) => [
                        styles.rowCard,
                        pressed && styles.cardPressed,
                      ]}
                    >
                      <PropertyPhoto property={p} style={styles.rowThumb} iconSize={20} />
                      <View style={styles.rowBody}>
                        <Text style={styles.rowTitle} numberOfLines={1}>
                          {p?.name || 'Rental home'}
                        </Text>
                        <Text style={styles.rowSub} numberOfLines={1}>
                          Submitted {date(a.submitted_at)}
                        </Text>
                        {a.personal_info?.move ? (
                          <Text style={styles.rowMeta}>
                            Move-in {date(a.personal_info.move)}
                          </Text>
                        ) : null}
                      </View>
                      <View style={styles.rowRight}>
                        <StatusBadge
                          label={
                            a.status.charAt(0).toUpperCase() + a.status.slice(1).toLowerCase()
                          }
                        />
                        <Ionicons name="chevron-forward" size={16} color={colors.inkMuted} />
                      </View>
                    </Pressable>
                  );
                })
              )}
            </View>
          </>
        ) : null}

        {section === 'Maintenance' ? (
          <>
            <View style={styles.maintHeaderRow}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.maintPills}
              >
                {REPAIR_FILTERS.map((f: RepairFilter) => (
                  <FilterPill
                    key={f}
                    label={f}
                    selected={repairFilter === f}
                    onPress={() => setRepairFilter(f)}
                  />
                ))}
              </ScrollView>
              {activeLeases.length > 0 ? (
                <Pressable
                  onPress={() => openNewRepair()}
                  style={({ pressed }: { pressed: boolean }) => [
                    styles.newReqBtn,
                    pressed && styles.cardPressed,
                  ]}
                >
                  <Ionicons name="add" size={17} color={colors.white} />
                  <Text style={styles.newReqText}>New</Text>
                </Pressable>
              ) : null}
            </View>

            {activeLeases.length === 0 ? (
              <View style={styles.infoNoteWrap}>
                <View style={styles.infoNote}>
                  <Ionicons
                    name="information-circle-outline"
                    size={17}
                    color={colors.inkSecondary}
                  />
                  <Text style={styles.infoNoteText}>
                    An active lease is required to submit a new maintenance request.
                  </Text>
                </View>
              </View>
            ) : null}

            <View style={styles.listWrap}>
              {filteredRepairs.length === 0 ? (
                <EmptyState
                  icon="construct-outline"
                  title={
                    repairs.length === 0
                      ? 'No maintenance requests'
                      : 'No matching requests'
                  }
                  body={
                    repairs.length === 0
                      ? 'Report plumbing, heating, or repair needs directly to your host.'
                      : 'Try switching the status filter.'
                  }
                  actionLabel={
                    repairs.length === 0 && activeLeases.length > 0
                      ? 'Submit a request'
                      : repairFilter !== 'All'
                        ? 'Show all requests'
                        : undefined
                  }
                  onAction={
                    repairs.length === 0 && activeLeases.length > 0
                      ? () => openNewRepair()
                      : repairFilter !== 'All'
                        ? () => setRepairFilter('All')
                        : undefined
                  }
                />
              ) : (
                filteredRepairs.map((r: RepairRequest) => {
                  const p = propertyFor(r.property_id);
                  const badgeLabel = r.status === 'Open' ? r.priority : r.status;
                  return (
                    <Pressable
                      key={r.id}
                      onPress={() => setSelectedRepairId(r.id)}
                      style={({ pressed }: { pressed: boolean }) => [
                        styles.rowCard,
                        pressed && styles.cardPressed,
                      ]}
                    >
                      <View
                        style={[
                          styles.repairTile,
                          r.priority === 'Urgent' && styles.repairTileUrgent,
                        ]}
                      >
                        <Ionicons
                          name={repairIcon(r.title)}
                          size={20}
                          color={r.priority === 'Urgent' ? colors.badText : colors.primary}
                        />
                      </View>
                      <View style={styles.rowBody}>
                        <Text style={styles.rowTitle} numberOfLines={1}>
                          {r.title}
                        </Text>
                        <Text style={styles.rowSub} numberOfLines={1}>
                          {p?.name || 'Rental home'} · {date(r.created)}
                        </Text>
                      </View>
                      <View style={styles.rowRight}>
                        <StatusBadge label={badgeLabel} />
                        <Ionicons name="chevron-forward" size={16} color={colors.inkMuted} />
                      </View>
                    </Pressable>
                  );
                })
              )}
            </View>
          </>
        ) : null}
      </ScrollView>

      {/* Lease Detail Modal */}
      <Modal
        visible={Boolean(selectedLease)}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setSelectedLeaseId(null)}
      >
        {selectedLease ? (
          <SafeAreaView style={styles.modalSafe}>
            <DetailHeader
              title="Lease details"
              subtitle={selectedLeaseProp?.name}
              onBack={() => setSelectedLeaseId(null)}
              right={<StatusBadge label={leaseState(selectedLease, today)} />}
            />
            <ScrollView contentContainerStyle={styles.modalScroll}>
              {selectedLeaseProp ? (
                <View style={styles.modalHero}>
                  <PropertyPhoto
                    property={selectedLeaseProp}
                    style={styles.modalPhoto}
                    iconSize={34}
                  />
                  <View style={styles.modalHeroBody}>
                    <Text style={styles.modalTitle}>{selectedLeaseProp.name}</Text>
                    <Text style={styles.modalSub}>
                      {selectedLeaseProp.address_line1}, {selectedLeaseProp.city},{' '}
                      {selectedLeaseProp.state} {selectedLeaseProp.zip_code}
                    </Text>
                  </View>
                </View>
              ) : null}

              <View style={styles.sectionCard}>
                <Text style={styles.sectionTitle}>Agreement terms</Text>
                <InfoRow label="Tenant" value={selectedLease.tenant} />
                <InfoRow label="Host" value={selectedLeaseProp?.owner} />
                <InfoRow label="Start date" value={date(selectedLease.start_date)} />
                <InfoRow label="End date" value={date(selectedLease.end_date)} />
                {selectedLease.monthly_from ? (
                  <InfoRow label="Monthly from" value={date(selectedLease.monthly_from)} />
                ) : null}
                <InfoRow
                  label="Monthly rent"
                  value={money(selectedLease.rent_amount)}
                  emphasize="strong"
                />
                <InfoRow
                  label="Security deposit"
                  value={money(selectedLease.security_deposit)}
                />
                <InfoRow
                  label="Signed lease PDF"
                  value={selectedLease.pdf ? 'On file' : 'Not uploaded yet'}
                />
              </View>

              {selectedLeaseProp ? (
                <HostRow
                  hostName={selectedLeaseProp.owner}
                  subtitle="Questions about your lease"
                  onMessage={() => {
                    const p = selectedLeaseProp;
                    setSelectedLeaseId(null);
                    message(p.property_id, p.host_id, p.owner || 'Host');
                  }}
                />
              ) : null}

              {leaseState(selectedLease, today) === 'Active' ? (
                <SecondaryButton
                  label="Submit maintenance request"
                  icon="construct-outline"
                  onPress={() => {
                    const propId = selectedLease.property_id;
                    setSelectedLeaseId(null);
                    openNewRepair(propId);
                  }}
                />
              ) : null}

              <View style={styles.sectionCard}>
                <Text style={styles.sectionTitle}>
                  Payment schedule ({selectedLeaseCharges.length})
                </Text>
                {selectedLeaseCharges.length === 0 ? (
                  <Text style={styles.mutedLine}>No scheduled payments for this lease.</Text>
                ) : (
                  selectedLeaseCharges.map((c: PaymentCharge) => (
                    <Pressable
                      key={c.payment_id}
                      onPress={() => {
                        setSelectedLeaseId(null);
                        onSelectPayment(c);
                      }}
                      style={({ pressed }: { pressed: boolean }) => [
                        styles.scheduleRow,
                        pressed && styles.cardPressed,
                      ]}
                    >
                      <View style={styles.scheduleMeta}>
                        <Text style={styles.scheduleTitle}>
                          {c.carried ? 'Prior rent' : c.payment_type} · {money(c.amount)}
                        </Text>
                        <Text style={styles.scheduleSub}>Due {date(c.payment_date)}</Text>
                      </View>
                      <View style={styles.rowRight}>
                        <StatusBadge label={guestPaymentState(c, today)} />
                        <Ionicons name="chevron-forward" size={16} color={colors.inkMuted} />
                      </View>
                    </Pressable>
                  ))
                )}
              </View>
            </ScrollView>
          </SafeAreaView>
        ) : null}
      </Modal>

      {/* Repair Detail Modal */}
      <Modal
        visible={Boolean(selectedRepair)}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setSelectedRepairId(null)}
      >
        {selectedRepair ? (
          <SafeAreaView style={styles.modalSafe}>
            <DetailHeader
              title="Maintenance request"
              subtitle={selectedRepairProp?.name}
              onBack={() => setSelectedRepairId(null)}
              right={<StatusBadge label={selectedRepair.status} />}
            />
            <ScrollView contentContainerStyle={styles.modalScroll}>
              {selectedRepairProp ? (
                <View style={styles.previewStrip}>
                  <PropertyPhoto
                    property={selectedRepairProp}
                    style={styles.rowThumb}
                    iconSize={20}
                  />
                  <View style={styles.rowBody}>
                    <Text style={styles.rowTitle}>{selectedRepairProp.name}</Text>
                    <Text style={styles.rowSub}>
                      {selectedRepairProp.address_line1}, {selectedRepairProp.city}
                    </Text>
                  </View>
                </View>
              ) : null}

              <View style={styles.sectionCard}>
                <Text style={styles.sectionTitle}>Request summary</Text>
                <InfoRow label="Issue" value={selectedRepair.title} emphasize="strong" />
                <InfoRow label="Status" value={selectedRepair.status} />
                <InfoRow label="Priority" value={selectedRepair.priority} />
                <InfoRow label="Reported" value={date(selectedRepair.created)} />
                <InfoRow label="Reported by" value={selectedRepair.name} />
                <InfoRow label="Details" value={selectedRepair.notes} />
              </View>

              {selectedRepairProp ? (
                <HostRow
                  hostName={selectedRepairProp.owner}
                  subtitle="Follow up on this repair"
                  onMessage={() => {
                    const p = selectedRepairProp;
                    setSelectedRepairId(null);
                    message(p.property_id, p.host_id, p.owner || 'Host');
                  }}
                />
              ) : null}
            </ScrollView>
          </SafeAreaView>
        ) : null}
      </Modal>

      {/* New Maintenance Request Modal */}
      <Modal
        visible={newRepairOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setNewRepairOpen(false)}
      >
        <SafeAreaView style={styles.modalSafe}>
          <DetailHeader
            title="New maintenance request"
            onBack={() => setNewRepairOpen(false)}
          />
          <KeyboardAvoidingView
            style={styles.flex}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          >
            <ScrollView
              contentContainerStyle={styles.modalScroll}
              keyboardShouldPersistTaps="handled"
            >
              <ErrorBanner message={modalError} onDismiss={() => setModalError('')} />

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Home *</Text>
                <View style={styles.chipWrap}>
                  {activeLeases.map((l: Lease) => {
                    const p = propertyFor(l.property_id);
                    return (
                      <FilterPill
                        key={l.lease_id}
                        label={p?.name || 'Active home'}
                        selected={repairPropertyId === l.property_id}
                        onPress={() => setRepairPropertyId(l.property_id)}
                      />
                    );
                  })}
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Issue summary *</Text>
                <TextInput
                  style={styles.input}
                  value={repairTitle}
                  onChangeText={setRepairTitle}
                  placeholder="e.g. Kitchen faucet leaking under sink"
                  placeholderTextColor={colors.inkMuted}
                />
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Priority</Text>
                <View style={styles.chipWrap}>
                  {PRIORITIES.map((p: Priority) => (
                    <FilterPill
                      key={p}
                      label={p}
                      selected={repairPriority === p}
                      onPress={() => setRepairPriority(p)}
                    />
                  ))}
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Additional details (optional)</Text>
                <TextInput
                  style={[styles.input, styles.textArea]}
                  value={repairNotes}
                  onChangeText={setRepairNotes}
                  placeholder="When it started, room location, or preferred entry times"
                  placeholderTextColor={colors.inkMuted}
                  multiline
                  textAlignVertical="top"
                />
              </View>

              <PrimaryButton
                label="Submit request"
                icon="construct-outline"
                loading={busy}
                onPress={handleSubmitRepair}
              />
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  flex: {
    flex: 1,
  },
  scroll: {
    paddingBottom: 32,
  },
  headerBlock: {
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 14,
  },
  pageTitle: {
    fontSize: 28,
    fontWeight: '800',
    color: colors.ink,
    letterSpacing: -0.6,
  },
  pageSub: {
    fontSize: 14,
    color: colors.inkSecondary,
    marginTop: 4,
  },
  bannerWrap: {
    paddingHorizontal: 20,
    marginBottom: 14,
  },
  heroCard: {
    marginHorizontal: 20,
    marginBottom: 18,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    ...cardShadow,
  },
  heroMediaWrap: {
    position: 'relative',
  },
  heroPhoto: {
    width: '100%',
    aspectRatio: 1.9,
  },
  heroBadgePos: {
    position: 'absolute',
    top: 12,
    left: 12,
  },
  heroBody: {
    padding: 16,
    gap: 5,
  },
  heroName: {
    fontSize: 19,
    fontWeight: '800',
    color: colors.ink,
    letterSpacing: -0.3,
  },
  heroAddress: {
    fontSize: 13.5,
    color: colors.inkSecondary,
  },
  heroTerm: {
    fontSize: 13.5,
    fontWeight: '600',
    color: colors.primary,
    marginTop: 2,
  },
  heroActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  heroActionHalf: {
    flex: 1,
  },
  segmentWrap: {
    marginHorizontal: 20,
    flexDirection: 'row',
    backgroundColor: colors.surfaceWarm,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 4,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: radius.md,
  },
  segmentBtnActive: {
    backgroundColor: colors.surface,
    ...cardShadow,
  },
  segmentText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.inkSecondary,
  },
  segmentTextActive: {
    color: colors.ink,
    fontWeight: '700',
  },
  segmentCount: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
  },
  segmentCountActive: {
    backgroundColor: colors.primarySoft,
  },
  segmentCountText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: colors.inkMuted,
  },
  segmentCountTextActive: {
    color: colors.primary,
  },
  pillRow: {
    paddingHorizontal: 20,
    paddingVertical: 14,
    gap: 8,
  },
  maintHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 20,
  },
  maintPills: {
    paddingLeft: 20,
    paddingRight: 10,
    paddingVertical: 14,
    gap: 8,
  },
  newReqBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: radius.pill,
  },
  newReqText: {
    color: colors.white,
    fontSize: 13.5,
    fontWeight: '700',
  },
  infoNoteWrap: {
    paddingHorizontal: 20,
    marginBottom: 12,
  },
  infoNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surfaceWarm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  infoNoteText: {
    flex: 1,
    fontSize: 13,
    color: colors.inkSecondary,
  },
  listWrap: {
    paddingHorizontal: 20,
    gap: 12,
  },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 13,
    ...cardShadow,
  },
  cardPressed: {
    opacity: 0.88,
  },
  rowThumb: {
    width: 54,
    height: 54,
    borderRadius: radius.md,
  },
  repairTile: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  repairTileUrgent: {
    backgroundColor: colors.badBg,
  },
  rowBody: {
    flex: 1,
  },
  rowTitle: {
    fontSize: 15.5,
    fontWeight: '700',
    color: colors.ink,
  },
  rowSub: {
    fontSize: 13,
    color: colors.inkSecondary,
    marginTop: 2,
  },
  rowMeta: {
    fontSize: 12.5,
    fontWeight: '600',
    color: colors.inkMuted,
    marginTop: 3,
  },
  rowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },

  modalSafe: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  modalScroll: {
    padding: 20,
    gap: 16,
    paddingBottom: 40,
  },
  modalHero: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    ...cardShadow,
  },
  modalPhoto: {
    width: '100%',
    aspectRatio: 1.85,
  },
  modalHeroBody: {
    padding: 16,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: colors.ink,
  },
  modalSub: {
    fontSize: 13.5,
    color: colors.inkSecondary,
    marginTop: 4,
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
  mutedLine: {
    fontSize: 14,
    color: colors.inkMuted,
    paddingVertical: 6,
  },
  scheduleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: 10,
  },
  scheduleMeta: {
    flex: 1,
  },
  scheduleTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    color: colors.ink,
  },
  scheduleSub: {
    fontSize: 12.5,
    color: colors.inkSecondary,
    marginTop: 2,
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
  fieldGroup: {
    gap: 8,
  },
  fieldLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.ink,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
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
    minHeight: 100,
    paddingTop: 12,
  },
});
