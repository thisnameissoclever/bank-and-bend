import React, {useEffect, useRef, useState} from 'react';
import {Animated, StyleSheet, Text, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';

// Distance below the status bar. A screen with a back bar has room in the middle of that bar.
// Explore and Stocking fill their top row, so there the toast sits on the tab row beneath it.
export const TOAST_IN_BACK_BAR = 10;
export const TOAST_ON_TAB_ROW = 68;

let present: ((message: string, top: number) => void) | null = null;

export function showToast(message: string, top: number = TOAST_ON_TAB_ROW) {
  present?.(message, top);
}

// Mounted once at the app root, so a message outlives the screen that raised it.
export function ToastHost() {
  const insets = useSafeAreaInsets();
  // A new object for every call restarts the timing, even when the words repeat.
  const [toast, setToast] = useState<{message: string; top: number} | null>(null);
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    present = (message, top) => setToast({message, top});
    return () => { present = null; };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const animation = Animated.sequence([
      Animated.timing(opacity, {toValue: 1, duration: 150, useNativeDriver: true}),
      Animated.delay(2000),
      Animated.timing(opacity, {toValue: 0, duration: 250, useNativeDriver: true}),
    ]);
    animation.start(({finished}) => {
      if (finished) setToast(null);
    });
    return () => animation.stop();
  }, [toast, opacity]);

  // The live region stays mounted so Android announces text that appears in it.
  // It shows near the top. At the bottom it landed on the Save changes button that raised it,
  // and keeping that button clear cost the screen a permanent empty band.
  return (
    <View pointerEvents="none" accessibilityLiveRegion="polite" style={[styles.host, {top: insets.top + (toast?.top ?? TOAST_ON_TAB_ROW)}]}>
      {toast && (
        <Animated.View style={[styles.pill, {opacity}]}>
          <Text style={styles.text}>{toast.message}</Text>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  host: {position: 'absolute', left: 16, right: 16, alignItems: 'center'},
  pill: {
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#3c594b',
    backgroundColor: '#263c32',
  },
  text: {color: '#eef5f0', fontSize: 14, fontWeight: '600'},
});
