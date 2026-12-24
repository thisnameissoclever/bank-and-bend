import React, {useEffect, useRef, useState} from 'react';
import {AppState, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {Logo} from './ExploreIcons';
import {createFirstLaunchFlow, type FirstLaunchActions, type FirstLaunchChoice, type FirstLaunchState, type FirstLaunchStore} from './first-launch';

type ChoiceProps = {onChoose(choice: FirstLaunchChoice): void; busy?: boolean};

export function FirstLaunchChoiceScreen({onChoose, busy = false}: ChoiceProps) {
  const {width: windowWidth} = useWindowDimensions();
  const {left, right} = useSafeAreaInsets();
  const width = Math.max(0, windowWidth - left - right);
  const wide = width >= 700;
  const titleSize = width <= 360 ? 34 : width >= 832 ? 44 : wide ? 38 : 40;
  const button = (label: string, choice: FirstLaunchChoice, kind: 'primary' | 'secondary' | 'guest') => (
    <Pressable accessibilityRole="button" disabled={busy} onPress={() => onChoose(choice)}
      style={({pressed}) => [styles.button, styles[kind], pressed && styles.pressed]}>
      <Text style={[styles.buttonText, kind === 'primary' && styles.primaryText, kind === 'guest' && styles.guestText]}>{label}</Text>
    </Pressable>
  );
  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.content, {paddingHorizontal: width <= 360 ? 18 : wide ? 32 : 22}]}>
      <View style={[styles.welcome, wide && styles.welcomeWide]}>
        <View style={[styles.brand, wide && styles.brandWide]}>
          <Logo size={84} />
          <Text accessibilityRole="header" style={[styles.title, {fontSize: titleSize, lineHeight: titleSize * 1.4}, wide && styles.textWide]}>Bank &amp; Bend</Text>
          <Text style={[styles.benefit, wide && styles.textWide]}>Explore fishing spots. Sign in to save favorites.</Text>
        </View>
        <View style={[styles.actions, wide && styles.actionsWide]}>
          <View style={styles.accountActions}>
            {button('Sign up', 'signup', 'primary')}
            {button('Log in', 'login', 'secondary')}
          </View>
          {button('Continue without an account', 'guest', 'guest')}
        </View>
      </View>
    </ScrollView>
  );
}

export function FirstLaunchGate({store, actions, children, onError}: {
  store: FirstLaunchStore;
  actions: FirstLaunchActions;
  children: React.ReactNode;
  onError(error: unknown): void;
}) {
  const actionsRef = useRef(actions);
  actionsRef.current = actions;
  const [flow] = useState(() => createFirstLaunchFlow(store, {
    signUp: () => actionsRef.current.signUp(),
    logIn: () => actionsRef.current.logIn(),
    requestPermissions: () => actionsRef.current.requestPermissions(),
  }));
  const [state, setState] = useState<FirstLaunchState>(flow.getState());
  useEffect(() => {
    const unsubscribe = flow.subscribe(setState);
    setState(flow.getState());
    void flow.initialize();
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') void flow.retryCompletion();
    });
    return () => { unsubscribe(); subscription.remove(); };
  }, [flow]);
  if (state === 'complete') return <>{children}</>;
  if (state === 'loading') return <View style={styles.screen} />;
  return <FirstLaunchChoiceScreen busy={state === 'working'} onChoose={(choice) => {
    void flow.choose(choice).catch((error) => onError(error));
  }} />;
}

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: '#0c1b16'},
  content: {flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 24},
  welcome: {width: '100%', maxWidth: 352, gap: 36},
  welcomeWide: {maxWidth: 772, flexDirection: 'row', alignItems: 'center', gap: 40},
  brand: {alignItems: 'center', gap: 12},
  brandWide: {alignItems: 'flex-start', flex: 1},
  title: {color: '#e7efb7', fontWeight: '700', letterSpacing: -1.3, textAlign: 'center', marginTop: 7},
  benefit: {color: '#b9cbc0', fontSize: 16, lineHeight: 23.2, textAlign: 'center', maxWidth: 260},
  textWide: {textAlign: 'left'},
  actions: {gap: 16},
  actionsWide: {flexGrow: 1, flexBasis: 0},
  accountActions: {gap: 10},
  button: {minHeight: 54, padding: 12, borderWidth: 1, borderRadius: 12, justifyContent: 'center', alignItems: 'center'},
  primary: {backgroundColor: '#e7efb7', borderColor: '#e7efb7'},
  secondary: {backgroundColor: '#192c24', borderColor: '#708c78'},
  guest: {backgroundColor: 'transparent', borderColor: '#708c78'},
  pressed: {opacity: 0.82},
  buttonText: {color: '#f1f6f2', fontSize: 16, lineHeight: 20, fontWeight: '600', textAlign: 'center'},
  primaryText: {color: '#142c20'},
  guestText: {color: '#e7efb7'},
});
