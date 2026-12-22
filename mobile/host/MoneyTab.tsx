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
  SegmentedBar,
  StatusPill,
} from './theme';
import {
  type HostModal,
  type HostState,
  agencyDue,
  computeIncomeStatement,
  formatMonthLabel,
  paymentStatusLabel,
  round2,
  shiftMonth,
  sumAmounts,
  totalDue,
} from './types';

interface MoneyTabProps {
  state: HostState;
  openModal: (modal: HostModal) => void;
}

export function MoneyTab({ state, openModal }: MoneyTabProps) {
  const [section, setSection] = useState<'collections' | 'expenses' | 'books'>('collections');
  const [period, setPeriod] = useState<string>(state.month);
  const [payFilter, setPayFilter] = useState<string>('All');
  const [bookSpan, setBookSpan] = useState<'month' | 'ytd' | 'all'>('month');

  const filteredPayments = useMemo(() => {
    return state.payments
      .filter((p) => {
        if (period !== 'All' && !String(p.payment_date || '').startsWith(period)) {
          return false;
        }
        const st = paymentStatusLabel(p, state.today);
        if (payFilter === 'All') return true;
        if (payFilter === 'Unpaid') return totalDue(p) > 0;
        if (payFilter === 'Assisted') return Number(p.assistance) > 0;
        if (payFilter === 'Agency due') return agencyDue(p) > 0;
        return st === payFilter;
      })
      .sort((a, b) => {
        const aDue = totalDue(a) > 0 ? 0 : 1;
        const bDue = totalDue(b) > 0 ? 0 : 1;
        return aDue - bDue || a.payment_date.localeCompare(b.payment_date);
      });
  }, [state.payments, state.today, period, payFilter]);

  const payTotals = useMemo(() => {
    const collected = round2(
      filteredPayments.reduce(
        (acc, p) => acc + Number(p.resident_paid || 0) + Number(p.agency_paid || 0),
        0,
      ),
    );
    const resident = round2(
      filteredPayments.reduce((acc, p) => acc + Number(p.resident_due || 0), 0),
    );
    const agency = round2(
      filteredPayments.reduce((acc, p) => acc + agencyDue(p), 0),
    );
    const total = round2(collected + resident + agency);
    return { collected, resident, agency, total };
  }, [filteredPayments]);

  const expenseTotal = useMemo(() => sumAmounts(state.expenses), [state.expenses]);

  const activeBills = useMemo(
    () => state.bills.filter((b) => !b.voided),
    [state.bills],
  );

  const pnl = useMemo(
    () => computeIncomeStatement(state.chart, state.journal, bookSpan, state.month, state.today),
    [state.chart, state.journal, bookSpan, state.month, state.today],
  );

  const accountNames = useMemo(() => {
    const m = new Map<string, string>();
    for (const a of state.chart) {
      m.set(a.code, a.name);
    }
    return m;
  }, [state.chart]);

  const lockDate = state.locks[0]?.through_date;

  return (
    <ScrollView
      style={S.screen}
      contentContainerStyle={S.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      <View style={S.pageHeader}>
        <View style={{ flex: 1 }}>
          <Text style={S.pageEyebrow}>Financials</Text>
          <Text style={S.pageTitle}>Money</Text>
        </View>
        {state.properties.length > 0 ? (
          <Pressable
            onPress={() => openModal({ kind: 'new-expense' })}
            style={S.btnSmallPrimary}
          >
            <Ionicons name="add" size={15} color={C.white} />
            <Text style={S.btnSmallPrimaryText}>Expense</Text>
          </Pressable>
        ) : null}
      </View>

      <SegmentedBar
        options={[
          { key: 'collections', label: 'Collections' },
          { key: 'expenses', label: 'Expenses' },
          { key: 'books', label: 'Books' },
        ]}
        selected={section}
        onSelect={(k) => setSection(k as 'collections' | 'expenses' | 'books')}
      />

      {/* 1. COLLECTIONS */}
      {section === 'collections' ? (
        <>
          {/* Period Stepper */}
          <View style={styles.periodBar}>
            <View style={styles.monthStepper}>
              <Pressable
                onPress={() =>
                  setPeriod(period === 'All' ? state.month : shiftMonth(period, -1))
                }
                hitSlop={8}
                style={styles.stepBtn}
              >
                <Ionicons name="chevron-back" size={17} color={C.ink} />
              </Pressable>
              <Text style={styles.periodLabel}>{formatMonthLabel(period)}</Text>
              <Pressable
                onPress={() =>
                  setPeriod(period === 'All' ? state.month : shiftMonth(period, 1))
                }
                hitSlop={8}
                style={styles.stepBtn}
              >
                <Ionicons name="chevron-forward" size={17} color={C.ink} />
              </Pressable>
            </View>
            <Pressable
              onPress={() => setPeriod(period === 'All' ? state.month : 'All')}
              style={S.btnSmallSecondary}
            >
              <Text style={S.btnSmallSecondaryText}>
                {period === 'All' ? 'This month' : 'All dates'}
              </Text>
            </Pressable>
          </View>

          <View style={{ marginBottom: 14 }}>
            <ChipPicker
              options={[
                { key: 'All', label: 'All' },
                { key: 'Unpaid', label: 'Unpaid' },
                { key: 'Overdue', label: 'Overdue' },
                { key: 'Paid', label: 'Paid' },
                { key: 'Assisted', label: 'Section 8' },
                { key: 'Agency due', label: 'Agency due' },
              ]}
              selected={payFilter}
              onSelect={setPayFilter}
            />
          </View>

          {/* Collections Summary Card */}
          <View style={[S.card, { marginBottom: 16 }]}>
            <View style={styles.balanceRow}>
              <View style={styles.balanceCol}>
                <Text style={styles.balanceLabel}>Collected</Text>
                <Text style={[styles.balanceVal, { color: C.good }]}>
                  {money(payTotals.collected)}
                </Text>
              </View>
              <View style={styles.balanceCol}>
                <Text style={styles.balanceLabel}>Resident due</Text>
                <Text
                  style={[
                    styles.balanceVal,
                    payTotals.resident > 0 ? { color: C.primary } : null,
                  ]}
                >
                  {money(payTotals.resident)}
                </Text>
              </View>
              <View style={styles.balanceCol}>
                <Text style={styles.balanceLabel}>Agency due</Text>
                <Text
                  style={[
                    styles.balanceVal,
                    payTotals.agency > 0 ? { color: C.info } : null,
                  ]}
                >
                  {money(payTotals.agency)}
                </Text>
              </View>
            </View>
            {payTotals.total > 0 ? (
              <View style={[S.progressTrack, { marginTop: 12 }]}>
                {payTotals.collected > 0 ? (
                  <View style={{ flex: payTotals.collected, backgroundColor: C.good }} />
                ) : null}
                {payTotals.resident > 0 ? (
                  <View style={{ flex: payTotals.resident, backgroundColor: C.primary }} />
                ) : null}
                {payTotals.agency > 0 ? (
                  <View style={{ flex: payTotals.agency, backgroundColor: C.info }} />
                ) : null}
              </View>
            ) : null}
          </View>

          {/* Payment List */}
          {filteredPayments.length > 0 ? (
            <View style={S.cardTight}>
              {filteredPayments.map((p, idx) => {
                const prop = state.propById(p.property_id);
                const lease = state.leaseById(p.lease_id);
                const st = paymentStatusLabel(p, state.today);
                const agDue = agencyDue(p);
                return (
                  <Pressable
                    key={p.payment_id}
                    onPress={() => openModal({ kind: 'payment', paymentId: p.payment_id })}
                    style={[S.listRow, idx > 0 ? S.rowDivider : null]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={S.rowTitle} numberOfLines={1}>
                        {lease?.tenant || 'Resident'} · {p.carried ? 'Prior rent' : p.payment_type}
                      </Text>
                      <Text style={S.rowSub} numberOfLines={1}>
                        {prop?.name || 'Unit'} · {date(p.payment_date)}
                      </Text>
                      {Number(p.assistance) > 0 ? (
                        <Text style={styles.assistSub} numberOfLines={1}>
                          {p.authority || 'Agency'}: {agDue > 0 ? `${money(agDue)} due` : 'paid'}
                          {Number(p.pending_check) > 0
                            ? ` (${money(p.pending_check)} check pending)`
                            : ''}
                        </Text>
                      ) : null}
                    </View>
                    <View style={{ alignItems: 'flex-end', gap: 5 }}>
                      <Text style={styles.amountStrong}>{money(p.amount)}</Text>
                      <StatusPill label={st} />
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ) : (
            <EmptyState
              icon="wallet-outline"
              title="No charges match this view"
              subtitle="Switch to All dates or another status filter to inspect other rent and deposit charges."
            />
          )}
        </>
      ) : null}

      {/* 2. EXPENSES & VENDOR BILLS */}
      {section === 'expenses' ? (
        <>
          {state.properties.length > 0 ? (
            <View style={[S.pairRow, { marginBottom: 16 }]}>
              <Pressable
                onPress={() => openModal({ kind: 'new-expense' })}
                style={[S.btnPrimary, { flex: 1 }]}
              >
                <Ionicons name="receipt-outline" size={16} color={C.white} />
                <Text style={S.btnPrimaryText}>Add expense</Text>
              </Pressable>
              <Pressable
                onPress={() => openModal({ kind: 'new-bill' })}
                style={[S.btnSecondary, { flex: 1 }]}
              >
                <Ionicons name="document-outline" size={16} color={C.ink} />
                <Text style={S.btnSecondaryText}>New bill</Text>
              </Pressable>
            </View>
          ) : null}

          {activeBills.length > 0 ? (
            <>
              <SectionHeader
                title="Vendor bills"
                subtitle={`${activeBills.length} active`}
              />
              <View style={[S.cardTight, { marginBottom: 8 }]}>
                {activeBills.map((b, idx) => {
                  const prop = state.propById(b.property_id);
                  const billStatus =
                    Number(b.balance) <= 0
                      ? 'Paid'
                      : b.approved
                        ? 'Approved'
                        : 'Pending';
                  return (
                    <Pressable
                      key={b.id}
                      onPress={() => openModal({ kind: 'bill', billId: b.id })}
                      style={[S.listRow, idx > 0 ? S.rowDivider : null]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={S.rowTitle} numberOfLines={1}>
                          {b.vendor} · #{b.invoice}
                        </Text>
                        <Text style={S.rowSub} numberOfLines={1}>
                          {b.title} · {prop?.name || 'Unit'} · Due {date(b.due)}
                        </Text>
                      </View>
                      <View style={{ alignItems: 'flex-end', gap: 5 }}>
                        <Text style={styles.amountStrong}>
                          {money(Number(b.balance) > 0 ? b.balance : b.amount)}
                        </Text>
                        <StatusPill label={billStatus} />
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </>
          ) : null}

          <SectionHeader
            title="Recorded expenses"
            subtitle={
              state.expenses.length > 0
                ? `${state.expenses.length} entries · ${money(expenseTotal)} total`
                : 'No expenses recorded yet'
            }
          />
          {state.expenses.length > 0 ? (
            <View style={S.cardTight}>
              {state.expenses.map((e, idx) => {
                const prop = state.propById(e.property_id);
                const accName = accountNames.get(e.account) || e.account;
                return (
                  <View
                    key={e.id}
                    style={[S.listRow, idx > 0 ? S.rowDivider : null]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={S.rowTitle} numberOfLines={1}>
                        {e.title}
                      </Text>
                      <Text style={S.rowSub} numberOfLines={1}>
                        {prop?.name || 'Unit'} · {accName} · {date(e.incurred)}
                      </Text>
                    </View>
                    <Text style={styles.amountStrong}>{money(e.amount)}</Text>
                  </View>
                );
              })}
            </View>
          ) : (
            <EmptyState
              icon="receipt-outline"
              title="No expenses yet"
              subtitle="Record repairs, utilities, insurance, or vendor bills to keep your books accurate."
              actionLabel={state.properties.length > 0 ? 'Add expense' : undefined}
              onAction={
                state.properties.length > 0
                  ? () => openModal({ kind: 'new-expense' })
                  : undefined
              }
            />
          )}
        </>
      ) : null}

      {/* 3. BOOKS & INCOME STATEMENT */}
      {section === 'books' ? (
        <>
          <View style={styles.booksHeaderRow}>
            <ChipPicker
              options={[
                { key: 'month', label: formatMonthLabel(state.month) },
                { key: 'ytd', label: 'Year to date' },
                { key: 'all', label: 'All time' },
              ]}
              selected={bookSpan}
              onSelect={(k) => setBookSpan(k as 'month' | 'ytd' | 'all')}
            />
          </View>

          {lockDate ? (
            <View style={styles.lockBanner}>
              <Ionicons name="lock-closed-outline" size={15} color={C.inkMuted} />
              <Text style={styles.lockText}>Books locked through {date(lockDate)}</Text>
            </View>
          ) : null}

          {/* Income Statement Summary */}
          <View style={[S.card, { marginTop: 10 }]}>
            <Text style={styles.balanceLabel}>Net operating income</Text>
            <Text
              style={[
                styles.netIncomeVal,
                pnl.profit < 0 ? { color: C.bad } : { color: C.ink },
              ]}
            >
              {money(pnl.profit)}
            </Text>

            <View style={[styles.balanceRow, { marginTop: 14 }]}>
              <View style={styles.balanceCol}>
                <Text style={styles.balanceLabel}>Income</Text>
                <Text style={[styles.balanceVal, { color: C.good }]}>
                  {money(pnl.income)}
                </Text>
              </View>
              <View style={styles.balanceCol}>
                <Text style={styles.balanceLabel}>Expenses</Text>
                <Text style={[styles.balanceVal, { color: C.primary }]}>
                  {money(pnl.expenses)}
                </Text>
              </View>
            </View>

            {(pnl.incomeRows.length > 0 || pnl.expenseRows.length > 0) ? (
              <View style={{ marginTop: 14, borderTopWidth: 1, borderColor: C.border, paddingTop: 10 }}>
                {pnl.incomeRows.map((row) => (
                  <View key={row.code} style={styles.pnlRow}>
                    <Text style={styles.pnlLabel} numberOfLines={1}>
                      {row.code} · {row.name}
                    </Text>
                    <Text style={[styles.pnlAmt, { color: C.good }]}>
                      +{money(row.amount)}
                    </Text>
                  </View>
                ))}
                {pnl.expenseRows.map((row) => (
                  <View key={row.code} style={styles.pnlRow}>
                    <Text style={styles.pnlLabel} numberOfLines={1}>
                      {row.code} · {row.name}
                    </Text>
                    <Text style={styles.pnlAmt}>-{money(row.amount)}</Text>
                  </View>
                ))}
              </View>
            ) : null}
          </View>

          {/* Cash Book */}
          <SectionHeader
            title="Cash book"
            subtitle={
              state.book.length > 0
                ? `Showing ${Math.min(state.book.length, 40)} of ${state.book.length} entries`
                : 'No cash entries yet'
            }
          />
          {state.book.length > 0 ? (
            <View style={S.cardTight}>
              {state.book.slice(0, 40).map((entry, idx) => {
                const prop = state.propById(entry.property_id);
                const amt = Number(entry.amount) || 0;
                const positive = amt >= 0;
                return (
                  <View
                    key={entry.id}
                    style={[S.listRow, idx > 0 ? S.rowDivider : null]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={S.rowTitle} numberOfLines={1}>
                        {entry.kind}
                        {prop?.name ? ` · ${prop.name}` : ''}
                      </Text>
                      <Text style={S.rowSub} numberOfLines={1}>
                        {date(entry.posted)}
                        {entry.memo ? ` · ${entry.memo}` : ''}
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end', gap: 4 }}>
                      <Text
                        style={[
                          styles.amountStrong,
                          { color: positive ? C.good : C.ink },
                        ]}
                      >
                        {positive ? '+' : ''}
                        {money(amt)}
                      </Text>
                      <StatusPill label={entry.line_id ? 'Matched' : 'Unmatched'} />
                    </View>
                  </View>
                );
              })}
            </View>
          ) : (
            <EmptyState
              icon="book-outline"
              title="No cash book entries yet"
              subtitle="Recorded rent payments, cleared Section 8 checks, and expenses post here automatically."
            />
          )}
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  periodBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    gap: 10,
  },
  monthStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.borderStrong,
    borderRadius: 999,
    paddingHorizontal: 6,
    paddingVertical: 4,
    gap: 8,
  },
  stepBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  periodLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: C.ink,
    minWidth: 82,
    textAlign: 'center',
  },
  balanceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
  },
  balanceCol: {
    flex: 1,
  },
  balanceLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: C.inkSubtle,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  balanceVal: {
    fontSize: 18,
    fontWeight: '700',
    color: C.ink,
    marginTop: 4,
  },
  amountStrong: {
    fontSize: 15,
    fontWeight: '700',
    color: C.ink,
  },
  assistSub: {
    fontSize: 12,
    color: C.info,
    marginTop: 3,
    fontWeight: '500',
  },
  booksHeaderRow: {
    marginBottom: 6,
  },
  lockBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: C.surfaceWarm,
    marginTop: 6,
  },
  lockText: {
    fontSize: 12,
    fontWeight: '600',
    color: C.inkMuted,
  },
  netIncomeVal: {
    fontSize: 30,
    fontWeight: '700',
    marginTop: 4,
    letterSpacing: -0.6,
  },
  pnlRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
    gap: 10,
  },
  pnlLabel: {
    fontSize: 13,
    color: C.inkMuted,
    flex: 1,
  },
  pnlAmt: {
    fontSize: 13,
    fontWeight: '700',
    color: C.ink,
  },
});
