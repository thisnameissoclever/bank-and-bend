import React, {createContext, useContext} from 'react';
import {densityMetrics, type DisplayDensityMetrics} from './display-density';
import type {MapScoreSpacing} from './map-score-spacing';

const DisplayDensityContext = createContext<DisplayDensityMetrics>(densityMetrics.balanced);

export function DisplayDensityProvider({value, children}: {value: MapScoreSpacing; children: React.ReactNode}) {
  return <DisplayDensityContext.Provider value={densityMetrics[value]}>{children}</DisplayDensityContext.Provider>;
}

export function useDisplayDensity(): DisplayDensityMetrics {
  return useContext(DisplayDensityContext);
}
