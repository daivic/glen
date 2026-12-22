import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { date, money } from '../shared';
import {
  C,
  ChipPicker,
  EmptyState,
  S,
  SectionHeader,
  StatusPill,
} from './theme';
import {
  type HostModal,
  type HostState,
  formatMonthLabel,
  initials,
  round2,
  sumAmounts,
  totalDue,
} from './types';

interface OverviewTabProps {
  state: HostState;
  openModal: (modal: HostModal) => void;
  onJumpToProperties?: () => void;
  onJumpToMoney?: () => void;
}

export function OverviewTab({ state, openModal }: OverviewTabProps) {
  const [appFilter, setAppFilter] = useState<string>('PENDING');
  const [repairFilter, setRepairFilter] = useState<string>('Open');

  const { properties, leases, payments, applications, repairs, bills, today, month } = state;

  const stats = useMemo(() => {
    const occupied = properties.filter((p) => p.occupied).length;
    const occPct = properties.length ? Math.round((occupied / properties.length) * 100) : 0;

    const monthRent = payments.filter(
      (p) => p.payment_type === 'Rent' && String(p.payment_date || '').startsWith(month),
    );
    const billed = sumAmounts(monthRent);
    const unpaid = round2(monthRent.reduce((acc, p) => acc + totalDue(p), 0));
    const collected = round2(Math.max(0, billed - unpaid));
    const rawPct = billed > 0 ? Math.min(100, Math.max(0, Math.round((collected / billed) * 100))) : null;
    const collectPct = rawPct === 100 && unpaid > 0 ? 99 : rawPct;

    const overdue = payments.filter(
      (p) => p.payment_date < today && Number(p.resident_due) > 0,
    );
    const overdueTotal = round2(overdue.reduce((acc, p) => acc + Number(p.resident_due || 0), 0));

    const dueBills = bills.filter(
      (b) => !b.voided && Number(b.balance) > 0 && Date.parse(b.due) - Date.parse(today) <= 7 * 86400000,
    );
    const dueBillsTotal = round2(dueBills.reduce((acc, b) => acc + Number(b.balance || 0), 0));

    const openRepairs = repairs.filter((r) => r.status !== 'Resolved');
    const urgentRepairs = openRepairs.filter((r) => r.priority === 'Urgent');

    const pendingApps = applications.filter((a) => a.status === 'PENDING');

    const expiringLeases = leases
      .filter((l) => {
        if (l.end_date === '9999-12-31' || l.end_date < today) return false;
        const diff = (Date.parse(l.end_date) - Date.parse(today)) / 86400000;
        return diff >= 0 && diff <= 30;
      })
      .sort((a, b) => a.end_date.localeCompare(b.end_date));

    const vacant = properties.filter((p) => !p.occupied);

    return {
      occupied,
      occPct,
      billed,
      collected,
      unpaid,
      collectPct,
      overdue,
      overdueTotal,
      dueBills,
      dueBillsTotal,
      openRepairs,
      urgentRepairs,
      pendingApps,
      expiringLeases,
      vacant,
    };
  }, [properties, leases, payments, applications, repairs, bills, today, month]);

  const filteredApps = useMemo(() => {
    if (appFilter === 'ALL') return applications;
    return applications.filter((a) => a.status === appFilter);
  }, [applications, appFilter]);

  const filteredRepairs = useMemo(() => {
    if (repairFilter === 'All') return repairs;
    if (repairFilter === 'Open') return repairs.filter((r) => r.status !== 'Resolved');
    return repairs.filter((r) => r.status === repairFilter);
  }, [repairs, repairFilter]);

  const firstName = (state.me.name || 'Host').split(' ')[0];

  const attentionItems = useMemo(() => {
    const list: Array<{
      id: string;
      icon: keyof typeof Ionicons.glyphMap;
      title: string;
      detail: string;
      value: string;
      urgent: boolean;
      onPress: () => void;
    }> = [];

    if (stats.overdue.length > 0) {
      list.push({
        id: 'overdue',
        icon: 'time-outline',
        title: 'Overdue rent',
        detail: `${stats.overdue.length} resident ${stats.overdue.length === 1 ? 'charge' : 'charges'}`,
        value: money(stats.overdueTotal),
        urgent: true,
        onPress: () => openModal({ kind: 'payment', paymentId: stats.overdue[0].payment_id }),
      });
    }
    if (stats.dueBills.length > 0) {
      list.push({
        id: 'bills',
        icon: 'receipt-outline',
        title: 'Bills due soon',
        detail: `${stats.dueBills.length} due within 7 days`,
        value: money(stats.dueBillsTotal),
        urgent: true,
        onPress: () => openModal({ kind: 'bill', billId: stats.dueBills[0].id }),
      });
    }
    if (stats.urgentRepairs.length > 0) {
      list.push({
        id: 'urgent-repairs',
        icon: 'construct-outline',
        title: 'Urgent maintenance',
        detail: `${stats.urgentRepairs[0].title}`,
        value: String(stats.urgentRepairs.length),
        urgent: true,
        onPress: () => openModal({ kind: 'repair', repairId: stats.urgentRepairs[0].id }),
      });
    }
    if (stats.pendingApps.length > 0) {
      list.push({
        id: 'pending-apps',
        icon: 'document-text-outline',
        title: 'Pending applications',
        detail: `${stats.pendingApps[0].name} awaiting decision`,
        value: String(stats.pendingApps.length),
        urgent: false,
        onPress: () =>
          openModal({ kind: 'application', applicationId: stats.pendingApps[0].application_id }),
      });
    }
    if (stats.expiringLeases.length > 0) {
      list.push({
        id: 'expiring',
        icon: 'key-outline',
        title: 'Expiring leases',
        detail: `${stats.expiringLeases.length} ending within 30 days`,
        value: String(stats.expiringLeases.length),
        urgent: false,
        onPress: () => openModal({ kind: 'lease', leaseId: stats.expiringLeases[0].lease_id }),
      });
    }
    return list;
  }, [stats, openModal]);

  const repairIcon = (title: string): keyof typeof Ionicons.glyphMap => {
    if (/water|leak|faucet|pipe|plumb/i.test(title)) return 'water-outline';
    if (/ac |cool|heat|hvac|thermo/i.test(title)) return 'thermometer-outline';
    if (/electr|light|power|outlet/i.test(title)) return 'flash-outline';
    return 'construct-outline';
  };

  return (
    <ScrollView
      style={S.screen}
      contentContainerStyle={S.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      {/* Editorial Greeting Header */}
      <View style={S.pageHeader}>
        <View style={{ flex: 1 }}>
          <Text style={S.pageEyebrow}>{formatMonthLabel(month)} · Portfolio</Text>
          <Text style={S.pageTitle}>Welcome back, {firstName}</Text>
        </View>
        <Pressable
          onPress={() => openModal({ kind: 'create-complex' })}
          style={S.btnSmallPrimary}
        >
          <Ionicons name="add" size={16} color={C.white} />
          <Text style={S.btnSmallPrimaryText}>Property</Text>
        </Pressable>
      </View>

      {properties.length === 0 ? (
        <EmptyState
          icon="business-outline"
          title="Bring your first property into Glen"
          subtitle="Create an apartment complex or single home to track rent, Section 8 checks, maintenance, and books."
          actionLabel="Add complex or property"
          onAction={() => openModal({ kind: 'create-complex' })}
        />
      ) : (
        <>
          {/* Two-column KPI Pulse */}
          <View style={styles.kpiRow}>
            <View style={[S.card, styles.kpiCard]}>
              <Text style={styles.kpiLabel}>Occupancy</Text>
              <Text style={styles.kpiValue}>{stats.occPct}%</Text>
              <View style={[S.progressTrack, { marginVertical: 10 }]}>
                <View
                  style={[
                    S.progressFill,
                    { width: `${stats.occPct}%`, backgroundColor: C.good },
                  ]}
                />
              </View>
              <Text style={styles.kpiSub}>
                <Text style={styles.kpiBold}>
                  {stats.occupied} of {properties.length}
                </Text>{' '}
                units occupied
              </Text>
            </View>

            <View style={[S.card, styles.kpiCard]}>
              <Text style={styles.kpiLabel}>Rent collected</Text>
              <Text style={styles.kpiValue}>
                {stats.collectPct !== null ? `${stats.collectPct}%` : '—'}
              </Text>
              <View style={[S.progressTrack, { marginVertical: 10 }]}>
                <View
                  style={[
                    S.progressFill,
                    {
                      width: `${stats.collectPct ?? 0}%`,
                      backgroundColor: stats.unpaid > 0 ? C.primary : C.good,
                    },
                  ]}
                />
              </View>
              <Text style={styles.kpiSub} numberOfLines={1}>
                {stats.unpaid > 0 ? (
                  <>
                    <Text style={[styles.kpiBold, { color: C.primary }]}>
                      {money(stats.unpaid)}
                    </Text>{' '}
                    unpaid
                  </>
                ) : stats.billed > 0 ? (
                  <>
                    <Text style={styles.kpiBold}>{money(stats.collected)}</Text> collected
                  </>
                ) : (
                  'No rent billed'
                )}
              </Text>
            </View>
          </View>

          {/* Needs Attention Queue */}
          <SectionHeader
            title="Needs attention"
            subtitle={
              attentionItems.length > 0
                ? `${attentionItems.length} ${attentionItems.length === 1 ? 'item' : 'items'} requiring review`
                : 'All caught up for today'
            }
          />
          {attentionItems.length > 0 ? (
            <View style={S.cardTight}>
              {attentionItems.map((item, idx) => (
                <Pressable
                  key={item.id}
                  onPress={item.onPress}
                  style={[S.listRow, idx > 0 ? S.rowDivider : null]}
                >
                  <View
                    style={[
                      styles.iconTile,
                      { backgroundColor: item.urgent ? C.badBg : C.surfaceWarm },
                    ]}
                  >
                    <Ionicons
                      name={item.icon}
                      size={18}
                      color={item.urgent ? C.bad : C.ink}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={S.rowTitle}>{item.title}</Text>
                    <Text style={S.rowSub} numberOfLines={1}>
                      {item.detail}
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.attentionVal,
                      item.urgent ? { color: C.bad } : null,
                    ]}
                  >
                    {item.value}
                  </Text>
                  <Ionicons name="chevron-forward" size={16} color={C.inkSubtle} />
                </Pressable>
              ))}
            </View>
          ) : (
            <View style={[S.card, { flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
              <View style={[styles.iconTile, { backgroundColor: C.goodBg }]}>
                <Ionicons name="checkmark-circle-outline" size={20} color={C.good} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={S.rowTitle}>Everything is current</Text>
                <Text style={S.rowSub}>No overdue charges, urgent repairs, or pending approvals.</Text>
              </View>
            </View>
          )}
        </>
      )}

      {/* Applications Section */}
      <SectionHeader
        title="Applications"
        subtitle={
          stats.pendingApps.length > 0
            ? `${stats.pendingApps.length} pending decision`
            : `${applications.length} total`
        }
      />
      <View style={{ marginBottom: 10 }}>
        <ChipPicker
          options={[
            { key: 'PENDING', label: `Pending (${stats.pendingApps.length})` },
            { key: 'APPROVED', label: 'Approved' },
            { key: 'ALL', label: 'All' },
          ]}
          selected={appFilter}
          onSelect={setAppFilter}
        />
      </View>

      {filteredApps.length > 0 ? (
        <View style={S.cardTight}>
          {filteredApps.map((app, idx) => {
            const prop = state.propById(app.property_id);
            return (
              <Pressable
                key={app.application_id}
                onPress={() =>
                  openModal({ kind: 'application', applicationId: app.application_id })
                }
                style={[S.listRow, idx > 0 ? S.rowDivider : null]}
              >
                <View style={S.avatar}>
                  <Text style={S.avatarText}>{initials(app.name)}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={S.rowTitle} numberOfLines={1}>
                    {app.name}
                  </Text>
                  <Text style={S.rowSub} numberOfLines={1}>
                    {prop?.name || 'Unit'}
                    {app.personal_info?.move ? ` · Move-in ${date(app.personal_info.move)}` : ''}
                  </Text>
                </View>
                <StatusPill label={app.status} />
                <Ionicons name="chevron-forward" size={16} color={C.inkSubtle} />
              </Pressable>
            );
          })}
        </View>
      ) : (
        <EmptyState
          icon="document-text-outline"
          title={appFilter === 'PENDING' ? 'No pending applications' : 'No applications found'}
          subtitle="Rental applications submitted for your listings appear here for approval and lease creation."
        />
      )}

      {/* Maintenance Section */}
      <SectionHeader
        title="Maintenance"
        subtitle={
          stats.openRepairs.length > 0
            ? `${stats.openRepairs.length} open${stats.urgentRepairs.length ? ` · ${stats.urgentRepairs.length} urgent` : ''}`
            : 'No open requests'
        }
        actionLabel={properties.length > 0 ? 'New request' : undefined}
        onAction={
          properties.length > 0
            ? () => openModal({ kind: 'new-repair' })
            : undefined
        }
      />
      <View style={{ marginBottom: 10 }}>
        <ChipPicker
          options={[
            { key: 'Open', label: `Open (${stats.openRepairs.length})` },
            { key: 'In progress', label: 'In progress' },
            { key: 'Resolved', label: 'Resolved' },
            { key: 'All', label: 'All' },
          ]}
          selected={repairFilter}
          onSelect={setRepairFilter}
        />
      </View>

      {filteredRepairs.length > 0 ? (
        <View style={S.cardTight}>
          {filteredRepairs.map((r, idx) => {
            const prop = state.propById(r.property_id);
            const isUrgent = r.priority === 'Urgent' && r.status !== 'Resolved';
            return (
              <Pressable
                key={r.id}
                onPress={() => openModal({ kind: 'repair', repairId: r.id })}
                style={[S.listRow, idx > 0 ? S.rowDivider : null]}
              >
                <View
                  style={[
                    styles.iconTile,
                    { backgroundColor: isUrgent ? C.badBg : C.surfaceWarm },
                  ]}
                >
                  <Ionicons
                    name={repairIcon(r.title)}
                    size={18}
                    color={isUrgent ? C.bad : C.ink}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={S.rowTitle} numberOfLines={1}>
                    {r.title}
                  </Text>
                  <Text style={S.rowSub} numberOfLines={1}>
                    {prop?.name || 'Unit'} · {r.name}
                  </Text>
                </View>
                <StatusPill label={r.status === 'Open' ? r.priority : r.status} />
                <Ionicons name="chevron-forward" size={16} color={C.inkSubtle} />
              </Pressable>
            );
          })}
        </View>
      ) : (
        <EmptyState
          icon="construct-outline"
          title="No maintenance requests"
          subtitle="Log repairs for any unit or review resident maintenance requests here."
          actionLabel={properties.length > 0 ? 'Log request' : undefined}
          onAction={
            properties.length > 0
              ? () => openModal({ kind: 'new-repair' })
              : undefined
          }
        />
      )}

      {/* Expiring Leases */}
      {stats.expiringLeases.length > 0 ? (
        <>
          <SectionHeader
            title="Expiring leases"
            subtitle="Ending within the next 30 days"
          />
          <View style={S.cardTight}>
            {stats.expiringLeases.map((l, idx) => {
              const prop = state.propById(l.property_id);
              return (
                <Pressable
                  key={l.lease_id}
                  onPress={() => openModal({ kind: 'lease', leaseId: l.lease_id })}
                  style={[S.listRow, idx > 0 ? S.rowDivider : null]}
                >
                  <View style={[styles.iconTile, { backgroundColor: C.warnBg }]}>
                    <Ionicons name="calendar-outline" size={18} color={C.warn} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={S.rowTitle} numberOfLines={1}>
                      {l.tenant}
                    </Text>
                    <Text style={S.rowSub} numberOfLines={1}>
                      {prop?.name || 'Unit'} · Ends {date(l.end_date)}
                    </Text>
                  </View>
                  <Text style={styles.rentAmt}>{money(l.rent_amount)}</Text>
                  <Ionicons name="chevron-forward" size={16} color={C.inkSubtle} />
                </Pressable>
              );
            })}
          </View>
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  kpiRow: {
    flexDirection: 'row',
    gap: 12,
  },
  kpiCard: {
    flex: 1,
    padding: 15,
  },
  kpiLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: C.inkMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  kpiValue: {
    fontSize: 28,
    fontWeight: '700',
    color: C.ink,
    marginTop: 6,
    letterSpacing: -0.6,
  },
  kpiSub: {
    fontSize: 12,
    color: C.inkMuted,
  },
  kpiBold: {
    fontWeight: '700',
    color: C.ink,
  },
  iconTile: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  attentionVal: {
    fontSize: 15,
    fontWeight: '700',
    color: C.ink,
  },
  rentAmt: {
    fontSize: 14,
    fontWeight: '700',
    color: C.ink,
  },
});
