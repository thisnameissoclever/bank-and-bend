import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  Alert,
  AppState,
  BackHandler,
  Linking,
  Modal,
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
import {MapScoreSpacing as MapScoreSpacingControl} from './MapScoreSpacing';
import type {MapScoreSpacing} from './map-score-spacing';
import {densityMetrics} from './display-density';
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
import {showToast} from './toast';
import {firstFailedCard, leaveDecision, type SaveResults, type SettingsCard} from './unsaved-guard';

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

// Runs `proceed` once any unsaved drafts have been saved or discarded.
export type LeaveGuard = (proceed: () => void) => void;

export function NotificationSettingsScreen({
  account,
  scoreSpacing,
  onScoreSpacingChange,
  backLabel = 'Account & settings',
  onClose,
  leaveGuardRef,
}: {
  account: MobileAccountRuntime;
  scoreSpacing: MapScoreSpacing;
  onScoreSpacingChange: (value: MapScoreSpacing) => Promise<void>;
  backLabel?: string;
  onClose: () => void;
  leaveGuardRef?: React.MutableRefObject<LeaveGuard | null>;
}) {
  const userId = account.getFavorites().userId;
  return (
    <NotificationSettingsInner
      key={userId ?? 'guest'}
      account={account}
      scoreSpacing={scoreSpacing}
      onScoreSpacingChange={onScoreSpacingChange}
      userId={userId}
      backLabel={backLabel}
      onClose={onClose}
      leaveGuardRef={leaveGuardRef}
    />
  );
}

function NotificationSettingsInner({
  account,
  scoreSpacing,
  onScoreSpacingChange,
  userId,
  backLabel,
  onClose,
  leaveGuardRef,
}: {
  account: MobileAccountRuntime;
  scoreSpacing: MapScoreSpacing;
  onScoreSpacingChange: (value: MapScoreSpacing) => Promise<void>;
  userId: string | null;
  backLabel: string;
  onClose: () => void;
  leaveGuardRef?: React.MutableRefObject<LeaveGuard | null>;
}) {
  const [savedSpacing, setSavedSpacing] = useState(scoreSpacing);
  const [draftSpacing, setDraftSpacing] = useState(scoreSpacing);
  const [spacingSaving, setSpacingSaving] = useState(false);
  const [spacingError, setSpacingError] = useState('');
  const spacingEditedRef = useRef(false);

  useEffect(() => {
    setSavedSpacing(scoreSpacing);
    if (!spacingEditedRef.current) setDraftSpacing(scoreSpacing);
  }, [scoreSpacing]);

  const [permission, setPermission] = useState<'checking' | 'granted' | 'denied' | 'settings'>('checking');
  const [permissionError, setPermissionError] = useState('');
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

  const [promptOpen, setPromptOpen] = useState(false);
  const [promptSaving, setPromptSaving] = useState(false);
  const [savingAll, setSavingAll] = useState(false);
  const pendingLeaveRef = useRef<(() => void) | null>(null);
  // Spans all four saves; the per-group flags drop between one save and the next.
  const savingAllRef = useRef(false);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const innerYRef = useRef(0);
  const cardYRef = useRef<Record<SettingsCard, number>>({spacing: 0, refresh: 0, favorites: 0, nearby: 0});

  const permissionRef = useRef<'checking' | 'granted' | 'denied' | 'settings'>('checking');
  const refreshEpochRef = useRef(0);
  const refreshAbortRef = useRef<AbortController | null>(null);
  useEffect(() => {
    permissionRef.current = permission;
  }, [permission]);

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
        setPermissionError('');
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
    setPermissionError('');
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
      setPermissionError('Could not update notification permission.');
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
    if (favLoading || favSaving || refreshSaving || nearbySaving || spacingSaving) return;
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
    if (nearbyLoading || nearbySaving || favSaving || refreshSaving || spacingSaving || locating) return;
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
            favEditedRef.current = false;
            setDraftFav(savedFav);
            setFavError('Allow notifications to enable favorite spot updates.');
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
    if (nearbySettingsEqual(draftNearby, savedNearby)) return true;
    if (nearbySaving || locating) return false;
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
            nearbyEditedRef.current = false;
            setDraftNearby(savedNearby);
            setNearbyError('Allow notifications to enable nearby updates.');
            return false;
          }
        }
        const locOutcome = await ensureLocationForToggle();
        if (locOutcome.permission !== 'granted') {
          nearbyEditedRef.current = false;
          setDraftNearby(savedNearby);
          setNearbyError('Allow location access to enable nearby updates.');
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

  const handleSaveSpacing = async (): Promise<boolean> => {
    if (draftSpacing === savedSpacing) return true;
    setSpacingSaving(true);
    setSpacingError('');
    try {
      await onScoreSpacingChange(draftSpacing);
      spacingEditedRef.current = false;
      setSavedSpacing(draftSpacing);
      return true;
    } catch {
      setSpacingError('Could not save display density. Please try again.');
      return false;
    } finally {
      setSpacingSaving(false);
    }
  };

  const spacingDirty = draftSpacing !== savedSpacing;
  const favDirty = !!userId && !favoriteNotificationSettingsEqual(draftFav, savedFav);
  const nearbyDirty = !nearbySettingsEqual(draftNearby, savedNearby);
  const refreshDirty = draftRefreshMode !== savedRefreshMode;
  const anyDirty = spacingDirty || favDirty || nearbyDirty || refreshDirty;
  const anySaving = savingAll || spacingSaving || favSaving || nearbySaving || refreshSaving;
  const anyNearbyDraftOn = draftNearby.stocked || draftNearby.newSpot || draftNearby.goodSpot;

  const saveDirty = async (): Promise<SettingsCard | null> => {
    savingAllRef.current = true;
    setSavingAll(true);
    try {
      const results: SaveResults = {};
      if (spacingDirty) results.spacing = await handleSaveSpacing();
      if (refreshDirty) results.refresh = await handleSaveRefresh();
      if (favDirty) results.favorites = await handleSaveFavorites();
      if (nearbyDirty) results.nearby = await handleSaveNearby();
      return firstFailedCard(results);
    } finally {
      savingAllRef.current = false;
      setSavingAll(false);
    }
  };

  const scrollToFailure = (failed: SettingsCard) => {
    setTimeout(() => {
      scrollRef.current?.scrollTo({y: innerYRef.current + cardYRef.current[failed], animated: true});
    }, 100);
  };

  const handleSaveAll = async () => {
    if (!anyDirty || anySaving || locating || savingAllRef.current) return;
    const failed = await saveDirty();
    if (failed) scrollToFailure(failed);
    else showToast('Saved!', 'backBar');
  };

  const requestLeave: LeaveGuard = (proceed) => {
    const decision = leaveDecision({dirty: anyDirty, busy: anySaving || locating || savingAllRef.current});
    if (decision === 'proceed') {
      proceed();
    } else if (decision === 'prompt') {
      pendingLeaveRef.current = proceed;
      setPromptOpen(true);
    }
  };

  // Listeners outlive a render, so they reach the current drafts through this ref.
  const requestLeaveRef = useRef(requestLeave);
  useEffect(() => {
    requestLeaveRef.current = requestLeave;
  });
  const guardLeave = useCallback<LeaveGuard>((proceed) => requestLeaveRef.current(proceed), []);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      guardLeave(onClose);
      return true;
    });
    return () => subscription.remove();
  }, [guardLeave, onClose]);

  useEffect(() => {
    if (!leaveGuardRef) return;
    leaveGuardRef.current = guardLeave;
    return () => {
      if (leaveGuardRef.current === guardLeave) leaveGuardRef.current = null;
    };
  }, [guardLeave, leaveGuardRef]);

  const closePrompt = () => {
    pendingLeaveRef.current = null;
    setPromptOpen(false);
  };

  const keepEditing = () => {
    if (!savingAllRef.current) closePrompt();
  };

  const discardAndLeave = () => {
    if (savingAllRef.current) return;
    const proceed = pendingLeaveRef.current;
    closePrompt();
    // Signing in keeps this screen mounted, so the discarded edits must not stay on it.
    favEditedRef.current = false;
    nearbyEditedRef.current = false;
    refreshEditedRef.current = false;
    spacingEditedRef.current = false;
    setDraftSpacing(savedSpacing);
    setSpacingError('');
    setDraftFav(savedFav);
    setDraftNearby(savedNearby);
    setDraftRefreshMode(savedRefreshMode);
    proceed?.();
  };

  const saveAndLeave = async () => {
    if (savingAllRef.current) return;
    setPromptSaving(true);
    const failed = await saveDirty();
    const proceed = pendingLeaveRef.current;
    closePrompt();
    setPromptSaving(false);
    if (failed) {
      scrollToFailure(failed);
      return;
    }
    showToast('Saved!');
    proceed?.();
  };

  const density = densityMetrics[draftSpacing];
  const cardDensity = {padding: density.cardPadding, gap: density.bodyGap};

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={backLabel}
          onPress={() => guardLeave(onClose)}
          style={({pressed}) => [styles.back, pressed && styles.pressed]}
        >
          <BackArrow />
        </Pressable>
        <Text accessibilityRole="header" style={styles.title}>Settings</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{disabled: !anyDirty || anySaving || locating}}
          disabled={!anyDirty || anySaving || locating}
          onPress={() => { void handleSaveAll(); }}
          style={({pressed}) => [styles.headerSave, pressed && styles.pressed]}
        >
          <Text style={[styles.headerSaveText, anyDirty && !anySaving && !locating && styles.headerSaveActive]}>
            {anySaving ? 'Saving…' : 'Save changes'}
          </Text>
        </Pressable>
      </View>

      <ScrollView ref={scrollRef} contentContainerStyle={styles.scroll}>
        <View style={[styles.inner, {gap: density.sectionGap}]} onLayout={(event) => { innerYRef.current = event.nativeEvent.layout.y; }}>
          <View style={[styles.card, cardDensity, {paddingTop: density.settingsTop, paddingHorizontal: density.settingsSide, paddingBottom: density.settingsBottom}]} onLayout={(event) => { cardYRef.current.spacing = event.nativeEvent.layout.y; }}>
            <MapScoreSpacingControl
              value={draftSpacing}
              disabled={anySaving || locating}
              onChange={(value) => { spacingEditedRef.current = value !== savedSpacing; setSpacingError(''); setDraftSpacing(value); }}
            />
            {spacingError ? <Text style={styles.error}>{spacingError}</Text> : null}
          </View>

          <View style={[styles.card, cardDensity]} onLayout={(event) => { cardYRef.current.refresh = event.nativeEvent.layout.y; }}>
            <View style={styles.rowText}>
              <Text style={styles.sectionTitle}>Background refresh</Text>
              <Text style={styles.rowDesc}>Minimum time between checks for new spot data and nearby alerts.</Text>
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


          {permission === 'denied' && (
            <Pressable accessibilityRole="button" onPress={() => { void handleEnableNotifications(); }} style={({pressed}) => [styles.permissionButton, pressed && styles.pressed]}>
              <Text style={styles.permissionButtonText}>Enable notifications on this device</Text>
            </Pressable>
          )}
          {permission === 'settings' && (
            <View style={styles.permissionRow}>
              <Text style={styles.permissionBlocked}>Notifications are off on this device</Text>
              <Pressable accessibilityRole="button" onPress={() => { void Linking.openSettings().catch(() => setPermissionError('Could not open device settings.')); }} style={({pressed}) => [styles.permissionButton, pressed && styles.pressed]}>
                <Text style={styles.permissionButtonText}>Open settings</Text>
              </Pressable>
            </View>
          )}
          {permissionError ? <Text style={styles.error}>{permissionError}</Text> : null}

          {userId ? (
            <View style={[styles.card, cardDensity]} onLayout={(event) => { cardYRef.current.favorites = event.nativeEvent.layout.y; }}>
              <View style={styles.toggleRow}>
                <View style={styles.rowText}>
                  <Text style={styles.sectionTitle}>Favorite spot notifications</Text>
                  <Text style={styles.rowDesc}>Applies across devices on your account</Text>
                </View>
                <ToggleSwitch
                  label="Favorite spot notifications"
                  value={draftFav.enabled}
                  disabled={favLoading || anySaving}
                  onValueChange={(value) => { void toggleFavoriteField('enabled', value); }}
                />
              </View>

              {draftFav.enabled && (
                <View style={[styles.indent, {gap: density.itemGap}]}>
                  <View style={styles.toggleRow}>
                    <View style={styles.rowText}>
                      <Text style={styles.rowLabel}>Stocking alerts</Text>
                      <Text style={styles.rowDesc}>Confirmed fish deliveries at a favorite spot</Text>
                    </View>
                    <ToggleSwitch
                      label="Favorite spot stocking alerts"
                      value={draftFav.stocked}
                      disabled={favLoading || anySaving}
                      onValueChange={(value) => { void toggleFavoriteField('stocked', value); }}
                    />
                  </View>

                  <View style={[styles.subGroup, {gap: density.bodyGap}]}>
                    <View style={styles.toggleRow}>
                      <View style={styles.rowText}>
                        <Text style={styles.rowLabel}>Seasonal score alerts</Text>
                        <Text style={styles.rowDesc}>A favorite spot’s current-season prospects reach your minimum score</Text>
                      </View>
                      <ToggleSwitch
                        label="Favorite spot seasonal score alerts"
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
                                accessibilityLabel={`Favorite spot seasonal score minimum ${value} out of 10`}
                                disabled={disabled}
                                onPress={() => {
                                  favEditedRef.current = true;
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
                      <Text style={styles.rowLabel}>Reopening alerts</Text>
                      <Text style={styles.rowDesc}>A favorite spot reopens</Text>
                    </View>
                    <ToggleSwitch
                      label="Favorite spot reopening alerts"
                      value={draftFav.reopened}
                      disabled={favLoading || anySaving}
                      onValueChange={(value) => { void toggleFavoriteField('reopened', value); }}
                    />
                  </View>

                  <View style={styles.toggleRow}>
                    <View style={styles.rowText}>
                      <Text style={styles.rowLabel}>Water quality alerts</Text>
                      <Text style={styles.rowDesc}>A new caution or health advisory affects a favorite spot</Text>
                    </View>
                    <ToggleSwitch
                      label="Favorite spot water quality alerts"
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
            <View style={[styles.card, cardDensity]}>
              <Text style={styles.sectionTitle}>Favorite spot notifications</Text>
              <Text style={styles.rowDesc}>Sign in to get alerts about your favorite spots.</Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => guardLeave(() => { void account.accountSession.present('login'); })}
                style={({pressed}) => [styles.btnSecondary, pressed && styles.pressed]}
              >
                <Text style={styles.btnSecondaryText}>Sign in</Text>
              </Pressable>
            </View>
          )}

          <View style={[styles.card, cardDensity]} onLayout={(event) => { cardYRef.current.nearby = event.nativeEvent.layout.y; }}>
            <View style={styles.rowText}>
              <Text style={styles.sectionTitle}>Nearby notifications</Text>
              <Text style={styles.rowDesc}>Based on your last location while the app was open.</Text>
              {anyNearbyDraftOn && (hasPosition === false || locating) && (
                <View style={styles.locationRow}>
                  <Text style={styles.rowDesc}>
                    {locating ? 'Reading current location…' : 'No location saved on this device yet.'}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    disabled={locating || anySaving}
                    onPress={() => { void ensureLocationForToggle(); }}
                    style={({pressed}) => [
                      styles.btnSecondary,
                      (locating || anySaving) && styles.switchDisabled,
                      pressed && !locating && !anySaving && styles.pressed,
                    ]}
                  >
                    <Text style={styles.btnSecondaryText}>
                      {locating ? 'Locating…' : 'Use my location'}
                    </Text>
                  </Pressable>
                </View>
              )}
            </View>

            <View style={[styles.subGroup, {gap: density.bodyGap}]}>
              <View style={styles.toggleRow}>
                <View style={styles.rowText}>
                  <Text style={styles.rowLabel}>Nearby stocking alerts</Text>
                  <Text style={styles.rowDesc}>Confirmed fish deliveries near you</Text>
                </View>
                <ToggleSwitch
                  label="Nearby stocking alerts"
                  value={draftNearby.stocked}
                  disabled={nearbyLoading || anySaving || locating}
                  onValueChange={(value) => { void toggleNearbyField('stocked', value); }}
                />
              </View>
              {draftNearby.stocked && (
                <View style={styles.inlineSetting}>
                  <Text style={styles.inlineLabel}>Stocking alert distance</Text>
                  <View style={styles.chipRow}>
                    {STOCKING_DISTANCE_OPTIONS.map((miles) => {
                      const selected = draftNearby.stockedMiles === miles;
                      const disabled = nearbyLoading || anySaving || locating;
                      return (
                        <Pressable
                          key={miles}
                          accessibilityRole="radio"
                          accessibilityState={{checked: selected, disabled}}
                          accessibilityLabel={`Nearby stocking alert distance ${miles} miles`}
                          disabled={disabled}
                          onPress={() => {
                            nearbyEditedRef.current = true;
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

            <View style={[styles.subGroup, {gap: density.bodyGap}]}>
              <View style={styles.toggleRow}>
                <View style={styles.rowText}>
                  <Text style={styles.rowLabel}>New spot alerts</Text>
                  <Text style={styles.rowDesc}>A fishing spot near you is added to the map</Text>
                </View>
                <ToggleSwitch
                  label="Nearby new spot alerts"
                  value={draftNearby.newSpot}
                  disabled={nearbyLoading || anySaving || locating}
                  onValueChange={(value) => { void toggleNearbyField('newSpot', value); }}
                />
              </View>
              {draftNearby.newSpot && (
                <View style={styles.inlineSetting}>
                  <Text style={styles.inlineLabel}>New spot alert distance</Text>
                  <View style={styles.chipRow}>
                    {NEW_SPOT_DISTANCE_OPTIONS.map((miles) => {
                      const selected = draftNearby.newSpotMiles === miles;
                      const disabled = nearbyLoading || anySaving || locating;
                      return (
                        <Pressable
                          key={miles}
                          accessibilityRole="radio"
                          accessibilityState={{checked: selected, disabled}}
                          accessibilityLabel={`Nearby new spot alert distance ${miles} miles`}
                          disabled={disabled}
                          onPress={() => {
                            nearbyEditedRef.current = true;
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

            <View style={[styles.subGroup, {gap: density.bodyGap}]}>
              <View style={styles.toggleRow}>
                <View style={styles.rowText}>
                  <Text style={styles.rowLabel}>Overall fit alerts</Text>
                  <Text style={styles.rowDesc}>A nearby spot reaches your minimum overall fit score</Text>
                </View>
                <ToggleSwitch
                  label="Nearby overall fit alerts"
                  value={draftNearby.goodSpot}
                  disabled={nearbyLoading || anySaving || locating}
                  onValueChange={(value) => { void toggleNearbyField('goodSpot', value); }}
                />
              </View>
              {draftNearby.goodSpot && (
                <View style={[styles.subGroup, {gap: density.bodyGap}]}>
                  <View style={styles.inlineSetting}>
                    <Text style={styles.inlineLabel}>Overall fit alert distance</Text>
                    <View style={styles.chipRow}>
                      {GOOD_SPOT_DISTANCE_OPTIONS.map((miles) => {
                        const selected = draftNearby.goodSpotMiles === miles;
                        const disabled = nearbyLoading || anySaving || locating;
                        return (
                          <Pressable
                            key={miles}
                            accessibilityRole="radio"
                            accessibilityState={{checked: selected, disabled}}
                            accessibilityLabel={`Nearby overall fit alert distance ${miles} miles`}
                            disabled={disabled}
                            onPress={() => {
                              nearbyEditedRef.current = true;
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
                    <Text style={styles.inlineLabel}>Minimum overall fit score</Text>
                    <View style={styles.chipRow}>
                      {THRESHOLD_OPTIONS.map((value) => {
                        const selected = draftNearby.goodSpotThreshold === value;
                        const disabled = nearbyLoading || anySaving || locating;
                        return (
                          <Pressable
                            key={value}
                            accessibilityRole="radio"
                            accessibilityState={{checked: selected, disabled}}
                            accessibilityLabel={`Nearby overall fit minimum score ${value} out of 10`}
                            disabled={disabled}
                            onPress={() => {
                              nearbyEditedRef.current = true;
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



        </View>
      </ScrollView>

      <Modal visible={promptOpen} transparent animationType="fade" onRequestClose={keepEditing}>
        <View style={styles.overlay}>
          <Pressable accessible={false} onPress={keepEditing} style={StyleSheet.absoluteFill} />
          <View accessibilityViewIsModal style={styles.dialog}>
            <Text accessibilityRole="header" style={styles.dialogTitle}>Save changes before leaving?</Text>
            <View style={styles.dialogActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{disabled: promptSaving}}
                disabled={promptSaving}
                onPress={() => { void saveAndLeave(); }}
                style={({pressed}) => [styles.dialogChoice, styles.dialogPrimary, promptSaving && styles.switchDisabled, pressed && styles.pressed]}
              >
                <Text style={styles.dialogPrimaryText}>{promptSaving ? 'Saving…' : 'Save changes'}</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{disabled: promptSaving}}
                disabled={promptSaving}
                onPress={discardAndLeave}
                style={({pressed}) => [styles.dialogChoice, promptSaving && styles.switchDisabled, pressed && styles.pressed]}
              >
                <Text style={styles.dialogChoiceText}>Discard</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{disabled: promptSaving}}
                disabled={promptSaving}
                onPress={keepEditing}
                style={({pressed}) => [styles.dialogKeep, promptSaving && styles.switchDisabled, pressed && styles.pressed]}
              >
                <Text style={styles.dialogChoiceText}>Keep editing</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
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
  back: {width: 44, minHeight: 44, justifyContent: 'center'},
  headerSave: {minHeight: 44, justifyContent: 'center', paddingLeft: 8},
  headerSaveText: {color: '#a7bbae', fontSize: 14, fontWeight: '600'},
  headerSaveActive: {color: '#e7efb7'},
  backText: {color: '#e7efb7', fontSize: 14, fontWeight: '600'},
  scroll: {padding: 16, paddingBottom: 48, alignItems: 'center'},
  inner: {width: '100%', maxWidth: 480, gap: 14},
  title: {flex: 1, fontSize: 20, lineHeight: 25, fontWeight: '700', color: '#eef5f0'},
  permissionButton: {minHeight: 44, paddingHorizontal: 12, borderRadius: 9, borderWidth: 1, borderColor: '#2e4a3d', backgroundColor: '#192c24', justifyContent: 'center', alignItems: 'center'},
  permissionButtonText: {color: '#e7efb7', fontSize: 13, fontWeight: '600'},
  permissionBlocked: {flex: 1, color: '#f4d4a0', fontSize: 14, fontWeight: '700'},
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
  error: {color: '#f6b6ae', fontSize: 13},
  pressed: {opacity: 0.82},
  overlay: {flex: 1, justifyContent: 'center', alignItems: 'center', padding: 16, backgroundColor: 'rgba(5,13,9,0.86)'},
  dialog: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#466953',
    backgroundColor: '#172720',
    paddingTop: 20,
    paddingHorizontal: 20,
    paddingBottom: 12,
    gap: 12,
  },
  dialogTitle: {color: '#eef5f0', fontSize: 19, lineHeight: 24, fontWeight: '700'},
  dialogActions: {gap: 8, marginTop: 4},
  dialogChoice: {
    minHeight: 46,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#466953',
    backgroundColor: '#121e19',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  dialogPrimary: {backgroundColor: '#e7efb7', borderColor: '#e7efb7'},
  dialogPrimaryText: {color: '#142c20', fontSize: 14, fontWeight: '700'},
  dialogChoiceText: {color: '#d9edc3', fontSize: 14, fontWeight: '600'},
  dialogKeep: {minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12},
});
