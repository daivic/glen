export interface PropertyImage {
  id: string;
  url: string;
}

export interface RentalProperty {
  property_id: string;
  host_id: string;
  owner: string;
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
  amenities?: string[] | null;
  images?: PropertyImage[] | null;
  is_available: boolean;
  occupied: boolean;
  booked: boolean;
}

export interface ApplicationInfo {
  phone?: string;
  move?: string;
  notes?: string;
}

export interface Application {
  application_id: string;
  property_id: string;
  guest_id: string;
  host_id: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN' | string;
  submitted_at: string;
  personal_info?: ApplicationInfo | null;
  rental_history?: string | null;
  employment_details?: string | null;
  name: string;
  email: string;
}

export interface Lease {
  lease_id: string;
  property_id: string;
  guest_id: string;
  host_id: string;
  start_date: string;
  end_date: string;
  rent_amount: number;
  security_deposit: number;
  pdf?: boolean;
  tenant: string;
  email?: string;
  phone_number?: string | null;
  monthly_from?: string | null;
  prior_end?: string | null;
  scheduled_until?: string | null;
  final_day?: string | null;
  offline?: boolean;
}

export interface PaymentReceipt {
  id: string;
  posted: string;
  kind: string;
  amount: number;
  method: string;
  reversed?: boolean;
}

export interface PaymentCharge {
  payment_id: string;
  lease_id: string;
  property_id: string;
  guest_id: string;
  host_id: string;
  amount: number;
  payment_date: string;
  payment_method?: string | null;
  transaction_id?: string | null;
  payment_status: 'PENDING' | 'CHECKOUT' | 'PAID' | string;
  payment_type: string;
  paid_on?: string | null;
  assistance: number;
  authority?: string | null;
  resident_paid: number;
  revision: number;
  resident_due: number;
  agency_paid: number;
  pending_check: number;
  receipts: PaymentReceipt[];
  prepaid: number;
  carried?: boolean;
}

export interface CheckStatus {
  payment_id: string;
  amount: number;
  received: string;
  deposited?: string | null;
  cleared?: string | null;
  returned?: string | null;
}

export interface RepairRequest {
  id: string;
  property_id: string;
  reporter: string;
  host_id: string;
  title: string;
  notes?: string | null;
  priority: 'Normal' | 'Urgent' | 'Low' | string;
  status: 'Open' | 'In progress' | 'Resolved' | string;
  created: string;
  name: string;
}

export interface UserProfile {
  user_id: string;
  name: string;
  email: string;
  phone_number?: string | null;
  today: string;
}

export interface GlenState {
  config?: { authenticated?: boolean; demo?: boolean; private?: boolean; stripe?: boolean };
  me: UserProfile[];
  properties: RentalProperty[];
  applications: Application[];
  leases: Lease[];
  payments: PaymentCharge[];
  checkStatus?: CheckStatus[];
  repairs: RepairRequest[];
}

export function roundMoney(n: number | string | null | undefined): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

export function agencyDue(p: PaymentCharge): number {
  return roundMoney(Number(p.assistance || 0) - Number(p.agency_paid || 0));
}

export function leaseState(lease: Lease, today: string): 'Upcoming' | 'Expired' | 'Active' {
  if (lease.start_date > today) return 'Upcoming';
  if (lease.end_date < today) return 'Expired';
  return 'Active';
}

export function isLeaseExpiring(lease: Lease, today: string): boolean {
  if (lease.end_date === '9999-12-31' || lease.end_date < today) return false;
  const diff = Date.parse(lease.end_date) - Date.parse(today);
  return diff >= 0 && diff <= 30 * 86400000;
}

export function guestPaymentState(
  p: PaymentCharge,
  today: string,
): 'Paid' | 'Checkout' | 'Overdue' | 'Scheduled' | 'Due' {
  const due = roundMoney(p.resident_due);
  if (due <= 0) return 'Paid';
  if (p.payment_status === 'CHECKOUT') return 'Checkout';
  if (p.payment_date < today) return 'Overdue';
  if (p.payment_date > today) return 'Scheduled';
  return 'Due';
}

export function formatPropertyType(kind?: string | null): string {
  switch ((kind || '').toUpperCase()) {
    case 'HOME':
      return 'Home';
    case 'APARTMENT':
      return 'Apartment';
    case 'ROOM':
      return 'Room';
    default:
      return kind || 'Home';
  }
}

export function formatBedsBaths(p: RentalProperty): string {
  const beds = Number(p.bedrooms) === 0 ? 'Studio' : `${p.bedrooms} bed`;
  const baths = `${p.bathrooms} bath`;
  const area = p.square_footage ? ` · ${Number(p.square_footage).toLocaleString()} sq ft` : '';
  return `${beds} · ${baths}${area}`;
}

export function addDaysISO(baseISO: string, days: number): string {
  const d = new Date(baseISO.slice(0, 10) + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function firstOfNextMonthISO(baseISO: string): string {
  const d = new Date(baseISO.slice(0, 10) + 'T12:00:00Z');
  const next = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1, 12, 0, 0));
  return next.toISOString().slice(0, 10);
}

export function isValidISODate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = Date.parse(value + 'T12:00:00Z');
  if (Number.isNaN(parsed)) return false;
  return new Date(parsed).toISOString().slice(0, 10) === value;
}

export function errorMessage(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === 'string' && err) return err;
  return 'Something went wrong. Please try again.';
}

export function initials(name?: string | null): string {
  if (!name) return 'G';
  return name
    .trim()
    .split(/\s+/)
    .map((part: string) => part[0] || '')
    .slice(0, 2)
    .join('')
    .toUpperCase();
}
