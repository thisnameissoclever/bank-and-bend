import {StyleSheet} from 'react-native';
export const d = StyleSheet.create({
  screen: {flex: 1, backgroundColor: '#0c1914'},
  content: {padding: 18, paddingBottom: 48},
  top: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18},
  text: {color: '#f1f7f1', fontSize: 15},
  muted: {color: '#b5c8bd', fontSize: 14, lineHeight: 20},
  link: {color: '#d9edc3', fontSize: 14, fontWeight: '600'},
  title: {color: '#f1f7f1', fontSize: 27, fontWeight: '700'},
  heading: {color: '#f1f7f1', fontSize: 17, fontWeight: '700', marginBottom: 6},
  row: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8},
  wrap: {flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 8},
  button: {
    borderWidth: 1,
    borderColor: '#466953',
    borderRadius: 9,
    padding: 11,
    backgroundColor: '#192c23',
  },
  tabs: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 18,
    borderBottomWidth: 1,
    borderColor: '#314a3d',
    paddingVertical: 14,
  },
  section: {marginTop: 18},
  card: {
    backgroundColor: '#182b22',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#30483b',
    paddingHorizontal: 10,
  },
  scoreRow: {
    minHeight: 44,
    borderBottomWidth: 1,
    borderBottomColor: '#30483b',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  scoreValue: {color: '#bce2b4', fontSize: 17, fontWeight: '700'},
  small: {color: '#b5c8bd', fontSize: 12},
  paragraph: {color: '#cad7cf', fontSize: 14, lineHeight: 20, marginBottom: 7},
  track: {height: 3, backgroundColor: '#3b5548', marginVertical: 8},
  fill: {height: 3, backgroundColor: '#bce2b4'},
  badge: {backgroundColor: '#203d2d', borderRadius: 12, padding: 12, alignItems: 'center'},
  divider: {borderBottomWidth: 1, borderColor: '#30483b', paddingBottom: 12, marginBottom: 12},
});

export function scoreColor(value: number | null) {
  return value === null ? '#b5c8bd' : value <= 4 ? '#f2bd92' : value <= 6 ? '#e5e59b' : '#bce2b4';
}
