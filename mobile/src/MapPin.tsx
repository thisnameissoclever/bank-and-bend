import React from 'react';
import {Pressable, Text} from 'react-native';
import Svg, {Path} from 'react-native-svg';
import {overall, color, scoreInk, type ScoreWeights, type Spot} from '@bank-and-bend/core/model';
import {m} from './map-styles';
export function MapPin({
  spots,
  weights,
  onPress,
}: {
  spots: Spot[];
  weights: ScoreWeights;
  onPress: () => void;
}) {
  const score = overall(spots[0], weights);
  return (
    <Pressable
      style={m.pin}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={
        spots.length === 1 ? `Open ${spots[0].name}` : `Show ${spots.length} nearby spots`
      }
    >
      <Text style={[m.badge, m.score, {backgroundColor: color(score), color: scoreInk(score)}]}>
        {score === null ? '?' : score.toFixed(1)}
      </Text>
      <Svg width={12} height={7} viewBox="0 0 12 7">
        <Path d="M1 0 L6 6 L11 0" fill={color(score)} stroke="#a4c781" />
      </Svg>
      <Text style={m.name}>{spots[0].name}</Text>
      {spots.length > 1 && (
        <Text style={m.groupCount}>
          {spots.length - 1} more {spots.length === 2 ? 'spot' : 'spots'}
        </Text>
      )}
    </Pressable>
  );
}
