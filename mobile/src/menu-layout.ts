export function menuLayout(width: number, view: 'list' | 'map', offline: boolean) {
  return {
    panelWidth: width <= 420 ? '100%' as const : 380,
    showSort: view === 'list',
    showMapStyle: view === 'map' && !offline,
  };
}
