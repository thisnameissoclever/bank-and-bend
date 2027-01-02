import React from 'react';
import {Keyboard, Pressable, ScrollView, Text, TextInput, View} from 'react-native';
import {Icon} from './ExploreIcons';
import {menu as m} from './menu-styles';
import {menuLayout} from './menu-layout';
import {useResponsiveLayout} from './use-responsive-layout';

type HeaderProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  offline: boolean;
  tab: 'explore' | 'stocking';
  onTabChange: (tab: 'explore' | 'stocking') => void;
  query: string;
  onQueryChange: (value: string) => void;
  onQueryCommit: () => void;
  filtersActive: boolean;
  onFilters?: () => void;
  view: 'list' | 'map';
  satellite: boolean;
  onSatelliteChange: (satellite: boolean) => void;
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
          onPress={() => { if (open) close(); else { Keyboard.dismiss(); onOpenChange(true); } }}
          accessibilityRole="button"
          accessibilityLabel={open ? 'Close menu' : 'Open menu'}
          accessibilityState={{expanded: open}}
        >
          <Icon name={open ? 'close' : 'menu'} size={23} color="#f1f6f2" />
        </Pressable>
        <View style={m.search}>
          <Icon name="search" />
          {props.offline && <View accessibilityLabel="Offline" accessibilityRole="text"><Icon name="offline" size={15} /></View>}
          <TextInput style={m.input} placeholder={availableWidth < 480 ? 'Search spots or fish' : searchLabel} placeholderTextColor="#b9cbc0"
            value={props.query} onChangeText={props.onQueryChange} onFocus={() => onOpenChange(false)}
            onSubmitEditing={() => { Keyboard.dismiss(); props.onQueryCommit(); }}
            returnKeyType="search" accessibilityLabel={searchLabel} />
          {!!props.query && <Pressable onPress={() => { props.onQueryChange(''); props.onQueryCommit(); }}
            accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={8}>
            <Icon name="close" size={18} />
          </Pressable>}
        </View>
        <Pressable style={[m.headerFilter, props.filtersActive && m.selected]} onPress={() => { close(); props.onFilters?.(); }}
          accessibilityRole="button" accessibilityLabel="Filters">
          <Icon name="filter" color={props.filtersActive ? '#142c20' : '#e7efb7'} />
          <Text style={[m.buttonText, props.filtersActive && m.selectedText]}>Filters</Text>
        </Pressable>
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
              {props.offline && <Text style={m.offline}>Offline</Text>}
              <View style={m.links}>
                {props.onNotifications && (
                  <Pressable style={m.link} onPress={() => select(props.onNotifications!)} accessibilityRole="button">
                    <Icon name="settings" color="#e7efb7" />
                    <Text style={m.linkText}>Settings</Text>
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
