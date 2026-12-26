import {useResponsiveLayout} from './use-responsive-layout';
import React from 'react';
import {FlatList, Pressable, Text, TextInput, View} from 'react-native';
import type {Spot, ScoreWeights} from '@bank-and-bend/core/model';
import {ExploreCard} from './ExploreCard';
import {Icon, Logo} from './ExploreIcons';
import {s} from './explore-styles';

type HeaderProps = {
  offline: boolean;
  tab: 'explore' | 'stocking';
  onTabChange: (tab: 'explore' | 'stocking') => void;
  count: number;
  query: string;
  onQueryChange: (value: string) => void;
  sortLabel: string;
  onSort: () => void;
  onFilters?: () => void;
  view: 'list' | 'map';
  onViewChange: (v: 'list' | 'map') => void;
  onAccount?: () => void;
  onNotifications?: () => void;
  signedIn?: boolean;
};
export function ExploreHeader({
  offline,
  tab,
  onTabChange,
  count,
  query,
  onQueryChange,
  sortLabel,
  onSort,
  onFilters,
  view,
  onViewChange,
  onAccount,
  onNotifications,
  signedIn,
}: HeaderProps) {
  const {headerControlsInline: inline, compactHeader} = useResponsiveLayout();
  return (
    <View style={s.header}>
      <View style={compactHeader && s.headingWide}>
        <View style={s.brandRow}>
          <View style={s.brand}>
            <Logo />
            <Text style={s.brandText}>Bank & Bend</Text>
          </View>
          <View style={s.brandRowRight}>
            {offline && (
              <View style={s.offline}>
                <Icon name="offline" />
                <Text style={s.muted}>Offline</Text>
              </View>
            )}
            {onNotifications && (
              <Pressable
                onPress={onNotifications}
                accessibilityRole="button"
                accessibilityLabel="Notifications and refresh"
                style={({pressed}) => [s.iconButton, pressed && {opacity: 0.82}]}
              >
                <Icon name="bell" size={17} color="#e7efb7" />
              </Pressable>
            )}
            {onAccount && (
              <Pressable
                onPress={onAccount}
                accessibilityRole="button"
                accessibilityLabel={signedIn ? 'Account and settings' : 'Sign in'}
                style={({pressed}) => [s.accountButton, pressed && {opacity: 0.82}]}
              >
                <Icon name="user" size={16} color="#e7efb7" />
                <Text style={s.accountButtonText}>{signedIn ? 'Account' : 'Sign in'}</Text>
              </Pressable>
            )}
          </View>
        </View>
        <View style={[s.titleRow, compactHeader && s.titleRowWide]}>
          <View style={s.sectionTabs}>
            {(['explore', 'stocking'] as const).map((item) => (
              <Pressable key={item} onPress={() => onTabChange(item)} accessibilityRole="tab" accessibilityState={{selected: tab === item}} style={[s.sectionTab, tab === item && s.sectionTabSelected]}>
                <Text style={[s.sectionTabText, tab === item && s.sectionTabTextSelected]}>{item === 'explore' ? 'Explore' : 'Stocking'}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={s.muted}>
            {count} {count === 1 ? 'spot' : 'spots'}
          </Text>
        </View>
      </View>
      <View style={[s.controls, inline && s.controlsWide]}>
        <View style={[s.search, inline && {flex: 1}]}>
          <Icon name="search" />
          <TextInput
            style={s.input}
            placeholder={tab === 'stocking' ? 'Search spots or stocked fish' : 'Search spots or fish'}
            placeholderTextColor="#b9cbc0"
            value={query}
            onChangeText={onQueryChange}
            accessibilityLabel={tab === 'stocking' ? 'Search spots or stocked fish' : 'Search spots or fish'}
          />
        </View>
        <View style={s.actions}>
          <Pressable
            style={[s.button, !inline && {flexGrow: 1, flexShrink: 0}]}
            onPress={onSort}
            accessibilityRole="button"
            accessibilityLabel={`Sort: ${sortLabel}`}
          >
            <Text style={s.buttonText}>{sortLabel}</Text>
            <Icon name="down" size={14} />
          </Pressable>
          <Pressable
            style={[s.button, !inline && {flexGrow: 1, flexShrink: 0}, !onFilters && {opacity: 0.5}]}
            onPress={onFilters}
            disabled={!onFilters}
            accessibilityState={{disabled: !onFilters}}
            accessibilityRole="button"
          >
            <Icon name="filter" />
            <Text style={s.buttonText}>Filters</Text>
          </Pressable>
          <View style={s.toggle}>
            {(['list', 'map'] as const).map((v) => (
              <Pressable
                key={v}
                onPress={() => onViewChange(v)}
                accessibilityRole="button"
                accessibilityState={{selected: view === v}}
                accessibilityLabel={`${v === 'list' ? 'List' : 'Map'} view`}
                style={[s.toggleItem, view === v && s.selected]}
              >
                <Icon name={v} color={view === v ? '#142c20' : '#c3d6c8'} />
                <Text style={[s.buttonText, view === v && s.selectedText]}>
                  {v === 'list' ? 'List' : 'Map'}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      </View>
    </View>
  );
}
export function ExploreList({
  spots,
  weights,
  onSpot,
  travelLabel,
}: {
  spots: Spot[];
  weights: ScoreWeights;
  onSpot: (spot: Spot) => void;
  travelLabel?: (spot: Spot) => string;
}) {
  const {columns: wide} = useResponsiveLayout();
  const rows: Spot[][] = [];
  for (let i = 0; i < spots.length; i += wide ? 2 : 1) rows.push(spots.slice(i, i + (wide ? 2 : 1)));
  return (
    <FlatList
      data={rows}
      keyExtractor={(row) => row.map((x) => x.id).join(':')}
      contentContainerStyle={s.list}
      renderItem={({item}) => (
        <View style={s.row}>
          {item.map((spot) => (
            <ExploreCard
              key={spot.id}
              spot={spot}
              weights={weights}
              onSpot={onSpot}
              travelLabel={travelLabel?.(spot)}
            />
          ))}
          {wide && item.length === 1 && <View style={{flex: 1}} />}
        </View>
      )}
      ListEmptyComponent={<Text style={s.empty}>No spots found.</Text>}
    />
  );
}
