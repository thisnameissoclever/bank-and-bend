import React from 'react';
import {View} from 'react-native';
import {m} from './map-styles';

export function LocationDot() {
  return <View pointerEvents="none" style={m.locationHalo}><View style={m.locationDot} /></View>;
}
