import {useResponsiveLayout} from './use-responsive-layout';
import React from 'react';
import {FlatList, Text, View} from 'react-native';
import type {Spot, ScoreWeights} from '@bank-and-bend/core/model';
import {ExploreCard} from './ExploreCard';
import {s} from './explore-styles';

export function ExploreList({
  spots,
  weights,
  onSpot,
  travelLabel,
}: {
  spots: Spot[];
  weights: ScoreWeights;
  onSpot: (spot: Spot) => void;
  travelLabel?: (spot: Spot) => string;
}) {
  const {columns: wide} = useResponsiveLayout();
  const rows: Spot[][] = [];
  for (let i = 0; i < spots.length; i += wide ? 2 : 1) rows.push(spots.slice(i, i + (wide ? 2 : 1)));
  return (
    <FlatList
      data={rows}
      keyExtractor={(row) => row.map((x) => x.id).join(':')}
      contentContainerStyle={s.list}
      renderItem={({item}) => (
        <View style={s.row}>
          {item.map((spot) => (
            <ExploreCard
              key={spot.id}
              spot={spot}
              weights={weights}
              onSpot={onSpot}
              travelLabel={travelLabel?.(spot)}
            />
          ))}
          {wide && item.length === 1 && <View style={{flex: 1}} />}
        </View>
      )}
      ListEmptyComponent={<Text style={s.empty}>No spots found.</Text>}
    />
  );
}
