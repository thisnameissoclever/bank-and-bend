import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createOpenAiCommentScreener} from '../lib/comment-screening.ts';

test('sends multimodal text and photo items to OpenAI omni-moderation-latest and approves clean results', async () => {
  let capturedBody: {model?: string; input?: Array<{type: string; text?: string; image_url?: {url: string}}>} = {};
  let capturedAuth = '';
  const screener = createOpenAiCommentScreener({
    apiKey: 'sk-test-key',
    fetchImpl: async (_url, init) => {
      capturedAuth = String((init?.headers as Record<string, string>).Authorization);
      capturedBody = JSON.parse(String(init?.body)) as typeof capturedBody;
      return Response.json({results: [{flagged: false, categories: {}}]});
    },
  });
  const decision = await screener.screen({
    text: 'Clear water along the east bank.',
    photos: [{bytes: new Uint8Array([1, 2, 3]), contentType: 'image/jpeg'}],
  });
  assert.deepEqual(decision, {status: 'approved', reason: null});
  assert.equal(capturedAuth, 'Bearer sk-test-key');
  assert.equal(capturedBody.model, 'omni-moderation-latest');
  const input = capturedBody.input ?? [];
  assert.equal(input.length, 2);
  assert.deepEqual(input[0], {type: 'text', text: 'Clear water along the east bank.'});
  assert.equal(input[1].type, 'image_url');
  assert.equal(input[1].image_url?.url, 'data:image/jpeg;base64,AQID');
});

test('supports photo-only screening and holds flagged content', async () => {
  const screener = createOpenAiCommentScreener({
    apiKey: 'sk-test-key',
    fetchImpl: async () => Response.json({results: [{flagged: true, categories: {harassment: true}}]}),
  });
  const decision = await screener.screen({
    text: '',
    photos: [{bytes: new Uint8Array([9, 8, 7]), contentType: 'image/png'}],
  });
  assert.equal(decision.status, 'held');
  assert.match(decision.reason ?? '', /harassment/);
});

test('fails closed to held when API key is missing or OpenAI fails', async () => {
  const noKey = createOpenAiCommentScreener({apiKey: ''});
  assert.equal((await noKey.screen({text: 'hi', photos: []})).status, 'held');

  const serverError = createOpenAiCommentScreener({
    apiKey: 'sk-test-key',
    fetchImpl: async () => new Response('down', {status: 500}),
  });
  assert.equal((await serverError.screen({text: 'hi', photos: []})).status, 'held');

  const thrown = createOpenAiCommentScreener({
    apiKey: 'sk-test-key',
    fetchImpl: async () => {
      throw new Error('network outage');
    },
  });
  assert.equal((await thrown.screen({text: 'hi', photos: []})).status, 'held');
});
