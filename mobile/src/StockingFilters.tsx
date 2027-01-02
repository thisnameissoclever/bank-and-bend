import {useResponsiveLayout} from './use-responsive-layout';
import React, {useState} from 'react';
import {Modal, Pressable, ScrollView, Text, View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {STOCKING_DAYS, type StockingOptions, type StockingSize} from '@bank-and-bend/core/stocking-view';
import {Choices, Select} from './FilterControls';
import {s} from './stocking-styles';
import {clearStockingFilters} from './filter-draft';
import {useDisplayDensity} from './DisplayDensity';

type Props = {
  options: StockingOptions;
  species: string[];
  countFor: (draft: StockingOptions) => number;
  onApply: (draft: StockingOptions) => void;
  onSpotFilters: (draft: StockingOptions) => void;
  onClose: () => void;
  onClearOther: () => void;
};

export function StockingFilters({options, species, countFor, onApply, onSpotFilters, onClose, onClearOther}: Props) {
  const {filterColumns: wide} = useResponsiveLayout();
  const density = useDisplayDensity();
  const [draft, setDraft] = useState<StockingOptions>(() => ({
    ...options, sizes: [...options.sizes], species: [...options.species],
  }));
  const change = (patch: Partial<StockingOptions>) => setDraft((current) => ({...current, ...patch}));
  const recency = (
    <Select label="Stocked within" value={String(draft.days)}
      options={STOCKING_DAYS.map((n) => ({value: String(n), label: n ? `${n} days` : 'Any time'}))}
      onChange={(days) => change({days: Number(days)})} />
  );
  const size = (
    <Choices label="Fish size" value={draft.sizes} options={[
      {value: 'catchable', label: 'Catchable fish'},
      {value: 'young', label: 'Young fish'},
      {value: 'unknown', label: 'Size not reported'},
    ]} onChange={(sizes) => change({sizes: sizes as StockingSize[]})} />
  );
  const speciesChoices = (
    <Choices label="Stocked species" value={draft.species}
      options={species.map((value) => ({value, label: value.charAt(0).toUpperCase() + value.slice(1)}))}
      onChange={(selected) => change({species: selected})} />
  );
  const count = countFor(draft);
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={[s.backdrop, wide && s.backdropWide]} edges={['bottom']}>
        <View style={[s.panel, wide && s.panelWide]}>
          <View style={[s.header, {paddingHorizontal: density.listInset}]}>
            <Text style={s.title}>Stocking filters</Text>
            <Pressable style={s.close} accessibilityRole="button" accessibilityLabel="Close stocking filters" onPress={onClose}>
              <Text style={s.closeText}>×</Text>
            </Pressable>
          </View>
          <ScrollView style={{flexShrink: 1}} contentContainerStyle={[s.content, {paddingHorizontal: density.listInset}]} keyboardShouldPersistTaps="handled">
            {wide ? (
              <View style={s.columns}>
                <View style={s.column}>{recency}{size}</View>
                <View style={s.column}>{speciesChoices}</View>
              </View>
            ) : <>{recency}{size}{speciesChoices}</>}
            <Pressable style={[s.spotFilters, {marginTop: density.sectionGap}]} accessibilityRole="button" onPress={() => onSpotFilters(draft)}>
              <Text style={s.spotFiltersText}>☷  Spot filters</Text><Text style={s.closeText}>›</Text>
            </Pressable>
          </ScrollView>
          <View style={s.filterFooter}>
            <Text style={s.count}>{count} {count === 1 ? 'match' : 'matches'}</Text>
            <Pressable style={s.button} accessibilityRole="button" onPress={() => { setDraft(clearStockingFilters); onClearOther(); }}>
              <Text style={s.buttonText}>Clear filters</Text>
            </Pressable>
            <Pressable style={[s.button, s.apply]} accessibilityRole="button" onPress={() => onApply(draft)}>
              <Text style={s.applyText}>Apply</Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    </Modal>
  );
}
