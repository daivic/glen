import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { date, money } from '../shared';
import {
  EmptyState,
  FilterPill,
  PrimaryButton,
  StatusBadge,
} from './components';
import { cardShadow, colors, radius } from './theme';
import {
  guestPaymentState,
  PaymentCharge,
  PaymentReceipt,
  RentalProperty,
  roundMoney,
} from './types';

type PaymentFilter =
  | 'All'
  | 'Unpaid'
  | 'Overdue'
  | 'Due'
  | 'Scheduled'
  | 'Paid'
  | 'History';

interface HistoryEvent {
  key: string;
  charge: PaymentCharge;
  receipt: PaymentReceipt;
  propertyName: string;
}

interface PaymentsTabProps {
  charges: PaymentCharge[];
  today: string;
  propertyFor: (propertyId: string) => RentalProperty | undefined;
  onSelectPayment: (charge: PaymentCharge) => void;
}

const FILTER_OPTIONS: PaymentFilter[] = [
  'All',
  'Unpaid',
  'Overdue',
  'Due',
  'Scheduled',
  'Paid',
  'History',
];

export function PaymentsTab({
  charges,
  today,
  propertyFor,
  onSelectPayment,
}: PaymentsTabProps) {
  const [filter, setFilter] = useState<PaymentFilter>('All');
  const [search, setSearch] = useState<string>('');

  const summary = useMemo(() => {
    let dueNow = 0;
    let upcoming = 0;
    let totalPaid = 0;
    let overdueCount = 0;
    let unpaidCount = 0;
    let nextPayable: PaymentCharge | null = null;

    const sortedUnpaid = charges
      .filter((c: PaymentCharge) => roundMoney(c.resident_due) > 0)
      .sort((a: PaymentCharge, b: PaymentCharge) =>
        a.payment_date.localeCompare(b.payment_date),
      );

    if (sortedUnpaid.length > 0) {
      nextPayable = sortedUnpaid[0];
    }

    for (const c of charges) {
      const due = roundMoney(c.resident_due);
      totalPaid = roundMoney(totalPaid + Number(c.resident_paid || 0));
      if (due > 0) {
        unpaidCount += 1;
        if (c.payment_date <= today) {
          dueNow = roundMoney(dueNow + due);
          if (c.payment_date < today) overdueCount += 1;
        } else {
          upcoming = roundMoney(upcoming + due);
        }
      }
    }

    return { dueNow, upcoming, totalPaid, overdueCount, unpaidCount, nextPayable };
  }, [charges, today]);

  const filteredCharges = useMemo<PaymentCharge[]>(() => {
    const q = search.trim().toLowerCase();
    return charges
      .filter((c: PaymentCharge) => {
        if (q) {
          const propName = propertyFor(c.property_id)?.name || '';
          const hay = [
            propName,
            c.carried ? 'Prior rent' : c.payment_type,
            c.authority || '',
            c.payment_date,
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        const st = guestPaymentState(c, today);
        if (filter === 'All') return true;
        if (filter === 'Unpaid') return roundMoney(c.resident_due) > 0;
        if (filter === 'Overdue') return st === 'Overdue';
        if (filter === 'Due') return st === 'Due' || st === 'Checkout';
        if (filter === 'Scheduled') return st === 'Scheduled';
        if (filter === 'Paid') return st === 'Paid';
        return true;
      })
      .sort((a: PaymentCharge, b: PaymentCharge) => {
        const aDue = roundMoney(a.resident_due) > 0 ? 0 : 1;
        const bDue = roundMoney(b.resident_due) > 0 ? 0 : 1;
        if (aDue !== bDue) return aDue - bDue;
        return aDue === 0
          ? a.payment_date.localeCompare(b.payment_date)
          : b.payment_date.localeCompare(a.payment_date);
      });
  }, [charges, filter, search, today, propertyFor]);

  const historyEvents = useMemo<HistoryEvent[]>(() => {
    const q = search.trim().toLowerCase();
    const list: HistoryEvent[] = [];
    for (const c of charges) {
      const propName = propertyFor(c.property_id)?.name || 'Rental home';
      for (const r of c.receipts || []) {
        if (r.kind === 'Assistance') continue;
        if (q) {
          const hay = [propName, r.kind, r.method, r.posted].join(' ').toLowerCase();
          if (!hay.includes(q)) continue;
        }
        list.push({
          key: `${c.payment_id}-${r.id}`,
          charge: c,
          receipt: r,
          propertyName: propName,
        });
      }
    }
    return list.sort((a: HistoryEvent, b: HistoryEvent) =>
      b.receipt.posted.localeCompare(a.receipt.posted),
    );
  }, [charges, search, propertyFor]);

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.scroll}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.headerBlock}>
        <Text style={styles.pageTitle}>Payments</Text>
        <Text style={styles.pageSub}>
          {charges.length === 0
            ? 'Your rent and deposit schedule will appear here'
            : `${summary.unpaidCount} open · ${charges.length} total ${
                charges.length === 1 ? 'charge' : 'charges'
              }`}
        </Text>
      </View>

      <View style={styles.heroCard}>
        <View style={styles.heroTopRow}>
          <View>
            <Text style={styles.heroEyebrow}>
              {summary.dueNow > 0 ? 'Due now' : 'Current balance'}
            </Text>
            <Text style={styles.heroAmount}>{money(summary.dueNow)}</Text>
          </View>
          {summary.overdueCount > 0 ? (
            <StatusBadge
              label={`${summary.overdueCount} overdue`}
              tone="bad"
            />
          ) : summary.dueNow === 0 && charges.length > 0 ? (
            <StatusBadge label="Caught up" tone="good" />
          ) : null}
        </View>

        <View style={styles.heroMetrics}>
          <View style={styles.metricCell}>
            <Text style={styles.metricLabel}>Upcoming</Text>
            <Text style={styles.metricVal}>{money(summary.upcoming)}</Text>
          </View>
          <View style={styles.metricDivider} />
          <View style={styles.metricCell}>
            <Text style={styles.metricLabel}>Paid to date</Text>
            <Text style={styles.metricVal}>{money(summary.totalPaid)}</Text>
          </View>
        </View>

        {summary.nextPayable ? (
          <PrimaryButton
            label={
              summary.nextPayable.payment_date <= today
                ? `Pay ${money(summary.nextPayable.resident_due)} due ${date(
                    summary.nextPayable.payment_date,
                  )}`
                : `View next charge · ${money(summary.nextPayable.resident_due)}`
            }
            icon="card-outline"
            onPress={() => {
              if (summary.nextPayable) onSelectPayment(summary.nextPayable);
            }}
          />
        ) : null}
      </View>

      <View style={styles.searchBar}>
        <Ionicons name="search" size={17} color={colors.inkSecondary} />
        <TextInput
          style={styles.searchInput}
          value={search}
          onChangeText={setSearch}
          placeholder="Search home, rent, or deposit…"
          placeholderTextColor={colors.inkMuted}
        />
        {search ? (
          <Pressable
            onPress={() => setSearch('')}
            hitSlop={8}
            accessibilityLabel="Clear search"
          >
            <Ionicons name="close-circle" size={17} color={colors.inkMuted} />
          </Pressable>
        ) : null}
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.pillRow}
      >
        {FILTER_OPTIONS.map((opt: PaymentFilter) => (
          <FilterPill
            key={opt}
            label={opt}
            selected={filter === opt}
            onPress={() => setFilter(opt)}
          />
        ))}
      </ScrollView>

      <View style={styles.listWrap}>
        {filter === 'History' ? (
          historyEvents.length === 0 ? (
            <EmptyState
              icon="receipt-outline"
              title="No payment receipts yet"
              body="Completed rent and deposit payments will appear here with dates and methods."
            />
          ) : (
            historyEvents.map((ev: HistoryEvent) => (
              <Pressable
                key={ev.key}
                onPress={() => onSelectPayment(ev.charge)}
                style={({ pressed }: { pressed: boolean }) => [
                  styles.rowCard,
                  pressed && styles.cardPressed,
                ]}
              >
                <View style={styles.receiptIconWrap}>
                  <Ionicons name="checkmark-done-outline" size={18} color={colors.goodText} />
                </View>
                <View style={styles.rowBody}>
                  <Text style={styles.rowTitle} numberOfLines={1}>
                    {ev.propertyName}
                  </Text>
                  <Text style={styles.rowSub} numberOfLines={1}>
                    {ev.receipt.kind} · {ev.receipt.method} · {date(ev.receipt.posted)}
                  </Text>
                </View>
                <View style={styles.rowRight}>
                  <Text style={styles.rowAmount}>{money(ev.receipt.amount)}</Text>
                  <Ionicons name="chevron-forward" size={16} color={colors.inkMuted} />
                </View>
              </Pressable>
            ))
          )
        ) : filteredCharges.length === 0 ? (
          <EmptyState
            icon="wallet-outline"
            title={
              charges.length === 0 ? 'No charges yet' : 'No matching charges'
            }
            body={
              charges.length === 0
                ? 'Once a lease is created, your monthly rent and security deposit schedule will show here.'
                : 'Try another filter or clear your search.'
            }
            actionLabel={filter !== 'All' || search ? 'Show all charges' : undefined}
            onAction={
              filter !== 'All' || search
                ? () => {
                    setFilter('All');
                    setSearch('');
                  }
                : undefined
            }
          />
        ) : (
          filteredCharges.map((c: PaymentCharge) => {
            const prop = propertyFor(c.property_id);
            const st = guestPaymentState(c, today);
            const due = roundMoney(c.resident_due);
            const yourShare = roundMoney(Number(c.amount || 0) - Number(c.assistance || 0));
            const title = c.carried ? 'Prior rent' : c.payment_type;

            return (
              <Pressable
                key={c.payment_id}
                onPress={() => onSelectPayment(c)}
                style={({ pressed }: { pressed: boolean }) => [
                  styles.chargeCard,
                  pressed && styles.cardPressed,
                ]}
              >
                <View style={styles.chargeTop}>
                  <View style={styles.chargeMeta}>
                    <Text style={styles.chargeTitle} numberOfLines={1}>
                      {title} · {prop?.name || 'Rental home'}
                    </Text>
                    <Text style={styles.chargeDate}>Due {date(c.payment_date)}</Text>
                  </View>
                  <StatusBadge label={st} />
                </View>

                <View style={styles.chargeBottom}>
                  <View>
                    <Text style={styles.chargeAmountLabel}>
                      {due > 0 ? 'You owe' : 'Your share paid'}
                    </Text>
                    <Text
                      style={[
                        styles.chargeAmount,
                        due > 0 && st === 'Overdue' && styles.chargeAmountBad,
                      ]}
                    >
                      {money(due > 0 ? due : yourShare)}
                    </Text>
                  </View>

                  <View style={styles.chargeRightMeta}>
                    {Number(c.assistance || 0) > 0 ? (
                      <View style={styles.assistPill}>
                        <Text style={styles.assistPillText}>
                          Assistance {money(c.assistance)}
                        </Text>
                      </View>
                    ) : null}
                    <Ionicons name="chevron-forward" size={18} color={colors.inkMuted} />
                  </View>
                </View>
              </Pressable>
            );
          })
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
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
    fontSize: 14.5,
    color: colors.inkSecondary,
    marginTop: 4,
  },
  heroCard: {
    marginHorizontal: 20,
    marginBottom: 16,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 20,
    gap: 16,
    ...cardShadow,
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  heroEyebrow: {
    fontSize: 12.5,
    fontWeight: '600',
    color: colors.inkMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  heroAmount: {
    fontSize: 34,
    fontWeight: '800',
    color: colors.ink,
    letterSpacing: -0.8,
    marginTop: 4,
  },
  heroMetrics: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceWarm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 12,
  },
  metricCell: {
    flex: 1,
    paddingHorizontal: 14,
  },
  metricLabel: {
    fontSize: 12,
    color: colors.inkMuted,
    fontWeight: '600',
  },
  metricVal: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.ink,
    marginTop: 2,
  },
  metricDivider: {
    width: 1,
    height: 28,
    backgroundColor: colors.borderStrong,
  },
  searchBar: {
    marginHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 16,
    paddingVertical: 4,
    gap: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 14.5,
    color: colors.ink,
    paddingVertical: 9,
  },
  pillRow: {
    paddingHorizontal: 20,
    paddingVertical: 14,
    gap: 8,
  },
  listWrap: {
    paddingHorizontal: 20,
    gap: 12,
  },
  chargeCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    gap: 14,
    ...cardShadow,
  },
  cardPressed: {
    opacity: 0.88,
  },
  chargeTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  chargeMeta: {
    flex: 1,
  },
  chargeTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.ink,
  },
  chargeDate: {
    fontSize: 13,
    color: colors.inkSecondary,
    marginTop: 3,
  },
  chargeBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  chargeAmountLabel: {
    fontSize: 11.5,
    color: colors.inkMuted,
    fontWeight: '600',
  },
  chargeAmount: {
    fontSize: 20,
    fontWeight: '800',
    color: colors.ink,
    marginTop: 2,
    letterSpacing: -0.3,
  },
  chargeAmountBad: {
    color: colors.badText,
  },
  chargeRightMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  assistPill: {
    backgroundColor: colors.surfaceWarm,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
  },
  assistPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.inkSecondary,
  },
  rowCard: {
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
  receiptIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.goodBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowBody: {
    flex: 1,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.ink,
  },
  rowSub: {
    fontSize: 13,
    color: colors.inkSecondary,
    marginTop: 2,
  },
  rowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  rowAmount: {
    fontSize: 15.5,
    fontWeight: '700',
    color: colors.ink,
  },
});
