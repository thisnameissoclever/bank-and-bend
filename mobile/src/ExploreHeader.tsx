import React from 'react';
import {Keyboard, Pressable, ScrollView, Text, TextInput, View} from 'react-native';
import {Icon, Logo} from './ExploreIcons';
import {menu as m} from './menu-styles';
import {menuLayout} from './menu-layout';
import {useResponsiveLayout} from './use-responsive-layout';
import {MapScoreSpacing} from './MapScoreSpacing';
import type {MapScoreSpacing as Spacing} from './map-score-spacing';

type HeaderProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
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
  onViewChange: (view: 'list' | 'map') => void;
  satellite: boolean;
  onSatelliteChange: (satellite: boolean) => void;
  scoreSpacing: Spacing;
  onScoreSpacingChange: (spacing: Spacing) => void;
  onAccount?: () => void;
  onNotifications?: () => void;
  signedIn?: boolean;
};

export function ExploreHeader(props: HeaderProps) {
  const {open, onOpenChange} = props;
  const {availableWidth} = useResponsiveLayout();
  const layout = menuLayout(availableWidth, props.view, props.offline);
  const close = () => {
    Keyboard.dismiss();
    onOpenChange(false);
  };
  const select = (action: () => void) => {
    close();
    action();
  };
  const searchLabel = props.tab === 'stocking' ? 'Search spots or stocked fish' : 'Search spots or fish';
  return (
    <>
      <View style={m.bar}>
        <Pressable
          style={m.menuButton}
          onPress={() => open ? close() : onOpenChange(true)}
          accessibilityRole="button"
          accessibilityLabel={open ? 'Close menu' : 'Open menu'}
          accessibilityState={{expanded: open}}
        >
          <Icon name={open ? 'close' : 'menu'} size={23} color="#f1f6f2" />
        </Pressable>
        <View style={m.brand}>
          <Logo size={30} />
          <Text style={m.brandText}>Bank &amp; Bend</Text>
        </View>
        <View style={m.count}>
          {props.offline && <Icon name="offline" size={16} />}
          <Text style={m.countText}>
            {props.offline ? 'Offline' : `${props.count} ${props.count === 1 ? 'spot' : 'spots'}`}
          </Text>
        </View>
      </View>
      {open && (
        <View style={m.overlay}>
          <Pressable style={m.shade} onPress={close} accessibilityRole="button" accessibilityLabel="Close menu" />
          <View style={[m.panel, {width: layout.panelWidth}]} accessibilityViewIsModal onAccessibilityEscape={close}>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={m.content}>
              <View style={m.tabs}>
                {(['explore', 'stocking'] as const).map(item => (
                  <Pressable
                    key={item}
                    onPress={() => select(() => props.onTabChange(item))}
                    accessibilityRole="tab"
                    accessibilityState={{selected: props.tab === item}}
                    style={[m.tab, props.tab === item && m.tabSelected]}
                  >
                    <Text style={[m.tabText, props.tab === item && m.tabTextSelected]}>
                      {item === 'explore' ? 'Explore' : 'Stocking'}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <View style={m.search}>
                <Icon name="search" />
                <TextInput
                  style={m.input}
                  placeholder={searchLabel}
                  placeholderTextColor="#b9cbc0"
                  value={props.query}
                  onChangeText={props.onQueryChange}
                  onSubmitEditing={close}
                  returnKeyType="search"
                  accessibilityLabel={searchLabel}
                />
              </View>
              <View style={m.actions}>
                {layout.showSort && (
                  <Pressable style={m.action} onPress={() => select(props.onSort)} accessibilityRole="button" accessibilityLabel={`Sort: ${props.sortLabel}`}>
                    <Text style={m.buttonText}>{props.sortLabel}</Text>
                    <Icon name="down" size={14} />
                  </Pressable>
                )}
                <Pressable
                  style={[m.action, !props.onFilters && {opacity: 0.5}]}
                  onPress={() => props.onFilters && select(props.onFilters)}
                  disabled={!props.onFilters}
                  accessibilityRole="button"
                  accessibilityState={{disabled: !props.onFilters}}
                >
                  <Icon name="filter" />
                  <Text style={m.buttonText}>Filters</Text>
                </Pressable>
              </View>
              <View style={m.segment}>
                {(['list', 'map'] as const).map(view => (
                  <Pressable
                    key={view}
                    onPress={() => select(() => props.onViewChange(view))}
                    accessibilityRole="button"
                    accessibilityState={{selected: props.view === view}}
                    accessibilityLabel={`${view === 'list' ? 'List' : 'Map'} view`}
                    style={[m.segmentButton, props.view === view && m.selected]}
                  >
                    <Icon name={view} color={props.view === view ? '#142c20' : '#c3d6c8'} />
                    <Text style={[m.buttonText, props.view === view && m.selectedText]}>
                      {view === 'list' ? 'List' : 'Map'}
                    </Text>
                  </Pressable>
                ))}
              </View>
              {layout.showMapStyle && (
                <View style={m.mapStyle}>
                  <Text style={m.label}>Map style</Text>
                  <View style={[m.segment, m.styleSegment]}>
                    {([false, true] as const).map(value => (
                      <Pressable
                        key={String(value)}
                        onPress={() => select(() => props.onSatelliteChange(value))}
                        accessibilityRole="button"
                        accessibilityState={{selected: props.satellite === value}}
                        style={[m.segmentButton, props.satellite === value && m.selected]}
                      >
                        <Text style={[m.buttonText, props.satellite === value && m.selectedText]}>
                          {value ? 'Satellite' : 'Standard'}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              )}
              {props.view === 'map' && (
                <View style={m.spacingCard}>
                  <MapScoreSpacing value={props.scoreSpacing} onChange={spacing => select(() => props.onScoreSpacingChange(spacing))} />
                </View>
              )}
              <View style={m.links}>
                {props.onNotifications && (
                  <Pressable style={m.link} onPress={() => select(props.onNotifications!)} accessibilityRole="button">
                    <Icon name="bell" color="#e7efb7" />
                    <Text style={m.linkText}>Notifications &amp; refresh</Text>
                    <Icon name="chevron" />
                  </Pressable>
                )}
                {props.onAccount && (
                  <Pressable style={m.link} onPress={() => select(props.onAccount!)} accessibilityRole="button">
                    <Icon name="user" color="#e7efb7" />
                    <Text style={m.linkText}>{props.signedIn ? 'Account' : 'Sign in'}</Text>
                    <Icon name="chevron" />
                  </Pressable>
                )}
              </View>
            </ScrollView>
          </View>
        </View>
      )}
    </>
  );
}
