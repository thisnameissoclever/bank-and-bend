import type {ScoreKey} from '@bank-and-bend/core/model';

export type SpotPage = 'overview' | 'scores' | 'comments';
export type SectionKey = ScoreKey | 'stocking' | 'sources';
export type ScrollTarget = SectionKey | 'body';
type PendingScroll = {target: ScrollTarget; page: SpotPage};

export function targetPageFor(target: ScrollTarget, currentPage: SpotPage): SpotPage {
  if (target === 'body') return currentPage;
  return target === 'stocking' || target === 'sources' ? 'overview' : 'scores';
}

export function createSpotSectionScroller(options: {
  initialPage?: SpotPage;
  initialTarget?: ScrollTarget | null;
  scheduleFrame: (cb: () => void) => number;
  cancelFrame: (id: number) => void;
  scrollToY?: (y: number) => void;
}) {
  let scrollToY = options.scrollToY ?? (() => {});
  let spotId: string | null = null;
  let activePage: SpotPage = options.initialPage ?? 'overview';
  let sectionSignature = '';
  let bodyY: number | null = null;
  let tabsHeight: number | null = null;
  let positions: Partial<Record<SectionKey, number>> = {};
  let pending: PendingScroll | null = options.initialTarget
    ? {target: options.initialTarget, page: targetPageFor(options.initialTarget, activePage)}
    : null;
  let rafId: number | null = null;

  const cancelScheduled = () => {
    if (rafId !== null) {
      const id = rafId;
      rafId = null;
      options.cancelFrame(id);
    }
  };

  // Keep at most one pending frame so rapid tab switches cancel stale scrolls
  // instead of blocking the newer target behind a busy flag.
  const flush = () => {
    if (!pending || bodyY === null || tabsHeight === null) return;
    if (pending.page !== activePage) return;
    const offset = pending.target === 'body' ? 0 : positions[pending.target];
    if (offset === undefined) return;

    cancelScheduled();
    const expectedSpot = spotId;
    const expectedPage = activePage;
    const expectedSig = sectionSignature;
    const expectedTarget = pending.target;

    rafId = options.scheduleFrame(() => {
      rafId = null;
      if (
        spotId !== expectedSpot ||
        activePage !== expectedPage ||
        sectionSignature !== expectedSig ||
        !pending ||
        pending.target !== expectedTarget ||
        pending.page !== expectedPage ||
        bodyY === null ||
        tabsHeight === null
      ) {
        flush();
        return;
      }
      const currentOffset = expectedTarget === 'body' ? 0 : positions[expectedTarget];
      if (currentOffset === undefined) return;
      pending = null;
      scrollToY(Math.max(0, bodyY + currentOffset - tabsHeight - 8));
    });
  };

  const syncContext = (nextSpotId: string, nextPage: SpotPage, nextSectionSignature: string) => {
    if (spotId !== null && spotId !== nextSpotId) {
      spotId = nextSpotId;
      activePage = nextPage;
      sectionSignature = nextSectionSignature;
      bodyY = null;
      positions = {};
      pending = null;
      cancelScheduled();
      return;
    }
    if (spotId === null) {
      spotId = nextSpotId;
      activePage = nextPage;
      sectionSignature = nextSectionSignature;
      flush();
      return;
    }
    if (nextPage !== activePage || nextSectionSignature !== sectionSignature) {
      activePage = nextPage;
      sectionSignature = nextSectionSignature;
      positions = {};
      cancelScheduled();
      flush();
    }
  };

  const setTabsHeight = (height: number) => {
    tabsHeight = height;
    flush();
  };

  const setBodyY = (y: number) => {
    bodyY = y;
    flush();
  };

  const setSectionPosition = (
    key: SectionKey,
    reportedPage: SpotPage,
    reportedSignature: string,
    y: number | null,
  ) => {
    if (reportedPage !== activePage || reportedSignature !== sectionSignature) return;
    if (y === null) {
      delete positions[key];
      return;
    }
    positions[key] = y;
    flush();
  };

  const requestSectionScroll = (target: SectionKey): SpotPage => {
    const next = targetPageFor(target, activePage);
    pending = {target, page: next};
    cancelScheduled();
    if (next === activePage) flush();
    return next;
  };

  const requestBodyScroll = (nextPage: SpotPage) => {
    pending = {target: 'body', page: nextPage};
    cancelScheduled();
    if (nextPage === activePage) flush();
  };

  const requestTopScroll = () => {
    pending = null;
    cancelScheduled();
    scrollToY(0);
  };

  const setScrollHandler = (handler: (y: number) => void) => {
    scrollToY = handler;
    flush();
  };

  // Preserve pending across StrictMode unmount/remount while canceling frames
  // and detaching the handler so unmounted refs are never invoked.
  const dispose = () => {
    cancelScheduled();
    scrollToY = () => {};
  };

  return {
    syncContext,
    setTabsHeight,
    setBodyY,
    setSectionPosition,
    requestSectionScroll,
    requestBodyScroll,
    requestTopScroll,
    setScrollHandler,
    dispose,
  };
}
