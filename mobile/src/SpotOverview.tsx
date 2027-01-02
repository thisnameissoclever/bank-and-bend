import {useResponsiveLayout} from './use-responsive-layout';
import React, {useEffect, useRef, useState} from 'react';
import {Alert, Linking, Pressable, Text, View} from 'react-native';
import {
  SCORE_LABELS,
  availabilityFor,
  effectiveWeightShare,
  formatRecurringClosureWindow,
  isStale,
  scoresFor,
  type ScoreKey,
  type ScoreWeights,
  type Source,
  type Spot,
} from '@bank-and-bend/core/model';
import {advisoryEndLabel, MONTH_LABELS, MONTH_SHORT_LABELS} from '@bank-and-bend/core/seasonality';
import {ASSUMED_MARKER, LAST_CATCHABLE_LABEL, NONE_ANNOUNCED_TEXT, NONE_CONFIRMED_TEXT, NO_SCHEDULE_TEXT, stockingSourceLinks, stockingWrapText, type StockingDisplayDelivery, type StockingDisplayPlan} from '@bank-and-bend/core/stocking-display';
import {d, scoreColor} from './detail-styles';
import {useDisplayDensity} from './DisplayDensity';
import {
  accessPresentation,
  externalSourceUrl,
  fishingLicenseText,
  seasonPresentation,
  sourceEvidence,
  stockingPresentation,
  stockingPlanningNotes,
  waterQualityLabel,
} from './spot-presentation';

function SourceLink({source}: {source: Source}) {
  const url = externalSourceUrl(source.url, source.kind);
  const evidence = source.supports ? sourceEvidence(source.supports) : '';
  return (
    <View style={{marginBottom: 12}}>
      {url ? (
        <Pressable
          accessibilityRole="link"
          onPress={() => void Linking.openURL(url).catch(() => Alert.alert('Unable to open source', url))}
        >
          <Text style={d.link}>{source.title}{'\u00a0↗'}</Text>
        </Pressable>
      ) : (
        <Text style={d.text}>{source.title}</Text>
      )}
      <Text style={d.small}>
        {source.kind === 'source access failure' ? 'Source unavailable' : source.kind} · Checked {source.checkedAt}
        {source.publishedAt ? ` · Published ${source.publishedAt}` : ''}
      </Text>
      {!!evidence && <Text style={d.muted}>{evidence}</Text>}
    </View>
  );
}
function Disclosure({label, children, onToggle, expanded, onExpandedChange}: {label: string; children: React.ReactNode; onToggle?: () => void; expanded?: boolean; onExpandedChange?: (open: boolean) => void}) {
  const [localOpen, setLocalOpen] = useState(false);
  const open = expanded ?? localOpen;
  const setOpen = onExpandedChange ?? setLocalOpen;
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{expanded: open}}
        onPress={() => { onToggle?.(); setOpen(!open); }}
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
function StockingWindow({window}: {window: StockingDisplayDelivery | StockingDisplayPlan}) {
  const delivery = 'assumed' in window ? window : null;
  return (
    <View style={{marginBottom: 8}}>
      <Text style={d.text}>
        {window.dateText}{delivery?.ageText ? ` · ${delivery.ageText}` : ''}
        {delivery?.assumed ? ` · ${ASSUMED_MARKER}` : ''}
      </Text>
      {window.rows.map((row, index) => (
        <View key={index}>
          {row.office && row.office !== window.rows[index - 1]?.office && <Text style={d.muted}>{row.office}</Text>}
          <Text style={d.paragraph}>{row.label} · {stockingWrapText(row.detail)}</Text>
        </View>
      ))}
    </View>
  );
}

function StockingWindows({title, windows, onToggle}: {title: string; windows: (StockingDisplayDelivery | StockingDisplayPlan)[]; onToggle: () => void}) {
  if (!windows.length) return null;
  return <Disclosure label={title} onToggle={onToggle}>{windows.map((window, index) => <StockingWindow key={index} window={window} />)}</Disclosure>;
}

export function SpotOverview({
  spot,
  allSpots,
  day,
  nowMs,
  weights,
  onScore,
  onSection,
}: {
  spot: Spot;
  allSpots: Spot[];
  day: string;
  nowMs?: number;
  weights: ScoreWeights;
  onScore: (key: ScoreKey) => void;
  onSection: (section: 'stocking' | 'sources', y: number | null) => void;
}) {
  const [accessExpanded, setAccessExpanded] = useState(false);
  const density = useDisplayDensity();
  const sectionStyle = [d.section, {marginTop: density.sectionGap}];
  const paragraphStyle = [d.paragraph, {marginBottom: density.bodyGap}];
  const scores = scoresFor(spot),
    wide = useResponsiveLayout().columns;
  const keys = Object.keys(SCORE_LABELS) as ScoreKey[],
    groups = wide ? [keys.slice(0, 4), keys.slice(4)] : [keys];
  const availability = availabilityFor(spot, nowMs ?? day),
    season = seasonPresentation(spot, day),
    water = spot.waterQuality;
  const waterEndLabel = water ? advisoryEndLabel(water, day) : null;
  const accessData = accessPresentation(spot),
    license = fishingLicenseText(spot);
  const stockingDisplay = stockingPresentation(spot, allSpots, day);
  const labels = {
    advisory: 'Catch-and-release advice',
    recent: 'Recent assessment',
    calendar: 'Monthly baseline',
    unknown: 'Assessment needed',
  } as const;
  const [bodyY, setBodyY] = useState<number | null>(null),
    [stockingY, setStockingY] = useState<number | null>(null),
    [sourcesY, setSourcesY] = useState<number | null>(null);
  const bodyYRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const sectionGenRef = useRef<{stocking: number; sources: number}>({stocking: 0, sources: 0});
  const bodyRef = useRef<React.ComponentRef<typeof View>>(null);
  const stockingRef = useRef<React.ComponentRef<typeof View>>(null);
  const sourcesRef = useRef<React.ComponentRef<typeof View>>(null);
  useEffect(() => {
    mountedRef.current = true;
    const gens = sectionGenRef.current;
    return () => {
      mountedRef.current = false;
      gens.stocking += 1;
      gens.sources += 1;
    };
  }, []);
  const remeasure = (sections: ('stocking' | 'sources')[]) => {
    const expectedGen = {} as Record<'stocking' | 'sources', number>;
    sections.forEach((section) => {
      sectionGenRef.current[section] += 1;
      expectedGen[section] = sectionGenRef.current[section];
      onSection(section, null);
    });
    requestAnimationFrame(() => {
      if (!mountedRef.current) return;
      const body = bodyRef.current;
      const base = bodyYRef.current;
      if (!body || base === null) return;
      sections.forEach((section) => {
        if (sectionGenRef.current[section] !== expectedGen[section]) return;
        const ref = section === 'stocking' ? stockingRef : sourcesRef;
        ref.current?.measureLayout(
          body,
          (_x, y) => {
            if (!mountedRef.current || sectionGenRef.current[section] !== expectedGen[section]) return;
            const latestBase = bodyYRef.current;
            if (latestBase === null) return;
            onSection(section, latestBase + y);
          },
          () => {},
        );
      });
    });
  };
  useEffect(() => {
    if (bodyY === null) return;
    if (stockingY !== null) onSection('stocking', bodyY + stockingY);
    if (sourcesY !== null) onSection('sources', bodyY + sourcesY);
  }, [bodyY, stockingY, sourcesY, onSection]);
  const access = (
    <View style={sectionStyle}>
      <Text style={paragraphStyle}>{spot.description}</Text>
      <Text style={d.heading}>Bank access</Text>
      {accessData.directions.map((x, i) => (
        <Text key={i} style={paragraphStyle}>
          {x}
        </Text>
      ))}
      {accessData.pins.map((pin) => (
        <View key={pin.letter} style={{marginBottom: 8}}>
          <Text style={d.text}>
            {pin.letter}: {pin.label}
          </Text>
          {!!pin.notes && <Text style={paragraphStyle}>{pin.notes}</Text>}
          {pin.approximate && <Text style={d.muted}>Approximate</Text>}
        </View>
      ))}
      {spot.paidFishing && (
        <Text style={paragraphStyle}>
          {spot.paidFishing.summary} · Checked {spot.paidFishing.checkedAt}
        </Text>
      )}
      <Text style={paragraphStyle}>{availability.reason}</Text>
      {!!availability.checkedAt && <Text style={d.muted}>Access checked {availability.checkedAt}</Text>}
      {spot.currentStatus.summary && spot.currentStatus.summary !== availability.reason && (
        <Text style={paragraphStyle}>{spot.currentStatus.summary}</Text>
      )}
      {spot.scheduledClosures?.map((c, i) => (
        <Text key={i} style={paragraphStyle}>
          {c.from} to {c.through}: {c.reason} · Checked {c.checkedAt}
        </Text>
      ))}
      {[...(spot.availability?.closureSchedules ?? []), ...(spot.recurringClosures ?? [])].map((c, i) => (
        <Text key={`recurring-${i}`} style={paragraphStyle}>
          {formatRecurringClosureWindow(c)}: {c.reason} · Checked {c.checkedAt}
        </Text>
      ))}
      <Disclosure label="Access evidence and route limits" expanded={accessExpanded} onExpandedChange={setAccessExpanded} onToggle={() => remeasure(['stocking', 'sources'])}>
        {spot.accessAudit && (
          <>
            <Text style={paragraphStyle}>{spot.accessAudit.summary}</Text>
            {spot.accessAudit.findings.map((x, i) => (
              <Text key={i} style={paragraphStyle}>
                {sourceEvidence(x)}
              </Text>
            ))}
            <Text style={d.muted}>Checked {spot.accessAudit.checkedAt}</Text>
          </>
        )}
        <Text style={paragraphStyle}>
          {spot.visualVerification.method} {spot.visualVerification.notes}
        </Text>
        {spot.pinGaps?.parking && <Text style={paragraphStyle}>Parking: {spot.pinGaps.parking}</Text>}
        {spot.pinGaps?.fishing && <Text style={paragraphStyle}>Fishing bank: {spot.pinGaps.fishing}</Text>}
      </Disclosure>
    </View>
  );
  const privacy = (
    <View style={sectionStyle}>
      <Text style={d.heading}>Privacy & space</Text>
      <Text style={paragraphStyle}>{spot.scoreReasons.seclusion}</Text>
      <Text style={paragraphStyle}>{spot.privacyReview?.physicalSpaceReason}</Text>
      {spot.privacyReview?.limitations.map((x, i) => (
        <Text key={i} style={paragraphStyle}>
          {x}
        </Text>
      ))}
    </View>
  );
  const quality = water && (
    <View style={sectionStyle}>
      <Text style={d.heading}>Water quality</Text>
      <Text style={d.text}>{waterQualityLabel(water, day)}</Text>
      {!!waterEndLabel && <Text style={[d.muted, {marginBottom: 9}]}>{waterEndLabel}</Text>}
      <Text style={paragraphStyle}>{water.summary}</Text>
      {!!water.limitation && <Text style={paragraphStyle}>{water.limitation}</Text>}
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
    <View style={sectionStyle}>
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
          <Text key={i} style={paragraphStyle}>
            {x}
          </Text>
        ))}
      {!!license && <Text style={paragraphStyle}>{license}</Text>}
      <Text style={d.heading}>Current-season prospects: {season.assessment.score ?? '?'}/10</Text>
      <Text style={d.muted}>
        {labels[season.assessment.basis]}
        {season.assessment.asOf ? ` · For ${season.assessment.asOf}` : ''}
      </Text>
      <Text style={paragraphStyle}>{season.assessment.reason}</Text>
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
          style={paragraphStyle}
          accessibilityLabel={`${MONTH_LABELS[index]}: ${value === null ? 'unknown' : value + ' out of 10'}${index === season.currentMonth ? ', current month' : ''}`}
        >
          {MONTH_SHORT_LABELS[index]}: {value ?? '?'}
          {index === season.currentMonth ? ' · Current month' : ''}
        </Text>
      ))}
      {season.profile ? (
        <>
          {season.assessment.basis !== 'calendar' && (
            <Text style={paragraphStyle}>{season.profile.rationale}</Text>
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
    <View ref={stockingRef} style={[sectionStyle, wide && d.scoreReadingColumn]} onLayout={(e) => setStockingY(e.nativeEvent.layout.y)}>
      <Text style={d.heading}>Stocking</Text>
      {spot.stocking && stockingDisplay ? (
        <>
          {stockingDisplay.heading && <Text style={paragraphStyle}>{stockingDisplay.heading}</Text>}
          {stockingDisplay.cards && <>
            {stockingDisplay.lastCatchable !== null && <View>
              <Text style={d.link}>{LAST_CATCHABLE_LABEL}</Text>
              {stockingDisplay.lastCatchable === 'none-confirmed'
                ? <Text style={paragraphStyle}>{NONE_CONFIRMED_TEXT}</Text>
                : <StockingWindow window={stockingDisplay.lastCatchable} />}
            </View>}
            {stockingDisplay.youngLine && <Text style={paragraphStyle}>{stockingWrapText(stockingDisplay.youngLine)}</Text>}
            {stockingDisplay.planned !== null && <View>
              <Text style={d.link}>Next planned</Text>
              {typeof stockingDisplay.planned === 'string'
                ? <Text style={paragraphStyle}>{stockingDisplay.planned === 'none-announced' ? NONE_ANNOUNCED_TEXT : NO_SCHEDULE_TEXT}</Text>
                : <StockingWindow window={stockingDisplay.planned} />}
            </View>}
            <StockingWindows title="Later plans" windows={stockingDisplay.laterPlans} onToggle={() => remeasure(['sources'])} />
            <StockingWindows title={stockingDisplay.otherLabel} windows={stockingDisplay.otherDeliveries} onToggle={() => remeasure(['sources'])} />
            {stockingDisplay.planned && typeof stockingDisplay.planned === 'object' &&
              stockingPlanningNotes(spot, day).map((note) => <Text key={note} style={paragraphStyle}>{note}</Text>)}
          </>}
          {!!spot.stocking.limitation && <Text style={paragraphStyle}>{spot.stocking.limitation}</Text>}
          <Text style={d.muted}>Checked {spot.stocking.checkedAt}</Text>
          <Disclosure label="Stocking sources" onToggle={() => remeasure(['sources'])}>
            {stockingSourceLinks(spot.stocking, spot.sources).map((source) => {
              const url = externalSourceUrl(source.url);
              return url ? <Pressable key={source.url} accessibilityRole="link" onPress={() => void Linking.openURL(url).catch(() => Alert.alert('Unable to open source', url))}><Text style={d.link}>{source.title}{'\u00a0↗'}</Text></Pressable> : <Text key={source.url} style={d.text}>{source.title}</Text>;
            })}
          </Disclosure>
        </>
      ) : (
        <Text style={d.muted}>No stocking information recorded.</Text>
      )}
    </View>
  );
  const unknowns = spot.unknowns.length > 0 && (
    <View style={sectionStyle}>
      <Text style={d.heading}>What we don&apos;t know</Text>
      {spot.unknowns.map((x, i) => (
        <Text key={i} style={paragraphStyle}>
          {sourceEvidence(x)}
        </Text>
      ))}
    </View>
  );
  const sources = (
    <View ref={sourcesRef} style={[sectionStyle, wide && d.scoreReadingColumn]} onLayout={(e) => setSourcesY(e.nativeEvent.layout.y)}>
      <Text style={d.heading}>Sources</Text>
      {spot.sources.map((source) => (
        <SourceLink key={source.id} source={source} />
      ))}
    </View>
  );
  return (
    <View>
      <View style={sectionStyle}>
        <Text style={d.heading}>Scores</Text>
        <View style={{flexDirection: wide ? 'row' : 'column', gap: density.itemGap}}>
          {groups.map((group, index) => (
            <View key={index} style={wide ? {flex: 1} : undefined}>
              <View style={[d.scoreHeader, {paddingHorizontal: 11}]}>
                <View style={{flex: 1}} />
                <Text style={[d.small, d.scoreCell]}>/10</Text>
                <Text style={[d.small, d.weightCell]}>Weight</Text>
                <Text style={[d.link, d.chevronCell]}> </Text>
              </View>
              <View style={d.card}>
                {group.map((k, row) => (
                  <Pressable
                    key={k}
                    accessibilityRole="button"
                    accessibilityLabel={`${SCORE_LABELS[k]}, ${scores[k] ?? 'unknown'} out of 10, ${scores[k] === null || weights[k] === 0 ? 'not counted' : 'weight ' + effectiveWeightShare(spot, weights, k).toFixed(1) + ' percent'}`}
                    onPress={() => onScore(k)}
                    style={[d.scoreRow, row === group.length - 1 && {borderBottomWidth: 0}]}
                  >
                    <Text style={[d.text, {flex: 1}]}>{SCORE_LABELS[k]}</Text>
                    <Text style={[d.scoreValue, d.scoreCell, {color: scoreColor(scores[k])}]}>{scores[k] ?? '?'}</Text>
                    <Text style={[d.small, d.weightCell]}>
                      {scores[k] === null ? '—' : `${effectiveWeightShare(spot, weights, k).toFixed(1)}%`}
                    </Text>
                    <Text style={[d.link, d.chevronCell]}>›</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ))}
        </View>
      </View>
      <View
        ref={bodyRef}
        onLayout={(e) => {
          const y = e.nativeEvent.layout.y;
          bodyYRef.current = y;
          setBodyY(y);
        }}
      >
        {wide ? (
          <View style={{flexDirection: 'row', gap: 20}}>
            <View style={{flex: 1}}>
              {access}
              {privacy}
              {quality}
              {unknowns}
            </View>
            <View style={{flex: 1}}>
              {fish}
            </View>
          </View>
        ) : (
          <>
            {access}
            {fish}
            {quality}
            {privacy}
          </>
        )}
        {stocking}
        {!wide && unknowns}
        {sources}
      </View>
    </View>
  );
}
