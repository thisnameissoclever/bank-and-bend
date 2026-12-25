import React, {useEffect, useState} from 'react';
import {KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import Svg, {Path} from 'react-native-svg';
import {Logo} from './ExploreIcons';
import {type AccountFormSession, type AccountState} from './account-form';

function ProviderIcon({provider}: {provider: 'google' | 'apple'}) {
  return <Svg width={19} height={19} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no">
    {provider === 'apple' ? <Path fill="#fff" d="M17.1 12.45c-.03-2 1.65-2.97 1.72-3.02-.94-1.38-2.4-1.57-2.91-1.59-1.24-.13-2.41.73-3.04.73-.63 0-1.6-.71-2.63-.69-1.36.02-2.62.79-3.32 2-1.42 2.45-.36 6.08 1.02 8.07.68.97 1.48 2.07 2.53 2.03 1.02-.04 1.41-.66 2.64-.66 1.23 0 1.58.66 2.66.64 1.1-.02 1.79-.99 2.47-1.97a8.51 8.51 0 0 0 1.12-2.29c-.03-.01-2.14-.83-2.16-3.25ZM15.1 6.55c.56-.68.94-1.61.84-2.55-.81.03-1.78.54-2.35 1.22-.52.6-.98 1.55-.86 2.47.9.07 1.81-.46 2.37-1.14Z" /> : <>
      <Path fill="#4285F4" d="M21.6 12.23c0-.71-.06-1.4-.18-2.06H12v3.9h5.38a4.61 4.61 0 0 1-2 3.02v2.52h3.24c1.9-1.75 2.98-4.34 2.98-7.38Z" />
      <Path fill="#34A853" d="M12 22c2.7 0 4.96-.89 6.62-2.39l-3.24-2.52c-.9.6-2.05.95-3.38.95-2.61 0-4.82-1.76-5.61-4.13H3.05v2.6A10 10 0 0 0 12 22Z" />
      <Path fill="#FBBC05" d="M6.39 13.91a6.02 6.02 0 0 1 0-3.82v-2.6H3.05a10 10 0 0 0 0 9.02l3.34-2.6Z" />
      <Path fill="#EA4335" d="M12 5.96c1.47 0 2.79.5 3.83 1.5l2.87-2.86A9.6 9.6 0 0 0 12 2a10 10 0 0 0-8.95 5.49l3.34 2.6C7.18 7.72 9.39 5.96 12 5.96Z" />
    </>}
  </Svg>;
}

function BackArrow() {
  return <Svg width={16} height={16} viewBox="0 0 20 20" accessibilityElementsHidden importantForAccessibility="no">
    <Path d="M16 10H4M9 5l-5 5 5 5" stroke="#e7efb7" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
  </Svg>;
}

export function AccountScreen({session}: {session: AccountFormSession}) {
  const [state, setState] = useState<AccountState>(session.getState());
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const {width, height} = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const availableWidth = width - insets.left - insets.right;
  const landscape = availableWidth >= 700 && height <= 540;
  const short = height <= 540;
  useEffect(() => {
    const unsubscribe = session.subscribe(setState);
    setState(session.getState());
    return unsubscribe;
  }, [session]);
  useEffect(() => { setPassword(''); setShow(false); }, [state?.mode]);
  if (!state) return null;
  const signup = state.mode === 'signup';
  const action = (label: string, onPress: () => void, disabled = false, extra?: object, underlined = false) =>
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={({pressed}) => [styles.textAction, extra, pressed && styles.pressed]}><Text style={[styles.actionText, underlined && styles.underlined]}>{label}</Text></Pressable>;
  const provider = (name: 'google' | 'apple') => <Pressable key={name} accessibilityRole="button" accessibilityState={{disabled: state.busy}} disabled={state.busy} onPress={() => { void session.provider(name); }} style={({pressed}) => [styles.button, name === 'apple' ? styles.apple : styles.google, pressed && styles.pressed]}>
    <ProviderIcon provider={name} /><Text style={styles.providerText}>Continue with {name === 'apple' ? 'Apple' : 'Google'}</Text>
  </Pressable>;
  return <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.scroll, {paddingTop: Math.max(short ? 8 : 16, insets.top), paddingBottom: Math.max(22, insets.bottom), paddingLeft: Math.max(availableWidth <= 360 ? 18 : availableWidth >= 700 ? 32 : 22, insets.left), paddingRight: Math.max(availableWidth <= 360 ? 18 : availableWidth >= 700 ? 32 : 22, insets.right)}]}>
      <View style={[styles.frame, landscape && styles.frameWide]}>
        <Pressable accessibilityRole="button" onPress={() => { setPassword(''); session.cancel(); }} style={({pressed}) => [styles.textAction, styles.back, pressed && styles.pressed]}><BackArrow /><Text style={styles.actionText}>Back</Text></Pressable>
        <View style={[styles.auth, short && styles.shortGap, landscape && styles.authWide]}>
          <View style={[styles.methods, short && styles.shortGap, landscape && styles.methodsWide]}>
            <View style={[styles.brand, short && styles.brandShort, landscape && styles.brandWide]}><Logo size={short ? 36 : 48} /><Text accessibilityRole="header" style={styles.title}>{signup ? 'Sign up' : 'Log in'}</Text></View>
            <View style={styles.providers}>{Platform.OS === 'ios' && provider('apple')}{provider('google')}</View>
          </View>
          <View style={[styles.emailMethod, landscape && styles.emailCompact]}>
            <View style={styles.separator}>{!landscape && <View style={styles.line} />}<Text style={styles.muted}>{landscape ? 'Use email' : 'or use email'}</Text>{!landscape && <View style={styles.line} />}</View>
            <View style={[styles.form, landscape && styles.emailCompact]}>
              <View style={styles.field}><Text style={styles.label}>Email</Text><TextInput accessibilityLabel="Email" autoCapitalize="none" autoCorrect={false} autoComplete="email" keyboardType="email-address" editable={!state.busy} value={email} onChangeText={setEmail} style={styles.input} />{signup && <Text style={styles.hint}>We assign a separate public username.</Text>}</View>
              <View style={styles.field}><Text style={styles.label}>Password</Text><View style={styles.password}><TextInput accessibilityLabel="Password" autoCapitalize="none" autoCorrect={false} autoComplete={signup ? 'new-password' : 'current-password'} secureTextEntry={!show} editable={!state.busy} value={password} onChangeText={setPassword} style={styles.passwordInput} />
                <Pressable accessibilityRole="button" accessibilityLabel={show ? 'Hide password' : 'Show password'} onPress={() => setShow(!show)} style={styles.show}><Text style={styles.actionText}>{show ? 'Hide' : 'Show'}</Text></Pressable></View></View>
              {!signup && action('Forgot password?', () => { void session.recover(email); }, state.busy, styles.forgot)}
              <Pressable accessibilityRole="button" accessibilityState={{disabled: state.busy}} disabled={state.busy} onPress={() => { void session.submit(email, password); }} style={({pressed}) => [styles.button, styles.primary, signup && styles.primarySignup, pressed && styles.pressed]}><Text style={styles.primaryText}>{signup ? 'Create account' : 'Log in'}</Text></Pressable>
            </View>
            <View style={[styles.switch, landscape && styles.switchWide]}><Text style={styles.muted}>{signup ? 'Already have an account?' : 'New to Bank & Bend?'}</Text>{action(signup ? 'Log in' : 'Sign up', () => session.switchMode(), state.busy, undefined, true)}</View>
          </View>
        </View>
      </View>
    </ScrollView>
  </KeyboardAvoidingView>;
}

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: '#0c1b16'}, scroll: {flexGrow: 1, alignItems: 'center'}, frame: {width: '100%', maxWidth: 352, flexGrow: 1}, frameWide: {maxWidth: 696},
  back: {alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 14}, textAction: {minHeight: 44, justifyContent: 'center'}, actionText: {color: '#e7efb7', fontSize: 15, fontWeight: '600'}, underlined: {textDecorationLine: 'underline'}, pressed: {opacity: 0.82},
  auth: {gap: 20, marginVertical: 'auto'}, authWide: {flexDirection: 'row', gap: 40, alignItems: 'flex-start'}, shortGap: {gap: 14}, methods: {gap: 20}, methodsWide: {flex: 1, paddingTop: 54}, brand: {alignItems: 'center', gap: 10}, brandShort: {flexDirection: 'row', justifyContent: 'center'}, brandWide: {justifyContent: 'flex-start'}, title: {color: '#e7efb7', fontSize: 34, lineHeight: 41, letterSpacing: -1.1, fontWeight: '700'},
  providers: {gap: 8}, button: {minHeight: 50, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 10}, google: {backgroundColor: '#131314', borderColor: '#8e918f'}, apple: {backgroundColor: '#000', borderColor: '#8e918f'}, providerText: {color: '#fff', fontSize: 15, fontWeight: '600', textAlign: 'center'},
  emailMethod: {gap: 12, flexShrink: 1, width: '100%', maxWidth: 352}, emailCompact: {gap: 8}, separator: {flexDirection: 'row', alignItems: 'center', gap: 12}, line: {height: 1, flex: 1, backgroundColor: '#4b6856'}, muted: {color: '#b9cbc0', fontSize: 14, lineHeight: 19}, form: {gap: 12}, field: {gap: 5}, label: {color: '#f1f6f2', fontSize: 15, fontWeight: '600'}, input: {minHeight: 50, borderWidth: 1, borderColor: '#708c78', borderRadius: 12, backgroundColor: '#192c24', color: '#f1f6f2', paddingHorizontal: 12, fontSize: 16}, hint: {color: '#b9cbc0', fontSize: 13, lineHeight: 18}, password: {minHeight: 50, flexDirection: 'row', borderWidth: 1, borderColor: '#708c78', borderRadius: 12, backgroundColor: '#192c24'}, passwordInput: {flex: 1, minWidth: 0, color: '#f1f6f2', paddingHorizontal: 12, fontSize: 16}, show: {minWidth: 54, minHeight: 48, justifyContent: 'center', alignItems: 'center'}, forgot: {alignSelf: 'flex-start', marginVertical: -5}, primary: {minHeight: 54, backgroundColor: '#e7efb7', borderColor: '#e7efb7'}, primarySignup: {marginTop: 6}, primaryText: {color: '#142c20', fontSize: 16, fontWeight: '600'}, switch: {flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center', justifyContent: 'center', marginTop: -5}, switchWide: {justifyContent: 'flex-start'},
});
