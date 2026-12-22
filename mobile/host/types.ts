export interface MeRecord {
  user_id: string;
  name: string;
  email: string;
  phone_number?: string | null;
  today?: string;
}

export interface PropertyImage {
  id: string;
  url: string;
}

export interface PropertyRecord {
  property_id: string;
  host_id: string;
  name: string;
  title?: string | null;
  address_line1: string;
  city: string;
  state: string;
  zip_code: string;
  property_type: string;
  rent_amount: number;
  bedrooms: number;
  bathrooms: number;
  square_footage?: number | null;
  description?: string | null;
  is_available: boolean;
  occupied?: boolean;
  booked?: boolean;
  owner?: string;
  amenities?: string[] | null;
  images?: PropertyImage[] | null;
  listed_days?: number | null;
}

export interface ComplexRecord {
  id: string;
  host_id: string;
  building: string;
  address: string;
  city: string;
  state: string;
  zip: string;
}

export interface UnitGroup {
  property_id: string;
  building: string;
  unit: string;
  complex_id: string;
}

export interface ApplicationRecord {
  application_id: string;
  property_id: string;
  guest_id: string;
  host_id: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN' | string;
  submitted_at: string;
  name: string;
  email: string;
  personal_info?: {
    phone?: string;
    move?: string;
    notes?: string;
  } | null;
  rental_history?: string | null;
  employment_details?: string | null;
}

export interface LeaseRecord {
  lease_id: string;
  property_id: string;
  host_id: string;
  guest_id: string;
  tenant: string;
  email?: string | null;
  phone_number?: string | null;
  start_date: string;
  end_date: string;
  rent_amount: number;
  security_deposit: number;
  pdf?: boolean;
  offline?: boolean;
  first_due?: string | null;
  monthly_from?: string | null;
  prior_end?: string | null;
  final_day?: string | null;
}

export interface PaymentReceipt {
  id: string;
  posted: string;
  kind: string;
  amount: number;
  memo?: string | null;
  reversal_of?: string | null;
  opening?: boolean;
}

export interface PaymentRecord {
  payment_id: string;
  lease_id: string;
  property_id: string;
  host_id: string;
  guest_id: string;
  amount: number;
  payment_date: string;
  payment_type: string;
  payment_status: string;
  paid_on?: string | null;
  payment_method?: string | null;
  resident_paid: number;
  resident_due: number;
  prepaid: number;
  assistance: number;
  authority?: string | null;
  agency_paid: number;
  pending_check: number;
  revision?: number;
  carried?: boolean;
  transaction_id?: string | null;
  receipts: PaymentReceipt[];
}

export interface CheckRecord {
  id: string;
  payment_id: string;
  authority: string;
  reference: string;
  amount: number;
  received: string;
  deposited?: string | null;
  cleared?: string | null;
  returned?: string | null;
  reason?: string | null;
  bank?: string | null;
  deposit_ref?: string | null;
  scanned?: boolean;
}

export interface ExpenseRecord {
  id: string;
  property_id: string;
  title: string;
  amount: number;
  incurred: string;
  account: string;
  bill_id?: string | null;
  receipt?: string | null;
}

export interface BillRecord {
  id: string;
  host_id: string;
  vendor_id: string;
  vendor: string;
  property_id: string;
  invoice: string;
  title: string;
  issued: string;
  due: string;
  amount: number;
  balance: number;
  account: string;
  approved?: string | null;
  voided?: string | null;
  reason?: string | null;
  revision: number;
}

export interface VendorRecord {
  id: string;
  host_id: string;
  name: string;
  trade?: string | null;
  phone?: string | null;
  email?: string | null;
}

export interface RepairRecord {
  id: string;
  property_id: string;
  host_id: string;
  reporter: string;
  name: string;
  title: string;
  notes?: string | null;
  priority: 'Urgent' | 'Normal' | 'Low' | string;
  status: 'Open' | 'In progress' | 'Resolved' | string;
  created: string;
}

export interface BookEntry {
  id: string;
  host_id: string;
  property_id?: string | null;
  payment_id?: string | null;
  expense_id?: string | null;
  check_id?: string | null;
  posted: string;
  kind: string;
  amount: number;
  memo?: string | null;
  reversal_of?: string | null;
  opening?: boolean;
  line_id?: string | null;
}

export interface ChartAccount {
  code: string;
  name: string;
  class: 'Asset' | 'Liability' | 'Equity' | 'Income' | 'Expense' | string;
}

export interface JournalEntry {
  id: string;
  host_id: string;
  property_id?: string | null;
  posted: string;
  debit: string;
  credit: string;
  amount: number;
  memo?: string | null;
  reversal_of?: string | null;
}

export interface LockRecord {
  through_date: string;
}

export interface HostState {
  me: MeRecord;
  today: string;
  month: string;
  properties: PropertyRecord[];
  complexes: ComplexRecord[];
  groups: UnitGroup[];
  applications: ApplicationRecord[];
  leases: LeaseRecord[];
  payments: PaymentRecord[];
  checks: CheckRecord[];
  expenses: ExpenseRecord[];
  bills: BillRecord[];
  vendors: VendorRecord[];
  repairs: RepairRecord[];
  book: BookEntry[];
  chart: ChartAccount[];
  journal: JournalEntry[];
  locks: LockRecord[];
  propById: (id?: string | null) => PropertyRecord | undefined;
  leaseById: (id?: string | null) => LeaseRecord | undefined;
  groupByProp: (id?: string | null) => UnitGroup | undefined;
}

export interface PortfolioEntry {
  key: string;
  complexId?: string;
  building: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  units: PropertyRecord[];
  counts: {
    total: number;
    occupied: number;
    reserved: number;
    vacant: number;
    offMarket: number;
  };
  occupancyPct: number;
  outstanding: number;
  openRepairs: number;
  urgentRepairs: number;
  heroPhoto: string | null;
  photoCount: number;
  seed: number;
}

export type HostModal =
  | { kind: 'application'; applicationId: string }
  | { kind: 'lease'; leaseId: string }
  | { kind: 'create-lease'; applicationId?: string }
  | { kind: 'repair'; repairId: string }
  | { kind: 'new-repair'; propertyId?: string }
  | { kind: 'create-complex' }
  | { kind: 'property-form'; property?: PropertyRecord; complex?: ComplexRecord }
  | { kind: 'payment'; paymentId: string }
  | { kind: 'new-expense'; propertyId?: string }
  | { kind: 'new-bill'; propertyId?: string }
  | { kind: 'bill'; billId: string };

export const round2 = (n: number): number => Math.round((Number(n) || 0) * 100) / 100;

export const sumAmounts = (items: Array<{ amount?: number | string | null }>): number =>
  items.reduce((acc, item) => acc + Math.round((Number(item.amount) || 0) * 100), 0) / 100;

export const agencyDue = (p: PaymentRecord): number =>
  round2((Number(p.assistance) || 0) - (Number(p.agency_paid) || 0));

export const totalDue = (p: PaymentRecord): number =>
  round2((Number(p.resident_due) || 0) + agencyDue(p));

export const propertyStatus = (p: PropertyRecord): 'Occupied' | 'Reserved' | 'Vacant' | 'Off market' => {
  if (p.occupied) return 'Occupied';
  if (p.booked) return 'Reserved';
  if (p.is_available) return 'Vacant';
  return 'Off market';
};

export const paymentStatusLabel = (p: PaymentRecord, today: string): string => {
  if (!(Number(p.resident_due) > 0)) {
    return agencyDue(p) > 0 ? 'Agency pending' : 'Paid';
  }
  if (p.payment_date < today) return 'Overdue';
  if (p.payment_date > today) return 'Scheduled';
  return 'Due';
};

export const leaseStatusLabel = (l: LeaseRecord, today: string): 'Active' | 'Expiring' | 'Upcoming' | 'Expired' => {
  if (l.end_date < today) return 'Expired';
  if (l.start_date > today) return 'Upcoming';
  if (l.end_date !== '9999-12-31') {
    const days = (Date.parse(l.end_date) - Date.parse(today)) / 86400000;
    if (days >= 0 && days <= 30) return 'Expiring';
  }
  return 'Active';
};

export const initials = (name?: string | null): string =>
  String(name || '?')
    .trim()
    .split(/\s+/)
    .map((part) => part[0] || '')
    .slice(0, 2)
    .join('')
    .toUpperCase() || '?';

export const formatMonthLabel = (ym: string): string => {
  if (!ym || ym === 'All') return 'All dates';
  const d = new Date(ym + '-15T12:00:00');
  if (Number.isNaN(d.getTime())) return ym;
  return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
};

export const shiftMonth = (ym: string, delta: number): string => {
  const [yStr, mStr] = ym.split('-');
  const d = new Date(Number(yStr), Number(mStr) - 1 + delta, 15);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
};

export const hashSeed = (str: string): number => {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = ((h * 31) + str.charCodeAt(i)) >>> 0;
  }
  return h;
};

export function deriveHostState(raw: any): HostState {
  const me: MeRecord = raw?.me?.[0] || {
    user_id: '',
    name: 'Host',
    email: '',
    today: new Date().toISOString().slice(0, 10),
  };
  const today = me.today ? String(me.today).slice(0, 10) : new Date().toISOString().slice(0, 10);
  const month = today.slice(0, 7);
  const uid = me.user_id;

  const allProps: PropertyRecord[] = Array.isArray(raw?.properties) ? raw.properties : [];
  const properties = allProps.filter((p: PropertyRecord) => p.host_id === uid);
  const complexes: ComplexRecord[] = Array.isArray(raw?.complexes) ? raw.complexes : [];
  const groups: UnitGroup[] = Array.isArray(raw?.groups) ? raw.groups : [];
  const applications: ApplicationRecord[] = (Array.isArray(raw?.applications) ? raw.applications : []).filter(
    (a: ApplicationRecord) => a.host_id === uid,
  );
  const leases: LeaseRecord[] = (Array.isArray(raw?.leases) ? raw.leases : []).filter(
    (l: LeaseRecord) => l.host_id === uid,
  );
  const payments: PaymentRecord[] = (Array.isArray(raw?.payments) ? raw.payments : [])
    .filter((p: PaymentRecord) => p.host_id === uid)
    .map((p: PaymentRecord) => ({
      ...p,
      receipts: Array.isArray(p.receipts) ? p.receipts : [],
    }));
  const checks: CheckRecord[] = Array.isArray(raw?.checks) ? raw.checks : [];
  const expenses: ExpenseRecord[] = Array.isArray(raw?.expenses) ? raw.expenses : [];
  const bills: BillRecord[] = Array.isArray(raw?.bills) ? raw.bills : [];
  const vendors: VendorRecord[] = Array.isArray(raw?.vendors) ? raw.vendors : [];
  const repairs: RepairRecord[] = (Array.isArray(raw?.repairs) ? raw.repairs : []).filter(
    (r: RepairRecord) => r.host_id === uid,
  );
  const book: BookEntry[] = Array.isArray(raw?.book) ? raw.book : [];
  const chart: ChartAccount[] = Array.isArray(raw?.chart) ? raw.chart : [];
  const journal: JournalEntry[] = Array.isArray(raw?.journal) ? raw.journal : [];
  const locks: LockRecord[] = Array.isArray(raw?.locks) ? raw.locks : [];

  const propMap = new Map<string, PropertyRecord>(allProps.map((p) => [p.property_id, p]));
  const leaseMap = new Map<string, LeaseRecord>(leases.map((l) => [l.lease_id, l]));
  const groupMap = new Map<string, UnitGroup>(groups.map((g) => [g.property_id, g]));

  return {
    me,
    today,
    month,
    properties,
    complexes,
    groups,
    applications,
    leases,
    payments,
    checks,
    expenses,
    bills,
    vendors,
    repairs,
    book,
    chart,
    journal,
    locks,
    propById: (id?: string | null) => (id ? propMap.get(id) : undefined),
    leaseById: (id?: string | null) => (id ? leaseMap.get(id) : undefined),
    groupByProp: (id?: string | null) => (id ? groupMap.get(id) : undefined),
  };
}

export function buildPortfolioEntries(state: HostState): PortfolioEntry[] {
  const complexMap = new Map<string, { rec: ComplexRecord; units: PropertyRecord[] }>();
  for (const c of state.complexes) {
    complexMap.set(c.id, { rec: c, units: [] });
  }
  const standalone: PropertyRecord[] = [];
  for (const p of state.properties) {
    const g = state.groupByProp(p.property_id);
    const bucket = g ? complexMap.get(g.complex_id) : undefined;
    if (bucket) {
      bucket.units.push(p);
    } else {
      standalone.push(p);
    }
  }

  const monthRent = state.payments.filter(
    (p) => p.payment_type === 'Rent' && String(p.payment_date || '').startsWith(state.month),
  );

  const toEntry = (
    key: string,
    building: string,
    address: string,
    city: string,
    stateCode: string,
    zip: string,
    units: PropertyRecord[],
    complexId?: string,
  ): PortfolioEntry => {
    const sortedUnits = [...units].sort((a, b) => {
      const la = state.groupByProp(a.property_id)?.unit || a.name;
      const lb = state.groupByProp(b.property_id)?.unit || b.name;
      return la.localeCompare(lb, undefined, { numeric: true });
    });
    const ids = new Set(sortedUnits.map((u) => u.property_id));
    const counts = { total: sortedUnits.length, occupied: 0, reserved: 0, vacant: 0, offMarket: 0 };
    const photos: string[] = [];
    const seenPhotos = new Set<string>();
    for (const u of sortedUnits) {
      const st = propertyStatus(u);
      if (st === 'Occupied') counts.occupied++;
      else if (st === 'Reserved') counts.reserved++;
      else if (st === 'Vacant') counts.vacant++;
      else counts.offMarket++;
      for (const img of u.images || []) {
        if (img?.url && !seenPhotos.has(img.url)) {
          seenPhotos.add(img.url);
          photos.push(img.url);
        }
      }
    }
    const occupancyPct = counts.total ? Math.round((counts.occupied / counts.total) * 100) : 0;
    const outstanding = round2(
      monthRent
        .filter((r) => ids.has(r.property_id))
        .reduce((acc, r) => acc + totalDue(r), 0),
    );
    const openRep = state.repairs.filter(
      (r) => ids.has(r.property_id) && r.status !== 'Resolved',
    );
    const urgentRepairs = openRep.filter((r) => r.priority === 'Urgent').length;

    return {
      key,
      complexId,
      building,
      address,
      city,
      state: stateCode,
      zip,
      units: sortedUnits,
      counts,
      occupancyPct,
      outstanding,
      openRepairs: openRep.length,
      urgentRepairs,
      heroPhoto: photos[0] || null,
      photoCount: photos.length,
      seed: hashSeed(key || building),
    };
  };

  const entries: PortfolioEntry[] = [];
  for (const [id, { rec, units }] of complexMap.entries()) {
    if (units.length > 0) {
      entries.push(toEntry(id, rec.building, rec.address, rec.city, rec.state, rec.zip, units, id));
    }
  }
  for (const p of standalone) {
    entries.push(
      toEntry(
        p.property_id,
        p.name,
        p.address_line1,
        p.city,
        p.state,
        p.zip_code,
        [p],
      ),
    );
  }

  return entries.sort((a, b) => {
    const score = (e: PortfolioEntry) =>
      e.urgentRepairs * 10000 +
      (e.outstanding > 0 ? 1000 + Math.min(e.outstanding, 50000) / 10 : 0) +
      e.counts.vacant * 400 +
      e.openRepairs * 120 +
      (100 - e.occupancyPct);
    return score(b) - score(a) || a.building.localeCompare(b.building);
  });
}

export interface IncomeStatement {
  income: number;
  expenses: number;
  profit: number;
  incomeRows: Array<{ code: string; name: string; amount: number }>;
  expenseRows: Array<{ code: string; name: string; amount: number }>;
}

export function computeIncomeStatement(
  chart: ChartAccount[],
  journal: JournalEntry[],
  span: 'month' | 'ytd' | 'all',
  month: string,
  today: string,
): IncomeStatement {
  const start =
    span === 'month' ? `${month}-01` : span === 'ytd' ? `${month.slice(0, 4)}-01-01` : '0000-01-01';
  const end = span === 'month' ? `${month}-31` : span === 'ytd' ? today : '9999-12-31';

  const byCode = new Map<string, { code: string; name: string; cls: string; debit: number; credit: number }>();
  for (const acc of chart) {
    byCode.set(acc.code, { code: acc.code, name: acc.name, cls: acc.class, debit: 0, credit: 0 });
  }

  for (const j of journal) {
    if (j.posted < start || j.posted > end) continue;
    const amt = Math.round((Number(j.amount) || 0) * 100);
    const d = byCode.get(j.debit);
    if (d) d.debit += amt;
    const c = byCode.get(j.credit);
    if (c) c.credit += amt;
  }

  const incomeRows: Array<{ code: string; name: string; amount: number }> = [];
  const expenseRows: Array<{ code: string; name: string; amount: number }> = [];
  let incomeCents = 0;
  let expenseCents = 0;

  for (const row of byCode.values()) {
    if (row.cls === 'Income') {
      const net = row.credit - row.debit;
      if (net !== 0) {
        incomeCents += net;
        incomeRows.push({ code: row.code, name: row.name, amount: net / 100 });
      }
    } else if (row.cls === 'Expense') {
      const net = row.debit - row.credit;
      if (net !== 0) {
        expenseCents += net;
        expenseRows.push({ code: row.code, name: row.name, amount: net / 100 });
      }
    }
  }

  return {
    income: incomeCents / 100,
    expenses: expenseCents / 100,
    profit: (incomeCents - expenseCents) / 100,
    incomeRows: incomeRows.sort((a, b) => b.amount - a.amount),
    expenseRows: expenseRows.sort((a, b) => b.amount - a.amount),
  };
}
