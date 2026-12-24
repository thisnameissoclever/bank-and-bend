import {useWindowDimensions} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {responsiveLayout} from './responsive-layout';

export function useResponsiveLayout() {
  const {width, height, fontScale} = useWindowDimensions();
  const {left, right} = useSafeAreaInsets();
  return responsiveLayout({width, height, fontScale, insetLeft: left, insetRight: right});
}
