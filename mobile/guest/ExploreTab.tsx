import React, { useMemo, useState } from 'react';
import {
  Image,
  Modal,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { asset, date, money } from '../shared';
import {
  amenityIcon,
  EmptyState,
  FilterPill,
  HostRow,
  IconName,
  PrimaryButton,
  PropertyPhoto,
  SecondaryButton,
  StatusBadge,
  SuccessBanner,
} from './components';
import { cardShadow, colors, floatingShadow, radius } from './theme';
import {
  Application,
  formatBedsBaths,
  formatPropertyType,
  PropertyImage,
  RentalProperty,
} from './types';

type TypeFilter = 'ALL' | 'APARTMENT' | 'HOME' | 'ROOM';
type BedFilter = 'ANY' | 'STUDIO' | '1' | '2' | '3';
type SortOption = 'FEATURED' | 'PRICE_ASC' | 'PRICE_DESC' | 'SIZE_DESC';

interface ExploreTabProps {
  listings: RentalProperty[];
  applications: Application[];
  message: (propertyId: string, to: string, name: string) => void;
  onApply: (property: RentalProperty) => void;
  onViewApplication: (application: Application) => void;
  banner: string;
  onDismissBanner: () => void;
}

const MAX_RENT_OPTIONS: Array<{ label: string; value: number | null }> = [
  { label: 'Any', value: null },
  { label: '$1,500', value: 1500 },
  { label: '$2,000', value: 2000 },
  { label: '$2,500', value: 2500 },
  { label: '$3,500', value: 3500 },
];

const BED_OPTIONS: Array<{ label: string; value: BedFilter }> = [
  { label: 'Any', value: 'ANY' },
  { label: 'Studio', value: 'STUDIO' },
  { label: '1+', value: '1' },
  { label: '2+', value: '2' },
  { label: '3+', value: '3' },
];

const SORT_OPTIONS: Array<{ label: string; value: SortOption }> = [
  { label: 'Featured', value: 'FEATURED' },
  { label: 'Price: Low', value: 'PRICE_ASC' },
  { label: 'Price: High', value: 'PRICE_DESC' },
  { label: 'Largest', value: 'SIZE_DESC' },
];

const TYPE_PILLS: Array<{ label: string; value: TypeFilter; icon: IconName }> = [
  { label: 'All', value: 'ALL', icon: 'apps-outline' },
  { label: 'Apartment', value: 'APARTMENT', icon: 'business-outline' },
  { label: 'Home', value: 'HOME', icon: 'home-outline' },
  { label: 'Room', value: 'ROOM', icon: 'bed-outline' },
];

export function ExploreTab({
  listings,
  applications,
  message,
  onApply,
  onViewApplication,
  banner,
  onDismissBanner,
}: ExploreTabProps) {
  const { width } = useWindowDimensions();
  const [query, setQuery] = useState<string>('');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('ALL');
  const [bedFilter, setBedFilter] = useState<BedFilter>('ANY');
  const [maxRent, setMaxRent] = useState<number | null>(null);
  const [selectedAmenities, setSelectedAmenities] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<SortOption>('FEATURED');
  const [filtersOpen, setFiltersOpen] = useState<boolean>(false);
  const [activePropertyId, setActivePropertyId] = useState<string | null>(null);
  const [galleryIndex, setGalleryIndex] = useState<number>(0);

  const availableAmenities = useMemo<string[]>(() => {
    const base = new Set<string>([
      'Parking',
      'Laundry',
      'Air conditioning',
      'Pets allowed',
      'Balcony',
      'Gym',
    ]);
    for (const p of listings) {
      for (const a of p.amenities || []) {
        if (a) base.add(a);
      }
    }
    return Array.from(base);
  }, [listings]);

  const activeFilterCount =
    (bedFilter !== 'ANY' ? 1 : 0) +
    (maxRent !== null ? 1 : 0) +
    selectedAmenities.length +
    (sortBy !== 'FEATURED' ? 1 : 0);

  const filtered = useMemo<RentalProperty[]>(() => {
    const q = query.trim().toLowerCase();
    const list = listings.filter((p: RentalProperty) => {
      if (q) {
        const hay = [
          p.name,
          p.address_line1,
          p.city,
          p.state,
          p.zip_code,
          p.property_type,
          p.description || '',
          ...(p.amenities || []),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (typeFilter !== 'ALL' && (p.property_type || '').toUpperCase() !== typeFilter) {
        return false;
      }
      const beds = Number(p.bedrooms || 0);
      if (bedFilter === 'STUDIO' && beds !== 0) return false;
      if (bedFilter === '1' && beds < 1) return false;
      if (bedFilter === '2' && beds < 2) return false;
      if (bedFilter === '3' && beds < 3) return false;

      if (maxRent !== null && Number(p.rent_amount || 0) > maxRent) return false;

      if (selectedAmenities.length > 0) {
        const propAmenities = new Set<string>(
          (p.amenities || []).map((a: string) => a.toLowerCase()),
        );
        for (const req of selectedAmenities) {
          if (!propAmenities.has(req.toLowerCase())) return false;
        }
      }
      return true;
    });

    if (sortBy === 'PRICE_ASC') {
      return [...list].sort(
        (a: RentalProperty, b: RentalProperty) =>
          Number(a.rent_amount || 0) - Number(b.rent_amount || 0),
      );
    }
    if (sortBy === 'PRICE_DESC') {
      return [...list].sort(
        (a: RentalProperty, b: RentalProperty) =>
          Number(b.rent_amount || 0) - Number(a.rent_amount || 0),
      );
    }
    if (sortBy === 'SIZE_DESC') {
      return [...list].sort(
        (a: RentalProperty, b: RentalProperty) =>
          Number(b.square_footage || 0) - Number(a.square_footage || 0),
      );
    }
    return list;
  }, [listings, query, typeFilter, bedFilter, maxRent, selectedAmenities, sortBy]);

  const activeProperty = useMemo<RentalProperty | null>(() => {
    if (!activePropertyId) return null;
    return listings.find((p: RentalProperty) => p.property_id === activePropertyId) || null;
  }, [activePropertyId, listings]);

  function findActiveApp(propertyId: string): Application | undefined {
    return applications.find(
      (a: Application) => a.property_id === propertyId && a.status !== 'WITHDRAWN',
    );
  }

  function toggleAmenity(item: string) {
    setSelectedAmenities((prev: string[]) =>
      prev.includes(item) ? prev.filter((x: string) => x !== item) : [...prev, item],
    );
  }

  function resetAllFilters() {
    setQuery('');
    setTypeFilter('ALL');
    setBedFilter('ANY');
    setMaxRent(null);
    setSelectedAmenities([]);
    setSortBy('FEATURED');
  }

  function openListing(p: RentalProperty) {
    setGalleryIndex(0);
    setActivePropertyId(p.property_id);
  }

  function onGalleryScroll(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const offset = e.nativeEvent.contentOffset.x;
    const idx = Math.round(offset / Math.max(width, 1));
    if (idx !== galleryIndex && idx >= 0) {
      setGalleryIndex(idx);
    }
  }

  const activeApp = activeProperty ? findActiveApp(activeProperty.property_id) : undefined;
  const activeImages: PropertyImage[] = activeProperty?.images || [];

  return (
    <View style={styles.root}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.headerBlock}>
          <Text style={styles.pageTitle}>Explore homes</Text>
          <Text style={styles.pageSub}>
            {listings.length === 0
              ? 'No rentals listed right now'
              : `${listings.length} ${listings.length === 1 ? 'home' : 'homes'} ready to move in`}
          </Text>
        </View>

        {banner ? (
          <View style={styles.bannerWrap}>
            <SuccessBanner message={banner} onDismiss={onDismissBanner} />
          </View>
        ) : null}

        <View style={styles.searchBar}>
          <Ionicons name="search" size={18} color={colors.inkSecondary} />
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            placeholder="Search city, street, or amenity…"
            placeholderTextColor={colors.inkMuted}
            returnKeyType="search"
          />
          {query ? (
            <Pressable
              onPress={() => setQuery('')}
              hitSlop={8}
              accessibilityLabel="Clear search"
            >
              <Ionicons name="close-circle" size={18} color={colors.inkMuted} />
            </Pressable>
          ) : null}
          <Pressable
            onPress={() => setFiltersOpen((v: boolean) => !v)}
            style={[
              styles.filterBtn,
              (filtersOpen || activeFilterCount > 0) && styles.filterBtnActive,
            ]}
            accessibilityLabel="Toggle filters"
          >
            <Ionicons
              name="options-outline"
              size={17}
              color={filtersOpen || activeFilterCount > 0 ? colors.white : colors.ink}
            />
            {activeFilterCount > 0 ? (
              <Text style={styles.filterBtnCount}>{activeFilterCount}</Text>
            ) : null}
          </Pressable>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.pillRow}
        >
          {TYPE_PILLS.map((pill: { label: string; value: TypeFilter; icon: IconName }) => (
            <FilterPill
              key={pill.value}
              label={pill.label}
              icon={pill.icon}
              selected={typeFilter === pill.value}
              onPress={() => setTypeFilter(pill.value)}
            />
          ))}
        </ScrollView>

        {filtersOpen ? (
          <View style={styles.filterPanel}>
            <View style={styles.filterPanelHead}>
              <Text style={styles.filterPanelTitle}>Refine search</Text>
              {activeFilterCount > 0 ? (
                <Pressable onPress={resetAllFilters} hitSlop={8}>
                  <Text style={styles.clearLink}>Reset all</Text>
                </Pressable>
              ) : null}
            </View>

            <View style={styles.filterSection}>
              <Text style={styles.filterLabel}>Bedrooms</Text>
              <View style={styles.chipWrap}>
                {BED_OPTIONS.map((opt: { label: string; value: BedFilter }) => (
                  <FilterPill
                    key={opt.value}
                    label={opt.label}
                    selected={bedFilter === opt.value}
                    onPress={() => setBedFilter(opt.value)}
                  />
                ))}
              </View>
            </View>

            <View style={styles.filterSection}>
              <Text style={styles.filterLabel}>Max monthly rent</Text>
              <View style={styles.chipWrap}>
                {MAX_RENT_OPTIONS.map((opt: { label: string; value: number | null }) => (
                  <FilterPill
                    key={opt.label}
                    label={opt.label}
                    selected={maxRent === opt.value}
                    onPress={() => setMaxRent(opt.value)}
                  />
                ))}
              </View>
            </View>

            <View style={styles.filterSection}>
              <Text style={styles.filterLabel}>Amenities</Text>
              <View style={styles.chipWrap}>
                {availableAmenities.map((item: string) => (
                  <FilterPill
                    key={item}
                    label={item}
                    icon={amenityIcon(item)}
                    selected={selectedAmenities.includes(item)}
                    onPress={() => toggleAmenity(item)}
                  />
                ))}
              </View>
            </View>

            <View style={styles.filterSection}>
              <Text style={styles.filterLabel}>Sort by</Text>
              <View style={styles.chipWrap}>
                {SORT_OPTIONS.map((opt: { label: string; value: SortOption }) => (
                  <FilterPill
                    key={opt.value}
                    label={opt.label}
                    selected={sortBy === opt.value}
                    onPress={() => setSortBy(opt.value)}
                  />
                ))}
              </View>
            </View>
          </View>
        ) : null}

        {filtered.length === 0 ? (
          <View style={styles.listPad}>
            <EmptyState
              icon="home-outline"
              title={
                listings.length === 0
                  ? 'No rentals available yet'
                  : 'No homes match these filters'
              }
              body={
                listings.length === 0
                  ? 'When hosts publish available apartments or homes on Glen, they appear here.'
                  : 'Try broadening your search, budget, or bedroom requirements.'
              }
              actionLabel={
                query || typeFilter !== 'ALL' || activeFilterCount > 0
                  ? 'Reset filters'
                  : undefined
              }
              onAction={
                query || typeFilter !== 'ALL' || activeFilterCount > 0
                  ? resetAllFilters
                  : undefined
              }
            />
          </View>
        ) : (
          <View style={styles.cardList}>
            {filtered.map((p: RentalProperty) => {
              const app = findActiveApp(p.property_id);
              const photoCount = p.images?.length || 0;
              return (
                <Pressable
                  key={p.property_id}
                  onPress={() => openListing(p)}
                  style={({ pressed }: { pressed: boolean }) => [
                    styles.listingCard,
                    pressed && styles.cardPressed,
                  ]}
                >
                  <View style={styles.cardMediaWrap}>
                    <PropertyPhoto property={p} style={styles.cardPhoto} iconSize={40} />
                    <View style={styles.mediaTopRow}>
                      <View style={styles.floatingTag}>
                        <Text style={styles.floatingTagText}>
                          {app ? `Applied · ${app.status.toLowerCase()}` : 'Available'}
                        </Text>
                      </View>
                      {photoCount > 1 ? (
                        <View style={styles.photoCountBadge}>
                          <Ionicons name="images-outline" size={12} color={colors.white} />
                          <Text style={styles.photoCountText}>{photoCount}</Text>
                        </View>
                      ) : null}
                    </View>
                  </View>

                  <View style={styles.cardBody}>
                    <View style={styles.cardTitleRow}>
                      <Text style={styles.cardTitle} numberOfLines={1}>
                        {p.name}
                      </Text>
                      <Text style={styles.cardKind}>{formatPropertyType(p.property_type)}</Text>
                    </View>

                    <View style={styles.locationRow}>
                      <Ionicons name="location-outline" size={14} color={colors.inkMuted} />
                      <Text style={styles.cardLocation} numberOfLines={1}>
                        {p.address_line1}, {p.city}, {p.state}
                      </Text>
                    </View>

                    <Text style={styles.cardSpecs}>{formatBedsBaths(p)}</Text>

                    <View style={styles.cardFooter}>
                      <Text style={styles.cardPrice}>
                        {money(p.rent_amount)}
                        <Text style={styles.cardPriceUnit}> / mo</Text>
                      </Text>
                      <View style={styles.amenityMiniRow}>
                        {(p.amenities || []).slice(0, 2).map((a: string) => (
                          <View key={a} style={styles.amenityMiniChip}>
                            <Text style={styles.amenityMiniText}>{a}</Text>
                          </View>
                        ))}
                      </View>
                    </View>
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}
      </ScrollView>

      <Modal
        visible={Boolean(activeProperty)}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setActivePropertyId(null)}
      >
        {activeProperty ? (
          <SafeAreaView style={styles.detailSafe}>
            <ScrollView
              contentContainerStyle={styles.detailScroll}
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.galleryContainer}>
                {activeImages.length > 0 ? (
                  <ScrollView
                    horizontal
                    pagingEnabled
                    showsHorizontalScrollIndicator={false}
                    onMomentumScrollEnd={onGalleryScroll}
                  >
                    {activeImages.map((img: PropertyImage) => {
                      const uri = asset(img.url);
                      return (
                        <View key={img.id} style={[styles.gallerySlide, { width }]}>
                          {uri ? (
                            <Image
                              source={{ uri }}
                              style={styles.galleryImg}
                              resizeMode="cover"
                            />
                          ) : (
                            <View style={styles.galleryFallback}>
                              <Ionicons
                                name="home-outline"
                                size={48}
                                color={colors.primary}
                              />
                            </View>
                          )}
                        </View>
                      );
                    })}
                  </ScrollView>
                ) : (
                  <View style={[styles.gallerySlide, styles.galleryFallback, { width }]}>
                    <Ionicons name="home-outline" size={48} color={colors.primary} />
                  </View>
                )}

                <Pressable
                  onPress={() => setActivePropertyId(null)}
                  style={[styles.floatingBack, floatingShadow]}
                  accessibilityLabel="Back to listings"
                >
                  <Ionicons name="chevron-back" size={22} color={colors.ink} />
                </Pressable>

                {activeImages.length > 1 ? (
                  <View style={styles.galleryCounter}>
                    <Text style={styles.galleryCounterText}>
                      {Math.min(galleryIndex + 1, activeImages.length)} / {activeImages.length}
                    </Text>
                  </View>
                ) : null}
              </View>

              <View style={styles.detailContent}>
                <View style={styles.detailHeadlineRow}>
                  <View style={styles.detailHeadlineLeft}>
                    <Text style={styles.detailTitle}>{activeProperty.name}</Text>
                    <Text style={styles.detailAddress}>
                      {activeProperty.address_line1}, {activeProperty.city},{' '}
                      {activeProperty.state} {activeProperty.zip_code}
                    </Text>
                  </View>
                  <StatusBadge label="Available" />
                </View>

                <View style={styles.specsStrip}>
                  <View style={styles.specItem}>
                    <Text style={styles.specVal}>
                      {formatPropertyType(activeProperty.property_type)}
                    </Text>
                    <Text style={styles.specLab}>Type</Text>
                  </View>
                  <View style={styles.specDivider} />
                  <View style={styles.specItem}>
                    <Text style={styles.specVal}>
                      {Number(activeProperty.bedrooms) === 0
                        ? 'Studio'
                        : String(activeProperty.bedrooms)}
                    </Text>
                    <Text style={styles.specLab}>Beds</Text>
                  </View>
                  <View style={styles.specDivider} />
                  <View style={styles.specItem}>
                    <Text style={styles.specVal}>{String(activeProperty.bathrooms)}</Text>
                    <Text style={styles.specLab}>Baths</Text>
                  </View>
                  {activeProperty.square_footage ? (
                    <>
                      <View style={styles.specDivider} />
                      <View style={styles.specItem}>
                        <Text style={styles.specVal}>
                          {Number(activeProperty.square_footage).toLocaleString()}
                        </Text>
                        <Text style={styles.specLab}>Sq ft</Text>
                      </View>
                    </>
                  ) : null}
                </View>

                {activeApp ? (
                  <View style={styles.appliedBanner}>
                    <View style={styles.appliedBannerBody}>
                      <Text style={styles.appliedBannerTitle}>
                        Application {activeApp.status.toLowerCase()}
                      </Text>
                      <Text style={styles.appliedBannerSub}>
                        Submitted {date(activeApp.submitted_at)}
                      </Text>
                    </View>
                    <SecondaryButton
                      label="View"
                      onPress={() => {
                        setActivePropertyId(null);
                        onViewApplication(activeApp);
                      }}
                    />
                  </View>
                ) : null}

                <HostRow
                  hostName={activeProperty.owner}
                  subtitle="Direct listing on Glen"
                  onMessage={() => {
                    const p = activeProperty;
                    setActivePropertyId(null);
                    message(p.property_id, p.host_id, p.owner || 'Host');
                  }}
                />

                {activeProperty.description ? (
                  <View style={styles.detailSection}>
                    <Text style={styles.sectionHeading}>About this home</Text>
                    <Text style={styles.descriptionText}>{activeProperty.description}</Text>
                  </View>
                ) : null}

                {activeProperty.amenities && activeProperty.amenities.length > 0 ? (
                  <View style={styles.detailSection}>
                    <Text style={styles.sectionHeading}>What this place offers</Text>
                    <View style={styles.amenitiesGrid}>
                      {activeProperty.amenities.map((a: string) => (
                        <View key={a} style={styles.amenityRow}>
                          <View style={styles.amenityIconCircle}>
                            <Ionicons name={amenityIcon(a)} size={17} color={colors.primary} />
                          </View>
                          <Text style={styles.amenityRowText}>{a}</Text>
                        </View>
                      ))}
                    </View>
                  </View>
                ) : null}
              </View>
            </ScrollView>

            <View style={styles.stickyFooter}>
              <View>
                <Text style={styles.footerPrice}>
                  {money(activeProperty.rent_amount)}
                  <Text style={styles.footerPriceUnit}> / mo</Text>
                </Text>
                <Text style={styles.footerCaption}>Monthly rent</Text>
              </View>

              <View style={styles.footerActions}>
                <Pressable
                  onPress={() => {
                    const p = activeProperty;
                    setActivePropertyId(null);
                    message(p.property_id, p.host_id, p.owner || 'Host');
                  }}
                  style={({ pressed }: { pressed: boolean }) => [
                    styles.footerChatBtn,
                    pressed && styles.cardPressed,
                  ]}
                  accessibilityLabel="Message host"
                >
                  <Ionicons name="chatbubble-outline" size={20} color={colors.ink} />
                </Pressable>

                {activeApp ? (
                  <PrimaryButton
                    label="View application"
                    onPress={() => {
                      setActivePropertyId(null);
                      onViewApplication(activeApp);
                    }}
                  />
                ) : activeProperty.is_available && !activeProperty.booked ? (
                  <PrimaryButton
                    label="Apply now"
                    onPress={() => {
                      const p = activeProperty;
                      setActivePropertyId(null);
                      onApply(p);
                    }}
                  />
                ) : null}
              </View>
            </View>
          </SafeAreaView>
        ) : null}
      </Modal>
    </View>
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
  bannerWrap: {
    paddingHorizontal: 20,
    marginBottom: 12,
  },
  searchBar: {
    marginHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    paddingLeft: 16,
    paddingRight: 8,
    paddingVertical: 6,
    gap: 10,
    ...cardShadow,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: colors.ink,
    paddingVertical: 8,
  },
  filterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    minWidth: 38,
    height: 38,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceWarm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  filterBtnActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  filterBtnCount: {
    color: colors.white,
    fontSize: 12,
    fontWeight: '700',
  },
  pillRow: {
    paddingHorizontal: 20,
    paddingVertical: 14,
    gap: 8,
  },
  filterPanel: {
    marginHorizontal: 20,
    marginBottom: 16,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 18,
    gap: 16,
    ...cardShadow,
  },
  filterPanelHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  filterPanelTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.ink,
  },
  clearLink: {
    fontSize: 13.5,
    fontWeight: '600',
    color: colors.primary,
  },
  filterSection: {
    gap: 8,
  },
  filterLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.inkSecondary,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  listPad: {
    paddingHorizontal: 20,
    paddingTop: 6,
  },
  cardList: {
    paddingHorizontal: 20,
    gap: 22,
  },
  listingCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    ...cardShadow,
  },
  cardPressed: {
    opacity: 0.9,
  },
  cardMediaWrap: {
    position: 'relative',
  },
  cardPhoto: {
    width: '100%',
    aspectRatio: 1.32,
  },
  mediaTopRow: {
    position: 'absolute',
    top: 12,
    left: 12,
    right: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  floatingTag: {
    backgroundColor: 'rgba(255, 252, 248, 0.94)',
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: radius.pill,
  },
  floatingTagText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.ink,
    textTransform: 'capitalize',
  },
  photoCountBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.badgeDark,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: radius.pill,
  },
  photoCountText: {
    color: colors.white,
    fontSize: 12,
    fontWeight: '600',
  },
  cardBody: {
    padding: 16,
    gap: 6,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  cardTitle: {
    flex: 1,
    fontSize: 18,
    fontWeight: '700',
    color: colors.ink,
    letterSpacing: -0.3,
  },
  cardKind: {
    fontSize: 12.5,
    fontWeight: '600',
    color: colors.inkMuted,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  cardLocation: {
    flex: 1,
    fontSize: 13.5,
    color: colors.inkSecondary,
  },
  cardSpecs: {
    fontSize: 13.5,
    color: colors.inkMuted,
    marginTop: 1,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: 8,
  },
  cardPrice: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.ink,
    letterSpacing: -0.3,
  },
  cardPriceUnit: {
    fontSize: 13.5,
    fontWeight: '500',
    color: colors.inkMuted,
  },
  amenityMiniRow: {
    flexDirection: 'row',
    gap: 6,
    flexShrink: 1,
  },
  amenityMiniChip: {
    backgroundColor: colors.surfaceWarm,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  amenityMiniText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: colors.inkSecondary,
  },

  detailSafe: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  detailScroll: {
    paddingBottom: 28,
  },
  galleryContainer: {
    position: 'relative',
    backgroundColor: colors.surfaceWarm,
  },
  gallerySlide: {
    height: 300,
  },
  galleryImg: {
    width: '100%',
    height: '100%',
  },
  galleryFallback: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceWarm,
  },
  floatingBack: {
    position: 'absolute',
    top: 14,
    left: 16,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 252, 248, 0.94)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  galleryCounter: {
    position: 'absolute',
    bottom: 14,
    right: 16,
    backgroundColor: colors.badgeDark,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
  },
  galleryCounterText: {
    color: colors.white,
    fontSize: 12,
    fontWeight: '600',
  },
  detailContent: {
    padding: 20,
    gap: 20,
  },
  detailHeadlineRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  detailHeadlineLeft: {
    flex: 1,
  },
  detailTitle: {
    fontSize: 25,
    fontWeight: '800',
    color: colors.ink,
    letterSpacing: -0.5,
  },
  detailAddress: {
    fontSize: 14.5,
    color: colors.inkSecondary,
    marginTop: 5,
    lineHeight: 20,
  },
  specsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceWarm,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 14,
    paddingHorizontal: 8,
  },
  specItem: {
    flex: 1,
    alignItems: 'center',
  },
  specVal: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.ink,
  },
  specLab: {
    fontSize: 12,
    color: colors.inkMuted,
    marginTop: 2,
  },
  specDivider: {
    width: 1,
    height: 28,
    backgroundColor: colors.borderStrong,
  },
  appliedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.primarySoft,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    padding: 14,
  },
  appliedBannerBody: {
    flex: 1,
  },
  appliedBannerTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.primary,
    textTransform: 'capitalize',
  },
  appliedBannerSub: {
    fontSize: 13,
    color: colors.inkSecondary,
    marginTop: 2,
  },
  detailSection: {
    gap: 10,
  },
  sectionHeading: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.ink,
    letterSpacing: -0.2,
  },
  descriptionText: {
    fontSize: 15,
    lineHeight: 23,
    color: colors.inkSecondary,
  },
  amenitiesGrid: {
    gap: 10,
  },
  amenityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  amenityIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  amenityRowText: {
    fontSize: 14.5,
    fontWeight: '600',
    color: colors.ink,
  },
  stickyFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
    gap: 12,
  },
  footerPrice: {
    fontSize: 19,
    fontWeight: '800',
    color: colors.ink,
  },
  footerPriceUnit: {
    fontSize: 13.5,
    fontWeight: '500',
    color: colors.inkMuted,
  },
  footerCaption: {
    fontSize: 12,
    color: colors.inkMuted,
    marginTop: 1,
  },
  footerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  footerChatBtn: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
