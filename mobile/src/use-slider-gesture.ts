import {useEffect, useRef} from 'react';
import type {GestureResponderEvent} from 'react-native';
import {createSliderGesture} from './slider-gesture';

type Options = {
  disabled?: boolean;
  onPreview: (x: number) => void;
  onCommit: (x: number) => void;
  onDragChange?: (active: boolean) => void;
  onClear: () => void;
};

export function useSliderGesture(options: Options) {
  const current = useRef(options);
  current.current = options;
  const gesture = useRef<ReturnType<typeof createSliderGesture> | null>(null);
  if (!gesture.current) {
    gesture.current = createSliderGesture({
      preview: (x) => current.current.onPreview(x),
      commit: (x) => current.current.onCommit(x),
      drag: (active) => current.current.onDragChange?.(active),
      clear: () => current.current.onClear(),
    });
  }
  const controller = gesture.current;
  useEffect(() => {
    if (options.disabled) controller.cancel();
  }, [controller, options.disabled]);
  useEffect(() => () => controller.cancel(), [controller]);
  const point = (event: GestureResponderEvent) => event.nativeEvent;
  return {
    onTouchStart: (event: GestureResponderEvent) => controller.start(point(event), event.nativeEvent.touches.length, !!current.current.disabled),
    onTouchMove: (event: GestureResponderEvent) => controller.move(point(event), event.nativeEvent.touches.length, !!current.current.disabled),
    onTouchEnd: (event: GestureResponderEvent) => controller.end(point(event), event.nativeEvent.touches.length, !!current.current.disabled),
    onTouchCancel: () => controller.cancel(),
    onMoveShouldSetResponder: (event: GestureResponderEvent) => !current.current.disabled && controller.shouldClaim(point(event)),
    onResponderTerminationRequest: () => false,
    onResponderRelease: (event: GestureResponderEvent) => controller.end(point(event), event.nativeEvent.touches.length, !!current.current.disabled),
    onResponderTerminate: () => controller.cancel(),
  };
}
