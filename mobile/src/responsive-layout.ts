export type LayoutMetrics = {
  width: number;
  height: number;
  fontScale: number;
  insetLeft: number;
  insetRight: number;
};

export const detailTabLayout = {
  inlineWrap: 'nowrap',
  compactWrap: 'wrap',
  compactBasis: '50%',
} as const;

// Widths include the existing horizontal padding and the space between columns.
export function responsiveLayout({width, fontScale, insetLeft, insetRight}: LayoutMetrics) {
  const availableWidth = Math.max(0, width - insetLeft - insetRight);
  const scale = Math.max(0.85, fontScale);
  return {
    availableWidth,
    columns: availableWidth >= 48 + 2 * 265 * scale,
    filterColumns: Math.min(availableWidth, 660) >= 56 + 2 * 220 * scale,
    compactTabs: availableWidth < 46 + 248 * scale,
  };
}

export function previewMaxHeight(containerHeight: number) {
  return Math.max(0, Math.min(250, Math.max(containerHeight - 180, Math.min(120, containerHeight / 2))));
}

export function previewHeight(containerHeight: number, contentHeight: number | null) {
  const cap = previewMaxHeight(containerHeight);
  return contentHeight === null || contentHeight <= 0 ? cap : Math.min(cap, contentHeight);
}

export function previewMapHeight(containerHeight: number, contentHeight: number | null) {
  return Math.max(0, containerHeight - previewHeight(containerHeight, contentHeight));
}
