import React from 'react';
import {Pressable, Text, View} from 'react-native';
import {menu as m} from './menu-styles';
import type {MapScoreSpacing as Spacing} from './map-score-spacing';

const OPTIONS: {value: Spacing; label: string}[] = [
  {value: 'comfy', label: 'Comfy'},
  {value: 'balanced', label: 'Balanced'},
  {value: 'dense', label: 'Dense'},
];

export function MapScoreSpacing({value, onChange, disabled = false}: {value: Spacing; onChange: (value: Spacing) => void; disabled?: boolean}) {
  return (
    <View>
      <Text style={m.spacingTitle}>Map score spacing</Text>
      <View style={[m.segment, m.spacingSegment]} accessibilityRole="radiogroup" accessibilityLabel="Map score spacing">
        {OPTIONS.map(option => (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            disabled={disabled}
            accessibilityRole="radio"
            accessibilityState={{checked: value === option.value, disabled}}
            style={[m.segmentButton, value === option.value && m.selected]}
          >
            <Text style={[m.buttonText, value === option.value && m.selectedText]}>{option.label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
