import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  Alert,
  AppState,
  BackHandler,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import Storage from 'expo-sqlite/kv-store';
import Svg, {Path} from 'react-native-svg';
import {getBackgroundRefreshMode, setBackgroundRefreshMode} from './background-refresh';
import type {MobileAccountRuntime} from './mobile-account';
import {
  clearLastForegroundPosition,
  DEFAULT_NEARBY_NOTIFICATION_SETTINGS,
  ensureForegroundLocationForNearby,
  LAST_KNOWN_MAX_AGE_MS,
  nearbySettingsEqual,
  readForegroundPositionWithFallback,
  readLastForegroundPosition,
  readNearbyNotificationSettings,
  saveLastForegroundPosition,
  saveNearbyNotificationSettings,
  type NearbyNotificationSettings,
} from './nearby-notifications';
import {
  DEFAULT_FAVORITE_NOTIFICATION_SETTINGS,
  ensureNotificationPermission,
  favoriteNotificationSettingsEqual,
  type FavoriteNotificationSettings,
} from './notifications-client';
import {DEFAULT_REFRESH_MINUTES, type RefreshMode} from './refresh-policy';

const THRESHOLD_OPTIONS = [7, 8, 9, 10] as const;
const STOCKING_DISTANCE_OPTIONS = [10, 25, 50] as const;
const NEW_SPOT_DISTANCE_OPTIONS = [10, 25, 50] as const;
const GOOD_SPOT_DISTANCE_OPTIONS = [10, 20, 35] as const;
const REFRESH_CHOICES: ReadonlyArray<{value: RefreshMode; label: string}> = [
  {value: 60, label: 'Every hour'},
  {value: 360, label: 'Every 6 hours'},
  {value: 720, label: 'Every 12 hours'},
  {value: 1440, label: 'Daily'},
  {value: 'manual', label: 'Manual only'},
];

function BackArrow() {
  return (
    <Svg width={16} height={16} viewBox="0 0 20 20" accessibilityElementsHidden importantForAccessibility="no">
      <Path d="M16 10H4M9 5l-5 5 5 5" stroke="#e7efb7" strokeWidth="1.9" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

// Android SwitchCompat scales the thumb over the track so a dark ON thumb vanishes
// against the card background and leaves a cream crescent on the left.
function ToggleSwitch({
  label,
  value,
  disabled,
  onValueChange,
}: {
  label: string;
  value: boolean;
  disabled: boolean;
  onValueChange: (next: boolean) => void;
}) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{checked: value, disabled}}
      accessibilityLabel={label}
      disabled={disabled}
      hitSlop={{top: 11, bottom: 11, left: 8, right: 8}}
      onPress={() => onValueChange(!value)}
      style={[styles.switchTrack, value && styles.switchTrackOn, disabled && styles.switchDisabled]}
    >
      <View style={[styles.switchThumb, value && styles.switchThumbOn]} />
    </Pressable>
  );
}

export async function syncDeviceExpoPushToken(
  account: MobileAccountRuntime,
): Promise<boolean> {
  try {
    const perm = await Notifications.getPermissionsAsync();
    if (!perm.granted) return false;
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('spots', {
        name: 'Spot updates',
        importance: Notifications.AndroidImportance.DEFAULT,
      }).catch(() => {});
    }
    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ??
      (Constants as {easConfig?: {projectId?: string}}).easConfig?.projectId;
    const token = await Notifications.getExpoPushTokenAsync(
      typeof projectId === 'string' && projectId.trim() ? {projectId} : undefined,
    );
    await account.notificationsClient.registerPushToken(token.data);
    return true;
  } catch {
    return false;
  }
}

export function NotificationSettingsScreen({
  account,
  backLabel = 'Account & settings',
  onClose,
}: {
  account: MobileAccountRuntime;
  backLabel?: string;
  onClose: () => void;
}) {
  const userId = account.getFavorites().userId;
  return (
    <NotificationSettingsInner
      key={userId ?? 'guest'}
      account={account}
      userId={userId}
      backLabel={backLabel}
      onClose={onClose}
    />
  );
}

function NotificationSettingsInner({
  account,
  userId,
  backLabel,
  onClose,
}: {
  account: MobileAccountRuntime;
  userId: string | null;
  backLabel: string;
  onClose: () => void;
}) {
  const [permission, setPermission] = useState<'checking' | 'granted' | 'denied' | 'settings'>('checking');
  const [hasPosition, setHasPosition] = useState<boolean | null>(null);
  const [locating, setLocating] = useState(false);

  const [savedFav, setSavedFav] = useState<FavoriteNotificationSettings>(DEFAULT_FAVORITE_NOTIFICATION_SETTINGS);
  const [draftFav, setDraftFav] = useState<FavoriteNotificationSettings>(DEFAULT_FAVORITE_NOTIFICATION_SETTINGS);
  const [favLoading, setFavLoading] = useState(!!userId);
  const [favSaving, setFavSaving] = useState(false);
  const [favError, setFavError] = useState('');
  const favEditedRef = useRef(false);

  const [savedNearby, setSavedNearby] = useState<NearbyNotificationSettings>(DEFAULT_NEARBY_NOTIFICATION_SETTINGS);
  const [draftNearby, setDraftNearby] = useState<NearbyNotificationSettings>(DEFAULT_NEARBY_NOTIFICATION_SETTINGS);
  const [nearbyLoading, setNearbyLoading] = useState(true);
  const [nearbySaving, setNearbySaving] = useState(false);
  const [nearbyError, setNearbyError] = useState('');
  const nearbyEditedRef = useRef(false);

  const [savedRefreshMode, setSavedRefreshMode] = useState<RefreshMode>(DEFAULT_REFRESH_MINUTES);
  const [draftRefreshMode, setDraftRefreshMode] = useState<RefreshMode>(DEFAULT_REFRESH_MINUTES);
  const [refreshSaving, setRefreshSaving] = useState(false);
  const [refreshError, setRefreshError] = useState('');
  const refreshEditedRef = useRef(false);

  const [saveNotice, setSaveNotice] = useState('');

  const permissionRef = useRef<'checking' | 'granted' | 'denied' | 'settings'>('checking');
  const refreshEpochRef = useRef(0);
  const refreshAbortRef = useRef<AbortController | null>(null);
  useEffect(() => {
    permissionRef.current = permission;
  }, [permission]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => subscription.remove();
  }, [onClose]);

  const refreshPermissions = useCallback(async (alive: () => boolean) => {
    const epoch = ++refreshEpochRef.current;
    refreshAbortRef.current?.abort();
    const ac = new AbortController();
    refreshAbortRef.current = ac;
    const current = () => alive() && refreshEpochRef.current === epoch;
    try {
      const perm = await Notifications.getPermissionsAsync();
      if (!current()) return;
      const previous = permissionRef.current;
      if (perm.granted) {
        setPermission('granted');
        if (previous !== 'granted') {
          void syncDeviceExpoPushToken(account);
        }
      } else if (!perm.canAskAgain) {
        setPermission('settings');
      } else {
        setPermission('denied');
      }
    } catch {
      if (current()) setPermission('denied');
    }

    try {
      const locPerm = await Location.getForegroundPermissionsAsync();
      if (!current()) return;
      if (!locPerm.granted) {
        await clearLastForegroundPosition(Storage);
        if (current()) setHasPosition(false);
        return;
      }
      const existing = await readLastForegroundPosition(Storage);
      if (!current()) return;
      if (existing) {
        setHasPosition(true);
        return;
      }
      try {
        const point = await readForegroundPositionWithFallback({
          getCurrentPosition: () => Location.getCurrentPositionAsync({accuracy: Location.Accuracy.Balanced}),
          getLastKnownPosition: () => Location.getLastKnownPositionAsync({maxAge: LAST_KNOWN_MAX_AGE_MS}),
          signal: ac.signal,
        });
        if (!current()) return;
        const saved = await saveLastForegroundPosition(Storage, point);
        if (current()) setHasPosition(saved);
      } catch {
        if (current()) setHasPosition(false);
      }
    } catch {
      if (current()) setHasPosition(false);
    }
  }, [account]);

  useEffect(() => {
    let active = true;
    let networkLoaded = false;
    const isAlive = () => active;

    queueMicrotask(() => {
      if (active) void refreshPermissions(isAlive);
    });

    const appSub = AppState.addEventListener('change', (next) => {
      if (next === 'active') {
        void refreshPermissions(isAlive);
      }
    });

    void readNearbyNotificationSettings(Storage)
      .then((settings) => {
        if (!active || nearbyEditedRef.current) return;
        setSavedNearby(settings);
        setDraftNearby(settings);
      })
      .finally(() => {
        if (active) setNearbyLoading(false);
      });

    void getBackgroundRefreshMode()
      .then((mode) => {
        if (!active) return;
        setSavedRefreshMode(mode);
        if (!refreshEditedRef.current) setDraftRefreshMode(mode);
      })
      .catch(() => {});

    if (!userId) {
      return () => {
        active = false;
        refreshEpochRef.current++;
        refreshAbortRef.current?.abort();
        appSub.remove();
      };
    }

    void account.notificationsClient.readCachedSettings(userId).then((cached) => {
      if (!active || networkLoaded || favEditedRef.current || !cached) return;
      setSavedFav(cached);
      setDraftFav(cached);
    });
    void account.notificationsClient
      .getSettings()
      .then((fresh) => {
        networkLoaded = true;
        if (!active) return;
        setSavedFav(fresh);
        if (!favEditedRef.current) setDraftFav(fresh);
        setFavError('');
      })
      .catch(() => {
        if (active) setFavError('Offline or unavailable. Showing saved notification settings.');
      })
      .finally(() => {
        if (active) setFavLoading(false);
      });
    return () => {
      active = false;
      refreshEpochRef.current++;
      refreshAbortRef.current?.abort();
      appSub.remove();
    };
  }, [account, refreshPermissions, userId]);

  const handleEnableNotifications = async () => {
    setFavError('');
    setNearbyError('');
    try {
      const outcome = await ensureNotificationPermission({
        getPermission: () => Notifications.getPermissionsAsync(),
        requestPermission: () => Notifications.requestPermissionsAsync(),
        promptOpenSettings: () => {
          Alert.alert(
            'Notifications unavailable',
            'Allow notifications in Settings.',
            [
              {text: 'Cancel', style: 'cancel'},
              {
                text: 'Open Settings',
                onPress: () => {
                  void Linking.openSettings().catch(() => {
                    Alert.alert('Settings unavailable', 'Open your device settings to allow notifications.');
                  });
                },
              },
            ],
            {cancelable: true},
          );
        },
      });
      setPermission(outcome);
      if (outcome === 'granted') {
        await syncDeviceExpoPushToken(account);
      }
      return outcome;
    } catch {
      setNearbyError('Could not update notification permission.');
      return 'denied' as const;
    }
  };

  const ensureLocationForToggle = async () => {
    refreshEpochRef.current++;
    refreshAbortRef.current?.abort();
    setLocating(true);
    setNearbyError('');
    try {
      const result = await ensureForegroundLocationForNearby({
        getPermission: () => Location.getForegroundPermissionsAsync(),
        requestPermission: () => Location.requestForegroundPermissionsAsync(),
        hasSavedPosition: async () => (await readLastForegroundPosition(Storage)) !== null,
        readPosition: () => readForegroundPositionWithFallback({
          getCurrentPosition: () => Location.getCurrentPositionAsync({accuracy: Location.Accuracy.Balanced}),
          getLastKnownPosition: () => Location.getLastKnownPositionAsync({maxAge: LAST_KNOWN_MAX_AGE_MS}),
        }),
        savePosition: (point) => saveLastForegroundPosition(Storage, point),
        promptOpenSettings: () => {
          Alert.alert(
            'Location unavailable',
            'Allow location access in Settings.',
            [
              {text: 'Cancel', style: 'cancel'},
              {
                text: 'Open Settings',
                onPress: () => {
                  void Linking.openSettings().catch(() => {
                    Alert.alert('Settings unavailable', 'Open your device settings to allow location access.');
                  });
                },
              },
            ],
            {cancelable: true},
          );
        },
      });
      setHasPosition(result.hasPosition);
      return result;
    } catch {
      setHasPosition(false);
      return {permission: 'denied' as const, hasPosition: false};
    } finally {
      setLocating(false);
    }
  };

  const toggleFavoriteField = async (
    field: 'enabled' | 'stocked' | 'prospects' | 'reopened' | 'advisory',
    nextValue: boolean,
  ) => {
    if (favLoading || favSaving || refreshSaving || nearbySaving) return;
    setSaveNotice('');
    if (nextValue) {
      const outcome = permission === 'granted' ? 'granted' : await handleEnableNotifications();
      if (outcome !== 'granted') return;
    }
    favEditedRef.current = true;
    setDraftFav((current) => ({...current, [field]: nextValue}));
  };

  const toggleNearbyField = async (
    field: 'stocked' | 'newSpot' | 'goodSpot',
    nextValue: boolean,
  ) => {
    if (nearbyLoading || nearbySaving || favSaving || refreshSaving || locating) return;
    setSaveNotice('');
    setNearbyError('');
    if (nextValue) {
      const notifOutcome = permission === 'granted' ? 'granted' : await handleEnableNotifications();
      if (notifOutcome !== 'granted') return;
      const locOutcome = await ensureLocationForToggle();
      if (locOutcome.permission !== 'granted') return;
    }
    nearbyEditedRef.current = true;
    setDraftNearby((current) => ({...current, [field]: nextValue}));
  };

  const handleSaveFavorites = async (): Promise<boolean> => {
    if (!userId || favSaving || favoriteNotificationSettingsEqual(draftFav, savedFav)) return true;
    setFavSaving(true);
    setFavError('');
    try {
      const enablesNewFavorite =
        (draftFav.enabled && !savedFav.enabled) ||
        (draftFav.enabled &&
          ((draftFav.stocked && !savedFav.stocked) ||
            (draftFav.prospects && !savedFav.prospects) ||
            (draftFav.reopened && !savedFav.reopened) ||
            (draftFav.advisory && !savedFav.advisory)));
      if (enablesNewFavorite) {
        const currentPerm = await Notifications.getPermissionsAsync().catch(() => ({granted: false, canAskAgain: true}));
        if (!currentPerm.granted) {
          const outcome = await handleEnableNotifications();
          if (outcome !== 'granted') {
            setDraftFav((current) => ({
              ...current,
              enabled: current.enabled && savedFav.enabled,
              stocked: current.stocked && savedFav.stocked,
              prospects: current.prospects && savedFav.prospects,
              reopened: current.reopened && savedFav.reopened,
              advisory: current.advisory && savedFav.advisory,
            }));
            return false;
          }
        }
      }
      const next = await account.notificationsClient.saveSettings(draftFav);
      favEditedRef.current = false;
      setSavedFav(next);
      setDraftFav(next);
      return true;
    } catch {
      setFavError('Could not save your favorite notification settings. Please try again.');
      return false;
    } finally {
      setFavSaving(false);
    }
  };

  const handleSaveNearby = async (): Promise<boolean> => {
    if (nearbySaving || locating || nearbySettingsEqual(draftNearby, savedNearby)) return true;
    setNearbySaving(true);
    setNearbyError('');
    try {
      const enablesNewNearby =
        (draftNearby.stocked && !savedNearby.stocked) ||
        (draftNearby.newSpot && !savedNearby.newSpot) ||
        (draftNearby.goodSpot && !savedNearby.goodSpot);
      if (enablesNewNearby) {
        const currentNotif = await Notifications.getPermissionsAsync().catch(() => ({granted: false, canAskAgain: true}));
        if (!currentNotif.granted) {
          const outcome = await handleEnableNotifications();
          if (outcome !== 'granted') {
            setDraftNearby((current) => ({
              ...current,
              stocked: current.stocked && savedNearby.stocked,
              newSpot: current.newSpot && savedNearby.newSpot,
              goodSpot: current.goodSpot && savedNearby.goodSpot,
            }));
            return false;
          }
        }
        const locOutcome = await ensureLocationForToggle();
        if (locOutcome.permission !== 'granted') {
          setDraftNearby((current) => ({
            ...current,
            stocked: current.stocked && savedNearby.stocked,
            newSpot: current.newSpot && savedNearby.newSpot,
            goodSpot: current.goodSpot && savedNearby.goodSpot,
          }));
          return false;
        }
      }
      const next = await saveNearbyNotificationSettings(Storage, draftNearby);
      nearbyEditedRef.current = false;
      setSavedNearby(next);
      setDraftNearby(next);
      return true;
    } catch {
      setNearbyError('Could not save nearby notification settings. Please try again.');
      return false;
    } finally {
      setNearbySaving(false);
    }
  };

  const handleSaveRefresh = async (): Promise<boolean> => {
    if (refreshSaving || draftRefreshMode === savedRefreshMode) return true;
    setRefreshSaving(true);
    setRefreshError('');
    try {
      const result = await setBackgroundRefreshMode(draftRefreshMode);
      if (result.status === 'error') {
        setRefreshError('Could not update background refresh schedule.');
        return false;
      }
      refreshEditedRef.current = false;
      setSavedRefreshMode(draftRefreshMode);
      return true;
    } catch {
      setRefreshError('Could not update background refresh schedule.');
      return false;
    } finally {
      setRefreshSaving(false);
    }
  };

  const favDirty = !!userId && !favoriteNotificationSettingsEqual(draftFav, savedFav);
  const nearbyDirty = !nearbySettingsEqual(draftNearby, savedNearby);
  const refreshDirty = draftRefreshMode !== savedRefreshMode;
  const anyDirty = favDirty || nearbyDirty || refreshDirty;
  const anySaving = favSaving || nearbySaving || refreshSaving;
  const anyNearbyDraftOn = draftNearby.stocked || draftNearby.newSpot || draftNearby.goodSpot;

  const handleSaveAll = async () => {
    if (!anyDirty || anySaving || locating) return;
    setSaveNotice('');
    let allOk = true;
    if (favDirty) {
      allOk = (await handleSaveFavorites()) && allOk;
    }
    if (nearbyDirty) {
      allOk = (await handleSaveNearby()) && allOk;
    }
    if (refreshDirty) {
      allOk = (await handleSaveRefresh()) && allOk;
    }
    if (allOk) {
      setSaveNotice('Settings saved.');
    }
  };

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          onPress={onClose}
          style={({pressed}) => [styles.back, pressed && styles.pressed]}
        >
          <BackArrow />
          <Text style={styles.backText}>{backLabel}</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.inner}>
          <Text accessibilityRole="header" style={styles.title}>Notifications &amp; refresh</Text>

          <View style={styles.card}>
            <View style={styles.permissionRow}>
              <View style={styles.rowText}>
                <Text style={styles.cardTitle}>Device notifications</Text>
                <Text style={[styles.rowDesc, permission === 'settings' && styles.warningText]}>
                  {permission === 'granted'
                    ? 'Allowed on this device'
                    : permission === 'settings'
                      ? 'Blocked in device settings'
                      : permission === 'checking'
                        ? 'Checking permission'
                        : 'Turned off on this device'}
                </Text>
              </View>
              {permission !== 'granted' && permission !== 'checking' && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => { void handleEnableNotifications(); }}
                  style={({pressed}) => [styles.btnSecondary, pressed && styles.pressed]}
                >
                  <Text style={styles.btnSecondaryText}>
                    {permission === 'settings' ? 'Open Settings' : 'Enable'}
                  </Text>
                </Pressable>
              )}
            </View>
          </View>

          {userId ? (
            <View style={styles.card}>
              <View style={styles.toggleRow}>
                <View style={styles.rowText}>
                  <Text style={styles.sectionTitle}>Favorite spots</Text>
                  <Text style={styles.rowDesc}>Applies to your account across devices</Text>
                </View>
                <ToggleSwitch
                  label="Favorite notifications"
                  value={draftFav.enabled}
                  disabled={favLoading || anySaving}
                  onValueChange={(value) => { void toggleFavoriteField('enabled', value); }}
                />
              </View>

              {draftFav.enabled && (
                <View style={styles.indent}>
                  <View style={styles.toggleRow}>
                    <View style={styles.rowText}>
                      <Text style={styles.rowLabel}>Stocked</Text>
                      <Text style={styles.rowDesc}>Confirmed fish deliveries</Text>
                    </View>
                    <ToggleSwitch
                      label="Stocked"
                      value={draftFav.stocked}
                      disabled={favLoading || anySaving}
                      onValueChange={(value) => { void toggleFavoriteField('stocked', value); }}
                    />
                  </View>

                  <View style={styles.subGroup}>
                    <View style={styles.toggleRow}>
                      <View style={styles.rowText}>
                        <Text style={styles.rowLabel}>Current-season prospects</Text>
                        <Text style={styles.rowDesc}>Score reaches minimum</Text>
                      </View>
                      <ToggleSwitch
                        label="Current-season prospects"
                        value={draftFav.prospects}
                        disabled={favLoading || anySaving}
                        onValueChange={(value) => { void toggleFavoriteField('prospects', value); }}
                      />
                    </View>
                    {draftFav.prospects && (
                      <View style={styles.inlineSetting}>
                        <Text style={styles.inlineLabel}>Minimum score</Text>
                        <View style={styles.chipRow}>
                          {THRESHOLD_OPTIONS.map((value) => {
                            const selected = draftFav.prospectsThreshold === value;
                            const disabled = favLoading || anySaving;
                            return (
                              <Pressable
                                key={value}
                                accessibilityRole="radio"
                                accessibilityState={{checked: selected, disabled}}
                                accessibilityLabel={`Minimum score ${value} out of 10`}
                                disabled={disabled}
                                onPress={() => {
                                  favEditedRef.current = true;
                                  setSaveNotice('');
                                  setDraftFav((current) => ({...current, prospectsThreshold: value}));
                                }}
                                style={[styles.chip, selected && styles.chipSelected]}
                              >
                                <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                                  {value} / 10
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      </View>
                    )}
                  </View>

                  <View style={styles.toggleRow}>
                    <View style={styles.rowText}>
                      <Text style={styles.rowLabel}>Reopens</Text>
                      <Text style={styles.rowDesc}>Spot changes from closed to open</Text>
                    </View>
                    <ToggleSwitch
                      label="Reopens"
                      value={draftFav.reopened}
                      disabled={favLoading || anySaving}
                      onValueChange={(value) => { void toggleFavoriteField('reopened', value); }}
                    />
                  </View>

                  <View style={styles.toggleRow}>
                    <View style={styles.rowText}>
                      <Text style={styles.rowLabel}>Water-quality advisory</Text>
                      <Text style={styles.rowDesc}>New caution or health advisory</Text>
                    </View>
                    <ToggleSwitch
                      label="Water-quality advisory"
                      value={draftFav.advisory}
                      disabled={favLoading || anySaving}
                      onValueChange={(value) => { void toggleFavoriteField('advisory', value); }}
                    />
                  </View>
                </View>
              )}

              {favError ? <Text style={styles.error}>{favError}</Text> : null}
            </View>
          ) : (
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Favorite spots</Text>
              <Text style={styles.rowDesc}>Sign in to receive updates when a favorite spot changes.</Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => { void account.accountSession.present('login'); }}
                style={({pressed}) => [styles.btnSecondary, pressed && styles.pressed]}
              >
                <Text style={styles.btnSecondaryText}>Sign in</Text>
              </Pressable>
            </View>
          )}

          <View style={styles.card}>
            <View style={styles.rowText}>
              <Text style={styles.sectionTitle}>Nearby notifications</Text>
              <Text style={styles.rowDesc}>Checked on this phone using your last location seen while open.</Text>
              {anyNearbyDraftOn && (hasPosition === false || locating) && (
                <View style={styles.locationRow}>
                  <Text style={styles.rowDesc}>
                    {locating ? 'Reading current location…' : 'No location saved on this phone yet.'}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    disabled={locating}
                    onPress={() => { void ensureLocationForToggle(); }}
                    style={({pressed}) => [styles.btnSecondary, pressed && styles.pressed]}
                  >
                    <Text style={styles.btnSecondaryText}>
                      {locating ? 'Locating…' : 'Use my location'}
                    </Text>
                  </Pressable>
                </View>
              )}
            </View>

            <View style={styles.subGroup}>
              <View style={styles.toggleRow}>
                <View style={styles.rowText}>
                  <Text style={styles.rowLabel}>Stocking nearby</Text>
                  <Text style={styles.rowDesc}>Confirmed fish deliveries</Text>
                </View>
                <ToggleSwitch
                  label="Stocking nearby"
                  value={draftNearby.stocked}
                  disabled={nearbyLoading || anySaving || locating}
                  onValueChange={(value) => { void toggleNearbyField('stocked', value); }}
                />
              </View>
              {draftNearby.stocked && (
                <View style={styles.inlineSetting}>
                  <Text style={styles.inlineLabel}>Stocking distance</Text>
                  <View style={styles.chipRow}>
                    {STOCKING_DISTANCE_OPTIONS.map((miles) => {
                      const selected = draftNearby.stockedMiles === miles;
                      const disabled = nearbyLoading || anySaving || locating;
                      return (
                        <Pressable
                          key={miles}
                          accessibilityRole="radio"
                          accessibilityState={{checked: selected, disabled}}
                          accessibilityLabel={`Stocking distance ${miles} miles`}
                          disabled={disabled}
                          onPress={() => {
                            nearbyEditedRef.current = true;
                            setSaveNotice('');
                            setDraftNearby((current) => ({...current, stockedMiles: miles}));
                          }}
                          style={[styles.chip, selected && styles.chipSelected]}
                        >
                          <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{miles} mi</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              )}
            </View>

            <View style={styles.divider} />

            <View style={styles.subGroup}>
              <View style={styles.toggleRow}>
                <View style={styles.rowText}>
                  <Text style={styles.rowLabel}>New spot nearby</Text>
                  <Text style={styles.rowDesc}>Newly added fishing access</Text>
                </View>
                <ToggleSwitch
                  label="New spot nearby"
                  value={draftNearby.newSpot}
                  disabled={nearbyLoading || anySaving || locating}
                  onValueChange={(value) => { void toggleNearbyField('newSpot', value); }}
                />
              </View>
              {draftNearby.newSpot && (
                <View style={styles.inlineSetting}>
                  <Text style={styles.inlineLabel}>New spot distance</Text>
                  <View style={styles.chipRow}>
                    {NEW_SPOT_DISTANCE_OPTIONS.map((miles) => {
                      const selected = draftNearby.newSpotMiles === miles;
                      const disabled = nearbyLoading || anySaving || locating;
                      return (
                        <Pressable
                          key={miles}
                          accessibilityRole="radio"
                          accessibilityState={{checked: selected, disabled}}
                          accessibilityLabel={`New spot distance ${miles} miles`}
                          disabled={disabled}
                          onPress={() => {
                            nearbyEditedRef.current = true;
                            setSaveNotice('');
                            setDraftNearby((current) => ({...current, newSpotMiles: miles}));
                          }}
                          style={[styles.chip, selected && styles.chipSelected]}
                        >
                          <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{miles} mi</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              )}
            </View>

            <View style={styles.divider} />

            <View style={styles.subGroup}>
              <View style={styles.toggleRow}>
                <View style={styles.rowText}>
                  <Text style={styles.rowLabel}>Good spot nearby</Text>
                  <Text style={styles.rowDesc}>Overall fit reaches minimum</Text>
                </View>
                <ToggleSwitch
                  label="Good spot nearby"
                  value={draftNearby.goodSpot}
                  disabled={nearbyLoading || anySaving || locating}
                  onValueChange={(value) => { void toggleNearbyField('goodSpot', value); }}
                />
              </View>
              {draftNearby.goodSpot && (
                <View style={styles.subGroup}>
                  <View style={styles.inlineSetting}>
                    <Text style={styles.inlineLabel}>Good spot distance</Text>
                    <View style={styles.chipRow}>
                      {GOOD_SPOT_DISTANCE_OPTIONS.map((miles) => {
                        const selected = draftNearby.goodSpotMiles === miles;
                        const disabled = nearbyLoading || anySaving || locating;
                        return (
                          <Pressable
                            key={miles}
                            accessibilityRole="radio"
                            accessibilityState={{checked: selected, disabled}}
                            accessibilityLabel={`Good spot distance ${miles} miles`}
                            disabled={disabled}
                            onPress={() => {
                              nearbyEditedRef.current = true;
                              setSaveNotice('');
                              setDraftNearby((current) => ({...current, goodSpotMiles: miles}));
                            }}
                            style={[styles.chip, selected && styles.chipSelected]}
                          >
                            <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{miles} mi</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                  <View style={styles.inlineSetting}>
                    <Text style={styles.inlineLabel}>Minimum score</Text>
                    <View style={styles.chipRow}>
                      {THRESHOLD_OPTIONS.map((value) => {
                        const selected = draftNearby.goodSpotThreshold === value;
                        const disabled = nearbyLoading || anySaving || locating;
                        return (
                          <Pressable
                            key={value}
                            accessibilityRole="radio"
                            accessibilityState={{checked: selected, disabled}}
                            accessibilityLabel={`Good spot minimum score ${value} out of 10`}
                            disabled={disabled}
                            onPress={() => {
                              nearbyEditedRef.current = true;
                              setSaveNotice('');
                              setDraftNearby((current) => ({...current, goodSpotThreshold: value}));
                            }}
                            style={[styles.chip, selected && styles.chipSelected]}
                          >
                            <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                              {value} / 10
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                </View>
              )}
            </View>

            {nearbyError ? <Text style={styles.error}>{nearbyError}</Text> : null}
          </View>

          <View style={styles.card}>
            <View style={styles.rowText}>
              <Text style={styles.sectionTitle}>Background refresh</Text>
              <Text style={styles.rowDesc}>Minimum interval for offline data and nearby checks</Text>
            </View>
            <View style={styles.chipRowWrap}>
              {REFRESH_CHOICES.map((choice) => {
                const selected = draftRefreshMode === choice.value;
                return (
                  <Pressable
                    key={String(choice.value)}
                    accessibilityRole="radio"
                    accessibilityState={{checked: selected, disabled: anySaving}}
                    disabled={anySaving}
                    onPress={() => {
                      refreshEditedRef.current = true;
                      setSaveNotice('');
                      setRefreshError('');
                      setDraftRefreshMode(choice.value);
                    }}
                    style={[styles.chip, selected && styles.chipSelected]}
                  >
                    <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{choice.label}</Text>
                  </Pressable>
                );
              })}
            </View>
            {refreshError ? <Text style={styles.error}>{refreshError}</Text> : null}
          </View>

          {saveNotice ? <Text accessibilityLiveRegion="polite" style={styles.savedNote}>{saveNotice}</Text> : null}
          <Pressable
            accessibilityRole="button"
            disabled={!anyDirty || anySaving || locating}
            onPress={() => { void handleSaveAll(); }}
            style={({pressed}) => [
              styles.btnPrimary,
              (!anyDirty || anySaving || locating) && styles.btnPrimaryDisabled,
              pressed && anyDirty && !anySaving && !locating && styles.pressed,
            ]}
          >
            <Text
              style={[
                styles.btnPrimaryText,
                (!anyDirty || anySaving || locating) && styles.btnPrimaryDisabledText,
                anySaving && styles.btnSavingText,
              ]}
            >
              {anySaving ? 'Saving…' : 'Save changes'}
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: '#0c1b16'},
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: '#10261e',
    borderBottomWidth: 1,
    borderBottomColor: '#244035',
  },
  back: {minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingRight: 8},
  backText: {color: '#e7efb7', fontSize: 14, fontWeight: '600'},
  scroll: {padding: 16, paddingBottom: 48, alignItems: 'center'},
  inner: {width: '100%', maxWidth: 480, gap: 14},
  title: {fontSize: 24, lineHeight: 29, fontWeight: '700', color: '#e7efb7'},
  card: {
    backgroundColor: '#121e19',
    borderWidth: 1,
    borderColor: '#2e4a3d',
    borderRadius: 12,
    padding: 16,
    gap: 12,
  },
  cardTitle: {fontSize: 16, fontWeight: '700', color: '#eef5f0'},
  sectionTitle: {fontSize: 16, fontWeight: '700', color: '#e7efb7'},
  permissionRow: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap'},
  locationRow: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', marginTop: 6},
  toggleRow: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 32},
  switchTrack: {
    width: 46,
    height: 26,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: '#3c594b',
    backgroundColor: '#263c32',
    padding: 2,
    justifyContent: 'center',
    flexShrink: 0,
  },
  switchTrackOn: {backgroundColor: '#e7efb7', borderColor: '#e7efb7'},
  switchThumb: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#eef5f0',
    alignSelf: 'flex-start',
  },
  switchThumbOn: {backgroundColor: '#142c20', alignSelf: 'flex-end'},
  switchDisabled: {opacity: 0.55},
  rowText: {flex: 1, gap: 2},
  rowLabel: {fontSize: 14, fontWeight: '600', color: '#eef5f0'},
  rowDesc: {fontSize: 12, color: '#a9bfb2', lineHeight: 17},
  warningText: {fontSize: 12, color: '#f3d29b', lineHeight: 17},
  indent: {paddingLeft: 12, borderLeftWidth: 2, borderLeftColor: '#294437', gap: 12},
  divider: {height: 1, backgroundColor: '#22382e'},
  cardActions: {gap: 10, paddingTop: 14, borderTopWidth: 1, borderTopColor: '#24392f'},
  subGroup: {gap: 8},
  inlineSetting: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap'},
  inlineLabel: {fontSize: 13, color: '#a9bfb2'},
  chipRow: {flexDirection: 'row', gap: 6, flexWrap: 'wrap', maxWidth: '100%', flexShrink: 1},
  chipRowWrap: {flexDirection: 'row', gap: 8, flexWrap: 'wrap', maxWidth: '100%', flexShrink: 1},
  chip: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#2e4a3d',
    backgroundColor: '#0d1713',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipSelected: {backgroundColor: '#e7efb7', borderColor: '#e7efb7'},
  chipText: {color: '#eef5f0', fontSize: 13, fontWeight: '600'},
  chipTextSelected: {color: '#142c20'},
  btnSecondary: {
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#2e4a3d',
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnSecondaryText: {color: '#eef5f0', fontSize: 13, fontWeight: '600'},
  btnPrimary: {
    minHeight: 46,
    width: '100%',
    borderRadius: 10,
    backgroundColor: '#e7efb7',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  btnPrimaryDisabled: {backgroundColor: '#15241e', borderWidth: 1, borderColor: '#243a30'},
  btnPrimaryText: {color: '#142c20', fontSize: 15, fontWeight: '700'},
  btnPrimaryDisabledText: {color: '#6e8778', fontSize: 14, fontWeight: '600'},
  btnSavingText: {color: '#c6d8ce'},
  savedNote: {color: '#bfe8bb', fontSize: 13},
  error: {color: '#f6b6ae', fontSize: 13},
  pressed: {opacity: 0.82},
});
