import React, {memo, useCallback} from 'react';
import {FlatList, Text} from 'react-native';
import type {Spot, ScoreWeights} from '@bank-and-bend/core/model';
import type {StockingOptions} from '@bank-and-bend/core/stocking-view';
import {StockingCard} from './StockingCard';
import {useDisplayDensity} from './DisplayDensity';
import {s} from './stocking-styles';

type Props = {
  spots: Spot[];
  weights: ScoreWeights;
  day: string;
  nowMs?: number;
  options: StockingOptions;
  onSpot: (spot: Spot) => void;
  onHistory: (spot: Spot) => void;
  travelLabel?: (spot: Spot) => string;
  onShowMap: (spot: Spot) => void;
  highlightedId: string | null;
};

export const StockingList = memo(function StockingList({spots, weights, day, nowMs, options, onSpot, onHistory, travelLabel, onShowMap, highlightedId}: Props) {
  const density = useDisplayDensity();
  const keyExtractor = useCallback((spot: Spot) => spot.id, []);
  const renderItem = useCallback(({item}: {item: Spot}) => (
    <StockingCard spot={item} weights={weights} day={day} nowMs={nowMs} options={options}
      onSpot={onSpot} onHistory={onHistory} onShowMap={onShowMap}
      highlighted={item.id === highlightedId} travelLabel={travelLabel?.(item)} />
  ), [weights, day, nowMs, options, onSpot, onHistory, onShowMap, highlightedId, travelLabel]);
  return (
    <FlatList
      data={spots}
      keyExtractor={keyExtractor}
      contentContainerStyle={[s.list, {paddingHorizontal: density.listInset}]}
      renderItem={renderItem}
      ListEmptyComponent={<Text style={s.empty}>No spots found.</Text>}
    />
  );
});
