import React, {useEffect, useRef, useState} from 'react';
import {Animated, StyleSheet, Text, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';

let present: ((message: string) => void) | null = null;

export function showToast(message: string) {
  present?.(message);
}

// Mounted once at the app root, so a message outlives the screen that raised it.
export function ToastHost() {
  const insets = useSafeAreaInsets();
  // A new object for every call restarts the timing, even when the words repeat.
  const [toast, setToast] = useState<{message: string} | null>(null);
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    present = (message) => setToast({message});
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
    <View pointerEvents="none" accessibilityLiveRegion="polite" style={[styles.host, {bottom: insets.bottom + 24}]}>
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
