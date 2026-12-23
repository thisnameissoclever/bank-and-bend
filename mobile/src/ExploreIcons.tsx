import React from 'react';
import Svg, { Path, Circle, Rect } from 'react-native-svg';

export function Logo() { return <Svg width={34} height={34} viewBox="0 0 64 64"><Rect width="64" height="64" rx="16" fill="#133e36"/><Path d="M12 35c8-17 28-18 39-3-10 15-29 15-39 3Zm0 0-6-8v16Z" fill="#e7efb7"/><Circle cx="42" cy="31" r="2" fill="#133e36"/></Svg>; }
const paths = { search: 'M11 11l5 5M13 8a5 5 0 1 1-10 0 5 5 0 0 1 10 0Z', filter: 'M2 4h16M2 10h16M2 16h16M6 2v4M14 8v4M8 14v4', list: 'M7 4h11M7 10h11M7 16h11M2 4h1M2 10h1M2 16h1', map: 'M2 4l5-2 6 2 5-2v14l-5 2-6-2-5 2V4ZM7 2v14M13 4v14', chevron: 'M7 4l5 6-5 6', down: 'M4 7l6 6 6-6', offline: 'M2 2l16 16M3 7c3-3 9-4 14 0M6 10c2-2 5-2 7-1M9 14l1 1' } as const;
export function Icon({name, size=17, color='#c3d6c8'}: {name:keyof typeof paths; size?:number; color?:string}) { return <Svg width={size} height={size} viewBox="0 0 20 20"><Path d={paths[name]} stroke={color} strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round"/></Svg>; }
