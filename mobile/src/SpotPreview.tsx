import React from 'react';
import {Pressable, Text, View} from 'react-native';
import {availabilityFor, overall, type ScoreWeights, type Spot} from '@bank-and-bend/core/model';
import {MONTH_LABELS, pacificDate, seasonAssessment} from '@bank-and-bend/core/seasonality';
import {stockingRecency, stockingSummary, type StockingOptions} from '@bank-and-bend/core/stocking-view';
import {Icon} from './ExploreIcons';
import {useDisplayDensity} from './DisplayDensity';
import {s} from './explore-styles';

export function SpotPreview({spot, weights, onSpot, travelLabel, stocking, nowMs}: {
  spot: Spot;
  weights: ScoreWeights;
  nowMs?: number;
  onSpot: (spot: Spot) => void;
  travelLabel?: string;
  stocking?: {options: StockingOptions; day: string};
}) {
  const density = useDisplayDensity();
  const [name, ...detail] = spot.name.split('·').map((part) => part.trim());
  const fit = overall(spot, weights);
  const season = seasonAssessment(spot).score;
  const month = MONTH_LABELS[Number(pacificDate().slice(5, 7)) - 1] ?? 'Current';
  const availability = availabilityFor(spot, nowMs);
  const walk = spot.walk.minutes;
  const summary = stocking ? stockingSummary(spot.stocking, stocking.options, stocking.day, spot.state) : null;
  return (
    <Pressable style={[s.card, {padding: density.cardPadding}]} onPress={() => onSpot(spot)} accessibilityRole="button"
      accessibilityLabel={`Open ${spot.name}`}>
      <View style={[s.cardTop, {flex: 0, gap: density.topGap}]}>
        <View style={s.details}>
          <Text style={[s.name, {fontWeight: '700'}]}>{name}</Text>
          {detail.length > 0 && <Text style={s.sub}>{detail.join(' · ')}</Text>}
          <Text style={s.sub}>{spot.region}, {spot.state}</Text>
          {travelLabel && <Text style={s.sub}>{travelLabel}</Text>}
          {!availability.active && <Text style={s.sub}>Unavailable · {availability.reason}</Text>}
          {summary && <Text style={s.sub}>{stockingRecency(summary)}{summary.delivery ? ` · ${summary.delivery.dateText} · ${summary.delivery.assumed ? 'Scheduled' : 'Confirmed'}` : ''}</Text>}
        </View>
        <View style={s.score}>
          <Text style={s.scoreNum}>{fit === null ? '?' : fit.toFixed(1)}</Text>
          <Text style={s.scoreLabel}>Overall fit</Text>
        </View>
        <View style={s.arrow}><Icon name="chevron" size={14} /></View>
      </View>
      <View style={[s.footer, {marginTop: density.footerTop, paddingTop: density.exploreFooterPad}]}>
        <Text style={s.footerText}>{month} prospects <Text style={s.scoreInline}>{season === null ? 'Unknown' : `${season}/10`}</Text></Text>
        <Text style={s.footerText}>{walk ? `${walk[0]}-${walk[1]} min walk` : 'Walk unknown'}</Text>
      </View>
    </Pressable>
  );
}
