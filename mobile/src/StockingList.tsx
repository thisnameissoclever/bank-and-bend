import {useResponsiveLayout} from './use-responsive-layout';
import React, {memo, useCallback, useMemo} from 'react';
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

export const StockingList = memo(function StockingList({spots, weights, day, nowMs, options, onSpot, onHistory, travelLabel}: Props) {
  const {columns: wide} = useResponsiveLayout();
  const rows = useMemo(() => {
    const out: Spot[][] = [];
    const step = wide ? 2 : 1;
    for (let i = 0; i < spots.length; i += step) out.push(spots.slice(i, i + step));
    return out;
  }, [spots, wide]);
  const keyExtractor = useCallback((row: Spot[]) => row.map((spot) => spot.id).join(':'), []);
  const renderItem = useCallback(
    ({item}: {item: Spot[]}) => (
      <View style={s.row}>
        {item.map((spot) => (
          <StockingCard
            key={spot.id}
            spot={spot}
            weights={weights}
            day={day}
            nowMs={nowMs}
            options={options}
            onSpot={onSpot}
            onHistory={onHistory}
            travelLabel={travelLabel?.(spot)}
          />
        ))}
        {wide && item.length === 1 && <View style={{flex: 1}} />}
      </View>
    ),
    [weights, day, nowMs, options, onSpot, onHistory, travelLabel, wide],
  );
  return (
    <FlatList
      data={rows}
      keyExtractor={keyExtractor}
      contentContainerStyle={s.list}
      renderItem={renderItem}
      ListEmptyComponent={<Text style={s.empty}>No spots found.</Text>}
    />
  );
});
