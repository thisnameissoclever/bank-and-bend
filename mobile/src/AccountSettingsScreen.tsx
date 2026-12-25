import React, {useEffect, useRef, useState} from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {SCORE_LABELS, type ScoreKey, type ScoreWeights} from '@bank-and-bend/core/model';
import {Logo} from './ExploreIcons';
import {
  AccountSettingsError,
  equalWeights,
  type WeightSnapshot,
} from './account-settings-client';
import type {MobileAccountRuntime} from './mobile-account';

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
type Fields = Record<ScoreKey, string>;
const toFields = (weights: ScoreWeights): Fields =>
  Object.fromEntries(ORDERED_KEYS.map((key) => [key, String(weights[key])])) as Fields;
const isWholeNumber = (raw: string) => /^\d+$/.test(raw) && Number(raw) <= 100;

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
  const startXRef = useRef(0);
  const startPageXRef = useRef(0);

  const updateFromX = (x: number) => {
    if (disabled || widthRef.current <= 0) return;
    const ratio = Math.max(0, Math.min(1, x / widthRef.current));
    onChange(Math.round(ratio * 100));
  };

  const clamped = Math.max(0, Math.min(100, value));
  return (
    <View
      style={styles.sliderHit}
      onLayout={(event) => {
        widthRef.current = Math.max(1, event.nativeEvent.layout.width);
      }}
      onStartShouldSetResponder={() => !disabled}
      onMoveShouldSetResponder={() => !disabled}
      onResponderTerminationRequest={() => false}
      onResponderGrant={(event) => {
        onDragChange?.(true);
        startXRef.current = event.nativeEvent.locationX;
        startPageXRef.current = event.nativeEvent.pageX;
        updateFromX(startXRef.current);
      }}
      onResponderMove={(event) => {
        updateFromX(startXRef.current + (event.nativeEvent.pageX - startPageXRef.current));
      }}
      onResponderRelease={() => {
        onDragChange?.(false);
      }}
      onResponderTerminate={() => {
        onDragChange?.(false);
      }}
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
        <View style={[styles.weightFill, {width: `${clamped}%`}]} />
        <View style={[styles.weightThumb, {left: `${clamped}%`}]} />
      </View>
    </View>
  );
}

export function AccountSettingsScreen({
  account,
  fallbackDefaults,
  onClose,
}: {
  account: MobileAccountRuntime;
  fallbackDefaults: ScoreWeights;
  onClose: () => void;
}) {
  const [username, setUsername] = useState('');
  const [savedUsername, setSavedUsername] = useState('');
  const [profileStatus, setProfileStatus] = useState<'loading' | 'ready' | 'saving' | 'saved' | 'taken' | 'error'>('loading');

  const [snapshot, setSnapshot] = useState<WeightSnapshot | null>(null);
  const [conflict, setConflict] = useState<WeightSnapshot | null>(null);
  const [values, setValues] = useState<Fields | null>(null);
  const [reset, setReset] = useState(false);
  const [weightsStatus, setWeightsStatus] = useState<'loading' | 'ready' | 'saving' | 'saved' | 'failed' | 'conflict' | 'error'>('loading');
  const [accountBusy, setAccountBusy] = useState(false);
  const [sliderDragging, setSliderDragging] = useState(false);

  const baseline = conflict ?? snapshot;
  const userId = account.getFavorites().userId;

  useEffect(() => {
    let active = true;
    const loadProfile = async () => {
      try {
        const result = await account.getProfile();
        if (!active) return;
        setUsername(result.username);
        setSavedUsername(result.username);
        setProfileStatus('ready');
      } catch {
        if (active) setProfileStatus('error');
      }
    };
    const loadWeights = async () => {
      const cached = account.getWeightSnapshot();
      if (cached && active) {
        setSnapshot(cached);
        setValues(toFields(cached.weights));
        setWeightsStatus('ready');
      }
      try {
        const fresh = await account.readWeights();
        if (!active) return;
        setSnapshot(fresh);
        setValues(toFields(fresh.weights));
        setConflict(null);
        setReset(false);
        setWeightsStatus('ready');
      } catch {
        if (active && !cached) {
          setSnapshot({weights: fallbackDefaults, defaults: fallbackDefaults, defaultsRevision: null, custom: false, version: null});
          setValues(toFields(fallbackDefaults));
          setWeightsStatus('error');
        }
      }
    };
    void loadProfile();
    void loadWeights();
    return () => { active = false; };
  }, [account, userId, fallbackDefaults]);

  const usernameDirty = username.trim().length > 0 && username.trim() !== savedUsername;
  const invalidKey = values && ORDERED_KEYS.find((key) => !isWholeNumber(values[key]));
  const parsedNumbers = values && !invalidKey
    ? (Object.fromEntries(ORDERED_KEYS.map((key) => [key, Number(values[key])])) as ScoreWeights)
    : null;
  const allZero = parsedNumbers ? ORDERED_KEYS.every((key) => parsedNumbers[key] === 0) : false;
  const weightsDirty = !!(
    baseline &&
    parsedNumbers &&
    (reset ? baseline.custom : !equalWeights(parsedNumbers, baseline.weights))
  );

  const editWeight = (key: ScoreKey, next: string) => {
    setValues((current) => (current ? {...current, [key]: next} : current));
    setReset(false);
    if (weightsStatus === 'saved' || weightsStatus === 'failed') setWeightsStatus('ready');
  };

  const handleSaveUsername = async () => {
    if (!usernameDirty || profileStatus === 'saving') return;
    setProfileStatus('saving');
    try {
      const saved = await account.saveProfile(username.trim());
      setUsername(saved.username);
      setSavedUsername(saved.username);
      setProfileStatus('saved');
    } catch (error) {
      if (error instanceof AccountSettingsError && error.code === 'taken') setProfileStatus('taken');
      else setProfileStatus('error');
    }
  };

  const handleSaveWeights = async () => {
    if (!snapshot || !parsedNumbers || invalidKey || allZero || (!weightsDirty && weightsStatus !== 'conflict') || weightsStatus === 'saving') {
      return;
    }
    setWeightsStatus('saving');
    const result = await account.saveWeights(conflict ?? snapshot, reset ? null : parsedNumbers);
    if (result.kind === 'saved') {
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
      Alert.alert('Session expired', 'Sign in again to save your custom weights.');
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
    } catch {
      Alert.alert("Couldn't sign out", 'Please try again.');
    } finally {
      setAccountBusy(false);
    }
  };

  const confirmDelete = () => {
    if (accountBusy) return;
    Alert.alert(
      'Delete account?',
      'This removes your account, favorites, and custom weights permanently.',
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Delete account',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              setAccountBusy(true);
              try {
                await account.deleteAccount();
                onClose();
              } catch {
                Alert.alert("Couldn't delete account", 'Please try again while online.');
              } finally {
                setAccountBusy(false);
              }
            })();
          },
        },
      ],
    );
  };

  const canReset = !!(
    baseline &&
    !reset &&
    weightsStatus !== 'saving' &&
    weightsStatus !== 'conflict' &&
    (baseline.custom || !parsedNumbers || !equalWeights(parsedNumbers, baseline.defaults))
  );
  const canSaveWeights = !!(
    baseline &&
    parsedNumbers &&
    !invalidKey &&
    !allZero &&
    weightsStatus !== 'saving' &&
    (weightsDirty || weightsStatus === 'conflict')
  );

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.header}>
        <View style={styles.brand}>
          <Logo size={28} />
          <Text style={styles.brandText}>
            Bank <Text style={styles.amp}>&amp;</Text> Bend
          </Text>
        </View>
        <Pressable accessibilityRole="button" onPress={onClose} style={({pressed}) => [styles.back, pressed && styles.pressed]}>
          <Text style={styles.backText}>← Explore</Text>
        </Pressable>
      </View>

      <ScrollView scrollEnabled={!sliderDragging} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.inner}>
          <Text accessibilityRole="header" style={styles.title}>Account &amp; settings</Text>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Public profile</Text>
            <View style={styles.field}>
              <Text style={styles.label}>Public username</Text>
              <TextInput
                style={styles.input}
                value={username}
                onChangeText={(next) => {
                  setUsername(next);
                  if (profileStatus === 'saved' || profileStatus === 'taken' || profileStatus === 'error') {
                    setProfileStatus('ready');
                  }
                }}
                editable={profileStatus !== 'loading' && profileStatus !== 'saving'}
                autoCapitalize="none"
                autoCorrect={false}
                maxLength={32}
                accessibilityLabel="Public username"
                placeholder={profileStatus === 'loading' ? 'Loading…' : 'Enter a username'}
                placeholderTextColor="#7f9a8a"
              />
            </View>
            <Pressable
              accessibilityRole="button"
              disabled={!usernameDirty || profileStatus === 'saving'}
              onPress={() => { void handleSaveUsername(); }}
              style={({pressed}) => [
                styles.btn,
                usernameDirty ? styles.btnPrimary : styles.btnMuted,
                pressed && usernameDirty && styles.pressed,
              ]}
            >
              <Text style={[styles.btnText, usernameDirty ? styles.btnPrimaryText : styles.btnMutedText]}>
                {profileStatus === 'saving' ? 'Saving…' : profileStatus === 'saved' ? 'Saved' : 'Save username'}
              </Text>
            </Pressable>
            {profileStatus === 'taken' && <Text style={styles.error}>That username is taken. Try a different one.</Text>}
            {profileStatus === 'error' && <Text style={styles.error}>Could not save or load your username right now.</Text>}
          </View>

          <View style={styles.card}>
            <View style={styles.cardHead}>
              <Text style={styles.cardTitle}>Scoring weights</Text>
              <Text style={styles.sub}>Importance values (0 to 100) for your overall fit score.</Text>
            </View>
            {values && ORDERED_KEYS.map((key) => {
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
            {weightsStatus === 'failed' && <Text style={styles.error}>Could not save your custom weights. Please try again.</Text>}
            {weightsStatus === 'error' && <Text style={styles.error}>Unable to reach the server. Showing saved weights.</Text>}
            {weightsStatus === 'conflict' && conflict && (
              <View style={styles.conflictBox}>
                <Text style={styles.error}>Your custom weights changed elsewhere. Your edits are still here.</Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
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
                canSaveWeights ? styles.btnPrimary : styles.btnMuted,
                pressed && canSaveWeights && styles.pressed,
              ]}
            >
              <Text style={[styles.btnText, canSaveWeights ? styles.btnPrimaryText : styles.btnMutedText]}>
                {weightsStatus === 'saving' ? 'Saving…' : weightsStatus === 'saved' ? 'Saved' : 'Save weights'}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={!canReset}
              onPress={() => {
                if (!baseline) return;
                setValues(toFields(baseline.defaults));
                setReset(true);
                setWeightsStatus('ready');
              }}
              style={({pressed}) => [styles.btnSecondary, !canReset && styles.disabled, pressed && canReset && styles.pressed]}
            >
              <Text style={styles.btnSecondaryText}>Reset to defaults</Text>
            </Pressable>
          </View>

          <View style={styles.card}>
            <Pressable
              accessibilityRole="button"
              disabled={accountBusy}
              onPress={() => { void handleSignOut(); }}
              style={({pressed}) => [styles.btnSecondary, accountBusy && styles.disabled, pressed && styles.pressed]}
            >
              <Text style={styles.btnSecondaryText}>Sign out</Text>
            </Pressable>
            <View style={styles.divider} />
            <Pressable
              accessibilityRole="button"
              disabled={accountBusy}
              onPress={confirmDelete}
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
  brandText: {fontSize: 16, fontWeight: '700', color: '#eef5f0'},
  amp: {color: '#e7efb7', fontWeight: '600'},
  back: {minHeight: 44, justifyContent: 'center', paddingHorizontal: 8},
  backText: {color: '#e7efb7', fontSize: 14, fontWeight: '600'},
  scroll: {padding: 16, paddingBottom: 28, alignItems: 'center'},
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
  sliderHit: {height: 28, justifyContent: 'center'},
  weightTrack: {height: 6, borderRadius: 999, backgroundColor: '#1f332a', position: 'relative'},
  weightFill: {position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: 999, backgroundColor: '#e7efb7'},
  weightThumb: {
    position: 'absolute',
    top: -6,
    width: 18,
    height: 18,
    marginLeft: -9,
    borderRadius: 9,
    backgroundColor: '#e7efb7',
    borderWidth: 2,
    borderColor: '#142c20',
  },
  btn: {minHeight: 46, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12},
  btnPrimary: {backgroundColor: '#e7efb7'},
  btnMuted: {backgroundColor: '#1e3128', borderWidth: 1, borderColor: '#3c584a'},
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
  btnText: {fontSize: 15, fontWeight: '700'},
  btnPrimaryText: {color: '#142c20'},
  btnMutedText: {color: '#b9cdbe', fontSize: 14, fontWeight: '600'},
  btnSecondaryText: {color: '#eef5f0', fontSize: 14, fontWeight: '600'},
  divider: {height: 1, backgroundColor: '#22382e'},
  deleteBtn: {minHeight: 44, alignItems: 'center', justifyContent: 'center'},
  deleteText: {color: '#f6b6ae', fontSize: 14, fontWeight: '700', textDecorationLine: 'underline'},
  error: {color: '#f6b6ae', fontSize: 13},
  conflictBox: {gap: 8},
  footerLink: {minHeight: 44, alignItems: 'center', justifyContent: 'center'},
  footerLinkText: {color: '#a9bfb2', fontSize: 12, textDecorationLine: 'underline'},
  pressed: {opacity: 0.82},
  disabled: {opacity: 0.55},
});
