import {useResponsiveLayout} from './use-responsive-layout';
import React, {memo, useCallback, useMemo} from 'react';
import {FlatList, Text, View} from 'react-native';
import type {Spot, ScoreWeights} from '@bank-and-bend/core/model';
import {ExploreCard} from './ExploreCard';
import {s} from './explore-styles';

export const ExploreList = memo(function ExploreList({
  spots,
  weights,
  onSpot,
  travelLabel,
  day,
}: {
  spots: Spot[];
  weights: ScoreWeights;
  onSpot: (spot: Spot) => void;
  travelLabel?: (spot: Spot) => string;
  day?: string;
}) {
  const {columns: wide} = useResponsiveLayout();
  const rows = useMemo(() => {
    const out: Spot[][] = [];
    const step = wide ? 2 : 1;
    for (let i = 0; i < spots.length; i += step) out.push(spots.slice(i, i + step));
    return out;
  }, [spots, wide]);
  const keyExtractor = useCallback((row: Spot[]) => row.map((x) => x.id).join(':'), []);
  const renderItem = useCallback(
    ({item}: {item: Spot[]}) => (
      <View style={s.row}>
        {item.map((spot) => (
          <ExploreCard
            key={spot.id}
            spot={spot}
            weights={weights}
            onSpot={onSpot}
            travelLabel={travelLabel?.(spot)}
            day={day}
          />
        ))}
        {wide && item.length === 1 && <View style={{flex: 1}} />}
      </View>
    ),
    [weights, onSpot, travelLabel, day, wide],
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
