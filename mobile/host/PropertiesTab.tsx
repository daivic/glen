import React, { useMemo, useState } from 'react';
import {
  Dimensions,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { asset, date, money } from '../shared';
import {
  C,
  ChipPicker,
  DetailHeader,
  EmptyState,
  ErrorBanner,
  PhotoHero,
  S,
  SectionHeader,
  SegmentedBar,
  StatusPill,
} from './theme';
import {
  type HostModal,
  type HostState,
  type PropertyRecord,
  buildPortfolioEntries,
  leaseStatusLabel,
  propertyStatus,
  round2,
  totalDue,
} from './types';

interface PropertiesTabProps {
  state: HostState;
  busy: boolean;
  mutate: (path: string, body: object) => Promise<any>;
  openModal: (modal: HostModal) => void;
  message: (propertyId: string, to: string, name: string) => void;
}

const SCREEN_WIDTH = Dimensions.get('window').width;

export function PropertiesTab({
  state,
  busy,
  mutate,
  openModal,
  message,
}: PropertiesTabProps) {
  const [section, setSection] = useState<'portfolio' | 'leases'>('portfolio');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [leaseFilter, setLeaseFilter] = useState('Active');
  const [selectedComplexId, setSelectedComplexId] = useState<string | null>(null);
  const [complexSubTab, setComplexSubTab] = useState<'units' | 'leases'>('units');
  const [selectedPropertyId, setSelectedPropertyId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [localError, setLocalError] = useState('');
  const [photoIdx, setPhotoIdx] = useState(0);

  const entries = useMemo(() => buildPortfolioEntries(state), [state]);

  const filteredEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter((entry) =>
      entry.units.some((u) => {
        const matchStatus = statusFilter === 'All' || propertyStatus(u) === statusFilter;
        if (!matchStatus) return false;
        if (!q) return true;
        const unitLabel = state.groupByProp(u.property_id)?.unit || '';
        return [entry.building, entry.address, entry.city, u.name, u.address_line1, unitLabel]
          .join(' ')
          .toLowerCase()
          .includes(q);
      }),
    );
  }, [entries, query, statusFilter, state]);

  const selectedProperty = selectedPropertyId
    ? state.properties.find((p) => p.property_id === selectedPropertyId)
    : undefined;

  const selectedComplex = selectedComplexId
    ? entries.find((e) => e.complexId === selectedComplexId)
    : undefined;

  const complexRecord = selectedComplexId
    ? state.complexes.find((c) => c.id === selectedComplexId)
    : undefined;

  const filteredLeases = useMemo(() => {
    return state.leases.filter((l) => {
      if (leaseFilter === 'All') return true;
      return leaseStatusLabel(l, state.today) === leaseFilter;
    });
  }, [state.leases, state.today, leaseFilter]);

  const approvedApps = useMemo(
    () => state.applications.filter((a) => a.status === 'APPROVED'),
    [state.applications],
  );

  async function toggleMarket(prop: PropertyRecord) {
    setLocalError('');
    try {
      await mutate('market', {
        property: prop.property_id,
        available: !prop.is_available,
      });
    } catch (e: any) {
      setLocalError(e?.message || 'Unable to update listing availability.');
    }
  }

  async function deleteProperty(prop: PropertyRecord) {
    setLocalError('');
    try {
      await mutate('delete', { property: prop.property_id });
      setConfirmDelete(false);
      setSelectedPropertyId(null);
    } catch (e: any) {
      setLocalError(e?.message || 'Unable to delete property.');
    }
  }

  // 1. Unit / Listing Detail Screen
  if (selectedProperty) {
    const p = selectedProperty;
    const st = propertyStatus(p);
    const unitLeases = state.leases.filter((l) => l.property_id === p.property_id);
    const unitApps = state.applications.filter((a) => a.property_id === p.property_id);
    const unitRepairs = state.repairs.filter(
      (r) => r.property_id === p.property_id && r.status !== 'Resolved',
    );
    const images = p.images || [];
    const group = state.groupByProp(p.property_id);
    const canDelete = unitLeases.length === 0 && unitApps.length === 0;
    const galleryWidth = Math.max(280, SCREEN_WIDTH - 36);

    return (
      <View style={S.screen}>
        <DetailHeader
          title={p.name}
          subtitle={group ? `${group.building} · Unit ${group.unit}` : `${p.city}, ${p.state}`}
          onBack={() => {
            setSelectedPropertyId(null);
            setConfirmDelete(false);
            setLocalError('');
            setPhotoIdx(0);
          }}
          rightAction={
            <Pressable
              onPress={() => openModal({ kind: 'property-form', property: p })}
              style={S.btnSmallSecondary}
            >
              <Ionicons name="pencil-outline" size={14} color={C.ink} />
              <Text style={S.btnSmallSecondaryText}>Edit</Text>
            </Pressable>
          }
        />

        <ScrollView
          contentContainerStyle={S.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <ErrorBanner message={localError} onDismiss={() => setLocalError('')} />

          {/* Editorial Photo Gallery */}
          {images.length > 0 ? (
            <View style={{ marginBottom: 16 }}>
              <ScrollView
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                onMomentumScrollEnd={(e) => {
                  const idx = Math.round(e.nativeEvent.contentOffset.x / galleryWidth);
                  setPhotoIdx(idx);
                }}
                style={{ borderRadius: 20, overflow: 'hidden' }}
              >
                {images.map((img) => (
                  <Image
                    key={img.id}
                    source={{ uri: asset(img.url) }}
                    style={{ width: galleryWidth, height: 230, backgroundColor: C.surfaceAlt }}
                    resizeMode="cover"
                  />
                ))}
              </ScrollView>
              {images.length > 1 ? (
                <View style={styles.dotsRow}>
                  {images.map((img, idx) => (
                    <View
                      key={img.id}
                      style={[
                        styles.dot,
                        idx === photoIdx ? styles.dotActive : null,
                      ]}
                    />
                  ))}
                </View>
              ) : null}
            </View>
          ) : (
            <View style={{ marginBottom: 16 }}>
              <PhotoHero
                uri={null}
                height={180}
                radius={20}
                seed={p.property_id.charCodeAt(0)}
                badge={st}
              />
            </View>
          )}

          {/* Core Listing Header */}
          <View style={S.card}>
            <View style={styles.unitTopRow}>
              <Text style={styles.unitPrice}>
                {money(p.rent_amount)}
                <Text style={styles.unitPricePer}> / month</Text>
              </Text>
              <StatusPill label={st} />
            </View>

            <Text style={styles.unitAddr}>
              {p.address_line1}, {p.city}, {p.state} {p.zip_code}
            </Text>

            <View style={styles.specsRow}>
              <View style={styles.specPill}>
                <Ionicons name="bed-outline" size={14} color={C.inkMuted} />
                <Text style={styles.specText}>{p.bedrooms} bed</Text>
              </View>
              <View style={styles.specPill}>
                <Ionicons name="water-outline" size={14} color={C.inkMuted} />
                <Text style={styles.specText}>{p.bathrooms} bath</Text>
              </View>
              {p.square_footage ? (
                <View style={styles.specPill}>
                  <Ionicons name="resize-outline" size={14} color={C.inkMuted} />
                  <Text style={styles.specText}>{p.square_footage} sq ft</Text>
                </View>
              ) : null}
              <View style={styles.specPill}>
                <Text style={styles.specText}>{p.property_type}</Text>
              </View>
            </View>

            {p.description ? (
              <Text style={styles.unitDesc}>{p.description}</Text>
            ) : null}

            {p.amenities && p.amenities.length > 0 ? (
              <View style={[S.chipWrap, { marginTop: 12 }]}>
                {p.amenities.map((a) => (
                  <View key={a} style={styles.amenityChip}>
                    <Text style={styles.amenityText}>{a}</Text>
                  </View>
                ))}
              </View>
            ) : null}

            {/* Listing Management Controls */}
            <View style={[S.pairRow, { marginTop: 16 }]}>
              {!p.booked ? (
                <Pressable
                  disabled={busy}
                  onPress={() => toggleMarket(p)}
                  style={[
                    p.is_available ? S.btnSecondary : S.btnPrimary,
                    { flex: 1 },
                  ]}
                >
                  <Ionicons
                    name={p.is_available ? 'eye-off-outline' : 'megaphone-outline'}
                    size={16}
                    color={p.is_available ? C.ink : C.white}
                  />
                  <Text
                    style={
                      p.is_available ? S.btnSecondaryText : S.btnPrimaryText
                    }
                  >
                    {p.is_available ? 'Take off market' : 'List for rent'}
                  </Text>
                </Pressable>
              ) : null}
              <Pressable
                onPress={() =>
                  openModal({ kind: 'new-repair', propertyId: p.property_id })
                }
                style={[S.btnSecondary, { flex: 1 }]}
              >
                <Ionicons name="construct-outline" size={16} color={C.ink} />
                <Text style={S.btnSecondaryText}>Log repair</Text>
              </Pressable>
            </View>
          </View>

          {/* Tenant Leases */}
          <SectionHeader
            title="Tenant leases"
            subtitle={unitLeases.length ? `${unitLeases.length} on record` : 'No leases yet'}
          />
          {unitLeases.length > 0 ? (
            <View style={S.cardTight}>
              {unitLeases.map((l, idx) => (
                <Pressable
                  key={l.lease_id}
                  onPress={() => openModal({ kind: 'lease', leaseId: l.lease_id })}
                  style={[S.listRow, idx > 0 ? S.rowDivider : null]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={S.rowTitle}>{l.tenant}</Text>
                    <Text style={S.rowSub}>
                      {date(l.start_date)} – {date(l.end_date)} · {money(l.rent_amount)}/mo
                    </Text>
                  </View>
                  <StatusPill label={leaseStatusLabel(l, state.today)} />
                  <Ionicons name="chevron-forward" size={16} color={C.inkSubtle} />
                </Pressable>
              ))}
            </View>
          ) : (
            <View style={S.card}>
              <Text style={S.rowSub}>
                No active or past leases for this unit. Approve an application to create a lease.
              </Text>
            </View>
          )}

          {/* Unit Applications */}
          {unitApps.length > 0 ? (
            <>
              <SectionHeader title="Applications" subtitle={`${unitApps.length} submitted`} />
              <View style={S.cardTight}>
                {unitApps.map((a, idx) => (
                  <Pressable
                    key={a.application_id}
                    onPress={() =>
                      openModal({ kind: 'application', applicationId: a.application_id })
                    }
                    style={[S.listRow, idx > 0 ? S.rowDivider : null]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={S.rowTitle}>{a.name}</Text>
                      <Text style={S.rowSub}>{a.email}</Text>
                    </View>
                    <StatusPill label={a.status} />
                    <Ionicons name="chevron-forward" size={16} color={C.inkSubtle} />
                  </Pressable>
                ))}
              </View>
            </>
          ) : null}

          {/* Open Maintenance */}
          {unitRepairs.length > 0 ? (
            <>
              <SectionHeader title="Open maintenance" />
              <View style={S.cardTight}>
                {unitRepairs.map((r, idx) => (
                  <Pressable
                    key={r.id}
                    onPress={() => openModal({ kind: 'repair', repairId: r.id })}
                    style={[S.listRow, idx > 0 ? S.rowDivider : null]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={S.rowTitle}>{r.title}</Text>
                      <Text style={S.rowSub}>Reported by {r.name}</Text>
                    </View>
                    <StatusPill label={r.status === 'Open' ? r.priority : r.status} />
                    <Ionicons name="chevron-forward" size={16} color={C.inkSubtle} />
                  </Pressable>
                ))}
              </View>
            </>
          ) : null}

          {/* Delete Property */}
          {canDelete ? (
            <View style={{ marginTop: 24 }}>
              {confirmDelete ? (
                <View style={[S.card, { borderColor: '#ecc5be' }]}>
                  <Text style={[S.rowTitle, { color: C.bad }]}>
                    Delete {p.name}?
                  </Text>
                  <Text style={[S.rowSub, { marginTop: 4, marginBottom: 12 }]}>
                    This removes the unit and its photos permanently.
                  </Text>
                  <View style={S.pairRow}>
                    <Pressable
                      onPress={() => setConfirmDelete(false)}
                      style={[S.btnSecondary, { flex: 1 }]}
                    >
                      <Text style={S.btnSecondaryText}>Cancel</Text>
                    </Pressable>
                    <Pressable
                      disabled={busy}
                      onPress={() => deleteProperty(p)}
                      style={[S.btnDanger, { flex: 1 }]}
                    >
                      <Text style={S.btnDangerText}>Confirm delete</Text>
                    </Pressable>
                  </View>
                </View>
              ) : (
                <Pressable
                  onPress={() => setConfirmDelete(true)}
                  style={S.btnDanger}
                >
                  <Ionicons name="trash-outline" size={16} color={C.bad} />
                  <Text style={S.btnDangerText}>Delete property</Text>
                </Pressable>
              )}
            </View>
          ) : null}
        </ScrollView>
      </View>
    );
  }

  // 2. Complex Detail Screen (Complex -> Units & Leases)
  if (selectedComplex) {
    const c = selectedComplex;
    const unitIds = new Set(c.units.map((u) => u.property_id));
    const complexLeases = state.leases.filter((l) => unitIds.has(l.property_id));
    const monthRent = state.payments.filter(
      (p) =>
        unitIds.has(p.property_id) &&
        p.payment_type === 'Rent' &&
        String(p.payment_date || '').startsWith(state.month),
    );
    const scheduledRent = round2(monthRent.reduce((acc, p) => acc + Number(p.amount || 0), 0));

    return (
      <View style={S.screen}>
        <DetailHeader
          title={c.building}
          subtitle={`${c.address}, ${c.city}`}
          onBack={() => setSelectedComplexId(null)}
          rightAction={
            complexRecord ? (
              <Pressable
                onPress={() =>
                  openModal({ kind: 'property-form', complex: complexRecord })
                }
                style={S.btnSmallPrimary}
              >
                <Ionicons name="add" size={15} color={C.white} />
                <Text style={S.btnSmallPrimaryText}>Unit</Text>
              </Pressable>
            ) : null
          }
        />

        <ScrollView
          contentContainerStyle={S.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <PhotoHero
            uri={c.heroPhoto}
            height={176}
            radius={18}
            seed={c.seed}
            badge={`${c.counts.total} ${c.counts.total === 1 ? 'unit' : 'units'}`}
            photoCount={c.photoCount}
          />

          {/* Complex Summary Strip */}
          <View style={[S.card, { marginTop: 14, marginBottom: 16 }]}>
            <View style={styles.complexStatRow}>
              <View style={styles.complexStat}>
                <Text style={styles.complexStatLabel}>Occupancy</Text>
                <Text style={styles.complexStatVal}>{c.occupancyPct}%</Text>
              </View>
              <View style={styles.complexStat}>
                <Text style={styles.complexStatLabel}>Month rent</Text>
                <Text style={styles.complexStatVal}>{money(scheduledRent)}</Text>
              </View>
              <View style={styles.complexStat}>
                <Text style={styles.complexStatLabel}>Balance due</Text>
                <Text
                  style={[
                    styles.complexStatVal,
                    c.outstanding > 0 ? { color: C.primary } : null,
                  ]}
                >
                  {money(c.outstanding)}
                </Text>
              </View>
            </View>
            <View style={[S.progressTrack, { marginTop: 12 }]}>
              {c.counts.occupied > 0 ? (
                <View style={{ flex: c.counts.occupied, backgroundColor: C.good }} />
              ) : null}
              {c.counts.reserved > 0 ? (
                <View style={{ flex: c.counts.reserved, backgroundColor: C.info }} />
              ) : null}
              {c.counts.vacant > 0 ? (
                <View style={{ flex: c.counts.vacant, backgroundColor: C.warn }} />
              ) : null}
              {c.counts.offMarket > 0 ? (
                <View style={{ flex: c.counts.offMarket, backgroundColor: C.borderStrong }} />
              ) : null}
            </View>
          </View>

          <SegmentedBar
            options={[
              { key: 'units', label: `Units (${c.units.length})` },
              { key: 'leases', label: `Leases (${complexLeases.length})` },
            ]}
            selected={complexSubTab}
            onSelect={(k) => setComplexSubTab(k as 'units' | 'leases')}
          />

          {complexSubTab === 'units' ? (
            <View style={S.cardTight}>
              {c.units.map((u, idx) => {
                const st = propertyStatus(u);
                const unitLabel = state.groupByProp(u.property_id)?.unit || u.name;
                const activeLease = state.leases.find(
                  (l) =>
                    l.property_id === u.property_id &&
                    l.start_date <= state.today &&
                    l.end_date >= state.today,
                );
                const unitDue = round2(
                  monthRent
                    .filter((r) => r.property_id === u.property_id)
                    .reduce((acc, r) => acc + totalDue(r), 0),
                );
                const openRepCount = state.repairs.filter(
                  (r) => r.property_id === u.property_id && r.status !== 'Resolved',
                ).length;

                return (
                  <Pressable
                    key={u.property_id}
                    onPress={() => {
                      setPhotoIdx(0);
                      setSelectedPropertyId(u.property_id);
                    }}
                    style={[S.listRow, idx > 0 ? S.rowDivider : null]}
                  >
                    <View style={styles.unitNumberBadge}>
                      <Text style={styles.unitNumberText} numberOfLines={1}>
                        {unitLabel}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={S.rowTitle} numberOfLines={1}>
                        {activeLease ? activeLease.tenant : u.name}
                      </Text>
                      <Text style={S.rowSub} numberOfLines={1}>
                        {money(u.rent_amount)}/mo
                        {unitDue > 0 ? ` · ${money(unitDue)} due` : ''}
                        {openRepCount > 0 ? ` · ${openRepCount} repair` : ''}
                      </Text>
                    </View>
                    <StatusPill label={st} />
                    <Ionicons name="chevron-forward" size={16} color={C.inkSubtle} />
                  </Pressable>
                );
              })}
            </View>
          ) : complexLeases.length > 0 ? (
            <View style={S.cardTight}>
              {complexLeases.map((l, idx) => {
                const prop = state.propById(l.property_id);
                return (
                  <Pressable
                    key={l.lease_id}
                    onPress={() => openModal({ kind: 'lease', leaseId: l.lease_id })}
                    style={[S.listRow, idx > 0 ? S.rowDivider : null]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={S.rowTitle}>{l.tenant}</Text>
                      <Text style={S.rowSub}>
                        {prop?.name || 'Unit'} · Ends {date(l.end_date)}
                      </Text>
                    </View>
                    <StatusPill label={leaseStatusLabel(l, state.today)} />
                    <Ionicons name="chevron-forward" size={16} color={C.inkSubtle} />
                  </Pressable>
                );
              })}
            </View>
          ) : (
            <EmptyState
              icon="document-outline"
              title="No leases in this complex"
              subtitle="Approve an application for a unit to create a lease."
            />
          )}
        </ScrollView>
      </View>
    );
  }

  // 3. Root Properties & Leases Tab
  return (
    <ScrollView
      style={S.screen}
      contentContainerStyle={S.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      <View style={S.pageHeader}>
        <View style={{ flex: 1 }}>
          <Text style={S.pageEyebrow}>Portfolio</Text>
          <Text style={S.pageTitle}>Properties</Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pressable
            onPress={() => openModal({ kind: 'property-form' })}
            style={S.btnSmallSecondary}
          >
            <Ionicons name="home-outline" size={14} color={C.ink} />
            <Text style={S.btnSmallSecondaryText}>Single</Text>
          </Pressable>
          <Pressable
            onPress={() => openModal({ kind: 'create-complex' })}
            style={S.btnSmallPrimary}
          >
            <Ionicons name="add" size={15} color={C.white} />
            <Text style={S.btnSmallPrimaryText}>Complex</Text>
          </Pressable>
        </View>
      </View>

      <SegmentedBar
        options={[
          { key: 'portfolio', label: `Complexes & Units (${entries.length})` },
          { key: 'leases', label: `Leases (${state.leases.length})` },
        ]}
        selected={section}
        onSelect={(k) => setSection(k as 'portfolio' | 'leases')}
      />

      {section === 'portfolio' ? (
        <>
          <View style={S.searchBox}>
            <Ionicons name="search-outline" size={18} color={C.inkSubtle} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search complexes, units, addresses..."
              placeholderTextColor={C.inkSubtle}
              style={S.searchInput}
            />
            {query ? (
              <Pressable onPress={() => setQuery('')} hitSlop={8}>
                <Ionicons name="close-circle" size={18} color={C.inkSubtle} />
              </Pressable>
            ) : null}
          </View>

          <View style={{ marginBottom: 16 }}>
            <ChipPicker
              options={[
                { key: 'All', label: 'All' },
                { key: 'Occupied', label: 'Occupied' },
                { key: 'Vacant', label: 'Vacant' },
                { key: 'Reserved', label: 'Reserved' },
                { key: 'Off market', label: 'Off market' },
              ]}
              selected={statusFilter}
              onSelect={setStatusFilter}
            />
          </View>

          {filteredEntries.length > 0 ? (
            <View style={{ gap: 18 }}>
              {filteredEntries.map((entry) => {
                const isComplex = Boolean(entry.complexId);
                const singleUnit = entry.units[0];
                const badgeText = isComplex
                  ? `${entry.counts.occupied}/${entry.counts.total} occupied`
                  : propertyStatus(singleUnit);

                return (
                  <Pressable
                    key={entry.key}
                    onPress={() => {
                      if (isComplex && entry.complexId) {
                        setComplexSubTab('units');
                        setSelectedComplexId(entry.complexId);
                      } else if (singleUnit) {
                        setPhotoIdx(0);
                        setSelectedPropertyId(singleUnit.property_id);
                      }
                    }}
                    style={styles.editorialCard}
                  >
                    <PhotoHero
                      uri={entry.heroPhoto}
                      height={196}
                      radius={16}
                      seed={entry.seed}
                      badge={badgeText}
                      photoCount={entry.photoCount}
                    />
                    <View style={styles.editorialBody}>
                      <View style={styles.editorialTop}>
                        <Text style={styles.editorialTitle} numberOfLines={1}>
                          {entry.building}
                        </Text>
                        {isComplex ? (
                          <Text style={styles.editorialPct}>{entry.occupancyPct}%</Text>
                        ) : (
                          <Text style={styles.editorialPct}>
                            {money(singleUnit.rent_amount)}/mo
                          </Text>
                        )}
                      </View>
                      <Text style={styles.editorialSub} numberOfLines={1}>
                        {[entry.address, entry.city, entry.state].filter(Boolean).join(', ')}
                      </Text>

                      {isComplex ? (
                        <View style={[S.progressTrack, { marginTop: 10 }]}>
                          {entry.counts.occupied > 0 ? (
                            <View style={{ flex: entry.counts.occupied, backgroundColor: C.good }} />
                          ) : null}
                          {entry.counts.reserved > 0 ? (
                            <View style={{ flex: entry.counts.reserved, backgroundColor: C.info }} />
                          ) : null}
                          {entry.counts.vacant > 0 ? (
                            <View style={{ flex: entry.counts.vacant, backgroundColor: C.warn }} />
                          ) : null}
                          {entry.counts.offMarket > 0 ? (
                            <View style={{ flex: entry.counts.offMarket, backgroundColor: C.borderStrong }} />
                          ) : null}
                        </View>
                      ) : (
                        <Text style={styles.editorialMeta}>
                          {singleUnit.bedrooms} bed · {singleUnit.bathrooms} bath
                          {singleUnit.square_footage ? ` · ${singleUnit.square_footage} sq ft` : ''}
                        </Text>
                      )}

                      {(entry.outstanding > 0 || entry.counts.vacant > 0 || entry.openRepairs > 0) ? (
                        <View style={styles.exceptionStrip}>
                          {entry.outstanding > 0 ? (
                            <View style={[styles.exChip, { backgroundColor: C.badBg }]}>
                              <Text style={[styles.exChipText, { color: C.bad }]}>
                                {money(entry.outstanding)} due
                              </Text>
                            </View>
                          ) : null}
                          {entry.counts.vacant > 0 ? (
                            <View style={[styles.exChip, { backgroundColor: C.warnBg }]}>
                              <Text style={[styles.exChipText, { color: C.warn }]}>
                                {entry.counts.vacant} vacant
                              </Text>
                            </View>
                          ) : null}
                          {entry.openRepairs > 0 ? (
                            <View
                              style={[
                                styles.exChip,
                                {
                                  backgroundColor: entry.urgentRepairs > 0 ? C.badBg : C.surfaceWarm,
                                },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.exChipText,
                                  { color: entry.urgentRepairs > 0 ? C.bad : C.inkMuted },
                                ]}
                              >
                                {entry.openRepairs} {entry.openRepairs === 1 ? 'repair' : 'repairs'}
                              </Text>
                            </View>
                          ) : null}
                        </View>
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ) : (
            <EmptyState
              icon="business-outline"
              title="No matching properties"
              subtitle="Try a different search or filter, or add a new complex or unit."
              actionLabel="Add complex"
              onAction={() => openModal({ kind: 'create-complex' })}
            />
          )}
        </>
      ) : (
        <>
          <View style={styles.leaseBar}>
            <View style={{ flex: 1 }}>
              <ChipPicker
                options={[
                  { key: 'Active', label: 'Active' },
                  { key: 'Expiring', label: 'Expiring' },
                  { key: 'Upcoming', label: 'Upcoming' },
                  { key: 'Expired', label: 'Expired' },
                  { key: 'All', label: 'All' },
                ]}
                selected={leaseFilter}
                onSelect={setLeaseFilter}
              />
            </View>
          </View>

          {approvedApps.length > 0 ? (
            <Pressable
              onPress={() => openModal({ kind: 'create-lease' })}
              style={[S.btnPrimary, { marginBottom: 14 }]}
            >
              <Ionicons name="document-text-outline" size={16} color={C.white} />
              <Text style={S.btnPrimaryText}>
                Create lease ({approvedApps.length} approved)
              </Text>
            </Pressable>
          ) : null}

          {filteredLeases.length > 0 ? (
            <View style={S.cardTight}>
              {filteredLeases.map((l, idx) => {
                const prop = state.propById(l.property_id);
                return (
                  <Pressable
                    key={l.lease_id}
                    onPress={() => openModal({ kind: 'lease', leaseId: l.lease_id })}
                    style={[S.listRow, idx > 0 ? S.rowDivider : null]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={S.rowTitle}>{l.tenant}</Text>
                      <Text style={S.rowSub} numberOfLines={1}>
                        {prop?.name || 'Unit'} · {date(l.start_date)} – {date(l.end_date)}
                      </Text>
                      <Text style={[S.rowSub, { color: C.ink, fontWeight: '600', marginTop: 3 }]}>
                        {money(l.rent_amount)}/mo
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end', gap: 6 }}>
                      <StatusPill label={leaseStatusLabel(l, state.today)} />
                      {!l.offline ? (
                        <Pressable
                          hitSlop={8}
                          onPress={() => message(l.property_id, l.guest_id, l.tenant)}
                          style={styles.msgPill}
                        >
                          <Ionicons name="chatbubble-outline" size={13} color={C.primary} />
                          <Text style={styles.msgPillText}>Message</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ) : (
            <EmptyState
              icon="document-text-outline"
              title="No leases in this view"
              subtitle="Approve a rental application to set lease terms and generate a rent schedule."
            />
          )}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  editorialCard: {
    backgroundColor: C.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: C.border,
    padding: 10,
    shadowColor: '#29251f',
    shadowOpacity: 0.05,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  editorialBody: {
    paddingHorizontal: 6,
    paddingTop: 12,
    paddingBottom: 6,
  },
  editorialTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  editorialTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: C.ink,
    flex: 1,
  },
  editorialPct: {
    fontSize: 15,
    fontWeight: '700',
    color: C.ink,
  },
  editorialSub: {
    fontSize: 13,
    color: C.inkMuted,
    marginTop: 3,
  },
  editorialMeta: {
    fontSize: 13,
    color: C.inkMuted,
    marginTop: 6,
    fontWeight: '500',
  },
  exceptionStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
  },
  exChip: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  exChipText: {
    fontSize: 11,
    fontWeight: '700',
  },
  complexStatRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
  },
  complexStat: {
    flex: 1,
  },
  complexStatLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: C.inkSubtle,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  complexStatVal: {
    fontSize: 18,
    fontWeight: '700',
    color: C.ink,
    marginTop: 4,
  },
  unitNumberBadge: {
    minWidth: 46,
    paddingHorizontal: 8,
    height: 36,
    borderRadius: 10,
    backgroundColor: C.surfaceWarm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unitNumberText: {
    fontSize: 13,
    fontWeight: '700',
    color: C.ink,
  },
  unitTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  unitPrice: {
    fontSize: 23,
    fontWeight: '700',
    color: C.ink,
  },
  unitPricePer: {
    fontSize: 14,
    fontWeight: '500',
    color: C.inkMuted,
  },
  unitAddr: {
    fontSize: 14,
    color: C.inkMuted,
    marginTop: 6,
  },
  specsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  specPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: C.surfaceWarm,
  },
  specText: {
    fontSize: 12,
    fontWeight: '600',
    color: C.ink,
  },
  unitDesc: {
    fontSize: 14,
    color: C.ink,
    lineHeight: 20,
    marginTop: 14,
  },
  amenityChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.bg,
  },
  amenityText: {
    fontSize: 12,
    fontWeight: '600',
    color: C.inkMuted,
  },
  dotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
    marginTop: 8,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: C.borderStrong,
  },
  dotActive: {
    backgroundColor: C.primary,
    width: 16,
  },
  leaseBar: {
    marginBottom: 14,
  },
  msgPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: C.primarySoft,
  },
  msgPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: C.primary,
  },
});
