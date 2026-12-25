import {test} from 'node:test';
import assert from 'node:assert/strict';
import {appendComment} from '../lib/comments.ts';
import {previewLegacyComments} from '../lib/comment-import.ts';

test('preview preserves appended comments and Pacific prefix date', () => {
 let notes = 'Earlier 🐟\r\ntext';
 notes = appendComment(notes, 'First\nline', new Date('2026-10-25T01:30:00Z'));
 notes = appendComment(notes, 'Second', new Date('2026-10-25T02:00:00Z'));
 const result = previewLegacyComments(notes, '2026-10-25T01:00:00Z', true);
 assert.deepEqual(result.drafts.map(d => d.date), ['2026-10-24', '2026-10-24', '2026-10-24']);
 assert.ok(result.drafts.every(d => d.visibility === 'private'));
 assert.equal(result.drafts.map(d => d.source).join(''), notes);
 assert.match(result.drafts[1].text, /First\nline/);
 assert.equal(result.ownerReviewPossible, true);
});

test('invalid and empty headers remain text and missing dates stay unknown', () => {
 const notes = 'February 30, 2026:\r\nwrong\r\nOctober 1, 2026:\r\nOctober 2, 2026:\r\nvalid';
 const result = previewLegacyComments(notes, null, false);
 assert.equal(result.drafts.length, 2);
 assert.equal(result.drafts[0].date, null);
 assert.match(result.drafts[0].text, /October 1, 2026:/);
 assert.equal(result.drafts[1].date, '2026-10-02');
 assert.equal(result.drafts.map(d => d.source).join(''), notes);
 assert.equal(previewLegacyComments('prefix', '2026-02-30T12:00:00Z', false).drafts[0].date, null);
 assert.deepEqual(previewLegacyComments('', null, false).drafts, []);
});

test('a date-looking content line is preserved in the source preview', () => {
 const notes = 'October 1, 2026:\nfirst\nOctober 2, 2026:\nsecond';
 assert.equal(previewLegacyComments(notes, null, true).drafts.map(d => d.source).join(''), notes);
});


test('blank source is retained without empty drafts and whitespace prefixes stay in source', () => {
 const blank = previewLegacyComments(' \r\n ', null, false);
 assert.equal(blank.source, ' \r\n ');
 assert.deepEqual(blank.drafts, []);
 const notes = ' \r\nOctober 24, 2026:\r\nText';
 const preview = previewLegacyComments(notes, null, true);
 assert.equal(preview.drafts.length, 1);
 assert.equal(preview.drafts[0].text, 'Text');
 assert.equal(preview.drafts[0].source, notes);
});


test('date lines within comment text stay visible and ambiguous splits require review', () => {
 let notes = appendComment('', 'First line\nOctober 25, 2026:\nliteral', new Date('2026-10-25T01:30:00Z'));
 notes = appendComment(notes, 'Second\n\nOctober 26, 2026:\nambiguous', new Date('2026-10-25T02:00:00Z'));
 const preview = previewLegacyComments(notes, null, false);
 assert.equal(preview.drafts[0].text, 'First line\nOctober 25, 2026:\nliteral\n\n');
 assert.deepEqual(preview.drafts.map(d => d.date), ['2026-10-24','2026-10-24','2026-10-26']);
 assert.equal(preview.drafts.map(d => d.source).join(''), notes);
 assert.equal(preview.requiresReview, true);
 assert.deepEqual(preview.privateOriginal, {visibility:'private',text:notes});
});

test('CRLF date content and ambiguous separators preserve the private original', () => {
 const notes = 'prefix\r\nOctober 1, 2026:\r\nline\r\nOctober 2, 2026:\r\nliteral\r\n\r\nOctober 2, 2026:\r\nnext';
 const preview = previewLegacyComments(notes, '2026-10-03T12:00:00Z', true);
 assert.equal(preview.drafts[1].text, 'line\r\nOctober 2, 2026:\r\nliteral\r\n\r\n');
 assert.equal(preview.drafts[2].text, 'next');
 assert.equal(preview.drafts.map(d => d.source).join(''), notes);
 assert.equal(preview.privateOriginal.text, notes);
 assert.equal(preview.requiresReview, true);
});
