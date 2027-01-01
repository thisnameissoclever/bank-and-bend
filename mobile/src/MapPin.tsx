import React, {memo} from 'react';
import {Pressable, Text, View} from 'react-native';
import {stockingMarker, type StockingOptions} from '@bank-and-bend/core/stocking-view';
import {overall, color, scoreInk, type ScoreWeights, type Spot} from '@bank-and-bend/core/model';
import Svg, {Path} from 'react-native-svg';
import {markerGeometry, type MarkerAppearance} from './map-layout';
import {m} from './map-styles';

export type PreparedPinData = {
  scoreText: string;
  bg: string;
  ink: string;
  flag: string | null;
  assumed: boolean;
  label: string;
};

export function preparePinData(spot: Spot, weights: ScoreWeights, stocking?: {options: StockingOptions; day: string}, day?: string): PreparedPinData {
  const score = overall(spot, weights, day ?? stocking?.day);
  const marker = stocking ? stockingMarker(spot.stocking, stocking.options, stocking.day) : null;
  return {
    scoreText: score === null ? '?' : score.toFixed(1),
    bg: color(score),
    ink: scoreInk(score),
    flag: marker ? marker.flag : null,
    assumed: marker ? marker.assumed : false,
    label: `Open ${spot.name}${marker ? `, ${marker.flag === 'Planned' ? 'Planned' : marker.label}` : ''}`,
  };
}

export function mapPinLabel(spot: Spot, stocking?: {options: StockingOptions; day: string}) {
  const marker = stocking && stockingMarker(spot.stocking, stocking.options, stocking.day);
  return `Open ${spot.name}${marker ? `, ${marker.flag === 'Planned' ? 'Planned' : marker.label}` : ''}`;
}

export const MapPin = memo(function MapPin({spot, appearance, weights, onPress, stocking, pinData}: {
  spot: Spot;
  appearance: MarkerAppearance;
  weights: ScoreWeights;
  onPress?: () => void;
  stocking?: {options: StockingOptions; day: string};
  pinData?: PreparedPinData;
}) {
  const data = pinData ?? preparePinData(spot, weights, stocking);
  const {width, height} = markerGeometry(appearance, Boolean(stocking));
  const content = appearance === 'dot' ? (
    <View style={[m.dot, {backgroundColor: data.bg}]} />
  ) : (
    <>
      <View style={m.pinTop}>
        <Text style={[m.badge, m.score, {backgroundColor: data.bg, color: data.ink}]}>
          {data.scoreText}
        </Text>
        {data.flag !== null && <Text style={[m.flag, data.assumed && m.flagScheduled]}>{data.flag}</Text>}
      </View>
      <Svg width={12} height={7} viewBox="0 0 12 7"><Path d="M1 0 L6 7 L11 0" fill={data.bg} stroke="#a4c781" /></Svg>
      {appearance === 'name' && <Text style={m.name} numberOfLines={2}>{spot.name}</Text>}
    </>
  );
  const style = [m.pin, {width, height}];
  return onPress ? (
    <Pressable style={style} hitSlop={appearance === 'dot' ? 10 : 0} onPress={onPress} accessibilityRole="button" accessibilityLabel={data.label}>{content}</Pressable>
  ) : (
    <View style={style} accessible accessibilityRole="button" accessibilityLabel={data.label}>{content}</View>
  );
});
