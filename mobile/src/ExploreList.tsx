import React, {memo, useCallback} from 'react';
import {FlatList, Text} from 'react-native';
import type {Spot, ScoreWeights} from '@bank-and-bend/core/model';
import {ExploreCard} from './ExploreCard';
import {useDisplayDensity} from './DisplayDensity';
import {s} from './explore-styles';

export const ExploreList = memo(function ExploreList({
  spots,
  weights,
  nowMs,
  day,
  onSpot,
  travelLabel,
  onShowMap,
  highlightedId,
}: {
  spots: Spot[];
  weights: ScoreWeights;
  nowMs?: number;
  day?: string;
  onSpot: (spot: Spot) => void;
  travelLabel?: (spot: Spot) => string;
  onShowMap: (spot: Spot) => void;
  highlightedId: string | null;
}) {
  const density = useDisplayDensity();
  const keyExtractor = useCallback((spot: Spot) => spot.id, []);
  const renderItem = useCallback(({item}: {item: Spot}) => (
    <ExploreCard spot={item} weights={weights} nowMs={nowMs} day={day} onSpot={onSpot}
      onShowMap={onShowMap} highlighted={item.id === highlightedId}
      travelLabel={travelLabel?.(item)} />
  ), [weights, nowMs, day, onSpot, onShowMap, highlightedId, travelLabel]);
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
