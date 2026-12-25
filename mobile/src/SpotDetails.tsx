import React, {useEffect, useRef, useState} from 'react';
import {
  Alert,
  Linking,
  Pressable,
  ScrollView,
  Share,
  Text,
  View,
} from 'react-native';
import {
  availabilityFor,
  fitAssessment,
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
import {d} from './detail-styles';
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
  weights,
  offline,
  onClose,
  travelLabel,
  startAtStocking = false,
  backLabel = 'Explore',
  favoriteController,
}: {
  spot: Spot;
  account?: MobileAccountRuntime;
  allSpots: Spot[];
  day: string;
  weights: ScoreWeights;
  offline: boolean;
  onClose: () => void;
  travelLabel?: string;
  startAtStocking?: boolean;
  backLabel?: 'Explore' | 'Stocking';
  favoriteController?: MobileFavoriteController;
}) {
  const [page, setPage] = useState<'overview' | 'scores' | 'comments'>('overview');
  const [activeTab, setActiveTab] = useState<'Overview' | 'Stocking' | 'Scores' | 'Comments' | 'Sources'>(startAtStocking ? 'Stocking' : 'Overview');
  type Target = ScoreKey | 'stocking' | 'sources' | 'body';
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const bodyY = useRef<number | null>(null);
  const tabsHeight = useRef<number | null>(null);
  const pageKey = `${spot.id}\0${page}`;
  const activePageKey = useRef(pageKey);
  const positions = useRef<Record<string, Partial<Record<Target, number>>>>({});
  const pending = useRef<Target | null>(startAtStocking ? 'stocking' : null);
  const scheduled = useRef(false);
  const {columns: wide, compactTabs} = useResponsiveLayout();
  // Scope section offsets to spot.id and page instead of keying the body container on
  // catalog, date, or weight references. Returning from the photo picker or camera emits
  // AppState "active", which refreshes those references and previously unmounted SpotComments,
  // wiping draft text, visibility, and in-flight uploads.
  useEffect(() => {
    activePageKey.current = pageKey;
  }, [pageKey]);
  const availability = availabilityFor(spot),
    fit = fitAssessment(spot, weights);
  const flush = (targetPageKey = pageKey) => {
    const target = pending.current;
    if (!target || bodyY.current === null || tabsHeight.current === null) return;
    const offset = target === 'body' ? 0 : positions.current[targetPageKey]?.[target];
    if (offset === undefined) return;
    if (scheduled.current) return;
    scheduled.current = true;
    requestAnimationFrame(() => {
      scheduled.current = false;
      if (
        activePageKey.current !== targetPageKey ||
        target !== pending.current ||
        bodyY.current === null ||
        tabsHeight.current === null
      ) {
        return;
      }
      const currentOffset = target === 'body' ? 0 : positions.current[targetPageKey]?.[target];
      if (currentOffset === undefined) return;
      pending.current = null;
      scroll.current?.scrollTo({
        y: Math.max(0, bodyY.current + currentOffset - tabsHeight.current - 8),
        animated: true,
      });
    });
  };
  const move = (target: ScoreKey | 'stocking' | 'sources') => {
    const next = target === 'stocking' || target === 'sources' ? 'overview' : 'scores';
    pending.current = target;
    setActiveTab(target === 'stocking' ? 'Stocking' : target === 'sources' ? 'Sources' : 'Scores');
    if (next === page) flush(pageKey);
    else setPage(next);
  };
  const position = (key: ScoreKey | 'stocking' | 'sources', y: number | null) => {
    const bucket = (positions.current[pageKey] ??= {});
    if (y === null) {
      delete bucket[key];
      return;
    }
    bucket[key] = y;
    flush(pageKey);
  };
  const parking = navigationFor(spot, 'parking'),
    fishing = navigationFor(spot, 'fishing');
  return (
    <View style={d.screen}>
      <ScrollView ref={scroll} contentContainerStyle={d.content} stickyHeaderIndices={[1]} keyboardShouldPersistTaps="handled">
        <View>
          <View style={d.top}>
            <Pressable accessibilityRole="button" onPress={onClose}>
              <Text style={d.link}>‹ {backLabel}</Text>
            </Pressable>
            {offline && <Text style={d.muted}>Offline</Text>}
          </View>
          <View style={[d.row, wide && {alignSelf: 'flex-start', maxWidth: 640}]}>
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
          <Text style={[d.muted, {marginTop: 10}]}>
            {availability.active ? '● Open access' : '● Unavailable'}
            {travelLabel ? `  ·  ${travelLabel}` : ''}
            {spot.walk.minutes
              ? `  ·  ${spot.walk.minutes[0]} to ${spot.walk.minutes[1]} min walk`
              : '  ·  Walk unverified'}
          </Text>
          {!availability.active && <Text style={d.paragraph}>{availability.reason}</Text>}
          <View style={d.wrap}>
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
          <View style={d.directions}>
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
                <Text style={[d.link, d.directionLabel]}>General area</Text>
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
            tabsHeight.current = e.nativeEvent.layout.height;
            flush();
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
                      pending.current = null;
                      setPage(next);
                      scroll.current?.scrollTo({y: 0, animated: true});
                    } else {
                      pending.current = 'body';
                      if (page === next) flush();
                      else setPage(next);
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
            bodyY.current = e.nativeEvent.layout.y;
            flush();
          }}
        >
          {page === 'overview' ? (
            <SpotOverview spot={spot} allSpots={allSpots} day={day} weights={weights} onScore={move} onSection={position} />
          ) : page === 'scores' ? (
            <ScoreDetails spot={spot} weights={weights} onPosition={position} />
          ) : account ? (
            <SpotComments spotId={spot.id} account={account} offline={offline} />
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}
