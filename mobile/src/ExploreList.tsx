import React from 'react';
import {FlatList, Text} from 'react-native';
import type {Spot, ScoreWeights} from '@bank-and-bend/core/model';
import {ExploreCard} from './ExploreCard';
import {s} from './explore-styles';

export function ExploreList({
  spots,
  weights,
  onSpot,
  travelLabel,
  onShowMap,
  highlightedId,
}: {
  spots: Spot[];
  weights: ScoreWeights;
  onSpot: (spot: Spot) => void;
  travelLabel?: (spot: Spot) => string;
  onShowMap: (spot: Spot) => void;
  highlightedId: string | null;
}) {
  return (
    <FlatList
      data={spots}
      keyExtractor={(spot) => spot.id}
      contentContainerStyle={s.list}
      renderItem={({item}) => (
        <ExploreCard spot={item} weights={weights} onSpot={onSpot}
          onShowMap={onShowMap} highlighted={item.id === highlightedId}
          travelLabel={travelLabel?.(item)} />
      )}
      ListEmptyComponent={<Text style={s.empty}>No spots found.</Text>}
    />
  );
}
