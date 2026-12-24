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
export function responsiveLayout({width, height, fontScale, insetLeft, insetRight}: LayoutMetrics) {
  const availableWidth = Math.max(0, width - insetLeft - insetRight);
  const scale = Math.max(0.85, fontScale);
  return {
    availableWidth,
    columns: availableWidth >= 48 + 2 * 265 * scale,
    filterColumns: Math.min(availableWidth, 660) >= 56 + 2 * 220 * scale,
    headerControlsInline: availableWidth >= 46 + 620 * scale,
    compactHeader: height <= 500 && availableWidth >= 36 + 590 * scale,
    compactTabs: availableWidth < 46 + 248 * scale,
  };
}
