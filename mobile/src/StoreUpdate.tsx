import React, {useEffect, useRef, useState} from 'react';
import {Alert, AppState, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';
import Constants from 'expo-constants';
import {createMobileReleaseClient, type ReleaseDecision} from '@bank-and-bend/core/mobile-release';
import {createStoreUpdateController} from './store-update';

type Props = {children: React.ReactNode; onOptionalPlayUpdate?: () => void | Promise<void>};
type RequiredDecision = Extract<ReleaseDecision, {action: 'optional' | 'required'}>;

function openStore(decision: RequiredDecision) {
  const url = decision.target.kind === 'app-store'
    ? decision.target.url
    : `https://play.google.com/store/apps/details?id=${decision.target.packageName}`;
  void Linking.openURL(url).catch(() => {});
}

export function StoreUpdate({children, onOptionalPlayUpdate}: Props) {
  const [decision, setDecision] = useState<ReleaseDecision>({action: 'none'});
  const controllerRef = useRef<ReturnType<typeof createStoreUpdateController> | null>(null);
  const optionalPlayRef = useRef(onOptionalPlayUpdate);
  useEffect(() => {
    optionalPlayRef.current = onOptionalPlayUpdate;
  }, [onOptionalPlayUpdate]);

  const hasOptionalPlay = Boolean(onOptionalPlayUpdate);
  useEffect(() => {
    if (Platform.OS !== 'ios' && Platform.OS !== 'android') return;
    const client = createMobileReleaseClient(
      Platform.OS,
      Constants.expoConfig?.version,
      process.env.EXPO_PUBLIC_STORE_BUILD === 'true',
      fetch,
      undefined,
      process.env.EXPO_PUBLIC_RELEASE_POLICY_URL || undefined,
    );
    const controller = createStoreUpdateController(client, {
      onDecision: setDecision,
      onOptionalIos: (update) => {
        Alert.alert('Update available', 'Get the latest version from the App Store.', [
          {text: 'Later', style: 'cancel'},
          {text: 'Update', onPress: () => { if (controller.isCurrent(update)) openStore(update); }},
        ]);
      },
      onOptionalPlay: hasOptionalPlay ? () => optionalPlayRef.current?.() : undefined,
    });
    controllerRef.current = controller;
    void controller.check();
    let previous = AppState.currentState;
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active' && previous !== 'active') void controller.check();
      previous = next;
    });
    return () => {
      subscription.remove();
      controller.dispose();
      if (controllerRef.current === controller) controllerRef.current = null;
    };
  }, [hasOptionalPlay]);

  const required = decision.action === 'required' ? decision : null;
  // Render in place of children so iOS never tries to present a second Modal over an open sheet.
  // App.tsx already wraps StoreUpdate in SafeAreaView, so a plain View avoids doubled insets.
  if (required) {
    return (
      <View style={styles.screen}>
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.panel}>
            <Text accessibilityRole="header" style={styles.title}>Update required</Text>
            <Text style={styles.message}>Update Bank &amp; Bend to keep using the app.</Text>
            <View style={styles.actions}>
              <Pressable accessibilityRole="button" style={styles.store} onPress={() => { openStore(required); }}>
                <Text style={styles.storeText}>{required.target.kind === 'play' ? 'Open Google Play' : 'Open App Store'}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" style={styles.recheck} onPress={() => { void controllerRef.current?.check(); }}>
                <Text style={styles.recheckText}>Check again</Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </View>
    );
  }
  return <>{children}</>;
}

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: '#0c1b16'},
  content: {flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 20},
  panel: {width: '100%', maxWidth: 368, alignItems: 'center'},
  title: {color: '#e7efb7', fontSize: 34, fontWeight: '700', textAlign: 'center'},
  message: {color: '#b9cbc0', fontSize: 16, lineHeight: 24, textAlign: 'center', marginTop: 10},
  actions: {width: '100%', marginTop: 24},
  store: {minHeight: 54, backgroundColor: '#e7efb7', borderRadius: 12, justifyContent: 'center', alignItems: 'center', padding: 12},
  storeText: {color: '#142c20', fontSize: 16, fontWeight: '700', textAlign: 'center'},
  recheck: {minHeight: 48, marginTop: 6, justifyContent: 'center', alignItems: 'center', padding: 12},
  recheckText: {color: '#e7efb7', fontSize: 16, fontWeight: '600', textAlign: 'center'},
});
