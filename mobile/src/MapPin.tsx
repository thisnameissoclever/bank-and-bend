import React from 'react';
import {Pressable, Text, View} from 'react-native';
import {stockingMarker, type StockingOptions} from '@bank-and-bend/core/stocking-view';
import {overall, color, scoreInk, type ScoreWeights, type Spot} from '@bank-and-bend/core/model';
import Svg, {Path} from 'react-native-svg';
import {markerGeometry, type MarkerAppearance} from './map-layout';
import {m} from './map-styles';

export function mapPinLabel(spot: Spot, stocking?: {options: StockingOptions; day: string}) {
  const marker = stocking && stockingMarker(spot.stocking, stocking.options, stocking.day);
  return `Open ${spot.name}${marker ? `, ${marker.flag === 'Planned' ? 'Planned' : marker.label}` : ''}`;
}

export function MapPin({spot, appearance, weights, onPress, stocking}: {
  spot: Spot;
  appearance: MarkerAppearance;
  weights: ScoreWeights;
  onPress?: () => void;
  stocking?: {options: StockingOptions; day: string};
}) {
  const score = overall(spot, weights);
  const marker = stocking && stockingMarker(spot.stocking, stocking.options, stocking.day);
  const label = mapPinLabel(spot, stocking);
  const {width, height} = markerGeometry(appearance, Boolean(stocking));
  const content = appearance === 'dot' ? (
    <View style={[m.dot, {backgroundColor: color(score)}]} />
  ) : (
    <>
      <View style={m.pinTop}>
        <Text style={[m.badge, m.score, {backgroundColor: color(score), color: scoreInk(score)}]}>
          {score === null ? '?' : score.toFixed(1)}
        </Text>
        {marker && <Text style={[m.flag, marker.assumed && m.flagScheduled]}>{marker.flag}</Text>}
      </View>
      <Svg width={12} height={7} viewBox="0 0 12 7"><Path d="M1 0 L6 7 L11 0" fill={color(score)} stroke="#a4c781" /></Svg>
      {appearance === 'name' && <Text style={m.name} numberOfLines={2}>{spot.name}</Text>}
    </>
  );
  const style = [m.pin, {width, height}];
  return onPress ? (
    <Pressable style={style} hitSlop={appearance === 'dot' ? 10 : 0} onPress={onPress} accessibilityRole="button" accessibilityLabel={label}>{content}</Pressable>
  ) : (
    <View style={style} accessible accessibilityRole="button" accessibilityLabel={label}>{content}</View>
  );
}
