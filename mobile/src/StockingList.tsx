import {useResponsiveLayout} from './use-responsive-layout';
import React from 'react';
import {FlatList, Text, View} from 'react-native';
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
};

export function StockingList({spots, weights, day, nowMs, options, onSpot, onHistory, travelLabel}: Props) {
  const {columns: wide} = useResponsiveLayout();
  const rows: Spot[][] = [];
  for (let i = 0; i < spots.length; i += wide ? 2 : 1) {
    rows.push(spots.slice(i, i + (wide ? 2 : 1)));
  }
  return (
    <FlatList
      data={rows}
      keyExtractor={(row) => row.map((spot) => spot.id).join(':')}
      contentContainerStyle={s.list}
      renderItem={({item}) => (
        <View style={s.row}>
          {item.map((spot) => (
            <StockingCard key={spot.id} spot={spot} weights={weights} day={day} nowMs={nowMs} options={options}
              onSpot={onSpot} onHistory={onHistory} travelLabel={travelLabel?.(spot)} />
          ))}
          {wide && item.length === 1 && <View style={{flex: 1}} />}
        </View>
      )}
      ListEmptyComponent={<Text style={s.empty}>No spots found.</Text>}
    />
  );
}
