export type LegacyDraft = { visibility: 'private'; date: string | null; text: string; source: string };
export type LegacyPreview = { source: string; drafts: LegacyDraft[]; privateOriginal: {visibility: 'private'; text: string}; requiresReview: boolean; ownerReviewPossible: boolean };

const months = ['January','February','March','April','May','June','July','August','September','October','November','December'];

function headerDate(line: string): string | null {
 const match = /^(January|February|March|April|May|June|July|August|September|October|November|December) ([1-9]|[12][0-9]|3[01]), ([0-9]{4}):$/.exec(line);
 if (!match) return null;
 const month = months.indexOf(match[1]) + 1, day = Number(match[2]), year = Number(match[3]);
 const date = new Date(0);
 date.setUTCFullYear(year, month - 1, day);
 if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
 return `${match[3]}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function pacificDate(timestamp: string | null): string | null {
 if (!timestamp || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(timestamp)) return null;
 const calendar = /^(\d{4})-(\d{2})-(\d{2})/.exec(timestamp)!;
 const day = new Date(0);
 day.setUTCFullYear(Number(calendar[1]), Number(calendar[2]) - 1, Number(calendar[3]));
 if (day.getUTCFullYear() !== Number(calendar[1]) || day.getUTCMonth() !== Number(calendar[2]) - 1 || day.getUTCDate() !== Number(calendar[3])) return null;
 const date = new Date(timestamp);
 if (!Number.isFinite(date.getTime())) return null;
 const parts = new Intl.DateTimeFormat('en-US', {timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit'}).formatToParts(date);
 const value = (type: string) => parts.find(part => part.type === type)?.value;
 return `${value('year')}-${value('month')}-${value('day')}`;
}

// source segments concatenate to the original notes; this preview never changes them.
export function previewLegacyComments(notes: string, updatedAt: string | null, ownerReviewPossible: boolean): LegacyPreview {
 const headers: {start: number; body: number; date: string}[] = [];
 const lines = /([^\r\n]*)(\r\n|\n|\r|$)/g;
 for (const match of notes.matchAll(lines)) {
  if (!match[0]) continue;
  const date = match[2] ? headerDate(match[1]) : null;
  if (date) headers.push({start: match.index!, body: match.index! + match[0].length, date});
 }
 // An empty header may be literal content. Retain it in the surrounding draft.
 const candidates = headers.filter((header, index) => notes.slice(header.body, headers[index + 1]?.start ?? notes.length).trim().length > 0);
 const usable: typeof headers = [];
 for (const header of candidates) {
  if (usable.length === 0 || /(?:\r\n\r\n|(?<!\r)\n\n|\r\r)$/.test(notes.slice(0, header.start))) usable.push(header);
 }
 const drafts: LegacyDraft[] = [];
 const prefixEnd = usable[0]?.start ?? notes.length;
 const hasPrefix = notes.slice(0, prefixEnd).trim().length > 0;
 if (hasPrefix) drafts.push({visibility: 'private', date: pacificDate(updatedAt), text: notes.slice(0, prefixEnd), source: notes.slice(0, prefixEnd)});
 usable.forEach((header, index) => {
  const end = usable[index + 1]?.start ?? notes.length;
  drafts.push({visibility: 'private', date: header.date, text: notes.slice(header.body, end), source: notes.slice(index === 0 && !hasPrefix ? 0 : header.start, end)});
 });
 return {source: notes, drafts, privateOriginal: {visibility: 'private', text: notes}, requiresReview: drafts.length > 0, ownerReviewPossible: ownerReviewPossible === true};
}
