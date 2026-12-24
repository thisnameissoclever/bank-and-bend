import React from 'react';
import {Text, View} from 'react-native';
import {
  SCORE_LABELS,
  effectiveWeightShare,
  fitAssessment,
  scoresFor,
  type ScoreKey,
  type ScoreWeights,
  type Spot,
} from '@bank-and-bend/core/model';
import {SCORE_DEFINITIONS} from '@bank-and-bend/core/score-definitions';
import {seasonAssessment} from '@bank-and-bend/core/seasonality';
import {d, scoreColor} from './detail-styles';
import {sourceEvidence} from './spot-presentation';

export function ScoreDetails({
  spot,
  weights,
  onPosition,
}: {
  spot: Spot;
  weights: ScoreWeights;
  onPosition: (key: ScoreKey, y: number) => void;
}) {
  const scores = scoresFor(spot),
    fit = fitAssessment(spot, weights);
  return (
    <View style={d.scoreReadingColumn}>
      {fit.raw !== null && fit.raw > fit.cap && (
        <View style={d.section}>
          <Text style={d.heading}>Fit capped at {fit.cap}/10</Text>
          <Text style={d.paragraph}>
            {fit.limitingFactor === 'Physical separation'
              ? 'There is little room between anglers.'
              : 'The water is hard to fish.'}
          </Text>
        </View>
      )}
      {(Object.keys(SCORE_LABELS) as ScoreKey[]).map((k) => {
        const value = scores[k];
        return (
          <View
            key={k}
            onLayout={(e) => onPosition(k, e.nativeEvent.layout.y)}
            style={[d.section, d.divider]}
          >
            <View style={d.row}>
              <Text style={[d.heading, {flex: 1}]}>{SCORE_LABELS[k]}</Text>
              <Text style={[d.scoreValue, {color: scoreColor(value)}]}>
                {value ?? '?'}
                <Text style={d.small}>/10</Text>
              </Text>
            </View>
            <Text style={d.link}>
              {weights[k] === 0 || value === null
                ? 'Not counted'
                : `Weight ${effectiveWeightShare(spot, weights, k).toFixed(1)}%`}
            </Text>
            <View style={[d.track, {backgroundColor: '#789187'}]}>
              <View
                style={[d.fill, {width: `${(value ?? 0) * 10}%`, backgroundColor: scoreColor(value)}]}
              />
            </View>
            <Text style={d.muted}>{SCORE_DEFINITIONS[k].summary}</Text>
            <Text style={[d.paragraph, {marginTop: 8}]}>
              {k === 'seasonalProspects'
                ? seasonAssessment(spot).reason
                : sourceEvidence(spot.scoreReasons[k] || 'Evidence is not sufficient to assign this score yet.')}
            </Text>
            {k === 'seclusion' && spot.privacyReview && (
              <>
                <View style={d.row}>
                  <Text style={d.text}>Room to fish</Text>
                  <Text style={d.link}>{spot.privacyReview.physicalSpaceScore ?? '?'}/10</Text>
                </View>
                <Text style={d.paragraph}>{spot.privacyReview.physicalSpaceReason}</Text>
              </>
            )}
          </View>
        );
      })}
    </View>
  );
}
