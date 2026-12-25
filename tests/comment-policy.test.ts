import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizeCommentDraft, canReadComment, canReadCommentPhoto, canEditComment, canRemoveComment} from '../lib/comment-policy.ts';
import type {CommentPrincipal, CommentAccess} from '../lib/comment-policy.ts';
const account: CommentPrincipal = {kind:'account', userId:'u1', username:'River Otter', termsAccepted:true, validatedPhotoIds:[]};
const other: CommentPrincipal = {kind:'account', userId:'u2', username:'Other Person', termsAccepted:true, validatedPhotoIds:[]};
const guest: CommentPrincipal = {kind:'guest', verifiedGuestId:'g1', termsAccepted:true, validatedPhotoIds:[]};

test('normalizes guest and account drafts without trusting names or visibility', () => {
 assert.deepEqual(normalizeCommentDraft({name:' Guest ', text:' Hello '}, guest), {ok:true,draft:{text:'Hello',authorName:'Guest',visibility:'public',photoIds:[]}});
 assert.deepEqual(normalizeCommentDraft({name:'spoof', text:' Hi ', visibility:'private'}, account), {ok:true,draft:{text:'Hi',authorName:'River Otter',visibility:'private',photoIds:[]}});
 assert.equal(normalizeCommentDraft({name:'A',text:'x',visibility:'private'},guest).ok,false);
 assert.equal(normalizeCommentDraft({text:'x',visibility:'PRIVATE'},account).ok,false);
 assert.equal(normalizeCommentDraft({text:'x',termsAccepted:true},account).ok,false);
 assert.equal(normalizeCommentDraft({text:'x',authorId:'u2'},account).ok,false);
 assert.equal(normalizeCommentDraft({text:'x'}, {...account, username:'person@example.com'}).ok,false);
});

test('requires accepted terms, content, and a name; photos require an account', () => {
 assert.deepEqual(normalizeCommentDraft({text:'x'}, {...account,termsAccepted:false}), {ok:false,reason:'terms-required'});
 assert.deepEqual(normalizeCommentDraft({name:'G',text:'x',photoRequested:true},guest), {ok:false,reason:'sign-in-required'});
 assert.deepEqual(normalizeCommentDraft({name:'G',text:' '},guest), {ok:false,reason:'content-required'});
 assert.deepEqual(normalizeCommentDraft({text:'x'},guest), {ok:false,reason:'name-required'});
 assert.equal(normalizeCommentDraft({text:''}, {...account,validatedPhotoIds:['photo_1']}).ok,true);
 assert.equal(normalizeCommentDraft({text:''}, {...account,validatedPhotoIds:['https://example.com/a']}).ok,false);
 assert.equal(normalizeCommentDraft({text:42},account).ok,false);
});

test('private comments and photos are author-only, including for guests', () => {
 const own: CommentAccess = {visibility:'private',author:{kind:'account',userId:'u1'}};
 assert.equal(canReadComment(own,account),true);
 for (const actor of [other,guest,null]) {
  assert.equal(canReadComment(own,actor),false);
  assert.equal(canReadCommentPhoto(own,actor),false);
  assert.equal(canEditComment(own,actor),false);
  assert.equal(canRemoveComment(own,actor),false);
 }
 assert.equal(canEditComment(own,account),true);
 const guestComment: CommentAccess = {visibility:'public',author:{kind:'guest',verifiedGuestId:'g1'}};
 assert.equal(canReadComment(guestComment,null),true);
 assert.equal(canRemoveComment(guestComment,guest),true);
 assert.equal(canRemoveComment(guestComment,{...guest,verifiedGuestId:null}),false);
});


test('requested and validated photos cannot be silently dropped or duplicated', () => {
 assert.deepEqual(normalizeCommentDraft({text:'x', photoRequested:true}, account), {ok:false,reason:'invalid'});
 assert.equal(normalizeCommentDraft({text:'x'}, account).ok, true);
 assert.equal(normalizeCommentDraft({text:'x',photoIds:['forged']}, account).ok, false);
 assert.equal(normalizeCommentDraft({text:'x'}, {...account,validatedPhotoIds:['p1','p1']}).ok, false);
 assert.deepEqual(normalizeCommentDraft({name:'G',text:'x',photoRequested:true}, {...guest,termsAccepted:false}), {ok:false,reason:'sign-in-required'});
 assert.deepEqual(normalizeCommentDraft({text:'x'}, {...account,termsAccepted:false}), {ok:false,reason:'terms-required'});
});

test('private guest records cannot be read even by the verified guest', () => {
 const malformed: CommentAccess = {visibility:'private',author:{kind:'guest',verifiedGuestId:'g1'}};
 assert.equal(canReadComment(malformed, guest), false);
 assert.equal(canReadCommentPhoto(malformed, guest), false);
 assert.equal(canEditComment(malformed, guest), false);
 assert.equal(canRemoveComment(malformed, guest), false);
});


test('guest posting requires a trusted verified guest identifier', () => {
 for (const verifiedGuestId of [null, '', '   ']) {
  assert.deepEqual(normalizeCommentDraft({name:'Guest',text:'x'}, {...guest,verifiedGuestId}), {ok:false,reason:'invalid'});
  assert.deepEqual(normalizeCommentDraft({name:'Guest',text:'x',photoRequested:true}, {...guest,verifiedGuestId}), {ok:false,reason:'sign-in-required'});
 }
 assert.equal(normalizeCommentDraft({name:'Guest',text:'x'}, guest).ok, true);
});
