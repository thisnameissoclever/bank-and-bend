import React, {useEffect, useRef, useState} from 'react';
import {Animated, StyleSheet, Text, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';

// 'bottom' floats over the foot of the screen. 'backBar' sits at the right end of a screen's back
// bar, for a screen whose own controls reach the bottom. The back label fills the left end and can
// reach the middle ("Account & settings" on a narrow phone), so the right end is the free part.
export type ToastPlace = 'bottom' | 'backBar';

let present: ((message: string, place: ToastPlace) => void) | null = null;

export function showToast(message: string, place: ToastPlace = 'bottom') {
  present?.(message, place);
}

// Mounted once at the app root, so a message outlives the screen that raised it.
export function ToastHost() {
  const insets = useSafeAreaInsets();
  // A new object for every call restarts the timing, even when the words repeat.
  const [toast, setToast] = useState<{message: string; place: ToastPlace} | null>(null);
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    present = (message, place) => setToast({message, place});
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
  return (
    <View pointerEvents="none" accessibilityLiveRegion="polite" style={[styles.host, toast?.place === 'backBar' ? {top: insets.top + 10, alignItems: 'flex-end'} : {bottom: insets.bottom + 24}]}>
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
