import React, {memo} from 'react';
import {Pressable, Text, View, type GestureResponderEvent} from 'react-native';
import type {StockingOptions} from '@bank-and-bend/core/stocking-view';
import {mapStockingMarker} from './map-stocking-marker';
import {color, overall, type ScoreWeights, type Spot} from '@bank-and-bend/core/model';
import Svg, {Line} from 'react-native-svg';
import type {MarkerLayout} from './marker-layout';
import {m} from './map-styles';

function labelForMarker(spot: Spot, marker?: ReturnType<typeof mapStockingMarker>) {
  return `Open ${spot.name}${marker ? `, ${marker.flag === 'Planned' ? 'Planned' : marker.label}` : ''}`;
}

export function mapPinLabel(spot: Spot, stocking?: {options: StockingOptions; day: string}) {
  return labelForMarker(spot, stocking && mapStockingMarker(spot.stocking, stocking.options, stocking.day));
}

export type PreparedPinData = {score: number | null; marker: ReturnType<typeof mapStockingMarker> | undefined; label: string};
export function preparePinData(spot: Spot, weights: ScoreWeights, stocking?: {options: StockingOptions; day: string}, day?: string): PreparedPinData {
  const marker = stocking ? mapStockingMarker(spot.stocking, stocking.options, stocking.day) : undefined;
  return {score: overall(spot, weights, day ?? stocking?.day), marker, label: labelForMarker(spot, marker)};
}

function lightened(hex: string) {
  return '#' + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.72 + 255 * 0.28).toString(16).padStart(2, '0')).join('');
}

export const MapPin = memo(function MapPin({spot, layout, pinData, fontScale, onPress, hitSlop = 0, highlighted = false}: {
  spot: Spot;
  layout: MarkerLayout;
  pinData: PreparedPinData;
  fontScale: number;
  onPress?: (event: GestureResponderEvent) => void;
  hitSlop?: number;
  highlighted?: boolean;
}) {
  const {marker, label, score} = pinData;
  const fill = color(score);
  const scale = Math.max(1, fontScale);
  const scoreText = score === null ? '?' : score.toFixed(1);
  const scoreFontSize = (scoreText.length > 3 ? 12 : 14) * fontScale;
  const flagFontSize = marker ? Math.min(11, 51 / (marker.flag.length * 0.65)) * fontScale : 11 * fontScale;
  const badge = layout.badge;
  const nearestX = badge && badge.x + badge.width / 2;
  const nearestY = badge && badge.y + badge.height / 2;
  const content = <>
    {badge && nearestX !== undefined && nearestY !== undefined && (
      <Svg pointerEvents="none" width={layout.width} height={layout.height} style={{position: 'absolute', left: 0, top: 0}}>
        <Line x1={layout.anchorX} y1={layout.anchorY} x2={nearestX} y2={nearestY} stroke="#fcffdd" strokeWidth={1} />
      </Svg>
    )}
    <View style={[m.dot, {left: layout.anchorX - 7, top: layout.anchorY - 7, backgroundColor: fill}, highlighted && m.highlightDot]} />
    {badge && <View style={[m.pinCenter, {left: layout.anchorX - 3, top: layout.anchorY - 3, backgroundColor: '#091b12'}]} />}
    {badge && <View style={{position: 'absolute', left: badge.x, top: badge.y, width: badge.width, height: badge.height, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3 * scale}}>
      <View style={[m.badge, {width: 34 * scale, height: 21 * scale, backgroundColor: lightened(fill)}, highlighted && m.highlightBadge]}>
        <Text allowFontScaling={false} numberOfLines={1} style={[m.score, {fontSize: scoreFontSize}]}>{scoreText}</Text>
      </View>
      {marker && <Text allowFontScaling={false} numberOfLines={1} style={[m.flag, marker.assumed && m.flagScheduled, {fontSize: flagFontSize, maxWidth: 63 * scale}]}>{marker.flag}</Text>}
    </View>}
    {layout.name && <View style={{position: 'absolute', left: layout.name.x, top: layout.name.y, width: layout.name.width, height: layout.name.height, alignItems: 'center'}}><Text allowFontScaling={false} style={[m.name, {maxWidth: layout.name.width, maxHeight: layout.name.height, fontSize: 11 * fontScale}]} numberOfLines={2}>{spot.name}</Text></View>}
  </>;
  const style = {width: layout.width, height: layout.height};
  return onPress ? (
    <Pressable style={style} hitSlop={hitSlop} onPress={onPress} accessibilityRole="button" accessibilityLabel={label}>{content}</Pressable>
  ) : (
    <View style={style} accessible accessibilityRole="button" accessibilityLabel={label}>{content}</View>
  );
}, (a, b) => a.spot === b.spot && a.pinData === b.pinData && a.fontScale === b.fontScale &&
  a.onPress === b.onPress && a.hitSlop === b.hitSlop && a.highlighted === b.highlighted &&
  JSON.stringify(a.layout) === JSON.stringify(b.layout));
