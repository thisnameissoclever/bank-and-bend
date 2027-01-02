import React, {useCallback, useLayoutEffect, useRef, useState} from 'react';
import {
  Alert,
  Linking,
  Pressable,
  ScrollView,
  Share,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import {
  activeRecurringClosureFor,
  availabilityFor,
  fitAssessment,
  formatActiveSeasonalSummary,
  formatTimedReopenSummary,
  mapsArea,
  navigationFor,
  type ScoreKey,
  type ScoreWeights,
  type Spot,
} from '@bank-and-bend/core/model';
import {shareLink} from '@bank-and-bend/core/share-links';
import {SpotOverview} from './SpotOverview';
import {ScoreDetails} from './ScoreDetails';
import {SpotComments} from './SpotComments';
import {createSpotSectionScroller, type SectionKey, type SpotPage} from './spot-detail-scroll';
import {d} from './detail-styles';
import {useDisplayDensity} from './DisplayDensity';
import {Icon} from './ExploreIcons';
import {useResponsiveLayout} from './use-responsive-layout';
import {MobileFavorite} from './MobileFavorite';
import {type MobileFavoriteController} from './account-favorites';
import type {MobileAccountRuntime} from './mobile-account';

export function SpotDetails({
  spot,
  account,
  allSpots,
  day,
  nowMs,
  weights,
  offline,
  onClose,
  onShowMap,
  travelLabel,
  startAtStocking = false,
  backLabel = 'Explore',
  favoriteController,
}: {
  spot: Spot;
  account?: MobileAccountRuntime;
  allSpots: Spot[];
  day: string;
  nowMs?: number;
  weights: ScoreWeights;
  offline: boolean;
  onClose: () => void;
  onShowMap: () => void;
  travelLabel?: string;
  startAtStocking?: boolean;
  backLabel?: 'Explore' | 'Stocking';
  favoriteController?: MobileFavoriteController;
}) {
  const density = useDisplayDensity();
  const [pastTitle, setPastTitle] = useState(false);
  const titleBottom = useRef(60);
  const [page, setPage] = useState<SpotPage>('overview');
  const [activeTab, setActiveTab] = useState<'Overview' | 'Stocking' | 'Scores' | 'Comments' | 'Sources'>(startAtStocking ? 'Stocking' : 'Overview');
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const {columns: wide, compactTabs} = useResponsiveLayout();
  const {fontScale} = useWindowDimensions();
  const currentMs = nowMs ?? Date.now();
  const availability = availabilityFor(spot, currentMs),
    activeRecurring = activeRecurringClosureFor(spot, currentMs),
    configuredRecurring = [...(spot.availability?.closureSchedules ?? []), ...(spot.recurringClosures ?? [])],
    timedSummary = !availability.active && !activeRecurring
      ? formatTimedReopenSummary(availability.reactivateAt, configuredRecurring, currentMs, day)
      : null,
    fit = fitAssessment(spot, weights);
  const fitCapKey = fit.raw !== null && fit.raw > fit.cap ? `${fit.cap}:${fit.limitingFactor ?? ''}` : 'uncapped';
  const overviewSig = `${spot.id}\0${day}\0${wide}\0${fontScale}\0${density.sectionGap}`;
  const scoresSig = `${spot.id}\0${wide}\0${fontScale}\0${density.listInset}\0${fitCapKey}`;
  const activeSig = page === 'overview' ? overviewSig : page === 'scores' ? scoresSig : spot.id;
  // Never key the tabs or body wrapper on catalog, date, or weight object references.
  // Returning from the photo picker or camera emits AppState "active", which refreshes those
  // references and previously unmounted SpotComments, wiping draft text and uploads.
  const [scroller] = useState(() =>
    createSpotSectionScroller({
      initialPage: 'overview',
      initialTarget: startAtStocking ? 'stocking' : null,
      scheduleFrame: (cb) => requestAnimationFrame(cb),
      cancelFrame: (id) => cancelAnimationFrame(id),
    }),
  );
  useLayoutEffect(() => {
    scroller.setScrollHandler((y) => {
      scroll.current?.scrollTo({y, animated: true});
    });
    return () => {
      scroller.dispose();
    };
  }, [scroller]);
  useLayoutEffect(() => {
    scroller.syncContext(spot.id, page, activeSig);
  }, [scroller, spot.id, page, activeSig]);
  const move = useCallback(
    (target: SectionKey) => {
      setActiveTab(target === 'stocking' ? 'Stocking' : target === 'sources' ? 'Sources' : 'Scores');
      const next = scroller.requestSectionScroll(target);
      setPage((current) => (current === next ? current : next));
    },
    [scroller],
  );
  const onOverviewSection = useCallback(
    (section: 'stocking' | 'sources', y: number | null) => {
      scroller.setSectionPosition(section, 'overview', overviewSig, y);
    },
    [scroller, overviewSig],
  );
  const onScorePosition = useCallback(
    (key: ScoreKey, y: number) => {
      scroller.setSectionPosition(key, 'scores', scoresSig, y);
    },
    [scroller, scoresSig],
  );
  const parking = navigationFor(spot, 'parking', currentMs),
    fishing = navigationFor(spot, 'fishing', currentMs);
  return (
    <View style={d.screen}>
      <View style={[d.stickyTop, {paddingHorizontal: density.listInset}]}>
        <Pressable accessibilityRole="button" onPress={onClose}><Text style={d.link}>‹ {backLabel}</Text></Pressable>
        {pastTitle && <Text style={d.stickyName} numberOfLines={1}>{spot.name}</Text>}
        <Pressable accessibilityRole="button" onPress={onShowMap}><Text style={d.link}>Show on map</Text></Pressable>
      </View>
      <ScrollView ref={scroll} contentContainerStyle={[d.content, {paddingHorizontal: density.listInset, paddingTop: density.sectionGap}]} stickyHeaderIndices={[1]} keyboardShouldPersistTaps="handled"
        onScroll={(event) => setPastTitle(event.nativeEvent.contentOffset.y > titleBottom.current)} scrollEventThrottle={16}>
        <View>
          {offline && <Text style={d.muted}>Offline</Text>}
          <View style={[d.row, wide && {alignSelf: 'flex-start', maxWidth: 640}]}
            onLayout={(event) => { titleBottom.current = event.nativeEvent.layout.y + event.nativeEvent.layout.height; }}>
            <View style={wide ? {flexShrink: 1} : {flex: 1}}>
              <Text style={d.title}>{spot.name}</Text>
              <Text style={d.muted}>
                {spot.region}, {spot.state} ·{' '}
                {spot.waterType.charAt(0).toUpperCase() + spot.waterType.slice(1)}
              </Text>
            </View>
            <View style={d.badge}>
              <Text style={d.scoreValue}>
                {fit.score ?? '?'}
                <Text style={d.small}>/10</Text>
              </Text>
              <Text style={d.small}>Overall fit</Text>
            </View>
          </View>
          <Text style={[d.muted, {marginTop: density.topGap}]}>
            {availability.active ? '● Open access' : '● Unavailable'}
            {travelLabel ? `  ·  ${travelLabel}` : ''}
            {spot.walk.minutes
              ? `  ·  ${spot.walk.minutes[0]} to ${spot.walk.minutes[1]} min walk`
              : '  ·  Walk unverified'}
          </Text>
          {!availability.active && <Text style={d.paragraph}>{availability.reason}</Text>}
          {activeRecurring && (
            <Text style={d.text}>
              Seasonal closure: {formatActiveSeasonalSummary(activeRecurring, day)}
            </Text>
          )}
          {timedSummary && <Text style={d.text}>{timedSummary}</Text>}
          <View style={[d.wrap, {marginVertical: density.lineGap}]}>
            <Pressable
              style={[d.button, d.actionRow]}
              accessibilityRole="button"
              onPress={() =>
                void Share.share({message: shareLink('https://bankandbend.com/', {spot: spot.id})}).catch(
                  () => Alert.alert('Unable to share spot'),
                )
              }
            >
              <Icon name="share" color="#d9edc3" />
              <Text style={d.link}>Share spot</Text>
            </Pressable>
            {favoriteController?.spotId === spot.id && <MobileFavorite controller={favoriteController} name={spot.name} />}
          </View>
          <Text style={d.small}>Map & directions</Text>
          <View style={[d.directions, {marginVertical: density.lineGap}]}>
            <View style={d.directionRow}>
              {(
                [
                  {label: 'Parking', nav: parking, icon: 'parking'},
                  {label: 'Fishing bank', nav: fishing, icon: 'pin'},
                ] as const
              ).map(({label, nav, icon}) => (
                <Pressable
                  key={label}
                  style={[d.button, d.directionButton]}
                  accessibilityRole="link"
                  accessibilityState={{disabled: !nav.href}}
                  disabled={!nav.href}
                  onPress={() =>
                    nav.href &&
                    void Linking.openURL(nav.href).catch(() =>
                      Alert.alert('Unable to open directions', nav.reason),
                    )
                  }
                >
                  <Icon name={icon} color={nav.href ? '#d9edc3' : '#b5c8bd'} />
                  <Text style={[nav.href ? d.link : d.muted, d.directionLabel]}>{label}</Text>
                </Pressable>
              ))}
              <Pressable
                style={[d.button, d.directionButton]}
                accessibilityRole="link"
                onPress={() =>
                  void Linking.openURL(mapsArea(spot)).catch(() => Alert.alert('Unable to open map'))
                }
              >
                <Icon name="map" color="#d9edc3" />
                <Text style={[d.link, d.directionLabel]}>Area map</Text>
              </Pressable>
            </View>
            {(!parking.href || !fishing.href) && (
              <View style={d.directionRow}>
                <View style={d.directionReason}>
                  {!parking.href && <Text style={d.small}>{parking.reason}</Text>}
                </View>
                <View style={d.directionReason}>
                  {!fishing.href && <Text style={d.small}>{fishing.reason}</Text>}
                </View>
                <View style={d.directionReason} />
              </View>
            )}
          </View>
        </View>
        <View
          style={{backgroundColor: '#0c1914'}}
          onLayout={(e) => {
            scroller.setTabsHeight(e.nativeEvent.layout.height);
          }}
        >
          <View style={[d.tabs, compactTabs && d.compactTabs]}>
            {(['Overview', 'Stocking', 'Scores', 'Comments', 'Sources'] as const).map((tab) => (
              <Pressable
                key={tab}
                style={[
                  d.tab,
                  compactTabs && d.compactTab,
                  tab === activeTab && d.activeTab,
                ]}
                accessibilityRole="tab"
                accessibilityState={{selected: tab === activeTab}}
                onPress={() => {
                  if (tab === 'Overview' || tab === 'Scores' || tab === 'Comments') {
                    setActiveTab(tab);
                    const next = tab === 'Overview' ? 'overview' : tab === 'Scores' ? 'scores' : 'comments';
                    if (next === 'overview') {
                      scroller.requestTopScroll();
                      setPage(next);
                    } else {
                      scroller.requestBodyScroll(next);
                      setPage((current) => (current === next ? current : next));
                    }
                  } else if (tab === 'Stocking' || tab === 'Sources')
                    move(tab.toLowerCase() as 'stocking' | 'sources');
                }}
              >
                <Text
                  numberOfLines={1}
                  style={[d.link, d.tabLabel, tab === activeTab && {color: '#e7efb7'}]}
                >
                  {tab}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
        <View
          onLayout={(e) => {
            scroller.setBodyY(e.nativeEvent.layout.y);
          }}
        >
          {page === 'overview' ? (
            <SpotOverview
              key={overviewSig}
              spot={spot}
              allSpots={allSpots}
              day={day}
              nowMs={currentMs}
              weights={weights}
              onScore={move}
              onSection={onOverviewSection}
            />
          ) : page === 'scores' ? (
            <ScoreDetails
              key={scoresSig}
              spot={spot}
              weights={weights}
              onPosition={onScorePosition}
            />
          ) : account ? (
            <SpotComments spotId={spot.id} account={account} offline={offline} />
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}
