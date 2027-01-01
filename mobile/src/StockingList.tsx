import React from 'react';
import {FlatList, Text} from 'react-native';
import type {Spot, ScoreWeights} from '@bank-and-bend/core/model';
import type {StockingOptions} from '@bank-and-bend/core/stocking-view';
import {StockingCard} from './StockingCard';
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

export function StockingList({spots, weights, day, nowMs, options, onSpot, onHistory, travelLabel, onShowMap, highlightedId}: Props) {
  return (
    <FlatList
      data={spots}
      extraData={nowMs}
      keyExtractor={(spot) => spot.id}
      contentContainerStyle={s.list}
      renderItem={({item}) => (
        <StockingCard spot={item} weights={weights} day={day} nowMs={nowMs} options={options}
          onSpot={onSpot} onHistory={onHistory} onShowMap={onShowMap}
          highlighted={item.id === highlightedId} travelLabel={travelLabel?.(item)} />
      )}
      ListEmptyComponent={<Text style={s.empty}>No spots found.</Text>}
    />
  );
}
