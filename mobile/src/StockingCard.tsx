import React, {memo} from 'react';
import {Alert, Linking, Pressable, Text, View} from 'react-native';
import Svg, {Path} from 'react-native-svg';
import {
  availabilityFor,
  navigationFor,
  overall,
  type Spot,
  type ScoreWeights,
} from '@bank-and-bend/core/model';
import {
  stockingRecency,
  stockingSpecies,
  stockingSummary,
  type StockingOptions,
} from '@bank-and-bend/core/stocking-view';
import {
  ASSUMED_MARKER,
  eventEnd,
  stockingDateText,
  stockingDelivery,
  stockingPlanDateText,
  stockingWrapText,
  type StockingDisplayRow,
} from '@bank-and-bend/core/stocking-display';
import {useDisplayDensity} from './DisplayDensity';
import {s} from './stocking-styles';

function ActionIcon({name, disabled = false}: {name: 'history' | 'directions'; disabled?: boolean}) {
  const path = name === 'history'
    ? 'M3 8a7 7 0 1 1 1 7M3 3v5h5m2-2v4l3 2'
    : 'M10 2 2 10l8 8 8-8-8-8ZM7 13v-3h6m-2-2 2 2-2 2';
  return (
    <Svg width={14} height={14} viewBox="0 0 20 20" accessible={false}>
      <Path d={path} fill="none" stroke={disabled ? '#91a499' : '#d9edc3'} strokeWidth={1.45}
        strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function OfficeRows({rows}: {rows: StockingDisplayRow[]}) {
  return <>{rows.map((row, index) => (
    <View key={index}>
      {row.office && row.office !== rows[index - 1]?.office && <Text style={s.office}>{row.office}</Text>}
      <View style={s.fish}>
        <Text style={s.fishLabel}>{row.label}</Text>
        <Text style={s.fishDetail}>{stockingWrapText(row.detail)}</Text>
      </View>
    </View>
  ))}</>;
}

type Props = {
  spot: Spot;
  weights: ScoreWeights;
  day: string;
  nowMs?: number;
  options: StockingOptions;
  onSpot: (spot: Spot) => void;
  onHistory: (spot: Spot) => void;
  travelLabel?: string;
  onShowMap: (spot: Spot) => void;
  highlighted: boolean;
};

export const StockingCard = memo(function StockingCard({spot, weights, day, nowMs, options, onSpot, onHistory, travelLabel, onShowMap, highlighted}: Props) {
  const density = useDisplayDensity();
  const summary = stockingSummary(spot.stocking, options, day, spot.state);
  const {delivery, previous, previousRows, nextRows} = summary;
  const plan = summary.plans[0];
  const score = overall(spot, weights, day);
  const at = nowMs ?? day;
  const availability = availabilityFor(spot, at);
  const parking = navigationFor(spot, 'parking', at);
  const canNavigate = !!parking.href && availability.active;
  const [name, ...detail] = spot.name.split('·').map((part) => part.trim());
  const walk = spot.walk.minutes;
  const scoreBackground = score === null ? '#34443b' : score >= 7 ? '#203d2c' : score >= 6 ? '#393f23' : '#453b25';
  const scoreColor = score === null ? '#d3e1d7' : score >= 7 ? '#bfe8bb' : '#e7e9a9';
  const planRows = plan && (nextRows ?? stockingDelivery(
    summary.plans.filter((event) => event.date === plan.date && eventEnd(event) === eventEnd(plan)
      && event.datePrecision === plan.datePrecision), day, false, spot.state,
  ).rows);
  const planFish = planRows && !nextRows && planRows.some((row) => row.count !== null)
    ? ' · ' + planRows.map((row) => `${row.label}${row.detail ? ' · ' + stockingWrapText(row.detail) : ''}`).join('; ')
    : '';
  const previousFish = previous && !previousRows
    ? ' · ' + (previous.quantity === null
      ? `${stockingSpecies(previous.species)}, count not reported`
      : `${previous.quantity.toLocaleString('en-US')} ${stockingSpecies(previous.species)}`)
    : '';

  return (
    <View style={[s.card, {paddingHorizontal: density.cardPadding, marginBottom: density.itemGap}, highlighted && s.highlighted]}>
      <Pressable style={{flexGrow: 1, paddingTop: density.cardPadding}} onPress={() => onSpot(spot)} accessibilityRole="button"
        accessibilityHint="Opens spot details">
        <View style={[s.top, {gap: density.topGap}]}>
          <View style={s.info}>
            <Text style={s.name}>{name}</Text>
            <Text style={s.sub}>{[...detail, spot.region, spot.state].filter(Boolean).join(' · ')}</Text>
            {travelLabel ? <Text style={s.sub}>{travelLabel}</Text> : null}
          </View>
          <View style={[s.score, {backgroundColor: scoreBackground}]}>
            <Text style={[s.scoreNumber, {color: scoreColor}]}>{score === null ? '?' : score.toFixed(1)}</Text>
            <Text style={[s.scoreLabel, {color: scoreColor}]}>Overall fit</Text>
          </View>
          <Text style={s.arrow}>›</Text>
        </View>
        <View style={[s.body, {marginTop: density.footerTop, gap: density.bodyGap}]}>
          <View style={s.recency}>
            <Text style={s.age}>{stockingRecency(summary)}</Text>
            {delivery && <>
              <Text style={s.date}>{delivery.dateText}</Text>
              <Text style={delivery.assumed ? s.scheduled : s.confirmed}>
                {delivery.assumed ? '▧ Scheduled' : '✓ Confirmed'}
              </Text>
            </>}
          </View>
          {delivery && <OfficeRows rows={delivery.rows} />}
          {plan && (
            <View style={[s.line, {gap: density.lineGap}]}>
              <Text style={s.lineLabel}>Next planned</Text>
              <View style={{flex: 1}}>
                <Text style={s.lineText}>{stockingPlanDateText(plan, day)}{planFish}</Text>
                {nextRows && <OfficeRows rows={nextRows} />}
              </View>
            </View>
          )}
          {previous && (
            <View style={[s.line, {gap: density.lineGap}]}>
              <Text style={s.lineLabel}>Previous</Text>
              <View style={{flex: 1}}>
                <Text style={s.lineText}>
                  {stockingDateText(previous, day, true)}
                  {previous.status === 'scheduled' ? ` · ${ASSUMED_MARKER}` : ''}{previousFish}
                </Text>
                {previousRows && <OfficeRows rows={previousRows} />}
              </View>
            </View>
          )}
          {!availability.active && <Text style={s.caution}>Unavailable · {availability.reason}</Text>}
          {availability.active && !parking.href && (
            <Text style={s.caution}>Parking directions unavailable · {parking.reason}</Text>
          )}
        </View>
      </Pressable>
      <View style={[s.footer, {marginTop: density.footerTop}]}>
        <Text style={s.walk}>{walk ? `${walk[0]} to ${walk[1]} min walk` : 'Walk unknown'}</Text>
        <Pressable style={s.action} accessibilityRole="button" accessibilityLabel={`Stocking history for ${spot.name}`}
          onPress={() => onHistory(spot)}>
          <ActionIcon name="history" /><Text style={s.actionText}>History</Text>
        </Pressable>
        <Pressable style={s.action} accessibilityRole="link" accessibilityLabel={`Parking directions for ${spot.name}`}
          accessibilityState={{disabled: !canNavigate}} disabled={!canNavigate}
          onPress={() => {
            if (parking.href) void Linking.openURL(parking.href).catch(() => Alert.alert('Unable to open directions', parking.reason));
          }}>
          <ActionIcon name="directions" disabled={!canNavigate} />
          <Text style={[s.actionText, !canNavigate && s.disabled]}>Directions</Text>
        </Pressable>
      </View>
      <Pressable style={s.mapAction} accessibilityRole="button" accessibilityLabel={`Show ${spot.name} on map`}
        onPress={() => onShowMap(spot)}><Text style={s.actionText}>Show on map</Text></Pressable>
    </View>
  );
});
