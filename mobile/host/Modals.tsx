import React, { useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { date, money } from '../shared';
import {
  C,
  ChipPicker,
  ErrorBanner,
  FieldInput,
  InfoRow,
  S,
  StatusPill,
} from './theme';
import {
  type HostModal,
  type HostState,
  agencyDue,
  paymentStatusLabel,
  round2,
} from './types';

interface HostModalsProps {
  modal: HostModal | null;
  state: HostState;
  busy: boolean;
  mutate: (path: string, body: object) => Promise<any>;
  message: (propertyId: string, to: string, name: string) => void;
  onClose: () => void;
  onSwitch: (next: HostModal) => void;
}

const AMENITIES = [
  'Parking',
  'Laundry',
  'Air conditioning',
  'Pets allowed',
  'Balcony',
  'Gym',
];

const modalTitle = (modal: HostModal): string => {
  switch (modal.kind) {
    case 'application':
      return 'Application';
    case 'lease':
      return 'Lease details';
    case 'create-lease':
      return 'Create lease';
    case 'repair':
      return 'Maintenance request';
    case 'new-repair':
      return 'New maintenance request';
    case 'create-complex':
      return 'New apartment complex';
    case 'property-form':
      return modal.property
        ? 'Edit property'
        : modal.complex
          ? `Add unit · ${modal.complex.building}`
          : 'Add property';
    case 'payment':
      return 'Payment details';
    case 'new-expense':
      return 'Add expense';
    case 'new-bill':
      return 'New vendor bill';
    case 'bill':
      return 'Bill details';
  }
};

export function HostModals({
  modal,
  state,
  busy,
  mutate,
  message,
  onClose,
  onSwitch,
}: HostModalsProps) {
  const [error, setError] = useState('');

  useEffect(() => {
    setError('');
  }, [modal]);

  if (!modal) return null;

  async function runAction(
    path: string,
    body: object,
    opts: { closeOnSuccess: boolean },
  ) {
    setError('');
    try {
      await mutate(path, body);
      if (opts.closeOnSuccess) {
        onClose();
      }
    } catch (e: any) {
      setError(e?.message || 'Unable to save. Please check the fields and try again.');
    }
  }

  return (
    <Modal
      visible
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.sheet}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.sheetHeader}>
          <Text style={styles.sheetTitle} numberOfLines={1}>
            {modalTitle(modal)}
          </Text>
          <Pressable onPress={onClose} hitSlop={10} style={styles.closeBtn}>
            <Ionicons name="close" size={20} color={C.ink} />
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={styles.sheetBody}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <ErrorBanner message={error} onDismiss={() => setError('')} />

          {modal.kind === 'application' ? (
            <ApplicationBody
              applicationId={modal.applicationId}
              state={state}
              busy={busy}
              runAction={runAction}
              message={(pid, to, name) => {
                onClose();
                message(pid, to, name);
              }}
              onSwitch={onSwitch}
            />
          ) : null}

          {modal.kind === 'lease' ? (
            <LeaseDetailBody
              leaseId={modal.leaseId}
              state={state}
              busy={busy}
              runAction={runAction}
              message={(pid, to, name) => {
                onClose();
                message(pid, to, name);
              }}
              onSwitch={onSwitch}
            />
          ) : null}

          {modal.kind === 'create-lease' ? (
            <CreateLeaseBody
              initialApplicationId={modal.applicationId}
              state={state}
              busy={busy}
              runAction={runAction}
              setError={setError}
            />
          ) : null}

          {modal.kind === 'repair' ? (
            <RepairDetailBody
              repairId={modal.repairId}
              state={state}
              busy={busy}
              runAction={runAction}
              message={(pid, to, name) => {
                onClose();
                message(pid, to, name);
              }}
            />
          ) : null}

          {modal.kind === 'new-repair' ? (
            <NewRepairBody
              initialPropertyId={modal.propertyId}
              state={state}
              busy={busy}
              runAction={runAction}
              setError={setError}
            />
          ) : null}

          {modal.kind === 'create-complex' ? (
            <ComplexFormBody
              busy={busy}
              runAction={runAction}
              setError={setError}
            />
          ) : null}

          {modal.kind === 'property-form' ? (
            <PropertyFormBody
              property={modal.property}
              complex={modal.complex}
              state={state}
              busy={busy}
              runAction={runAction}
              setError={setError}
            />
          ) : null}

          {modal.kind === 'payment' ? (
            <PaymentBody
              paymentId={modal.paymentId}
              state={state}
              busy={busy}
              runAction={runAction}
              setError={setError}
            />
          ) : null}

          {modal.kind === 'new-expense' ? (
            <ExpenseFormBody
              initialPropertyId={modal.propertyId}
              state={state}
              busy={busy}
              runAction={runAction}
              setError={setError}
            />
          ) : null}

          {modal.kind === 'new-bill' ? (
            <BillFormBody
              initialPropertyId={modal.propertyId}
              state={state}
              busy={busy}
              runAction={runAction}
              setError={setError}
            />
          ) : null}

          {modal.kind === 'bill' ? (
            <BillDetailBody
              billId={modal.billId}
              state={state}
              busy={busy}
              runAction={runAction}
              setError={setError}
            />
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

type RunActionFn = (
  path: string,
  body: object,
  opts: { closeOnSuccess: boolean },
) => Promise<void>;

/* ---------------- APPLICATION ---------------- */
function ApplicationBody({
  applicationId,
  state,
  busy,
  runAction,
  message,
  onSwitch,
}: {
  applicationId: string;
  state: HostState;
  busy: boolean;
  runAction: RunActionFn;
  message: (pid: string, to: string, name: string) => void;
  onSwitch: (next: HostModal) => void;
}) {
  const app = state.applications.find((a) => a.application_id === applicationId);
  if (!app) return <Text style={S.rowSub}>Application no longer available.</Text>;
  const prop = state.propById(app.property_id);

  return (
    <View style={{ gap: 14 }}>
      <View style={S.card}>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardHeadline}>{app.name}</Text>
            <Text style={S.rowSub}>{prop?.name || 'Unit'}</Text>
          </View>
          <StatusPill label={app.status} />
        </View>
        <View style={{ marginTop: 12 }}>
          <InfoRow label="Email" value={app.email} />
          <InfoRow label="Phone" value={app.personal_info?.phone} />
          <InfoRow label="Move-in date" value={date(app.personal_info?.move)} />
          <InfoRow label="Rental history" value={app.rental_history} />
          <InfoRow label="Employment" value={app.employment_details} />
          <InfoRow label="Notes" value={app.personal_info?.notes} />
        </View>
      </View>

      {app.status === 'PENDING' ? (
        <View style={S.pairRow}>
          <Pressable
            disabled={busy}
            onPress={() =>
              runAction(
                'decision',
                { property: app.property_id, id: app.application_id, status: 'APPROVED' },
                { closeOnSuccess: false },
              )
            }
            style={[S.btnPrimary, { flex: 1 }]}
          >
            <Ionicons name="checkmark" size={17} color={C.white} />
            <Text style={S.btnPrimaryText}>Approve</Text>
          </Pressable>
          <Pressable
            disabled={busy}
            onPress={() =>
              runAction(
                'decision',
                { property: app.property_id, id: app.application_id, status: 'REJECTED' },
                { closeOnSuccess: true },
              )
            }
            style={[S.btnDanger, { flex: 1 }]}
          >
            <Ionicons name="close" size={17} color={C.bad} />
            <Text style={S.btnDangerText}>Reject</Text>
          </Pressable>
        </View>
      ) : null}

      {app.status === 'APPROVED' ? (
        <Pressable
          onPress={() =>
            onSwitch({ kind: 'create-lease', applicationId: app.application_id })
          }
          style={S.btnPrimary}
        >
          <Ionicons name="document-text-outline" size={17} color={C.white} />
          <Text style={S.btnPrimaryText}>Set lease terms</Text>
        </Pressable>
      ) : null}

      <Pressable
        onPress={() => message(app.property_id, app.guest_id, app.name)}
        style={S.btnSecondary}
      >
        <Ionicons name="chatbubble-outline" size={16} color={C.ink} />
        <Text style={S.btnSecondaryText}>Message {app.name}</Text>
      </Pressable>
    </View>
  );
}

/* ---------------- LEASE DETAIL ---------------- */
function LeaseDetailBody({
  leaseId,
  state,
  busy,
  runAction,
  message,
  onSwitch,
}: {
  leaseId: string;
  state: HostState;
  busy: boolean;
  runAction: RunActionFn;
  message: (pid: string, to: string, name: string) => void;
  onSwitch: (next: HostModal) => void;
}) {
  const lease = state.leases.find((l) => l.lease_id === leaseId);
  const [termPanel, setTermPanel] = useState<'none' | 'continue' | 'end'>('none');
  const [notes, setNotes] = useState('');
  const [finalDay, setFinalDay] = useState(state.today);

  if (!lease) return <Text style={S.rowSub}>Lease no longer available.</Text>;
  const prop = state.propById(lease.property_id);
  const schedule = state.payments
    .filter((p) => p.lease_id === lease.lease_id)
    .slice()
    .reverse();

  const canModify = !lease.final_day && lease.end_date >= state.today;
  const isContinuing = lease.end_date === '9999-12-31';

  return (
    <View style={{ gap: 14 }}>
      <View style={S.card}>
        <Text style={styles.cardHeadline}>{lease.tenant}</Text>
        <Text style={[S.rowSub, { marginBottom: 10 }]}>{prop?.name || 'Unit'}</Text>
        <InfoRow label="Email" value={lease.email} />
        <InfoRow label="Phone" value={lease.phone_number} />
        <InfoRow label="Start date" value={date(lease.start_date)} />
        <InfoRow label="End date" value={date(lease.end_date)} />
        <InfoRow label="Monthly rent" value={money(lease.rent_amount)} />
        <InfoRow label="Security deposit" value={money(lease.security_deposit)} />
      </View>

      {!lease.offline ? (
        <Pressable
          onPress={() => message(lease.property_id, lease.guest_id, lease.tenant)}
          style={S.btnSecondary}
        >
          <Ionicons name="chatbubble-outline" size={16} color={C.ink} />
          <Text style={S.btnSecondaryText}>Message {lease.tenant}</Text>
        </Pressable>
      ) : null}

      {/* Term Actions */}
      {canModify ? (
        <View style={S.card}>
          <Text style={styles.subHeading}>Lease term actions</Text>
          <View style={[S.pairRow, { marginTop: 10 }]}>
            {!isContinuing ? (
              <Pressable
                onPress={() =>
                  setTermPanel(termPanel === 'continue' ? 'none' : 'continue')
                }
                style={[S.btnSecondary, { flex: 1 }]}
              >
                <Text style={S.btnSecondaryText}>Month-to-month</Text>
              </Pressable>
            ) : null}
            {lease.end_date > state.today ? (
              <Pressable
                onPress={() => setTermPanel(termPanel === 'end' ? 'none' : 'end')}
                style={[S.btnSecondary, { flex: 1 }]}
              >
                <Text style={S.btnSecondaryText}>Record move-out</Text>
              </Pressable>
            ) : null}
          </View>

          {termPanel === 'continue' ? (
            <View style={{ marginTop: 14 }}>
              <Text style={[S.rowSub, { marginBottom: 10 }]}>
                Continues month-to-month after {date(lease.end_date)} at{' '}
                {money(lease.rent_amount)}/mo.
              </Text>
              <FieldInput
                label="Agreement note"
                value={notes}
                onChangeText={setNotes}
                placeholder="e.g. Written continuation agreed"
              />
              <Pressable
                disabled={busy}
                onPress={() =>
                  runAction(
                    'continue-monthly',
                    {
                      property: lease.property_id,
                      id: lease.lease_id,
                      current: lease.end_date,
                      notes,
                    },
                    { closeOnSuccess: false },
                  )
                }
                style={S.btnPrimary}
              >
                <Text style={S.btnPrimaryText}>
                  {busy ? 'Saving...' : 'Confirm continuation'}
                </Text>
              </Pressable>
            </View>
          ) : null}

          {termPanel === 'end' ? (
            <View style={{ marginTop: 14 }}>
              <FieldInput
                label="Last day of tenancy (YYYY-MM-DD)"
                value={finalDay}
                onChangeText={setFinalDay}
                placeholder={state.today}
              />
              <FieldInput
                label="Agreement reference or note"
                value={notes}
                onChangeText={setNotes}
                placeholder="e.g. 30-day notice received"
              />
              <Pressable
                disabled={busy}
                onPress={() =>
                  runAction(
                    'end-lease',
                    {
                      property: lease.property_id,
                      id: lease.lease_id,
                      current: lease.end_date,
                      end: finalDay,
                      notes,
                    },
                    { closeOnSuccess: false },
                  )
                }
                style={S.btnDanger}
              >
                <Text style={S.btnDangerText}>
                  {busy ? 'Saving...' : 'Confirm move-out'}
                </Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      ) : null}

      {/* Payment Schedule */}
      <Text style={styles.subHeading}>Payment schedule ({schedule.length})</Text>
      {schedule.length > 0 ? (
        <View style={S.cardTight}>
          {schedule.map((p, idx) => (
            <Pressable
              key={p.payment_id}
              onPress={() => onSwitch({ kind: 'payment', paymentId: p.payment_id })}
              style={[S.listRow, idx > 0 ? S.rowDivider : null]}
            >
              <View style={{ flex: 1 }}>
                <Text style={S.rowTitle}>
                  {p.payment_type} · {money(p.amount)}
                </Text>
                <Text style={S.rowSub}>{date(p.payment_date)}</Text>
              </View>
              <StatusPill label={paymentStatusLabel(p, state.today)} />
              <Ionicons name="chevron-forward" size={16} color={C.inkSubtle} />
            </Pressable>
          ))}
        </View>
      ) : (
        <Text style={S.rowSub}>No payments scheduled.</Text>
      )}
    </View>
  );
}

/* ---------------- CREATE LEASE ---------------- */
function CreateLeaseBody({
  initialApplicationId,
  state,
  busy,
  runAction,
  setError,
}: {
  initialApplicationId?: string;
  state: HostState;
  busy: boolean;
  runAction: RunActionFn;
  setError: (msg: string) => void;
}) {
  const approved = useMemo(
    () => state.applications.filter((a) => a.status === 'APPROVED'),
    [state.applications],
  );
  const [appId, setAppId] = useState(
    initialApplicationId || approved[0]?.application_id || '',
  );
  const selectedApp = approved.find((a) => a.application_id === appId);
  const prop = state.propById(selectedApp?.property_id);

  const [kind, setKind] = useState<'fixed' | 'monthly'>('fixed');
  const [start, setStart] = useState(state.today);
  const [end, setEnd] = useState(() => {
    const d = new Date(state.today + 'T12:00:00');
    d.setFullYear(d.getFullYear() + 1);
    d.setDate(d.getDate() - 1);
    return d.toISOString().slice(0, 10);
  });
  const [rent, setRent] = useState(String(prop?.rent_amount || ''));
  const [deposit, setDeposit] = useState('0');

  useEffect(() => {
    if (prop?.rent_amount && !rent) {
      setRent(String(prop.rent_amount));
    }
  }, [prop?.rent_amount, rent]);

  if (approved.length === 0) {
    return (
      <Text style={S.rowSub}>
        Approve a rental application first before creating a lease.
      </Text>
    );
  }

  return (
    <View>
      <Text style={S.fieldLabel}>Approved applicant</Text>
      <View style={{ marginBottom: 14 }}>
        <ChipPicker
          options={approved.map((a) => ({
            key: a.application_id,
            label: `${a.name} · ${state.propById(a.property_id)?.name || 'Unit'}`,
          }))}
          selected={appId}
          onSelect={(nextId) => {
            setAppId(nextId);
            const nextApp = approved.find((a) => a.application_id === nextId);
            const nextProp = state.propById(nextApp?.property_id);
            if (nextProp?.rent_amount) setRent(String(nextProp.rent_amount));
          }}
        />
      </View>

      <Text style={S.fieldLabel}>Lease term</Text>
      <View style={{ marginBottom: 14 }}>
        <ChipPicker
          options={[
            { key: 'fixed', label: 'Fixed term' },
            { key: 'monthly', label: 'Month-to-month' },
          ]}
          selected={kind}
          onSelect={(k) => setKind(k as 'fixed' | 'monthly')}
          scrollable={false}
        />
      </View>

      <FieldInput
        label="Start date (YYYY-MM-DD)"
        value={start}
        onChangeText={setStart}
        placeholder="2026-01-01"
      />
      {kind === 'fixed' ? (
        <FieldInput
          label="End date (YYYY-MM-DD)"
          value={end}
          onChangeText={setEnd}
          placeholder="2026-12-31"
        />
      ) : null}

      <View style={S.pairRow}>
        <View style={{ flex: 1 }}>
          <FieldInput
            label="Monthly rent ($)"
            value={rent}
            onChangeText={setRent}
            keyboardType="decimal-pad"
            placeholder="1850"
          />
        </View>
        <View style={{ flex: 1 }}>
          <FieldInput
            label="Security deposit ($)"
            value={deposit}
            onChangeText={setDeposit}
            keyboardType="decimal-pad"
            placeholder="0"
          />
        </View>
      </View>

      <Pressable
        disabled={busy}
        onPress={() => {
          if (!selectedApp) {
            setError('Choose an approved application.');
            return;
          }
          runAction(
            'lease',
            {
              property: selectedApp.property_id,
              id: selectedApp.application_id,
              kind,
              start: start.trim(),
              end: kind === 'monthly' ? '' : end.trim(),
              rent: rent.trim(),
              deposit: deposit.trim() || '0',
            },
            { closeOnSuccess: true },
          );
        }}
        style={S.btnPrimary}
      >
        <Text style={S.btnPrimaryText}>
          {busy ? 'Creating lease...' : 'Create lease'}
        </Text>
      </Pressable>
    </View>
  );
}

/* ---------------- REPAIR DETAIL ---------------- */
function RepairDetailBody({
  repairId,
  state,
  busy,
  runAction,
  message,
}: {
  repairId: string;
  state: HostState;
  busy: boolean;
  runAction: RunActionFn;
  message: (pid: string, to: string, name: string) => void;
}) {
  const repair = state.repairs.find((r) => r.id === repairId);
  const [status, setStatus] = useState(repair?.status || 'Open');

  useEffect(() => {
    if (repair) setStatus(repair.status);
  }, [repair?.status]);

  if (!repair) return <Text style={S.rowSub}>Request no longer available.</Text>;
  const prop = state.propById(repair.property_id);

  return (
    <View style={{ gap: 14 }}>
      <View style={S.card}>
        <View style={styles.rowBetween}>
          <Text style={[styles.cardHeadline, { flex: 1 }]}>{repair.title}</Text>
          <StatusPill label={repair.status} />
        </View>
        <View style={{ marginTop: 10 }}>
          <InfoRow label="Property" value={prop?.name || 'Unit'} />
          <InfoRow label="Priority" value={repair.priority} />
          <InfoRow label="Reported by" value={repair.name} />
          <InfoRow label="Reported on" value={date(repair.created)} />
          <InfoRow label="Details" value={repair.notes} />
        </View>
      </View>

      <View style={S.card}>
        <Text style={S.fieldLabel}>Update status</Text>
        <View style={{ marginBottom: 14 }}>
          <ChipPicker
            options={[
              { key: 'Open', label: 'Open' },
              { key: 'In progress', label: 'In progress' },
              { key: 'Resolved', label: 'Resolved' },
            ]}
            selected={status}
            onSelect={setStatus}
            scrollable={false}
          />
        </View>
        <Pressable
          disabled={busy}
          onPress={() =>
            runAction(
              'resolve',
              { property: repair.property_id, id: repair.id, status },
              { closeOnSuccess: true },
            )
          }
          style={S.btnPrimary}
        >
          <Text style={S.btnPrimaryText}>
            {busy ? 'Saving...' : 'Save status'}
          </Text>
        </Pressable>
      </View>

      {repair.reporter !== state.me.user_id ? (
        <Pressable
          onPress={() => message(repair.property_id, repair.reporter, repair.name)}
          style={S.btnSecondary}
        >
          <Ionicons name="chatbubble-outline" size={16} color={C.ink} />
          <Text style={S.btnSecondaryText}>Message {repair.name}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/* ---------------- NEW REPAIR ---------------- */
function NewRepairBody({
  initialPropertyId,
  state,
  busy,
  runAction,
  setError,
}: {
  initialPropertyId?: string;
  state: HostState;
  busy: boolean;
  runAction: RunActionFn;
  setError: (msg: string) => void;
}) {
  const [propertyId, setPropertyId] = useState(
    initialPropertyId || state.properties[0]?.property_id || '',
  );
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState('Normal');
  const [notes, setNotes] = useState('');

  return (
    <View>
      <Text style={S.fieldLabel}>Property / Unit</Text>
      <View style={{ marginBottom: 14 }}>
        <ChipPicker
          options={state.properties.map((p) => ({
            key: p.property_id,
            label: p.name,
          }))}
          selected={propertyId}
          onSelect={setPropertyId}
        />
      </View>

      <FieldInput
        label="Issue description"
        value={title}
        onChangeText={setTitle}
        placeholder="e.g. Kitchen faucet leaking"
      />

      <Text style={S.fieldLabel}>Priority</Text>
      <View style={{ marginBottom: 14 }}>
        <ChipPicker
          options={[
            { key: 'Normal', label: 'Normal' },
            { key: 'Urgent', label: 'Urgent' },
            { key: 'Low', label: 'Low' },
          ]}
          selected={priority}
          onSelect={setPriority}
          scrollable={false}
        />
      </View>

      <FieldInput
        label="Details (optional)"
        value={notes}
        onChangeText={setNotes}
        multiline
        placeholder="Access instructions, vendor notes, or observed symptoms..."
      />

      <Pressable
        disabled={busy}
        onPress={() => {
          if (!propertyId || !title.trim()) {
            setError('Choose a property and describe the issue.');
            return;
          }
          runAction(
            'repair',
            { property: propertyId, title: title.trim(), priority, notes: notes.trim() },
            { closeOnSuccess: true },
          );
        }}
        style={S.btnPrimary}
      >
        <Text style={S.btnPrimaryText}>
          {busy ? 'Submitting...' : 'Submit request'}
        </Text>
      </Pressable>
    </View>
  );
}

/* ---------------- CREATE COMPLEX ---------------- */
function ComplexFormBody({
  busy,
  runAction,
  setError,
}: {
  busy: boolean;
  runAction: RunActionFn;
  setError: (msg: string) => void;
}) {
  const [building, setBuilding] = useState('');
  const [count, setCount] = useState('4');
  const [labels, setLabels] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [stateCode, setStateCode] = useState('');
  const [zip, setZip] = useState('');
  const [rent, setRent] = useState('');

  return (
    <View>
      <FieldInput
        label="Complex name"
        value={building}
        onChangeText={setBuilding}
        placeholder="e.g. Oak Terrace Apartments"
      />
      <View style={S.pairRow}>
        <View style={{ flex: 1 }}>
          <FieldInput
            label="Number of units"
            value={count}
            onChangeText={setCount}
            keyboardType="number-pad"
            placeholder="4"
          />
        </View>
        <View style={{ flex: 1 }}>
          <FieldInput
            label="Starting rent ($)"
            value={rent}
            onChangeText={setRent}
            keyboardType="decimal-pad"
            placeholder="Optional"
          />
        </View>
      </View>
      <FieldInput
        label="Unit labels (optional)"
        value={labels}
        onChangeText={setLabels}
        placeholder="e.g. 1A, 1B, 2A, 2B"
        helper="Leave blank to number 1 through unit count."
      />
      <FieldInput
        label="Street address"
        value={address}
        onChangeText={setAddress}
        placeholder="410 Oak Street"
      />
      <View style={S.pairRow}>
        <View style={{ flex: 2 }}>
          <FieldInput label="City" value={city} onChangeText={setCity} placeholder="Portland" />
        </View>
        <View style={{ flex: 1 }}>
          <FieldInput
            label="State"
            value={stateCode}
            onChangeText={setStateCode}
            placeholder="OR"
          />
        </View>
        <View style={{ flex: 1 }}>
          <FieldInput
            label="ZIP"
            value={zip}
            onChangeText={setZip}
            keyboardType="number-pad"
            placeholder="97205"
          />
        </View>
      </View>

      <Pressable
        disabled={busy}
        onPress={() => {
          const parsedCount = Number(count);
          const units = labels.trim()
            ? labels.split(',').map((s) => s.trim()).filter(Boolean)
            : undefined;
          if (units && units.length !== parsedCount) {
            setError('Provide one comma-separated label per unit.');
            return;
          }
          runAction(
            'complex',
            {
              building: building.trim(),
              address: address.trim(),
              city: city.trim(),
              state: stateCode.trim(),
              zip: zip.trim(),
              rent: rent.trim(),
              count: parsedCount,
              units,
            },
            { closeOnSuccess: true },
          );
        }}
        style={S.btnPrimary}
      >
        <Text style={S.btnPrimaryText}>
          {busy ? 'Creating...' : 'Create complex'}
        </Text>
      </Pressable>
    </View>
  );
}

/* ---------------- ADD / EDIT PROPERTY OR UNIT ---------------- */
function PropertyFormBody({
  property,
  complex,
  state,
  busy,
  runAction,
  setError,
}: {
  property?: HostState['properties'][number];
  complex?: HostState['complexes'][number];
  state: HostState;
  busy: boolean;
  runAction: RunActionFn;
  setError: (msg: string) => void;
}) {
  const existingGroup = property ? state.groupByProp(property.property_id) : undefined;
  const [title, setTitle] = useState(property?.title || '');
  const [kind, setKind] = useState(property?.property_type || 'APARTMENT');
  const [building, setBuilding] = useState(
    complex?.building || existingGroup?.building || '',
  );
  const [unit, setUnit] = useState(existingGroup?.unit || '');
  const [address, setAddress] = useState(
    property?.address_line1 || complex?.address || '',
  );
  const [city, setCity] = useState(property?.city || complex?.city || '');
  const [stateCode, setStateCode] = useState(property?.state || complex?.state || '');
  const [zip, setZip] = useState(property?.zip_code || complex?.zip || '');
  const [rent, setRent] = useState(
    property?.rent_amount ? String(property.rent_amount) : '',
  );
  const [beds, setBeds] = useState(String(property?.bedrooms ?? 1));
  const [baths, setBaths] = useState(String(property?.bathrooms ?? 1));
  const [area, setArea] = useState(
    property?.square_footage ? String(property.square_footage) : '',
  );
  const [description, setDescription] = useState(property?.description || '');
  const [amenities, setAmenities] = useState<string[]>(property?.amenities || []);
  const [available, setAvailable] = useState<boolean>(property?.is_available ?? true);

  function toggleAmenity(name: string) {
    setAmenities((prev) =>
      prev.includes(name) ? prev.filter((item) => item !== name) : [...prev, name],
    );
  }

  return (
    <View>
      <FieldInput
        label="Property / listing title (optional)"
        value={title}
        onChangeText={setTitle}
        placeholder="Defaults to complex · unit or street"
      />

      <Text style={S.fieldLabel}>Property type</Text>
      <View style={{ marginBottom: 14 }}>
        <ChipPicker
          options={[
            { key: 'APARTMENT', label: 'Apartment' },
            { key: 'HOME', label: 'Home' },
            { key: 'ROOM', label: 'Room' },
          ]}
          selected={kind}
          onSelect={setKind}
          scrollable={false}
        />
      </View>

      <View style={S.pairRow}>
        <View style={{ flex: 2 }}>
          <FieldInput
            label="Complex (optional)"
            value={building}
            onChangeText={setBuilding}
            editable={!complex}
            placeholder="Building name"
          />
        </View>
        <View style={{ flex: 1 }}>
          <FieldInput
            label="Unit #"
            value={unit}
            onChangeText={setUnit}
            placeholder="e.g. 201"
          />
        </View>
      </View>

      <FieldInput
        label="Street address"
        value={address}
        onChangeText={setAddress}
        placeholder="410 Oak Street, Unit 201"
      />

      <View style={S.pairRow}>
        <View style={{ flex: 2 }}>
          <FieldInput label="City" value={city} onChangeText={setCity} />
        </View>
        <View style={{ flex: 1 }}>
          <FieldInput label="State" value={stateCode} onChangeText={setStateCode} />
        </View>
        <View style={{ flex: 1 }}>
          <FieldInput
            label="ZIP"
            value={zip}
            onChangeText={setZip}
            keyboardType="number-pad"
          />
        </View>
      </View>

      <View style={S.pairRow}>
        <View style={{ flex: 1 }}>
          <FieldInput
            label="Monthly rent ($)"
            value={rent}
            onChangeText={setRent}
            keyboardType="decimal-pad"
            placeholder="1850"
          />
        </View>
        <View style={{ flex: 1 }}>
          <FieldInput
            label="Area (sq ft)"
            value={area}
            onChangeText={setArea}
            keyboardType="number-pad"
            placeholder="Optional"
          />
        </View>
      </View>

      <View style={S.pairRow}>
        <View style={{ flex: 1 }}>
          <FieldInput
            label="Bedrooms"
            value={beds}
            onChangeText={setBeds}
            keyboardType="number-pad"
          />
        </View>
        <View style={{ flex: 1 }}>
          <FieldInput
            label="Bathrooms"
            value={baths}
            onChangeText={setBaths}
            keyboardType="decimal-pad"
          />
        </View>
      </View>

      <FieldInput
        label="Description (optional)"
        value={description}
        onChangeText={setDescription}
        multiline
        placeholder="Highlight light, finishes, transit, or lease policies..."
      />

      <Text style={S.fieldLabel}>Amenities</Text>
      <View style={[S.chipWrap, { marginBottom: 16 }]}>
        {AMENITIES.map((a) => {
          const on = amenities.includes(a);
          return (
            <Pressable
              key={a}
              onPress={() => toggleAmenity(a)}
              style={[S.chip, on ? S.chipActive : null]}
            >
              <Text style={[S.chipText, on ? S.chipTextActive : null]}>{a}</Text>
            </Pressable>
          );
        })}
      </View>

      {!property?.booked ? (
        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={S.rowTitle}>List for rent</Text>
            <Text style={S.rowSub}>Visible to prospective renters in Glen</Text>
          </View>
          <Switch
            value={available}
            onValueChange={setAvailable}
            trackColor={{ false: C.borderStrong, true: C.primary }}
            thumbColor={C.white}
          />
        </View>
      ) : null}

      <Pressable
        disabled={busy}
        onPress={() => {
          if (!address.trim() || !city.trim() || !stateCode.trim() || !zip.trim()) {
            setError('Complete the street address, city, state, and ZIP.');
            return;
          }
          let finalAddress = address.trim();
          if (complex && unit.trim() && finalAddress === complex.address) {
            finalAddress = `${finalAddress}, Unit ${unit.trim()}`;
          }
          const finalTitle =
            title.trim() ||
            (building.trim() && unit.trim()
              ? `${building.trim()} · ${unit.trim()}`
              : '');

          runAction(
            'property',
            {
              id: property?.property_id || '',
              title: finalTitle,
              kind,
              building: building.trim(),
              unit: unit.trim(),
              address: finalAddress,
              city: city.trim(),
              state: stateCode.trim(),
              zip: zip.trim(),
              rent: rent.trim() || '0',
              beds: beds.trim() || '1',
              baths: baths.trim() || '1',
              area: area.trim(),
              description: description.trim(),
              amenities,
              available,
            },
            { closeOnSuccess: true },
          );
        }}
        style={S.btnPrimary}
      >
        <Text style={S.btnPrimaryText}>
          {busy ? 'Saving...' : property ? 'Save changes' : 'Save property'}
        </Text>
      </Pressable>
    </View>
  );
}

/* ---------------- PAYMENT & SECTION 8 CHECKS ---------------- */
function PaymentBody({
  paymentId,
  state,
  busy,
  runAction,
  setError,
}: {
  paymentId: string;
  state: HostState;
  busy: boolean;
  runAction: RunActionFn;
  setError: (msg: string) => void;
}) {
  const p = state.payments.find((item) => item.payment_id === paymentId);
  const [payAmount, setPayAmount] = useState(p ? String(p.resident_due || '') : '');
  const [payMethod, setPayMethod] = useState('Bank transfer');

  // Section 8 housing split
  const [showShare, setShowShare] = useState(false);
  const [authority, setAuthority] = useState(p?.authority || '');
  const [shareAmount, setShareAmount] = useState(p ? String(p.assistance || '') : '');
  const [applyFuture, setApplyFuture] = useState<'no' | 'yes'>('no');

  // Record agency check
  const [showCheckForm, setShowCheckForm] = useState(false);
  const [checkRef, setCheckRef] = useState('');
  const [checkAmt, setCheckAmt] = useState('');
  const [checkDate, setCheckDate] = useState(state.today);

  // Active check action (deposit / clear / return)
  const [activeCheckId, setActiveCheckId] = useState<string | null>(null);
  const [bankName, setBankName] = useState('Bank of America');
  const [depositRef, setDepositRef] = useState('');
  const [actionDate, setActionDate] = useState(state.today);
  const [returnReason, setReturnReason] = useState('');

  // Receipt reversal
  const [reversingId, setReversingId] = useState<string | null>(null);
  const [reverseReason, setReverseReason] = useState('');

  useEffect(() => {
    if (p) {
      setPayAmount(String(p.resident_due || ''));
      setAuthority(p.authority || '');
      setShareAmount(String(p.assistance || ''));
      const avail = round2(agencyDue(p) - Number(p.pending_check || 0));
      setCheckAmt(avail > 0 ? String(avail) : '');
    }
  }, [p?.payment_id, p?.resident_due, p?.assistance, p?.agency_paid, p?.pending_check]);

  if (!p) return <Text style={S.rowSub}>Payment no longer available.</Text>;

  const prop = state.propById(p.property_id);
  const lease = state.leaseById(p.lease_id);
  const agDue = agencyDue(p);
  const checkAvailable = round2(agDue - Number(p.pending_check || 0));
  const checks = state.checks.filter((c) => c.payment_id === p.payment_id);

  const canEditShare =
    p.payment_type === 'Rent' &&
    p.payment_status === 'PENDING' &&
    !p.resident_paid &&
    !p.prepaid &&
    !p.pending_check &&
    !p.agency_paid;

  return (
    <View style={{ gap: 14 }}>
      {/* Summary Breakdown */}
      <View style={S.card}>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardHeadline}>{lease?.tenant || 'Resident'}</Text>
            <Text style={S.rowSub}>
              {prop?.name || 'Unit'} · {p.carried ? 'Prior rent' : p.payment_type} · Due{' '}
              {date(p.payment_date)}
            </Text>
          </View>
          <StatusPill label={paymentStatusLabel(p, state.today)} />
        </View>
        <View style={{ marginTop: 12 }}>
          <InfoRow label="Total charge" value={money(p.amount)} />
          <InfoRow
            label="Resident share"
            value={money(round2(Number(p.amount) - Number(p.assistance || 0)))}
          />
          <InfoRow label="Resident paid" value={money(p.resident_paid)} />
          <InfoRow label="Resident due" value={money(p.resident_due)} />
          {Number(p.assistance) > 0 ? (
            <>
              <InfoRow label={p.authority || 'Housing agency'} value={money(p.assistance)} />
              <InfoRow label="Agency cleared" value={money(p.agency_paid)} />
              <InfoRow label="Checks pending" value={money(p.pending_check)} />
              <InfoRow label="Agency due" value={money(agDue)} />
            </>
          ) : null}
        </View>
      </View>

      {/* Record Resident Payment */}
      {Number(p.resident_due) > 0 ? (
        <View style={S.card}>
          <Text style={styles.subHeading}>Record resident payment</Text>
          <View style={{ marginTop: 10 }}>
            <FieldInput
              label="Amount received ($)"
              value={payAmount}
              onChangeText={setPayAmount}
              keyboardType="decimal-pad"
            />
            <Text style={S.fieldLabel}>Payment method</Text>
            <View style={{ marginBottom: 14 }}>
              <ChipPicker
                options={[
                  { key: 'Bank transfer', label: 'Bank transfer' },
                  { key: 'Check', label: 'Check' },
                  { key: 'Cash', label: 'Cash' },
                ]}
                selected={payMethod}
                onSelect={setPayMethod}
                scrollable={false}
              />
            </View>
            <Pressable
              disabled={busy || !payAmount.trim()}
              onPress={() =>
                runAction(
                  'pay',
                  {
                    property: p.property_id,
                    id: p.payment_id,
                    amount: payAmount.trim(),
                    method: payMethod,
                    revision: p.revision,
                  },
                  { closeOnSuccess: false },
                )
              }
              style={S.btnPrimary}
            >
              <Text style={S.btnPrimaryText}>
                {busy ? 'Recording...' : 'Record payment'}
              </Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {/* Section 8 Housing Share */}
      {canEditShare ? (
        <View style={S.card}>
          <Pressable
            onPress={() => setShowShare((v) => !v)}
            style={styles.rowBetween}
          >
            <Text style={styles.subHeading}>
              Section 8 · {p.assistance ? 'Edit' : 'Set'} housing assistance
            </Text>
            <Ionicons
              name={showShare ? 'chevron-up' : 'chevron-down'}
              size={18}
              color={C.inkMuted}
            />
          </Pressable>
          {showShare ? (
            <View style={{ marginTop: 12 }}>
              <FieldInput
                label="Housing authority"
                value={authority}
                onChangeText={setAuthority}
                placeholder="e.g. Home Forward"
              />
              <FieldInput
                label="Monthly assistance ($) · 0 to remove"
                value={shareAmount}
                onChangeText={setShareAmount}
                keyboardType="decimal-pad"
              />
              <Text style={S.fieldLabel}>Apply to</Text>
              <View style={{ marginBottom: 14 }}>
                <ChipPicker
                  options={[
                    { key: 'no', label: 'This month only' },
                    { key: 'yes', label: 'This & future rent' },
                  ]}
                  selected={applyFuture}
                  onSelect={(k) => setApplyFuture(k as 'no' | 'yes')}
                  scrollable={false}
                />
              </View>
              <Pressable
                disabled={busy}
                onPress={() =>
                  runAction(
                    'share',
                    {
                      property: p.property_id,
                      id: p.payment_id,
                      authority: authority.trim(),
                      amount: shareAmount.trim() || '0',
                      future: applyFuture === 'yes',
                    },
                    { closeOnSuccess: false },
                  )
                }
                style={S.btnPrimary}
              >
                <Text style={S.btnPrimaryText}>
                  {busy ? 'Saving...' : 'Save rent split'}
                </Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      ) : null}

      {/* Record Agency Check */}
      {checkAvailable > 0 ? (
        <View style={S.card}>
          <Pressable
            onPress={() => setShowCheckForm((v) => !v)}
            style={styles.rowBetween}
          >
            <Text style={styles.subHeading}>
              Record agency check · {money(checkAvailable)} open
            </Text>
            <Ionicons
              name={showCheckForm ? 'chevron-up' : 'chevron-down'}
              size={18}
              color={C.inkMuted}
            />
          </Pressable>
          {showCheckForm ? (
            <View style={{ marginTop: 12 }}>
              <FieldInput
                label="Check number"
                value={checkRef}
                onChangeText={setCheckRef}
                placeholder="e.g. 482910"
              />
              <View style={S.pairRow}>
                <View style={{ flex: 1 }}>
                  <FieldInput
                    label="Check amount ($)"
                    value={checkAmt}
                    onChangeText={setCheckAmt}
                    keyboardType="decimal-pad"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <FieldInput
                    label="Received date"
                    value={checkDate}
                    onChangeText={setCheckDate}
                    placeholder={state.today}
                  />
                </View>
              </View>
              <Pressable
                disabled={busy}
                onPress={() => {
                  if (!checkRef.trim()) {
                    setError('Enter the agency check number.');
                    return;
                  }
                  runAction(
                    'check',
                    {
                      property: p.property_id,
                      id: p.payment_id,
                      reference: checkRef.trim(),
                      amount: checkAmt.trim(),
                      date: checkDate.trim(),
                    },
                    { closeOnSuccess: false },
                  );
                }}
                style={S.btnPrimary}
              >
                <Text style={S.btnPrimaryText}>
                  {busy ? 'Saving...' : 'Record check'}
                </Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      ) : null}

      {/* Agency Checks Lifecycle */}
      {checks.length > 0 ? (
        <View style={{ gap: 10 }}>
          <Text style={styles.subHeading}>Agency checks ({checks.length})</Text>
          {checks.map((c) => {
            const cStatus = c.returned
              ? 'Returned'
              : c.cleared
                ? 'Cleared'
                : c.deposited
                  ? 'Deposited'
                  : 'Received';
            const expanded = activeCheckId === c.id;
            return (
              <View key={c.id} style={S.card}>
                <Pressable
                  onPress={() => setActiveCheckId(expanded ? null : c.id)}
                  style={styles.rowBetween}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={S.rowTitle}>
                      Check #{c.reference} · {money(c.amount)}
                    </Text>
                    <Text style={S.rowSub}>
                      Received {date(c.received)}
                      {c.deposited ? ` · Deposited ${date(c.deposited)}` : ''}
                      {c.cleared ? ` · Cleared ${date(c.cleared)}` : ''}
                    </Text>
                  </View>
                  <StatusPill label={cStatus} />
                </Pressable>

                {c.returned ? (
                  <Text style={[S.rowSub, { color: C.bad, marginTop: 8 }]}>
                    Returned {date(c.returned)}: {c.reason}
                  </Text>
                ) : expanded ? (
                  <View style={{ marginTop: 12, gap: 10 }}>
                    {!c.deposited ? (
                      <>
                        <FieldInput
                          label="Bank"
                          value={bankName}
                          onChangeText={setBankName}
                        />
                        <FieldInput
                          label="Deposit confirmation #"
                          value={depositRef}
                          onChangeText={setDepositRef}
                          placeholder="Confirmation reference"
                        />
                        <FieldInput
                          label="Deposited date"
                          value={actionDate}
                          onChangeText={setActionDate}
                        />
                        <Pressable
                          disabled={busy}
                          onPress={() =>
                            runAction(
                              'deposit',
                              {
                                property: p.property_id,
                                id: c.id,
                                bank: bankName.trim(),
                                reference: depositRef.trim(),
                                date: actionDate.trim(),
                              },
                              { closeOnSuccess: false },
                            )
                          }
                          style={S.btnPrimary}
                        >
                          <Text style={S.btnPrimaryText}>Confirm deposit</Text>
                        </Pressable>
                      </>
                    ) : !c.cleared ? (
                      <>
                        <FieldInput
                          label="Bank posting / cleared date"
                          value={actionDate}
                          onChangeText={setActionDate}
                        />
                        <Pressable
                          disabled={busy}
                          onPress={() =>
                            runAction(
                              'clear',
                              {
                                property: p.property_id,
                                id: c.id,
                                date: actionDate.trim(),
                              },
                              { closeOnSuccess: false },
                            )
                          }
                          style={S.btnPrimary}
                        >
                          <Text style={S.btnPrimaryText}>Confirm cleared funds</Text>
                        </Pressable>
                      </>
                    ) : null}

                    <View style={{ borderTopWidth: 1, borderColor: C.border, paddingTop: 10 }}>
                      <FieldInput
                        label="Return / void reason"
                        value={returnReason}
                        onChangeText={setReturnReason}
                        placeholder="Only if check returned or voided"
                      />
                      <Pressable
                        disabled={busy}
                        onPress={() =>
                          runAction(
                            'return',
                            {
                              property: p.property_id,
                              id: c.id,
                              date: actionDate.trim(),
                              notes: returnReason.trim(),
                            },
                            { closeOnSuccess: false },
                          )
                        }
                        style={S.btnDanger}
                      >
                        <Text style={S.btnDangerText}>Return or void check</Text>
                      </Pressable>
                    </View>
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      ) : null}

      {/* Receipts */}
      {p.receipts.length > 0 ? (
        <View style={{ gap: 8 }}>
          <Text style={styles.subHeading}>Receipts ({p.receipts.length})</Text>
          <View style={S.cardTight}>
            {p.receipts.map((r, idx) => {
              const canReverse =
                (r.kind === 'Rent' || r.kind === 'Deposit') &&
                r.memo !== 'Stripe' &&
                !r.opening &&
                Number(r.amount) > 0 &&
                !p.receipts.some((other) => other.reversal_of === r.id);
              return (
                <View
                  key={r.id}
                  style={[{ padding: 14 }, idx > 0 ? S.rowDivider : null]}
                >
                  <View style={styles.rowBetween}>
                    <View style={{ flex: 1 }}>
                      <Text style={S.rowTitle}>
                        {r.kind} · {money(r.amount)}
                      </Text>
                      <Text style={S.rowSub}>
                        {date(r.posted)}
                        {r.memo ? ` · ${r.memo}` : ''}
                      </Text>
                    </View>
                    {canReverse ? (
                      <Pressable
                        onPress={() =>
                          setReversingId(reversingId === r.id ? null : r.id)
                        }
                        style={S.btnSmallSecondary}
                      >
                        <Text style={S.btnSmallSecondaryText}>Reverse</Text>
                      </Pressable>
                    ) : null}
                  </View>
                  {reversingId === r.id ? (
                    <View style={{ marginTop: 10 }}>
                      <FieldInput
                        label="Reversal reason"
                        value={reverseReason}
                        onChangeText={setReverseReason}
                        placeholder="e.g. Recorded on wrong unit"
                      />
                      <Pressable
                        disabled={busy}
                        onPress={() =>
                          runAction(
                            'reverse-receipt',
                            {
                              property: p.property_id,
                              id: r.id,
                              notes: reverseReason.trim(),
                            },
                            { closeOnSuccess: false },
                          )
                        }
                        style={S.btnDanger}
                      >
                        <Text style={S.btnDangerText}>Confirm reversal</Text>
                      </Pressable>
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        </View>
      ) : null}
    </View>
  );
}

/* ---------------- NEW EXPENSE ---------------- */
function ExpenseFormBody({
  initialPropertyId,
  state,
  busy,
  runAction,
  setError,
}: {
  initialPropertyId?: string;
  state: HostState;
  busy: boolean;
  runAction: RunActionFn;
  setError: (msg: string) => void;
}) {
  const expenseAccounts = useMemo(
    () => state.chart.filter((a) => a.class === 'Expense'),
    [state.chart],
  );
  const [propertyId, setPropertyId] = useState(
    initialPropertyId || state.properties[0]?.property_id || '',
  );
  const [title, setTitle] = useState('');
  const [account, setAccount] = useState(
    expenseAccounts.find((a) => a.code === '5090')?.code ||
      expenseAccounts[0]?.code ||
      '5090',
  );
  const [amount, setAmount] = useState('');
  const [incurred, setIncurred] = useState(state.today);

  return (
    <View>
      <Text style={S.fieldLabel}>Property / Unit</Text>
      <View style={{ marginBottom: 14 }}>
        <ChipPicker
          options={state.properties.map((p) => ({
            key: p.property_id,
            label: p.name,
          }))}
          selected={propertyId}
          onSelect={setPropertyId}
        />
      </View>

      <FieldInput
        label="Description"
        value={title}
        onChangeText={setTitle}
        placeholder="e.g. Plumber repair"
      />

      {expenseAccounts.length > 0 ? (
        <>
          <Text style={S.fieldLabel}>Expense account</Text>
          <View style={{ marginBottom: 14 }}>
            <ChipPicker
              options={expenseAccounts.map((a) => ({
                key: a.code,
                label: `${a.code} · ${a.name}`,
              }))}
              selected={account}
              onSelect={setAccount}
            />
          </View>
        </>
      ) : null}

      <View style={S.pairRow}>
        <View style={{ flex: 1 }}>
          <FieldInput
            label="Amount ($)"
            value={amount}
            onChangeText={setAmount}
            keyboardType="decimal-pad"
            placeholder="245.00"
          />
        </View>
        <View style={{ flex: 1 }}>
          <FieldInput
            label="Date (YYYY-MM-DD)"
            value={incurred}
            onChangeText={setIncurred}
            placeholder={state.today}
          />
        </View>
      </View>

      <Pressable
        disabled={busy}
        onPress={() => {
          if (!propertyId || !title.trim() || !amount.trim()) {
            setError('Complete property, description, and amount.');
            return;
          }
          runAction(
            'expense',
            {
              property: propertyId,
              title: title.trim(),
              account,
              amount: amount.trim(),
              date: incurred.trim(),
            },
            { closeOnSuccess: true },
          );
        }}
        style={S.btnPrimary}
      >
        <Text style={S.btnPrimaryText}>
          {busy ? 'Saving...' : 'Save expense'}
        </Text>
      </Pressable>
    </View>
  );
}

/* ---------------- NEW BILL ---------------- */
function BillFormBody({
  initialPropertyId,
  state,
  busy,
  runAction,
  setError,
}: {
  initialPropertyId?: string;
  state: HostState;
  busy: boolean;
  runAction: RunActionFn;
  setError: (msg: string) => void;
}) {
  const expenseAccounts = useMemo(
    () => state.chart.filter((a) => a.class === 'Expense'),
    [state.chart],
  );
  const [propertyId, setPropertyId] = useState(
    initialPropertyId || state.properties[0]?.property_id || '',
  );
  const [vendorId, setVendorId] = useState(state.vendors[0]?.id || '__new__');
  const [vendorName, setVendorName] = useState('');
  const [title, setTitle] = useState('');
  const [invoice, setInvoice] = useState('');
  const [account, setAccount] = useState(
    expenseAccounts.find((a) => a.code === '5090')?.code ||
      expenseAccounts[0]?.code ||
      '5090',
  );
  const [amount, setAmount] = useState('');
  const [issued, setIssued] = useState(state.today);
  const [due, setDue] = useState(state.today);

  return (
    <View>
      <Text style={S.fieldLabel}>Property / Unit</Text>
      <View style={{ marginBottom: 14 }}>
        <ChipPicker
          options={state.properties.map((p) => ({
            key: p.property_id,
            label: p.name,
          }))}
          selected={propertyId}
          onSelect={setPropertyId}
        />
      </View>

      <Text style={S.fieldLabel}>Vendor</Text>
      <View style={{ marginBottom: 14 }}>
        <ChipPicker
          options={[
            ...state.vendors.map((v) => ({ key: v.id, label: v.name })),
            { key: '__new__', label: '+ New vendor' },
          ]}
          selected={vendorId}
          onSelect={setVendorId}
        />
      </View>

      {vendorId === '__new__' ? (
        <FieldInput
          label="New vendor name"
          value={vendorName}
          onChangeText={setVendorName}
          placeholder="e.g. Pacific Plumbing LLC"
        />
      ) : null}

      <FieldInput
        label="Description"
        value={title}
        onChangeText={setTitle}
        placeholder="e.g. Water heater service"
      />
      <FieldInput
        label="Invoice number"
        value={invoice}
        onChangeText={setInvoice}
        placeholder="INV-1042"
      />

      {expenseAccounts.length > 0 ? (
        <>
          <Text style={S.fieldLabel}>Expense account</Text>
          <View style={{ marginBottom: 14 }}>
            <ChipPicker
              options={expenseAccounts.map((a) => ({
                key: a.code,
                label: `${a.code} · ${a.name}`,
              }))}
              selected={account}
              onSelect={setAccount}
            />
          </View>
        </>
      ) : null}

      <FieldInput
        label="Amount ($)"
        value={amount}
        onChangeText={setAmount}
        keyboardType="decimal-pad"
        placeholder="450.00"
      />

      <View style={S.pairRow}>
        <View style={{ flex: 1 }}>
          <FieldInput label="Issued date" value={issued} onChangeText={setIssued} />
        </View>
        <View style={{ flex: 1 }}>
          <FieldInput label="Due date" value={due} onChangeText={setDue} />
        </View>
      </View>

      <Pressable
        disabled={busy}
        onPress={() => {
          if (!propertyId || !title.trim() || !invoice.trim() || !amount.trim()) {
            setError('Complete property, description, invoice number, and amount.');
            return;
          }
          runAction(
            'bill',
            {
              property: propertyId,
              vendor: vendorId === '__new__' ? '' : vendorId,
              vendorName: vendorId === '__new__' ? vendorName.trim() : '',
              title: title.trim(),
              reference: invoice.trim(),
              account,
              amount: amount.trim(),
              date: issued.trim(),
              end: due.trim(),
            },
            { closeOnSuccess: true },
          );
        }}
        style={S.btnPrimary}
      >
        <Text style={S.btnPrimaryText}>
          {busy ? 'Saving...' : 'Save bill'}
        </Text>
      </Pressable>
    </View>
  );
}

/* ---------------- BILL DETAIL ---------------- */
function BillDetailBody({
  billId,
  state,
  busy,
  runAction,
  setError,
}: {
  billId: string;
  state: HostState;
  busy: boolean;
  runAction: RunActionFn;
  setError: (msg: string) => void;
}) {
  const bill = state.bills.find((b) => b.id === billId);
  const [payAmt, setPayAmt] = useState(bill ? String(bill.balance || '') : '');
  const [payDate, setPayDate] = useState(state.today);
  const [payRef, setPayRef] = useState('');
  const [voidReason, setVoidReason] = useState('');

  useEffect(() => {
    if (bill) setPayAmt(String(bill.balance || ''));
  }, [bill?.id, bill?.balance]);

  if (!bill) return <Text style={S.rowSub}>Bill no longer available.</Text>;
  const prop = state.propById(bill.property_id);
  const statusLabel = bill.voided
    ? 'Voided'
    : Number(bill.balance) <= 0
      ? 'Paid'
      : bill.approved
        ? 'Approved'
        : 'Pending';

  return (
    <View style={{ gap: 14 }}>
      <View style={S.card}>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardHeadline}>{bill.vendor}</Text>
            <Text style={S.rowSub}>
              Invoice #{bill.invoice} · {prop?.name || 'Unit'}
            </Text>
          </View>
          <StatusPill label={statusLabel} />
        </View>
        <View style={{ marginTop: 12 }}>
          <InfoRow label="Description" value={bill.title} />
          <InfoRow label="Issued" value={date(bill.issued)} />
          <InfoRow label="Due" value={date(bill.due)} />
          <InfoRow label="Total" value={money(bill.amount)} />
          <InfoRow label="Balance due" value={money(bill.balance)} />
        </View>
      </View>

      {!bill.voided && !bill.approved ? (
        <Pressable
          disabled={busy}
          onPress={() =>
            runAction('approve-bill', { id: bill.id }, { closeOnSuccess: false })
          }
          style={S.btnPrimary}
        >
          <Ionicons name="checkmark-circle-outline" size={17} color={C.white} />
          <Text style={S.btnPrimaryText}>
            {busy ? 'Approving...' : 'Approve bill for payment'}
          </Text>
        </Pressable>
      ) : null}

      {!bill.voided && bill.approved && Number(bill.balance) > 0 ? (
        <View style={S.card}>
          <Text style={styles.subHeading}>Record bill payment</Text>
          <View style={{ marginTop: 10 }}>
            <View style={S.pairRow}>
              <View style={{ flex: 1 }}>
                <FieldInput
                  label="Amount ($)"
                  value={payAmt}
                  onChangeText={setPayAmt}
                  keyboardType="decimal-pad"
                />
              </View>
              <View style={{ flex: 1 }}>
                <FieldInput
                  label="Payment date"
                  value={payDate}
                  onChangeText={setPayDate}
                />
              </View>
            </View>
            <FieldInput
              label="Payment reference (check # or ACH)"
              value={payRef}
              onChangeText={setPayRef}
              placeholder="e.g. ACH-8841"
            />
            <Pressable
              disabled={busy}
              onPress={() => {
                if (!payRef.trim()) {
                  setError('Enter a payment reference.');
                  return;
                }
                runAction(
                  'pay-bill',
                  {
                    id: bill.id,
                    amount: payAmt.trim(),
                    date: payDate.trim(),
                    reference: payRef.trim(),
                    revision: bill.revision,
                  },
                  { closeOnSuccess: false },
                );
              }}
              style={S.btnPrimary}
            >
              <Text style={S.btnPrimaryText}>
                {busy ? 'Posting...' : 'Record payment'}
              </Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {!bill.voided && Number(bill.balance) === Number(bill.amount) ? (
        <View style={S.card}>
          <FieldInput
            label="Void bill reason"
            value={voidReason}
            onChangeText={setVoidReason}
            placeholder="e.g. Duplicate invoice"
          />
          <Pressable
            disabled={busy}
            onPress={() =>
              runAction(
                'void-bill',
                { id: bill.id, notes: voidReason.trim(), revision: bill.revision },
                { closeOnSuccess: true },
              )
            }
            style={S.btnDanger}
          >
            <Text style={S.btnDangerText}>Void bill</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    flex: 1,
    backgroundColor: C.bg,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderColor: C.border,
    backgroundColor: C.bg,
    gap: 12,
  },
  sheetTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: C.ink,
    flex: 1,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: C.surfaceWarm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetBody: {
    padding: 18,
    paddingBottom: 42,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  cardHeadline: {
    fontSize: 18,
    fontWeight: '700',
    color: C.ink,
  },
  subHeading: {
    fontSize: 15,
    fontWeight: '700',
    color: C.ink,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: C.surfaceWarm,
    marginBottom: 16,
    gap: 12,
  },
});
