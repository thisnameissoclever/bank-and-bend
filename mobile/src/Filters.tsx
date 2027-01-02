import {useResponsiveLayout} from './use-responsive-layout';
import React, {useState} from 'react';
import {Modal, Pressable, ScrollView, Text, View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {
  AVAILABILITY_STATES,
  MAX_DRIVE_MINUTES,
  PIN_LEVELS,
  SCORE_LABELS,
  SPECIES,
  VISIT_STATES,
  WATER_SPEEDS,
  WATER_TYPES,
  filterSpots,
} from '@bank-and-bend/core/model';
import type {
  DriveLookup,
  Filters as FilterValues,
  Journal,
  ScoreKey,
  ScoreWeights,
  Spot,
} from '@bank-and-bend/core/model';
import {Choices, Range, Select} from './FilterControls';
import {availableFilters, clearRefiningFilters, setScoreMinimum} from './filter-draft';
import {styles as s} from './filter-styles';
import {useDisplayDensity} from './DisplayDensity';

const options = (values: string[], labels: Record<string, string> = {}) =>
  values.map((value) => ({
    value,
    label: labels[value] ?? value.charAt(0).toUpperCase() + value.slice(1),
  }));
type Props = {
  filters: FilterValues;
  spots: Spot[];
  weights: ScoreWeights;
  journal?: Journal;
  favoritesJournal?: Journal;
  drive?: DriveLookup;
  hasLocation: boolean;
  onLocation: () => void;
  countFor?: (filters: FilterValues) => number;
  onApply: (filters: FilterValues) => void;
  onClose: () => void;
  onClearOther?: () => void;
  nowMs?: number;
};

export function Filters({
  filters,
  spots,
  weights,
  journal,
  favoritesJournal,
  drive,
  hasLocation,
  onLocation,
  onApply,
  onClose,
  countFor,
  onClearOther,
  nowMs,
}: Props) {
  const {filterColumns: wide} = useResponsiveLayout();
  const density = useDisplayDensity();
  const [sliderDragging, setSliderDragging] = useState(false);
  const [draft, setDraft] = useState<FilterValues>(() => ({
    ...filters,
    minScores: {...filters.minScores},
  }));
  const change = (patch: Partial<FilterValues>) => setDraft((current) => ({...current, ...patch}));
  const effective = availableFilters(draft, journal !== undefined, journal !== undefined || favoritesJournal !== undefined);
  const count = countFor ? countFor(effective) : filterSpots(
    spots,
    effective,
    journal ?? favoritesJournal ?? {},
    weights,
    hasLocation && drive ? drive : () => null,
    nowMs,
  ).length;
  const state = (
    <Choices
      label="State"
      options={options(['WA', 'OR'], {WA: 'Washington', OR: 'Oregon'})}
      value={draft.states}
      onChange={(states) => change({states})}
    />
  );
  const availability = (
    <Choices
      label="Availability"
      options={options(AVAILABILITY_STATES, {active: 'Available', inactive: 'Unavailable'})}
      value={draft.availability}
      onChange={(availability) => change({availability})}
    />
  );
  const species = (
    <Choices
      label="Target species"
      options={options(SPECIES)}
      value={draft.species}
      onChange={(species) => change({species})}
    />
  );
  const water = (
    <Choices
      label="Water type"
      options={options(WATER_TYPES)}
      value={draft.waterType}
      onChange={(waterType) => change({waterType})}
    />
  );
  const access = (
    <Choices
      label="Access"
      options={options(PIN_LEVELS, {
        both: 'Parking and fishing pins',
        fishing: 'Fishing pin',
        parking: 'Parking pin',
        visual: 'Bank checked visually',
      })}
      value={draft.pinQuality}
      onChange={(pinQuality) => change({pinQuality})}
    />
  );
  const speed = (
    <Choices
      label="Water speed"
      options={options(WATER_SPEEDS)}
      value={draft.waterSpeed}
      onChange={(waterSpeed) => change({waterSpeed})}
    />
  );
  const payment = (
    <Select
      label="Paid fishing"
      value={draft.payment}
      options={options(['all', 'paid', 'unpaid'], {
        all: 'All spots',
        paid: 'Paid spots only',
        unpaid: 'Hide paid spots',
      })}
      onChange={(payment) => change({payment: payment as FilterValues['payment']})}
    />
  );
  const walk = (
    <Select
      label="Maximum walk"
      value={String(draft.walk)}
      options={[5, 10, 15, 30, 60, 120].map((n) => ({
        value: String(n),
        label: n === 120 ? 'Any listed walk' : `${n} min`,
      }))}
      onChange={(walk) => change({walk: Number(walk)})}
    />
  );
  const driveControl = (
    <View style={[s.group, {marginTop: density.itemGap}]}>
      {hasLocation ? (
        <Range
          label="Maximum drive"
          value={draft.drive}
          min={15}
          max={MAX_DRIVE_MINUTES}
          step={5}
          display={`Up to ${draft.drive} min`}
          onChange={(drive) => change({drive})}
          onDragChange={setSliderDragging}
        />
      ) : (
        <>
          <Text style={s.label}>Maximum drive</Text>
          <Pressable style={s.select} accessibilityRole="button" onPress={onLocation}>
            <Text style={s.text}>⌖ Use my location</Text>
          </Pressable>
        </>
      )}
    </View>
  );
  const visit = journal !== undefined && (
    <Choices
      label="Visit history"
      options={options(VISIT_STATES, {visited: 'Visited', unvisited: 'Not visited'})}
      value={draft.visited}
      onChange={(visited) => change({visited})}
    />
  );
  const rating = journal !== undefined && (
    <Select
      label="My minimum rating"
      value={String(draft.minRating)}
      options={[
        {value: '0', label: 'Any, including unrated'},
        ...Array.from({length: 10}, (_, i) => ({value: String(i + 1), label: `${i + 1}+ / 10`})),
      ]}
      onChange={(minRating) => change({minRating: Number(minRating)})}
    />
  );
  const favorites = (journal !== undefined || favoritesJournal !== undefined) && (
    <Choices
      label="Favorites"
      options={[{value: 'favorite', label: 'Favorites only'}]}
      value={draft.favorites ? ['favorite'] : []}
      onChange={(v) => change({favorites: v.length > 0})}
    />
  );

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={s.backdrop}>
        <View style={[s.panel, wide && {maxWidth: 660}]}>
          <View style={[s.header, {paddingHorizontal: density.listInset}]}>
            <Text style={s.title}>Filters</Text>
            <Pressable
              style={s.close}
              accessibilityRole="button"
              accessibilityLabel="Close filters"
              onPress={onClose}
            >
              <Text style={s.text}>✕</Text>
            </Pressable>
          </View>
          <ScrollView
            style={{flexShrink: 1}}
            contentContainerStyle={[s.content, {paddingHorizontal: density.listInset}]}
            keyboardShouldPersistTaps="handled"
            scrollEnabled={!sliderDragging}
          >
            {driveControl}
            <View style={[s.divider, {marginVertical: density.itemGap}]} />
            <Text style={s.heading}>Minimum scores</Text>
            <Range
              label="Overall fit"
              value={draft.minOverall}
              min={1}
              max={10}
              step={0.1}
              display={draft.minOverall === 1 ? 'Any' : draft.minOverall.toFixed(1) + '+'}
              onChange={(minOverall) => change({minOverall})}
              onDragChange={setSliderDragging}
            />
            <View style={wide ? s.scoreGrid : undefined}>
              {Object.entries(SCORE_LABELS).map(([key, label]) => {
                const k = key as ScoreKey,
                  value = draft.minScores[k] ?? 1;
                return (
                  <View key={key} style={wide ? s.scoreCell : undefined}>
                    <Range
                      label={label}
                      value={value}
                      min={1}
                      max={10}
                      step={1}
                      display={value === 1 ? 'Any' : value + '+'}
                      onChange={(v) => setDraft((current) => setScoreMinimum(current, k, v))}
                      onDragChange={setSliderDragging}
                    />
                  </View>
                );
              })}
            </View>
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{checked: draft.includeUnknown}}
              onPress={() => change({includeUnknown: !draft.includeUnknown})}
              style={[s.row, {alignItems: 'center', minHeight: 44}]}
            >
              <View style={[s.check, draft.includeUnknown && s.checkSelected]}>
                {draft.includeUnknown && <Text style={s.checkText}>✓</Text>}
              </View>
              <Text style={s.muted}>Include spots with unknown scores</Text>
            </Pressable>
            {!wide && <View style={[s.divider, {marginVertical: density.itemGap}]} />}
            {wide ? (
              <View style={s.columns}>
                <View style={s.column}>
                  {state}
                  {availability}
                  {payment}
                  {walk}
                  {visit}
                  {rating}
                  {favorites}
                </View>
                <View style={s.column}>
                  {species}
                  {water}
                  {access}
                  {speed}
                </View>
              </View>
            ) : (
              <>
                {state}
                {availability}
                {species}
                {water}
                {access}
                {speed}
                {payment}
                {walk}
                {visit}
                {rating}
                {favorites}
              </>
            )}
          </ScrollView>
          <View style={s.footer}>
            <Text style={[s.text, s.count]}>
              {count} {count === 1 ? 'match' : 'matches'}
            </Text>
            <Pressable
              style={s.button}
              accessibilityRole="button"
              onPress={() => { setDraft(clearRefiningFilters); onClearOther?.(); }}
            >
              <Text style={s.text}>Clear filters</Text>
            </Pressable>
            <Pressable
              style={[s.button, s.apply]}
              accessibilityRole="button"
              onPress={() => onApply(effective)}
            >
              <Text style={s.applyText}>Apply</Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    </Modal>
  );
}
