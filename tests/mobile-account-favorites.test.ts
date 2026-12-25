import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { createAccountFavoritesClient, FavoriteError, type AccountSession } from '../mobile/src/account-favorites.ts';

const identity = { userId: 'user-one', accessToken: 'secret-token' };
const response = (body: unknown, status = 200, account = identity.userId) => Response.json(body, { status, headers: { 'X-Confirmed-Account': account } });
const code = (expected: string) => (error: unknown) => error instanceof FavoriteError && error.code === expected && !error.message.includes('secret');

test('reads only favorites and revision from the existing personal response', async () => {
  let request: RequestInit | undefined;
  const client = createAccountFavoritesClient({ getSession: () => identity, fetch: async (url, init) => {
    assert.equal(url, 'https://bankandbend.com/api/me'); request = init;
    return response({ preferences: { secret: 'private' }, records: {
      lake: { favorite: true, revision: 3, notes: 'private', visited: true },
      legacy: { revision: 1, notes: 'private' },
    } });
  } });
  assert.deepEqual(await client.getFavorites(), [
    { spotId: 'lake', favorite: true, revision: 3 }, { spotId: 'legacy', favorite: false, revision: 1 },
  ]);
  assert.equal(request?.credentials, 'omit');
  assert.equal(request?.redirect, 'error');
  assert.equal(request?.cache, 'no-store');
  assert.deepEqual(request?.headers, { Authorization: 'Bearer secret-token', 'X-Confirmed-Account': 'user-one' });
});

test('writes only the favorite payload and includes revision zero', async () => {
  const client = createAccountFavoritesClient({ getSession: () => identity, fetch: async (_url, init) => {
    assert.equal(init?.method, 'POST');
    assert.deepEqual(JSON.parse(String(init?.body)), { kind: 'favorite', spotId: 'lake', favorite: true, expectedRevision: 0 });
    assert.equal(init?.credentials, 'omit');
    assert.equal(init?.redirect, 'error');
    return response({ record: { favorite: true, revision: 1, notes: 'private' } });
  } });
  assert.deepEqual(await client.saveFavorite('lake', true, 0), { spotId: 'lake', favorite: true, revision: 1 });
});

test('exposes authoritative favorite when a successful response has a different value', async () => {
  const client = createAccountFavoritesClient({ getSession: () => identity, fetch: async () => response({ record: { favorite: false, revision: 7, notes: 'private' } }) });
  await assert.rejects(client.saveFavorite('lake', true, 2), (error: unknown) => {
    assert.ok(error instanceof FavoriteError);
    assert.equal(error.code, 'conflict');
    assert.deepEqual(error.authoritative, { spotId: 'lake', favorite: false, revision: 7 });
    return true;
  });
});

test('refuses missing identity or token before a request', async () => {
  for (const session of [null, { userId: '', accessToken: 'token' }, { userId: 'user', accessToken: '' }]) {
    let called = false;
    const client = createAccountFavoritesClient({ getSession: () => session, fetch: async () => { called = true; throw Error('private'); } });
    await assert.rejects(client.getFavorites(), code('auth'));
    assert.equal(called, false);
  }
});

test('rejects a changed account during the response body read', async () => {
  let current: AccountSession | null = identity;
  const client = createAccountFavoritesClient({ getSession: () => current, fetch: async () => ({
    ok: true, status: 200, redirected: false, headers: new Headers({ 'X-Confirmed-Account': identity.userId }),
    json: async () => { current = { userId: 'user-two', accessToken: 'another-token' }; return { records: {} }; },
  } as Response) });
  await assert.rejects(client.getFavorites(), code('stale-session'));
});

test('rejects a POST response after sign-out', async () => {
  let current: AccountSession | null = identity;
  const client = createAccountFavoritesClient({ getSession: () => current, fetch: async () => {
    current = null;
    return response({ record: { favorite: true, revision: 1 } });
  } });
  await assert.rejects(client.saveFavorite('lake', true, 0), code('stale-session'));
});

test('checks the confirmed account and sanitizes status errors', async () => {
  for (const [status, expected] of [[401, 'auth'], [409, 'conflict'], [412, 'conflict'], [503, 'unavailable'], [403, 'request-failed']] as const) {
    const client = createAccountFavoritesClient({ getSession: () => identity, fetch: async () => response({ error: 'secret private error' }, status) });
    await assert.rejects(client.getFavorites(), code(expected));
  }
  const client = createAccountFavoritesClient({ getSession: () => identity, fetch: async () => response({ records: {} }, 200, 'other') });
  await assert.rejects(client.getFavorites(), code('stale-session'));
});

test('rejects malformed response data without returning private content', async () => {
  for (const data of [{}, { records: { lake: { favorite: 'yes', revision: 1, notes: 'secret' } } }, { records: { lake: { favorite: true, revision: -1 } } }]) {
    const client = createAccountFavoritesClient({ getSession: () => identity, fetch: async () => response(data) });
    await assert.rejects(client.getFavorites(), code('invalid-response'));
  }
  const client = createAccountFavoritesClient({ getSession: () => identity, fetch: async () => response({ record: { revision: 1 } }) });
  await assert.rejects(client.saveFavorite('lake', false, 0), code('invalid-response'));
});

test('times out through body reading and aborts the request', async () => {
  let signal: AbortSignal | undefined;
  const client = createAccountFavoritesClient({ getSession: () => identity, timeoutMs: 10, fetch: async (_url, init) => {
    signal = init?.signal as AbortSignal;
    return { ok: true, status: 200, redirected: false, headers: new Headers({ 'X-Confirmed-Account': identity.userId }), json: () => new Promise(() => {}) } as Response;
  } });
  await assert.rejects(client.getFavorites(), code('timeout'));
  assert.equal(signal?.aborted, true);
});

test('supports cancellation without a request when already aborted', async () => {
  const controller = new AbortController(); controller.abort();
  let called = false;
  const client = createAccountFavoritesClient({ getSession: () => identity, fetch: async () => { called = true; throw Error('private'); } });
  await assert.rejects(client.getFavorites(controller.signal), code('cancelled'));
  assert.equal(called, false);
});

test('cancels during response body reading and aborts the request', async () => {
  const controller = new AbortController();
  let requestSignal: AbortSignal | undefined;
  const client = createAccountFavoritesClient({ getSession: () => identity, fetch: async (_url, init) => {
    requestSignal = init?.signal as AbortSignal;
    return { ok: true, status: 200, redirected: false, headers: new Headers({ 'X-Confirmed-Account': identity.userId }), json: () => {
      controller.abort();
      return new Promise(() => {});
    } } as Response;
  } });
  await assert.rejects(client.getFavorites(controller.signal), code('cancelled'));
  assert.equal(requestSignal?.aborted, true);
});
