import React, {useEffect, useRef, useState} from 'react';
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
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import Svg, {Path} from 'react-native-svg';
import type {MobileAccountRuntime} from './mobile-account';
import {
  DEFAULT_FAVORITE_NOTIFICATION_SETTINGS,
  ensureNotificationPermission,
  favoriteNotificationSettingsEqual,
  type FavoriteNotificationSettings,
} from './notifications-client';

const THRESHOLD_OPTIONS = [7, 8, 9, 10] as const;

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
  const permissionRef = useRef<'checking' | 'granted' | 'denied' | 'settings'>('checking');
  useEffect(() => {
    permissionRef.current = permission;
  }, [permission]);
  const [saved, setSaved] = useState<FavoriteNotificationSettings>(DEFAULT_FAVORITE_NOTIFICATION_SETTINGS);
  const [draft, setDraft] = useState<FavoriteNotificationSettings>(DEFAULT_FAVORITE_NOTIFICATION_SETTINGS);
  const [loading, setLoading] = useState(!!userId);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const editedRef = useRef(false);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => subscription.remove();
  }, [onClose]);

  useEffect(() => {
    let active = true;
    let networkLoaded = false;
    const checkPermission = () => {
      void Notifications.getPermissionsAsync()
        .then((perm) => {
          if (!active) return;
          const previous = permissionRef.current;
          if (perm.granted) {
            setPermission('granted');
            if (previous !== 'granted') void syncDeviceExpoPushToken(account);
          } else if (!perm.canAskAgain) {
            setPermission('settings');
          } else {
            setPermission('denied');
          }
        })
        .catch(() => {
          if (active) setPermission('denied');
        });
    };
    checkPermission();
    const appSub = AppState.addEventListener('change', (next) => {
      if (next === 'active') checkPermission();
    });

    if (!userId) {
      return () => {
        active = false;
        appSub.remove();
      };
    }

    void account.notificationsClient.readCachedSettings(userId).then((cached) => {
      if (!active || networkLoaded || editedRef.current || !cached) return;
      setSaved(cached);
      setDraft(cached);
    });
    void account.notificationsClient
      .getSettings()
      .then((fresh) => {
        networkLoaded = true;
        if (!active) return;
        setSaved(fresh);
        if (!editedRef.current) setDraft(fresh);
        setError('');
      })
      .catch(() => {
        if (active) setError('Offline or unavailable. Showing saved notification settings.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      appSub.remove();
    };
  }, [account, userId]);

  const handleEnableNotifications = async () => {
    setError('');
    setNotice('');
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
        const synced = await syncDeviceExpoPushToken(account);
        setNotice(synced ? 'Notifications turned on.' : 'Notifications allowed on this device.');
      }
    } catch {
      setError('Could not update notification permission.');
    }
  };

  const handleSave = async () => {
    if (!userId || saving || favoriteNotificationSettingsEqual(draft, saved)) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const next = await account.notificationsClient.saveSettings(draft);
      editedRef.current = false;
      setSaved(next);
      setDraft(next);
      setNotice('Settings saved.');
    } catch {
      setError('Could not save your favorite notification settings. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const dirty = !!userId && !favoriteNotificationSettingsEqual(draft, saved);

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
          <Text accessibilityRole="header" style={styles.title}>Notifications</Text>

          <View style={styles.card}>
            <View style={styles.permissionRow}>
              <View style={styles.rowText}>
                <Text style={styles.cardTitle}>Device notifications</Text>
                <Text style={styles.rowDesc}>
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
                  value={draft.enabled}
                  disabled={loading || saving}
                  onValueChange={(value) => {
                    editedRef.current = true;
                    setNotice('');
                    setDraft((current) => ({...current, enabled: value}));
                  }}
                />
              </View>

              {draft.enabled && (
                <View style={styles.indent}>
                  <View style={styles.toggleRow}>
                    <View style={styles.rowText}>
                      <Text style={styles.rowLabel}>Stocked</Text>
                      <Text style={styles.rowDesc}>Confirmed fish deliveries</Text>
                    </View>
                    <ToggleSwitch
                      label="Stocked"
                      value={draft.stocked}
                      disabled={loading || saving}
                      onValueChange={(value) => {
                        editedRef.current = true;
                        setNotice('');
                        setDraft((current) => ({...current, stocked: value}));
                      }}
                    />
                  </View>

                  <View style={styles.subGroup}>
                    <View style={styles.toggleRow}>
                      <View style={styles.rowText}>
                        <Text style={styles.rowLabel}>Current-season prospects</Text>
                        <Text style={styles.rowDesc}>At or above minimum score</Text>
                      </View>
                      <ToggleSwitch
                        label="Current-season prospects"
                        value={draft.prospects}
                        disabled={loading || saving}
                        onValueChange={(value) => {
                          editedRef.current = true;
                          setNotice('');
                          setDraft((current) => ({...current, prospects: value}));
                        }}
                      />
                    </View>
                    {draft.prospects && (
                      <View style={styles.inlineSetting}>
                        <Text style={styles.inlineLabel}>Minimum score</Text>
                        <View style={styles.chipRow}>
                          {THRESHOLD_OPTIONS.map((value) => {
                            const selected = draft.prospectsThreshold === value;
                            const disabled = loading || saving;
                            return (
                              <Pressable
                                key={value}
                                accessibilityRole="radio"
                                accessibilityState={{checked: selected, disabled}}
                                accessibilityLabel={`Minimum score ${value} out of 10`}
                                disabled={disabled}
                                onPress={() => {
                                  editedRef.current = true;
                                  setNotice('');
                                  setDraft((current) => ({...current, prospectsThreshold: value}));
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
                      value={draft.reopened}
                      disabled={loading || saving}
                      onValueChange={(value) => {
                        editedRef.current = true;
                        setNotice('');
                        setDraft((current) => ({...current, reopened: value}));
                      }}
                    />
                  </View>

                  <View style={styles.toggleRow}>
                    <View style={styles.rowText}>
                      <Text style={styles.rowLabel}>Water-quality advisory</Text>
                      <Text style={styles.rowDesc}>New caution or health advisory</Text>
                    </View>
                    <ToggleSwitch
                      label="Water-quality advisory"
                      value={draft.advisory}
                      disabled={loading || saving}
                      onValueChange={(value) => {
                        editedRef.current = true;
                        setNotice('');
                        setDraft((current) => ({...current, advisory: value}));
                      }}
                    />
                  </View>
                </View>
              )}

              <View style={styles.cardActions}>
                {error ? <Text style={styles.error}>{error}</Text> : null}
                {notice ? <Text accessibilityLiveRegion="polite" style={styles.savedNote}>{notice}</Text> : null}
                <Pressable
                  accessibilityRole="button"
                  disabled={!dirty || saving}
                  onPress={() => { void handleSave(); }}
                  style={({pressed}) => [
                    styles.btnPrimary,
                    (!dirty || saving) && styles.btnPrimaryDisabled,
                    pressed && dirty && !saving && styles.pressed,
                  ]}
                >
                  <Text style={[styles.btnPrimaryText, (!dirty || saving) && styles.btnPrimaryDisabledText]}>
                    {saving ? 'Saving…' : 'Save changes'}
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Favorite spots</Text>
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
  indent: {paddingLeft: 12, borderLeftWidth: 2, borderLeftColor: '#294437', gap: 12},
  cardActions: {gap: 10, paddingTop: 14, borderTopWidth: 1, borderTopColor: '#24392f'},
  subGroup: {gap: 8},
  inlineSetting: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap'},
  inlineLabel: {fontSize: 13, color: '#a9bfb2'},
  chipRow: {flexDirection: 'row', gap: 6, flexWrap: 'wrap', maxWidth: '100%', flexShrink: 1},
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
  savedNote: {color: '#bfe8bb', fontSize: 13},
  error: {color: '#f6b6ae', fontSize: 13},
  pressed: {opacity: 0.82},
});
