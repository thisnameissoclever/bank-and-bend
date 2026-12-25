import React, {useEffect, useState} from 'react';
import {Modal, Pressable, StyleSheet, Text, View} from 'react-native';
import {Icon} from './ExploreIcons';
import Svg, {Path} from 'react-native-svg';
import {d} from './detail-styles';
import {type MobileFavoriteController} from './account-favorites';

export function MobileFavorite({controller, name}: {controller: MobileFavoriteController; name: string}) {
  const [state, setState] = useState(controller.getState());
  useEffect(() => {
    setState(controller.getState());
    const unsubscribe = controller.subscribe(setState);
    if (!controller.getState().loaded && !controller.getState().busy) void controller.refresh();
    return unsubscribe;
  }, [controller]);
  return <>
    <View style={styles.actions}>
      {state.saved ? <View accessibilityRole="text" accessibilityLabel={`${name} saved to favorites`} style={styles.saved}><Svg width={17} height={17} viewBox="0 0 20 20" accessibilityElementsHidden importantForAccessibility="no"><Path d="M10 17S2 12 2 7a4 4 0 0 1 8-2 4 4 0 0 1 8 2c0 5-8 10-8 10Z" fill="#e7efb7" /></Svg><Text style={styles.savedText}>Saved</Text></View> :
        <Pressable accessibilityRole="button" accessibilityLabel={`Save ${name} to favorites`} accessibilityState={{disabled: state.busy}} disabled={state.busy} onPress={() => { void controller.save(); }} style={[d.button, d.actionRow, styles.control]}><Icon name="heart" color="#d9edc3" /><Text style={d.link}>Save</Text></Pressable>}
      {state.saved && <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${name} from favorites`} disabled={state.busy} accessibilityState={{disabled: state.busy}} onPress={() => { void controller.remove(); }} style={[d.button, styles.remove]}><Text style={d.link}>Remove</Text></Pressable>}
    </View>
    <Modal visible={state.prompt} transparent animationType="fade" onRequestClose={controller.cancel}>
      <View style={styles.overlay}><View accessibilityViewIsModal style={styles.dialog}>
        <Text accessibilityRole="header" style={styles.title}>Save {name} to favorites</Text>
        <View style={styles.choices}>
          <Pressable accessibilityRole="button" onPress={() => { void controller.authenticate('login'); }} style={[styles.choice, styles.primary]}><Text style={styles.primaryText}>Log in</Text></Pressable>
          <Pressable accessibilityRole="button" onPress={() => { void controller.authenticate('signup'); }} style={styles.choice}><Text style={d.link}>Sign up</Text></Pressable>
        </View>
        <Pressable accessibilityRole="button" onPress={controller.cancel} style={styles.cancel}><Text style={d.link}>Cancel</Text></Pressable>
      </View></View>
    </Modal>
  </>;
}
const styles = StyleSheet.create({
  actions: {flexDirection: 'row', gap: 8, alignItems: 'center'}, control: {minHeight: 48}, saved: {minHeight: 48, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', gap: 6}, savedText: {color: '#e7efb7', fontSize: 14, fontWeight: '600'}, remove: {minHeight: 48, justifyContent: 'center', backgroundColor: 'transparent'},
  overlay: {flex: 1, justifyContent: 'center', alignItems: 'center', padding: 16, backgroundColor: 'rgba(5,13,9,0.84)'}, dialog: {width: '100%', maxWidth: 360, paddingTop: 20, paddingHorizontal: 20, paddingBottom: 6, borderRadius: 20, borderWidth: 1, borderColor: '#466953', backgroundColor: '#20352b'}, title: {color: '#f1f7f1', fontSize: 20, lineHeight: 25, fontWeight: '700'}, choices: {flexDirection: 'row', gap: 8, marginTop: 16}, choice: {flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#466953', borderRadius: 9, backgroundColor: '#192c23', padding: 10}, primary: {backgroundColor: '#e7efb7', borderColor: '#e7efb7'}, primaryText: {color: '#0c1914', fontSize: 14, fontWeight: '600'}, cancel: {alignSelf: 'center', minWidth: 72, minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: 2},
});
