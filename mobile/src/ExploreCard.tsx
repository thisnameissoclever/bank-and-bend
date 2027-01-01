import React, {memo} from 'react';
import {Pressable, Text, View} from 'react-native';
import {overall, type Spot, type ScoreWeights} from '@bank-and-bend/core/model';
import {MONTH_LABELS, pacificDate, seasonAssessment} from '@bank-and-bend/core/seasonality';
import {Icon} from './ExploreIcons';
import {s} from './explore-styles';

export const ExploreCard = memo(function ExploreCard({
  spot,
  weights,
  onSpot,
  travelLabel,
  day,
}: {
  spot: Spot;
  weights: ScoreWeights;
  onSpot: (spot: Spot) => void;
  travelLabel?: string;
  day?: string;
}) {
  const [name, ...detail] = spot.name.split('·').map((v) => v.trim());
  const today = day ?? pacificDate();
  const fit = overall(spot, weights, today),
    season = seasonAssessment(spot, today).score;
  const month = MONTH_LABELS[Number(today.slice(5, 7)) - 1] ?? 'Current';
  const walk = spot.walk.minutes;
  return (
    <Pressable
      style={s.card}
      onPress={() => onSpot(spot)}
      accessibilityRole="button"
      accessibilityLabel={`Open ${spot.name}`}
    >
      <View style={s.cardTop}>
        <View style={s.details}>
          <Text style={s.name}>{name}</Text>
          {detail.length > 0 && <Text style={s.sub}>{detail.join(' · ')}</Text>}
          <Text style={s.sub}>
            {spot.region}, {spot.state}
          </Text>
          {travelLabel && <Text style={s.sub}>{travelLabel}</Text>}
        </View>
        <View style={s.score}>
          <Text style={s.scoreNum}>
            {fit === null ? '?' : fit.toFixed(1)}
            <Text style={s.scoreSmall}>{fit === null ? '' : '/10'}</Text>
          </Text>
          <Text style={s.scoreLabel}>Overall fit</Text>
        </View>
        <View style={s.arrow}>
          <Icon name="chevron" size={14} />
        </View>
      </View>
      <View style={s.footer}>
        <Text style={s.footerText}>
          {month} prospects{' '}
          <Text style={s.scoreInline}>{season === null ? 'Unknown' : `${season}/10`}</Text>
        </Text>
        <Text style={s.footerText}>{walk ? `${walk[0]}-${walk[1]} min walk` : 'Walk unknown'}</Text>
      </View>
    </Pressable>
  );
});
