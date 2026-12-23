import React, {useEffect, useState} from 'react';
import {Alert, Linking, Pressable, Text, View, useWindowDimensions} from 'react-native';
import {
  SCORE_LABELS,
  availabilityFor,
  effectiveWeightShare,
  isStale,
  scoresFor,
  type ScoreKey,
  type ScoreWeights,
  type Source,
  type Spot,
} from '@bank-and-bend/core/model';
import {MONTH_LABELS, MONTH_SHORT_LABELS} from '@bank-and-bend/core/seasonality';
import {stockingEventLabel, stockingEventText, stockingDateLabel} from '@bank-and-bend/core/stocking';
import {d, scoreColor} from './detail-styles';
import {
  accessPresentation,
  externalSourceUrl,
  fishingLicenseText,
  seasonPresentation,
  waterQualityLabel,
} from './spot-presentation';

function SourceLink({source}: {source: Source}) {
  const url = externalSourceUrl(source.url, source.kind);
  return (
    <View style={{marginBottom: 12}}>
      {url ? (
        <Pressable
          accessibilityRole="link"
          onPress={() => void Linking.openURL(url).catch(() => Alert.alert('Unable to open source', url))}
        >
          <Text style={d.link}>{source.title} ↗</Text>
        </Pressable>
      ) : (
        <Text style={d.text}>{source.title}</Text>
      )}
      <Text style={d.small}>
        {source.kind} · Checked {source.checkedAt}
        {source.publishedAt ? ` · Published ${source.publishedAt}` : ''}
      </Text>
      {!!source.supports && <Text style={d.muted}>{source.supports}</Text>}
    </View>
  );
}
function Disclosure({label, children}: {label: string; children: React.ReactNode}) {
  const [open, setOpen] = useState(false);
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{expanded: open}}
        onPress={() => setOpen(!open)}
        style={{minHeight: 44, justifyContent: 'center'}}
      >
        <Text style={d.link}>
          {label} {open ? '⌃' : '⌄'}
        </Text>
      </Pressable>
      {open && children}
    </View>
  );
}
export function SpotOverview({
  spot,
  weights,
  onScore,
  onSection,
}: {
  spot: Spot;
  weights: ScoreWeights;
  onScore: (key: ScoreKey) => void;
  onSection: (section: 'stocking' | 'sources', y: number) => void;
}) {
  const scores = scoresFor(spot),
    wide = useWindowDimensions().width >= 700;
  const keys = Object.keys(SCORE_LABELS) as ScoreKey[],
    groups = wide ? [keys.slice(0, 4), keys.slice(4)] : [keys];
  const availability = availabilityFor(spot),
    season = seasonPresentation(spot),
    water = spot.waterQuality;
  const accessData = accessPresentation(spot),
    license = fishingLicenseText(spot);
  const labels = {
    advisory: 'Catch-and-release advice',
    recent: 'Recent assessment',
    calendar: 'Monthly baseline',
    unknown: 'Assessment needed',
  } as const;
  const [bodyY, setBodyY] = useState(0),
    [stockingY, setStockingY] = useState<number | null>(null),
    [sourcesY, setSourcesY] = useState<number | null>(null);
  useEffect(() => {
    if (stockingY !== null) onSection('stocking', bodyY + stockingY);
    if (sourcesY !== null) onSection('sources', bodyY + sourcesY);
  }, [bodyY, stockingY, sourcesY, onSection]);
  const access = (
    <View style={d.section}>
      <Text style={d.paragraph}>{spot.description}</Text>
      <Text style={d.heading}>Bank access</Text>
      {accessData.directions.map((x, i) => (
        <Text key={i} style={d.paragraph}>
          {x}
        </Text>
      ))}
      {accessData.pins.map((pin) => (
        <View key={pin.letter} style={{marginBottom: 8}}>
          <Text style={d.text}>
            {pin.letter}: {pin.label}
          </Text>
          {!!pin.notes && <Text style={d.paragraph}>{pin.notes}</Text>}
          {pin.approximate && <Text style={d.muted}>Approximate</Text>}
        </View>
      ))}
      {spot.paidFishing && (
        <Text style={d.paragraph}>
          {spot.paidFishing.summary} · Checked {spot.paidFishing.checkedAt}
        </Text>
      )}
      <Text style={d.paragraph}>{availability.reason}</Text>
      {!!availability.checkedAt && <Text style={d.muted}>Access checked {availability.checkedAt}</Text>}
      {spot.currentStatus.summary && spot.currentStatus.summary !== availability.reason && (
        <Text style={d.paragraph}>{spot.currentStatus.summary}</Text>
      )}
      {spot.scheduledClosures?.map((c, i) => (
        <Text key={i} style={d.paragraph}>
          {c.from} to {c.through}: {c.reason} · Checked {c.checkedAt}
        </Text>
      ))}
      <Disclosure label="Access evidence and route limits">
        {spot.accessAudit && (
          <>
            <Text style={d.paragraph}>{spot.accessAudit.summary}</Text>
            {spot.accessAudit.findings.map((x, i) => (
              <Text key={i} style={d.paragraph}>
                {x}
              </Text>
            ))}
            <Text style={d.muted}>Checked {spot.accessAudit.checkedAt}</Text>
          </>
        )}
        <Text style={d.paragraph}>
          {spot.visualVerification.method} {spot.visualVerification.notes}
        </Text>
        {spot.pinGaps?.parking && <Text style={d.paragraph}>Parking: {spot.pinGaps.parking}</Text>}
        {spot.pinGaps?.fishing && <Text style={d.paragraph}>Fishing bank: {spot.pinGaps.fishing}</Text>}
      </Disclosure>
    </View>
  );
  const privacy = (
    <View style={d.section}>
      <Text style={d.heading}>Privacy & space</Text>
      <Text style={d.paragraph}>{spot.scoreReasons.seclusion}</Text>
      <Text style={d.paragraph}>{spot.privacyReview?.physicalSpaceReason}</Text>
      {spot.privacyReview?.limitations.map((x, i) => (
        <Text key={i} style={d.paragraph}>
          {x}
        </Text>
      ))}
    </View>
  );
  const quality = water && (
    <View style={d.section}>
      <Text style={d.heading}>Water quality</Text>
      <Text style={d.text}>{waterQualityLabel(water)}</Text>
      <Text style={d.paragraph}>{water.summary}</Text>
      {!!water.limitation && <Text style={d.paragraph}>{water.limitation}</Text>}
      <Text style={d.muted}>
        Checked {water.checkedAt}
        {isStale(water.checkedAt) ? ' · This check is more than 14 days old' : ''}
      </Text>
      {!!water.sourceUpdatedAt && <Text style={d.muted}>Source updated {water.sourceUpdatedAt}</Text>}
      {!!water.lastSampleDate && (
        <Text style={d.muted}>Latest published sample {water.lastSampleDate}</Text>
      )}
      {spot.sources
        .filter((s) => water.sourceIds.includes(s.id))
        .map((s) => (
          <SourceLink key={s.id} source={s} />
        ))}
    </View>
  );
  const fish = (
    <View style={d.section}>
      <Text style={d.heading}>Fish & timing</Text>
      {[
        spot.species.join(', '),
        spot.fishingBackground,
        spot.seasonNotes,
        spot.retentionNotes,
        spot.waterSpeedNote,
      ]
        .filter(Boolean)
        .map((x, i) => (
          <Text key={i} style={d.paragraph}>
            {x}
          </Text>
        ))}
      {!!license && <Text style={d.paragraph}>{license}</Text>}
      <Text style={d.heading}>Current-season prospects: {season.assessment.score ?? '?'}/10</Text>
      <Text style={d.muted}>
        {labels[season.assessment.basis]}
        {season.assessment.asOf ? ` · For ${season.assessment.asOf}` : ''}
      </Text>
      <Text style={d.paragraph}>{season.assessment.reason}</Text>
      {season.assessment.basis === 'recent' && (
        <Text style={d.muted}>
          Applies {season.assessment.from} through {season.assessment.through}
        </Text>
      )}
      {(season.assessment.basis === 'recent' || season.assessment.basis === 'advisory') &&
        season.assessment.reviewedAt && (
          <Text style={d.muted}>
            Checked {season.assessment.reviewedAt}
            {season.assessment.basis === 'recent'
              ? '. After this period, the monthly baseline applies when available.'
              : ''}
          </Text>
        )}
      {season.assessment.basis === 'unknown' && season.assessment.reviewedAt && (
        <Text style={d.muted}>Previous assessment: {season.assessment.reviewedAt}</Text>
      )}
      {spot.sources
        .filter((source) => season.assessment.sourceIds.includes(source.id))
        .map((source) => (
          <SourceLink key={source.id} source={source} />
        ))}
      <Text style={d.heading}>Typical pattern by month</Text>
      <Text style={d.muted}>These ratings estimate a typical year.</Text>
      {season.months.map((value, index) => (
        <Text
          key={MONTH_LABELS[index]}
          style={d.paragraph}
          accessibilityLabel={`${MONTH_LABELS[index]}: ${value === null ? 'unknown' : value + ' out of 10'}${index === season.currentMonth ? ', current month' : ''}`}
        >
          {MONTH_SHORT_LABELS[index]}: {value ?? '?'}
          {index === season.currentMonth ? ' · Current month' : ''}
        </Text>
      ))}
      {season.profile ? (
        <>
          {season.assessment.basis !== 'calendar' && (
            <Text style={d.paragraph}>{season.profile.rationale}</Text>
          )}
          <Text style={d.muted}>Monthly profile reviewed {season.profile.reviewedAt}</Text>
          {spot.sources
            .filter((source) => season.profile!.sourceIds.includes(source.id))
            .map((source) => (
              <SourceLink key={source.id} source={source} />
            ))}
        </>
      ) : (
        <Text style={d.muted}>A monthly profile has not been established for this location.</Text>
      )}
    </View>
  );
  const stocking = (
    <View style={d.section} onLayout={(e) => setStockingY(e.nativeEvent.layout.y)}>
      <Text style={d.heading}>Stocking</Text>
      {spot.stocking ? (
        <>
          <Text style={d.paragraph}>{spot.stocking.summary}</Text>
          {spot.stocking.events.map((event, i) => (
            <Text key={i} style={d.paragraph}>
              {stockingDateLabel(event)} · {stockingEventText(event)} · {stockingEventLabel(event)}
              {event.notes ? ` · ${event.notes}` : ''}
            </Text>
          ))}
          {!!spot.stocking.limitation && <Text style={d.paragraph}>{spot.stocking.limitation}</Text>}
          <Text style={d.muted}>Checked {spot.stocking.checkedAt}</Text>
        </>
      ) : (
        <Text style={d.muted}>No stocking information recorded.</Text>
      )}
    </View>
  );
  const unknowns = spot.unknowns.length > 0 && (
    <View style={d.section}>
      <Text style={d.heading}>What we don't know</Text>
      {spot.unknowns.map((x, i) => (
        <Text key={i} style={d.paragraph}>
          {x}
        </Text>
      ))}
    </View>
  );
  const sources = (
    <View style={d.section} onLayout={(e) => setSourcesY(e.nativeEvent.layout.y)}>
      <Text style={d.heading}>Sources</Text>
      {spot.sources.map((source) => (
        <SourceLink key={source.id} source={source} />
      ))}
      {spot.researchLog.length > 0 && (
        <Disclosure label="Research history">
          {spot.researchLog.map((x, i) => (
            <Text key={i} style={d.paragraph}>
              {x}
            </Text>
          ))}
        </Disclosure>
      )}
    </View>
  );
  return (
    <View>
      <View style={d.section}>
        <Text style={d.heading}>Scores</Text>
        <View style={{flexDirection: wide ? 'row' : 'column', gap: 14}}>
          {groups.map((group, index) => (
            <View key={index} style={wide ? {flex: 1} : undefined}>
              <Text style={[d.small, {textAlign: 'right', marginRight: 20}]}>/10 Weight</Text>
              <View style={d.card}>
                {group.map((k, row) => (
                  <Pressable
                    key={k}
                    accessibilityRole="button"
                    accessibilityLabel={`${SCORE_LABELS[k]}, ${scores[k] ?? 'unknown'} out of 10, ${scores[k] === null || weights[k] === 0 ? 'not counted' : effectiveWeightShare(spot, weights, k).toFixed(1) + ' percent of overall fit'}`}
                    onPress={() => onScore(k)}
                    style={[d.scoreRow, row === group.length - 1 && {borderBottomWidth: 0}]}
                  >
                    <Text style={[d.text, {flex: 1}]}>{SCORE_LABELS[k]}</Text>
                    <Text style={[d.scoreValue, {color: scoreColor(scores[k])}]}>{scores[k] ?? '?'}</Text>
                    <Text style={[d.small, {width: 52, textAlign: 'right'}]}>
                      {scores[k] === null ? '—' : `${effectiveWeightShare(spot, weights, k).toFixed(1)}%`}
                    </Text>
                    <Text style={d.link}>›</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ))}
        </View>
      </View>
      <View
        onLayout={(e) => setBodyY(e.nativeEvent.layout.y)}
        style={{flexDirection: wide ? 'row' : 'column', gap: wide ? 20 : 0}}
      >
        {wide ? (
          <>
            <View style={{flex: 1}}>
              {access}
              {privacy}
              {quality}
              {unknowns}
            </View>
            <View style={{flex: 1}}>
              {fish}
              {stocking}
              {sources}
            </View>
          </>
        ) : (
          <View>
            {access}
            {fish}
            {quality}
            {privacy}
            {stocking}
            {unknowns}
            {sources}
          </View>
        )}
      </View>
    </View>
  );
}
