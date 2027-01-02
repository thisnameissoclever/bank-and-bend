import React, {useState} from 'react';
import {Pressable, Text, View} from 'react-native';
import {rangeValue} from './filter-draft';
import {useSliderGesture} from './use-slider-gesture';
import {styles as s} from './filter-styles';
import {useDisplayDensity} from './DisplayDensity';

type Option = {value: string; label: string};

export function Choices({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Option[];
  value: string[];
  onChange: (v: string[]) => void;
}) {
  const density = useDisplayDensity();
  return (
    <View style={[s.group, {marginTop: density.itemGap}]}>
      <Text style={s.label}>{label}</Text>
      <View style={[s.row, {rowGap: density.bodyGap}]}>
        {options.map((option) => {
          const selected = value.includes(option.value);
          return (
            <Pressable
              key={option.value}
              accessibilityRole="checkbox"
              accessibilityState={{checked: selected}}
              onPress={() =>
                onChange(selected ? value.filter((x) => x !== option.value) : [...value, option.value])
              }
              style={[s.chip, selected && s.chipSelected]}
            >
              <View style={[s.check, selected && s.checkSelected]}>
                {selected && <Text style={s.checkText}>✓</Text>}
              </View>
              <Text style={s.text}>{option.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function Range({
  label,
  value,
  min,
  max,
  step,
  onChange,
  display,
  onDragChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  display: string;
  onDragChange?: (dragging: boolean) => void;
}) {
  const [width, setWidth] = useState(1);
  const [preview, setPreview] = useState<number | null>(null);
  const shown = preview ?? value;
  const shownDisplay =
    preview === null
      ? display
      : label === 'Maximum drive'
        ? `Up to ${shown} min`
        : shown === min
          ? 'Any'
          : `${step === 0.1 ? shown.toFixed(1) : shown}+`;
  const pct = Math.max(0, Math.min(1, (shown - min) / (max - min)));
  const update = (x: number) => onChange(rangeValue(x, width, min, max, step));
  const gesture = useSliderGesture({
    onPreview: (x) => setPreview(rangeValue(x, width, min, max, step)),
    onCommit: update,
    onDragChange,
    onClear: () => setPreview(null),
  });
  return (
    <View>
      <View style={s.rangeHeader}>
        <Text style={[s.text, {flexShrink: 1}]}>{label}</Text>
        <Text style={s.muted}>{shownDisplay}</Text>
      </View>
      <View
        style={s.rangeTouch}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{min, max, now: value, text: display}}
        accessibilityActions={[{name: 'increment'}, {name: 'decrement'}]}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === 'increment' || e.nativeEvent.actionName === 'decrement') {
            onChange(
              Number(
                Math.max(
                  min,
                  Math.min(max, value + (e.nativeEvent.actionName === 'increment' ? step : -step)),
                ).toFixed(1),
              ),
            );
          }
        }}
        {...gesture}
      >
        <View style={s.track} pointerEvents="none">
          <View style={[s.fill, {width: `${pct * 100}%`}]} />
          <View style={[s.thumb, {left: `${pct * 100}%`}]} />
        </View>
      </View>
    </View>
  );
}

export function Select({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Option[];
  value: string;
  onChange: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const density = useDisplayDensity();
  return (
    <View style={[s.group, {marginTop: density.itemGap}]}>
      <Text style={s.label}>{label}</Text>
      <Pressable
        style={s.select}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${options.find((x) => x.value === value)?.label ?? value}`}
        accessibilityState={{expanded: open}}
        onPress={() => setOpen(!open)}
      >
        <Text style={s.text}>{options.find((x) => x.value === value)?.label ?? value} ⌄</Text>
      </Pressable>
      {open &&
        options.map((option) => (
          <Pressable
            key={option.value}
            style={s.select}
            accessibilityRole="button"
            onPress={() => {
              onChange(option.value);
              setOpen(false);
            }}
          >
            <Text style={s.text}>{option.label}</Text>
          </Pressable>
        ))}
    </View>
  );
}
