import {gestureIntent} from './filter-draft.ts';

type Point = {pageX: number; pageY: number; locationX: number};
type Callbacks = {
  preview: (x: number) => void;
  commit: (x: number) => void;
  drag: (active: boolean) => void;
  clear: () => void;
};

export function createSliderGesture(callbacks: Callbacks) {
  let state: 'idle' | 'pending' | 'drag' = 'idle';
  let start: Point = {pageX: 0, pageY: 0, locationX: 0};
  const reset = () => {
    if (state === 'drag') callbacks.drag(false);
    state = 'idle';
    callbacks.clear();
  };
  const intent = (point: Point) => gestureIntent(point.pageX - start.pageX, point.pageY - start.pageY);
  const position = (point: Point) => start.locationX + point.pageX - start.pageX;
  return {
    start(point: Point, touches: number, disabled: boolean) {
      reset();
      if (disabled || touches !== 1) return;
      start = point;
      state = 'pending';
    },
    shouldClaim(point: Point) {
      return state === 'drag' || (state === 'pending' && intent(point) === 'horizontal');
    },
    move(point: Point, touches: number, disabled: boolean) {
      if (state === 'idle') return;
      if (disabled || touches !== 1) { reset(); return; }
      if (state === 'pending') {
        const direction = intent(point);
        if (direction === 'vertical') { reset(); return; }
        if (direction === 'horizontal') { state = 'drag'; callbacks.drag(true); }
      }
      if (state === 'drag') callbacks.preview(position(point));
    },
    end(point: Point, touches: number, disabled: boolean) {
      if (state === 'idle') return;
      if (!disabled && touches === 0 && (state === 'drag' || intent(point) === 'tap')) {
        callbacks.commit(position(point));
      }
      reset();
    },
    cancel: reset,
  };
}

export function weightValue(x: number, width: number, thumbSize: number): number {
  const usable = Math.max(1, width - thumbSize);
  const ratio = Math.max(0, Math.min(1, (x - thumbSize / 2) / usable));
  return Math.round(ratio * 100);
}
