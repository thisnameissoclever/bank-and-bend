import React, {useEffect, useRef, useState} from 'react';
import {
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Svg, {Path} from 'react-native-svg';
import {SCORE_LABELS, type ScoreKey, type ScoreWeights} from '@bank-and-bend/core/model';
import {Logo} from './ExploreIcons';
import {
  AccountSettingsError,
  equalWeights,
  type WeightSnapshot,
} from './account-settings-client';
import {gestureIntent} from './filter-draft';
import type {MobileAccountRuntime} from './mobile-account';
import {NotificationSettingsScreen, type LeaveGuard} from './NotificationSettingsScreen';
import {MapScoreSpacing} from './MapScoreSpacing';
import type {MapScoreSpacing as Spacing} from './map-score-spacing';

const ORDERED_KEYS: ScoreKey[] = [
  'seasonalProspects',
  'seclusion',
  'bankQuantity',
  'accessEase',
  'scenery',
  'bankQuality',
  'waterManageability',
  'evidence',
];
const PRIVACY_URL = 'https://bankandbend.com/privacy';
const THUMB_SIZE = 18;
const THUMB_RADIUS = THUMB_SIZE / 2;

type Fields = Record<ScoreKey, string>;
const toFields = (weights: ScoreWeights): Fields =>
  Object.fromEntries(ORDERED_KEYS.map((key) => [key, String(weights[key])])) as Fields;
const isWholeNumber = (raw: string) => /^\d+$/.test(raw) && Number(raw) <= 100;

function BackArrow() {
  return (
    <Svg width={16} height={16} viewBox="0 0 20 20" accessibilityElementsHidden importantForAccessibility="no">
      <Path d="M16 10H4M9 5l-5 5 5 5" stroke="#e7efb7" strokeWidth="1.9" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function WeightSlider({
  label,
  value,
  disabled,
  onChange,
  onDragChange,
}: {
  label: string;
  value: number;
  disabled: boolean;
  onChange: (next: number) => void;
  onDragChange?: (dragging: boolean) => void;
}) {
  const widthRef = useRef(1);
  const gesture = useRef<{x: number; y: number; state: 'pending' | 'drag' | 'canceled'}>({x: 0, y: 0, state: 'canceled'});

  const valueFromX = (x: number) => {
    const usable = Math.max(1, widthRef.current - THUMB_SIZE);
    const ratio = Math.max(0, Math.min(1, (x - THUMB_RADIUS) / usable));
    return Math.round(ratio * 100);
  };
  const intent = (x: number, y: number) => gestureIntent(x - gesture.current.x, y - gesture.current.y);
  const endDrag = () => {
    if (gesture.current.state === 'drag') onDragChange?.(false);
    gesture.current.state = 'canceled';
  };

  const clamped = Math.max(0, Math.min(100, value));
  return (
    <View
      style={styles.sliderHit}
      onLayout={(event) => {
        widthRef.current = Math.max(1, event.nativeEvent.layout.width);
      }}
      onTouchStart={(event) => {
        if (disabled) return;
        gesture.current = {x: event.nativeEvent.pageX, y: event.nativeEvent.pageY, state: 'pending'};
      }}
      onTouchMove={(event) => {
        if (
          gesture.current.state === 'pending' &&
          intent(event.nativeEvent.pageX, event.nativeEvent.pageY) === 'vertical'
        ) {
          gesture.current.state = 'canceled';
        }
      }}
      onTouchEnd={(event) => {
        if (
          !disabled &&
          gesture.current.state === 'pending' &&
          intent(event.nativeEvent.pageX, event.nativeEvent.pageY) === 'tap'
        ) {
          onChange(valueFromX(event.nativeEvent.locationX));
        }
        if (gesture.current.state === 'pending') gesture.current.state = 'canceled';
      }}
      onTouchCancel={endDrag}
      onMoveShouldSetResponder={(event) =>
        !disabled &&
        gesture.current.state === 'pending' &&
        intent(event.nativeEvent.pageX, event.nativeEvent.pageY) === 'horizontal'
      }
      onResponderTerminationRequest={() => false}
      onResponderGrant={(event) => {
        gesture.current.state = 'drag';
        onDragChange?.(true);
        onChange(valueFromX(event.nativeEvent.locationX));
      }}
      onResponderMove={(event) => {
        if (gesture.current.state === 'drag') onChange(valueFromX(event.nativeEvent.locationX));
      }}
      onResponderRelease={endDrag}
      onResponderTerminate={endDrag}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={`${label} slider`}
      accessibilityState={{disabled}}
      accessibilityValue={{min: 0, max: 100, now: clamped}}
      onAccessibilityAction={(event) => {
        if (disabled) return;
        if (event.nativeEvent.actionName === 'increment') onChange(Math.min(100, clamped + 5));
        if (event.nativeEvent.actionName === 'decrement') onChange(Math.max(0, clamped - 5));
      }}
      accessibilityActions={[
        {name: 'increment', label: 'Increase'},
        {name: 'decrement', label: 'Decrease'},
      ]}
    >
      <View style={styles.weightTrack} pointerEvents="none">
        {clamped > 0 && <View style={[styles.weightFill, {width: `${clamped}%`}]} />}
        <View style={[styles.weightThumb, {left: `${clamped}%`}]} />
      </View>
    </View>
  );
}

export function AccountSettingsScreen({
  account,
  fallbackDefaults,
  fallbackRevision = 0,
  onClose,
  leaveGuardRef,
  scoreSpacing,
  onScoreSpacingChange,
}: {
  account: MobileAccountRuntime;
  scoreSpacing: Spacing;
  onScoreSpacingChange: (spacing: Spacing) => void;
  fallbackDefaults: ScoreWeights;
  fallbackRevision?: number;
  onClose: () => void;
  leaveGuardRef?: React.MutableRefObject<LeaveGuard | null>;
}) {
  const initialUsername = account.getCachedUsername() ?? '';
  const initialSnapshot = account.getWeightSnapshot() ?? {
    weights: account.getEffectiveWeights(fallbackDefaults, fallbackRevision),
    defaults: fallbackDefaults,
    defaultsRevision: fallbackRevision,
    custom: false,
    version: null,
  };

  const [username, setUsername] = useState(initialUsername);
  const [savedUsername, setSavedUsername] = useState(initialUsername);
  const [profileStatus, setProfileStatus] = useState<'ready' | 'saving' | 'saved' | 'taken' | 'invalid' | 'error'>('ready');
  const usernameEditedRef = useRef(false);

  const [snapshot, setSnapshot] = useState<WeightSnapshot>(initialSnapshot);
  const [conflict, setConflict] = useState<WeightSnapshot | null>(null);
  const [values, setValues] = useState<Fields>(() => toFields(initialSnapshot.weights));
  const [reset, setReset] = useState(false);
  const [weightsStatus, setWeightsStatus] = useState<'ready' | 'saving' | 'saved' | 'failed' | 'conflict' | 'error'>('ready');
  const weightsEditedRef = useRef(false);

  const [accountBusy, setAccountBusy] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleteError, setDeleteError] = useState(false);
  const [sliderDragging, setSliderDragging] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  const baseline = conflict ?? snapshot;
  const userId = account.getFavorites().userId;

  useEffect(() => {
    let active = true;
    usernameEditedRef.current = false;
    weightsEditedRef.current = false;

    const loadProfile = async () => {
      try {
        const result = await account.getProfile();
        if (!active) return;
        setSavedUsername(result.username);
        if (!usernameEditedRef.current) setUsername(result.username);
      } catch {
        if (active && !account.getCachedUsername()) setProfileStatus('error');
      }
    };
    const loadWeights = async () => {
      try {
        const fresh = await account.readWeights();
        if (!active) return;
        setSnapshot(fresh);
        if (!weightsEditedRef.current) {
          setValues(toFields(fresh.weights));
          setConflict(null);
          setReset(false);
        }
      } catch {
        if (active && !account.getWeightSnapshot()) setWeightsStatus('error');
      }
    };
    void loadProfile();
    void loadWeights();
    return () => { active = false; };
  }, [account, userId]);

  const usernameDirty = username.trim().length > 0 && username.trim() !== savedUsername;
  const invalidKey = ORDERED_KEYS.find((key) => !isWholeNumber(values[key]));
  const parsedNumbers = !invalidKey
    ? (Object.fromEntries(ORDERED_KEYS.map((key) => [key, Number(values[key])])) as ScoreWeights)
    : null;
  const allZero = parsedNumbers ? ORDERED_KEYS.every((key) => parsedNumbers[key] === 0) : false;
  const weightsDirty = !!(
    parsedNumbers &&
    (reset ? baseline.custom : !equalWeights(parsedNumbers, baseline.weights))
  );

  const editWeight = (key: ScoreKey, next: string) => {
    weightsEditedRef.current = true;
    setValues((current) => ({...current, [key]: next}));
    setReset(false);
    if (weightsStatus === 'saved' || weightsStatus === 'failed') setWeightsStatus('ready');
  };

  const handleSaveUsername = async () => {
    if (!usernameDirty || profileStatus === 'saving') return;
    setProfileStatus('saving');
    try {
      const saved = await account.saveProfile(username.trim());
      usernameEditedRef.current = false;
      setUsername(saved.username);
      setSavedUsername(saved.username);
      setProfileStatus('saved');
    } catch (error) {
      if (error instanceof AccountSettingsError && error.code === 'taken') setProfileStatus('taken');
      else if (error instanceof AccountSettingsError && error.code === 'invalid') setProfileStatus('invalid');
      else setProfileStatus('error');
    }
  };

  const handleSaveWeights = async () => {
    if (!parsedNumbers || invalidKey || allZero || (!weightsDirty && weightsStatus !== 'conflict') || weightsStatus === 'saving') {
      return;
    }
    setWeightsStatus('saving');
    const result = await account.saveWeights(conflict ?? snapshot, reset ? null : parsedNumbers);
    if (result.kind === 'saved') {
      weightsEditedRef.current = false;
      setSnapshot(result.snapshot);
      setValues(toFields(result.snapshot.weights));
      setConflict(null);
      setReset(false);
      setWeightsStatus('saved');
    } else if (result.kind === 'conflict') {
      setConflict(result.snapshot);
      setWeightsStatus('conflict');
    } else if (result.kind === 'auth') {
      setWeightsStatus('error');
    } else {
      setWeightsStatus('failed');
    }
  };

  const handleSignOut = async () => {
    if (accountBusy) return;
    setAccountBusy(true);
    try {
      await account.signOut();
      onClose();
    } finally {
      setAccountBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (accountBusy) return;
    setAccountBusy(true);
    setDeleteError(false);
    try {
      await account.deleteAccount();
      setConfirmingDelete(false);
      onClose();
    } catch {
      setDeleteError(true);
    } finally {
      setAccountBusy(false);
    }
  };

  const canReset = !reset &&
    weightsStatus !== 'saving' &&
    weightsStatus !== 'conflict' &&
    (baseline.custom || !parsedNumbers || !equalWeights(parsedNumbers, baseline.defaults));
  const canSaveWeights = !!(
    parsedNumbers &&
    !invalidKey &&
    !allZero &&
    weightsStatus !== 'saving' &&
    (weightsDirty || weightsStatus === 'conflict')
  );

  if (notificationsOpen) {
    return (
      <NotificationSettingsScreen
        account={account}
        backLabel="Account & settings"
        onClose={() => setNotificationsOpen(false)}
        leaveGuardRef={leaveGuardRef}
      />
    );
  }

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.header}>
        <View style={styles.brand}>
          <Logo size={28} />
          <Text style={styles.brandText}>Bank &amp; Bend</Text>
        </View>
        <Pressable accessibilityRole="button" onPress={onClose} style={({pressed}) => [styles.back, pressed && styles.pressed]}>
          <BackArrow />
          <Text style={styles.backText}>Explore</Text>
        </Pressable>
      </View>

      <ScrollView scrollEnabled={!sliderDragging} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.inner}>
          <Text accessibilityRole="header" style={styles.title}>Account &amp; settings</Text>

          <View style={styles.card}>
            <View style={styles.cardHead}>
              <Text style={styles.cardTitle}>Public profile</Text>
              <Text style={styles.sub}>Shown on public comments.</Text>
            </View>
            <View style={styles.field}>
              <Text style={styles.label}>Public username</Text>
              <TextInput
                style={styles.input}
                value={username}
                onChangeText={(next) => {
                  usernameEditedRef.current = true;
                  setUsername(next);
                  if (profileStatus !== 'ready') setProfileStatus('ready');
                }}
                editable={profileStatus !== 'saving'}
                autoCapitalize="none"
                autoCorrect={false}
                maxLength={32}
                accessibilityLabel="Public username"
                placeholder="Enter a username"
                placeholderTextColor="#7f9a8a"
              />
            </View>
            <Pressable
              accessibilityRole="button"
              disabled={!usernameDirty || profileStatus === 'saving'}
              onPress={() => { void handleSaveUsername(); }}
              style={({pressed}) => [
                styles.btn,
                usernameDirty ? styles.btnPrimary : styles.btnDisabled,
                pressed && usernameDirty && styles.pressed,
              ]}
            >
              <Text style={[styles.btnText, usernameDirty ? styles.btnPrimaryText : styles.btnDisabledText]}>
                {profileStatus === 'saving' ? 'Saving…' : 'Save username'}
              </Text>
            </Pressable>
            {profileStatus === 'saved' && <Text accessibilityLiveRegion="polite" style={styles.savedNote}>Username saved.</Text>}
            {profileStatus === 'taken' && <Text style={styles.error}>That username is taken. Try a different one.</Text>}
            {profileStatus === 'invalid' && <Text style={styles.error}>Use 3 to 32 letters, numbers, spaces, hyphens, or underscores.</Text>}
            {profileStatus === 'error' && <Text style={styles.error}>Could not save or load your username right now.</Text>}
          </View>

          <View style={styles.card}>
            <View style={styles.cardHead}>
              <Text style={styles.cardTitle}>Custom weights</Text>
              <Text style={styles.sub}>Importance values (0 to 100) for your overall fit score.</Text>
            </View>
            {ORDERED_KEYS.map((key) => {
              const raw = values[key];
              const sliderValue = isWholeNumber(raw) ? Number(raw) : 0;
              return (
                <View key={key} style={styles.weightRow}>
                  <View style={styles.weightTop}>
                    <Text style={styles.weightName}>{SCORE_LABELS[key]}</Text>
                    <TextInput
                      style={[styles.input, styles.weightNum, invalidKey === key && styles.inputError]}
                      value={raw}
                      keyboardType="number-pad"
                      editable={weightsStatus !== 'saving' && weightsStatus !== 'conflict'}
                      maxLength={3}
                      accessibilityLabel={`${SCORE_LABELS[key]} weight`}
                      onChangeText={(next) => editWeight(key, next.replace(/[^0-9]/g, ''))}
                    />
                  </View>
                  <WeightSlider
                    label={SCORE_LABELS[key]}
                    value={sliderValue}
                    disabled={weightsStatus === 'saving' || weightsStatus === 'conflict'}
                    onChange={(next) => editWeight(key, String(next))}
                    onDragChange={setSliderDragging}
                  />
                </View>
              );
            })}
            {invalidKey && <Text style={styles.error}>Enter a whole number from 0 to 100 for {SCORE_LABELS[invalidKey]}.</Text>}
            {!invalidKey && allZero && <Text style={styles.error}>Set at least one weight above 0.</Text>}
            {weightsStatus === 'saved' && <Text accessibilityLiveRegion="polite" style={styles.savedNote}>Custom weights saved.</Text>}
            {weightsStatus === 'failed' && <Text style={styles.error}>Could not save your custom weights. Please try again.</Text>}
            {weightsStatus === 'error' && <Text style={styles.error}>Unable to reach the server. Showing saved weights.</Text>}
            {weightsStatus === 'conflict' && conflict && (
              <View style={styles.conflictBox}>
                <Text style={styles.error}>Your custom weights changed elsewhere. Your edits are still here.</Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    weightsEditedRef.current = false;
                    setSnapshot(conflict);
                    setValues(toFields(conflict.weights));
                    setConflict(null);
                    setReset(false);
                    setWeightsStatus('ready');
                  }}
                  style={styles.btnSecondary}
                >
                  <Text style={styles.btnSecondaryText}>Load saved weights</Text>
                </Pressable>
              </View>
            )}
            <Pressable
              accessibilityRole="button"
              disabled={!canSaveWeights}
              onPress={() => { void handleSaveWeights(); }}
              style={({pressed}) => [
                styles.btn,
                canSaveWeights ? styles.btnPrimary : styles.btnDisabled,
                pressed && canSaveWeights && styles.pressed,
              ]}
            >
              <Text style={[styles.btnText, canSaveWeights ? styles.btnPrimaryText : styles.btnDisabledText]}>
                {weightsStatus === 'saving' ? 'Saving…' : 'Save weights'}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={!canReset}
              onPress={() => {
                weightsEditedRef.current = true;
                setValues(toFields(baseline.defaults));
                setReset(true);
                setWeightsStatus('ready');
              }}
              style={({pressed}) => [styles.btnSecondary, !canReset && styles.btnSecondaryDisabled, pressed && canReset && styles.pressed]}
            >
              <Text style={[styles.btnSecondaryText, !canReset && styles.btnDisabledText]}>Reset to defaults</Text>
            </Pressable>
          </View>

          <View style={styles.card}>
            <MapScoreSpacing value={scoreSpacing} onChange={onScoreSpacingChange} />
          </View>

          <Pressable
            accessibilityRole="button"
            onPress={() => setNotificationsOpen(true)}
            style={({pressed}) => [styles.card, styles.navCardRow, pressed && styles.pressed]}
          >
            <Text style={[styles.cardTitle, {flex: 1}]}>Notification settings</Text>
            <Text style={styles.navChevron} accessibilityElementsHidden importantForAccessibility="no">›</Text>
          </Pressable>

          <View style={styles.card}>
            <Pressable
              accessibilityRole="button"
              disabled={accountBusy}
              onPress={() => { void handleSignOut(); }}
              style={({pressed}) => [styles.btnSecondary, accountBusy && styles.disabled, pressed && styles.pressed]}
            >
              <Text style={styles.btnSecondaryText}>Sign out</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={accountBusy}
              onPress={() => {
                setDeleteError(false);
                setConfirmingDelete(true);
              }}
              style={({pressed}) => [styles.deleteBtn, accountBusy && styles.disabled, pressed && styles.pressed]}
            >
              <Text style={styles.deleteText}>Delete account</Text>
            </Pressable>
          </View>

          <Pressable
            accessibilityRole="link"
            onPress={() => { void Linking.openURL(PRIVACY_URL).catch(() => {}); }}
            style={styles.footerLink}
          >
            <Text style={styles.footerLinkText}>Privacy policy</Text>
          </Pressable>
        </View>
      </ScrollView>

      <Modal
        visible={confirmingDelete}
        transparent
        animationType="fade"
        onRequestClose={() => { if (!accountBusy) setConfirmingDelete(false); }}
      >
        <View style={styles.modalBackdrop}>
          <View accessibilityViewIsModal style={styles.modalCard}>
            <Text accessibilityRole="header" style={styles.modalTitle}>Delete account?</Text>
            <Text style={styles.modalBody}>This removes your account, favorites, and custom weights permanently.</Text>
            {deleteError && <Text style={styles.error}>Could not delete your account. Please try again while online.</Text>}
            <View style={styles.modalActions}>
              <Pressable
                accessibilityRole="button"
                disabled={accountBusy}
                onPress={() => setConfirmingDelete(false)}
                style={({pressed}) => [styles.modalCancel, pressed && styles.pressed]}
              >
                <Text style={styles.btnSecondaryText}>Cancel</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={accountBusy}
                onPress={() => { void handleConfirmDelete(); }}
                style={({pressed}) => [styles.modalConfirmDelete, accountBusy && styles.disabled, pressed && styles.pressed]}
              >
                <Text style={styles.deleteText}>{accountBusy ? 'Deleting…' : 'Delete account'}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: '#0c1b16'},
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: '#10261e',
    borderBottomWidth: 1,
    borderBottomColor: '#244035',
  },
  brand: {flexDirection: 'row', alignItems: 'center', gap: 10},
  brandText: {fontSize: 18, fontWeight: '700', color: '#e7efb7'},
  back: {minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8},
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
  navCardRow: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  navChevron: {color: '#e7efb7', fontSize: 22, lineHeight: 24, fontWeight: '600'},
  cardHead: {gap: 4},
  cardTitle: {fontSize: 16, fontWeight: '700', color: '#eef5f0'},
  sub: {fontSize: 13, color: '#a9bfb2'},
  field: {gap: 6},
  label: {fontSize: 13, fontWeight: '600', color: '#a9bfb2'},
  input: {
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#2e4a3d',
    backgroundColor: '#0d1713',
    color: '#eef5f0',
    fontSize: 15,
  },
  inputError: {borderColor: '#f6b6ae'},
  weightRow: {gap: 4},
  weightTop: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10},
  weightName: {flex: 1, fontSize: 13, fontWeight: '600', color: '#eef5f0'},
  weightNum: {width: 72, minHeight: 38, paddingHorizontal: 4, paddingVertical: 4, textAlign: 'center', fontSize: 14},
  sliderHit: {height: 30, justifyContent: 'center'},
  weightTrack: {
    height: 6,
    marginHorizontal: THUMB_RADIUS,
    borderRadius: 999,
    backgroundColor: '#1f332a',
    position: 'relative',
  },
  weightFill: {position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: 999, backgroundColor: '#e7efb7'},
  weightThumb: {
    position: 'absolute',
    top: -6,
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    marginLeft: -THUMB_RADIUS,
    borderRadius: THUMB_RADIUS,
    backgroundColor: '#e7efb7',
  },
  btn: {minHeight: 46, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12},
  btnPrimary: {backgroundColor: '#e7efb7'},
  btnDisabled: {backgroundColor: '#15241e', borderWidth: 1, borderColor: '#243a30'},
  btnSecondary: {
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#2e4a3d',
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  btnSecondaryDisabled: {borderColor: '#21362c'},
  btnText: {fontSize: 15, fontWeight: '700'},
  btnPrimaryText: {color: '#142c20'},
  btnDisabledText: {color: '#6e8778', fontSize: 14, fontWeight: '600'},
  btnSecondaryText: {color: '#eef5f0', fontSize: 14, fontWeight: '600'},
  deleteBtn: {
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#6e3531',
    backgroundColor: '#1b1414',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  deleteText: {color: '#f6b6ae', fontSize: 14, fontWeight: '700'},
  savedNote: {color: '#bfe8bb', fontSize: 13},
  error: {color: '#f6b6ae', fontSize: 13},
  conflictBox: {gap: 8},
  footerLink: {minHeight: 44, alignItems: 'center', justifyContent: 'center'},
  footerLinkText: {color: '#a9bfb2', fontSize: 12, textDecorationLine: 'underline'},
  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    backgroundColor: 'rgba(5,13,9,0.84)',
  },
  modalCard: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#2e4a3d',
    backgroundColor: '#121e19',
    padding: 20,
    gap: 12,
  },
  modalTitle: {color: '#eef5f0', fontSize: 20, fontWeight: '700'},
  modalBody: {color: '#b9cbc0', fontSize: 14, lineHeight: 20},
  modalActions: {flexDirection: 'row', gap: 10, marginTop: 4},
  modalCancel: {
    flex: 1,
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#2e4a3d',
    backgroundColor: '#192c24',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  modalConfirmDelete: {
    flex: 1,
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#8d433e',
    backgroundColor: '#3a1816',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  pressed: {opacity: 0.82},
  disabled: {opacity: 0.55},
});
