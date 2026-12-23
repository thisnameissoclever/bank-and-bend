import React from 'react';
import {Pressable,Text} from 'react-native';
import {overall,color,scoreInk,type ScoreWeights,type Spot} from '@bank-and-bend/core/model';
import {m} from './map-styles';
export function MapPin({spots,weights,onPress}:{spots:Spot[];weights:ScoreWeights;onPress:()=>void}) {
 const score=spots.length===1 ? overall(spots[0],weights) : null;
 return <Pressable style={m.pin} onPress={onPress} accessibilityRole="button" accessibilityLabel={spots.length===1?`Open ${spots[0].name}`:`Show ${spots.length} nearby spots`}>
  <Text style={[m.badge,m.score,{backgroundColor:color(score),color:scoreInk(score)}]}>{spots.length>1?`${spots.length} spots`:score===null?'?':score.toFixed(1)}</Text>
  {spots.length===1 && <Text style={m.name} numberOfLines={2}>{spots[0].name}</Text>}
 </Pressable>;
}
