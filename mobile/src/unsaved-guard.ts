export type LeaveDecision = 'proceed' | 'ignore' | 'prompt';

// What to do when something asks to leave a screen that holds drafts.
export function leaveDecision({dirty, busy}: {dirty: boolean; busy: boolean}): LeaveDecision {
  if (busy) return 'ignore';
  return dirty ? 'prompt' : 'proceed';
}

// Listed in the order the cards appear on screen.
const SETTINGS_CARDS = ['spacing', 'refresh', 'favorites', 'nearby'] as const;
export type SettingsCard = (typeof SETTINGS_CARDS)[number];
export type SaveResults = Partial<Record<SettingsCard, boolean>>;

// A card with no result had nothing to save.
export function firstFailedCard(results: SaveResults): SettingsCard | null {
  return SETTINGS_CARDS.find((card) => results[card] === false) ?? null;
}
