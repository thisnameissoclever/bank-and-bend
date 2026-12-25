import assert from 'node:assert/strict';
import {test} from 'node:test';
import {WEIGHTS, type ScoreWeights} from '../lib/model.ts';
import type {AccountSession} from '../mobile/src/account-favorites.ts';
import {createAccountRuntime, type AccountChange} from '../mobile/src/account-runtime.ts';
import {PRODUCTION_API_ORIGIN, resolveMobileApiOrigin} from '../mobile/src/api-origin.ts';
import {
  AccountSettingsError,
  ACCOUNT_WEIGHTS_KEY,
  createMobileProfileClient,
  createMobileWeightsClient,
  createWeightsStore,
  DEFAULT_WEIGHTS_KEY,
} from '../mobile/src/account-settings-client.ts';

const customWeights: ScoreWeights = {...WEIGHTS, seclusion: 95, scenery: 80};
const serverDefaults: ScoreWeights = {...WEIGHTS, seasonalProspects: 45};
const catalogDefaults: ScoreWeights = {...WEIGHTS, bankQuantity: 77};
const newerDefaults: ScoreWeights = {...WEIGHTS, accessEase: 66};
const sessionA: AccountSession = {userId: 'user-a', accessToken: 'token-a'};
const sessionB: AccountSession = {userId: 'user-b', accessToken: 'token-b'};

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    map,
    async getItem(key: string) { return map.get(key) ?? null; },
    async setItem(key: string, value: string) { map.set(key, value); },
    async removeItem(key: string) { map.delete(key); },
  };
}

function meResponse(
  weights: ScoreWeights,
  defaults: ScoreWeights,
  custom: boolean,
  version: string | null,
  account = 'user-a',
  url = 'https://bankandbend.com/api/me',
  defaultsRevision: number | null = 4,
) {
  const response = Response.json(
    {
      preferences: {weights},
      defaultWeights: defaults,
      defaultWeightsRevision: defaultsRevision,
      customWeights: custom,
      preferenceVersion: version,
    },
    {headers: {'X-Confirmed-Account': account}},
  );
  Object.defineProperty(response, 'url', {value: url});
  return response;
}

test('resolveMobileApiOrigin allows only production HTTPS or explicit loopback port', () => {
  assert.equal(resolveMobileApiOrigin(undefined), PRODUCTION_API_ORIGIN);
  assert.equal(resolveMobileApiOrigin('   '), PRODUCTION_API_ORIGIN);
  assert.equal(resolveMobileApiOrigin(PRODUCTION_API_ORIGIN), PRODUCTION_API_ORIGIN);
  assert.equal(resolveMobileApiOrigin('http://127.0.0.1:46938'), 'http://127.0.0.1:46938');
  assert.throws(() => resolveMobileApiOrigin('http://127.0.0.1'), RangeError);
  assert.throws(() => resolveMobileApiOrigin('http://localhost:46938'), RangeError);
  assert.throws(() => resolveMobileApiOrigin('http://bankandbend.com'), RangeError);
  assert.throws(() => resolveMobileApiOrigin('https://evil.example'), RangeError);
  assert.throws(() => resolveMobileApiOrigin('http://127.0.0.1:46938/api'), RangeError);
  assert.throws(() => resolveMobileApiOrigin('http://127.0.0.1:46938?x=1'), RangeError);
  assert.throws(() => resolveMobileApiOrigin('http://127.0.0.1:46938#frag'), RangeError);
  assert.throws(() => resolveMobileApiOrigin('http://user:pass@127.0.0.1:46938'), RangeError);
});

test('profile client sends bearer token, handles taken username, and deletes account cleanly', async () => {
  let current: AccountSession | null = sessionA;
  const seen: Array<{url: string; method: string; auth: string | null; confirmed: string | null; body: string | null}> = [];
  const client = createMobileProfileClient({
    getSession: () => current,
    fetch: async (input, init) => {
      const headers = new Headers(init?.headers);
      seen.push({
        url: String(input),
        method: init?.method ?? 'GET',
        auth: headers.get('Authorization'),
        confirmed: headers.get('X-Confirmed-Account'),
        body: init?.body ? String(init.body) : null,
      });
      if (String(input).endsWith('/api/account') && init?.method === 'DELETE') {
        assert.equal(init.body, undefined);
        return Response.json({deleted: true});
      }
      if (init?.method === 'POST') {
        const parsed = JSON.parse(String(init.body)) as {username: string};
        if (parsed.username === 'taken-name') return Response.json({error: 'taken'}, {status: 409});
        return Response.json({username: parsed.username});
      }
      return Response.json({username: 'quiet-river-trout'});
    },
  });

  assert.deepEqual(await client.getProfile(), {username: 'quiet-river-trout'});
  await assert.rejects(
    client.saveProfile('taken-name'),
    (error: unknown) => error instanceof AccountSettingsError && error.code === 'taken',
  );
  assert.deepEqual(await client.saveProfile('silver-trout'), {username: 'silver-trout'});
  assert.equal(await client.deleteAccount(), true);
  assert.equal(seen[0].auth, 'Bearer token-a');
  assert.equal(seen[0].confirmed, 'user-a');
  assert.equal(seen[3].method, 'DELETE');
  assert.equal(seen[3].body, null);

  current = null;
  await assert.rejects(
    client.getProfile(),
    (error: unknown) => error instanceof AccountSettingsError && error.code === 'auth',
  );
});

test('profile client rejects redirected responses when url differs', async () => {
  const client = createMobileProfileClient({
    getSession: () => sessionA,
    fetch: async () => {
      const response = Response.json({username: 'x'});
      Object.defineProperty(response, 'url', {value: 'https://evil.example/api/account/profile'});
      return response;
    },
  });
  await assert.rejects(
    client.getProfile(),
    (error: unknown) => error instanceof AccountSettingsError && error.code === 'request-failed',
  );
});

test('weights client fetches defaults anonymously, handles save, single 409 retry, and reset', async () => {
  let reads = 0;
  let posts = 0;
  const client = createMobileWeightsClient({
    getSession: () => sessionA,
    fetch: async (input, init) => {
      const url = String(input);
      if (url.endsWith('/api/scoring')) return Response.json({weights: serverDefaults, revision: 6});
      if (init?.method === 'POST') {
        posts++;
        if (posts === 1) return Response.json({error: 'conflict'}, {status: 409});
        const body = JSON.parse(String(init.body)) as {command: {weights: ScoreWeights | null; expectedPreferenceVersion: string | null}};
        assert.equal(body.command.expectedPreferenceVersion, 'v2');
        return Response.json({ok: true});
      }
      reads++;
      if (reads === 1) return meResponse(WEIGHTS, WEIGHTS, false, 'v1', 'user-a', 'https://bankandbend.com/api/me', 5);
      if (reads === 2) return meResponse(WEIGHTS, WEIGHTS, false, 'v2', 'user-a', 'https://bankandbend.com/api/me', 5);
      return meResponse(customWeights, WEIGHTS, true, 'v3', 'user-a', 'https://bankandbend.com/api/me', 5);
    },
  });

  assert.deepEqual(await client.getDefaultWeights(), {weights: serverDefaults, revision: 6});
  const saved = await client.saveWeights(
    {weights: WEIGHTS, defaults: WEIGHTS, defaultsRevision: 5, custom: false, version: 'v1'},
    customWeights,
  );
  assert.equal(saved.kind, 'saved');
  assert.equal(posts, 2);
  if (saved.kind === 'saved') assert.deepEqual(saved.snapshot.weights, customWeights);
});

test('weights client stops after one 409 retry and guards null JSON response bodies', async () => {
  let posts = 0;
  let reads = 0;
  const conflictClient = createMobileWeightsClient({
    getSession: () => sessionA,
    fetch: async (_input, init) => {
      if (init?.method === 'POST') {
        posts++;
        return Response.json({error: 'conflict'}, {status: 409});
      }
      reads++;
      return meResponse(WEIGHTS, WEIGHTS, false, `v${reads}`);
    },
  });
  const conflict = await conflictClient.saveWeights(
    {weights: WEIGHTS, defaults: WEIGHTS, defaultsRevision: 4, custom: false, version: 'v1'},
    customWeights,
  );
  assert.equal(posts, 2);
  assert.equal(conflict.kind, 'conflict');

  const nullBodyClient = createMobileWeightsClient({
    getSession: () => sessionA,
    fetch: async () => new Response('null', {status: 200, headers: {'X-Confirmed-Account': 'user-a', 'Content-Type': 'application/json'}}),
  });
  await assert.rejects(
    nullBodyClient.readWeights(),
    (error: unknown) => error instanceof AccountSettingsError && error.code === 'invalid-response',
  );
});

test('weights store persists offline, refreshes defaults when signed out, and clears account weights on switch', async () => {
  let session: AccountSession | null = sessionA;
  const storage = memoryStorage();
  const client = createMobileWeightsClient({
    getSession: () => session,
    fetch: async (input) => {
      if (String(input).endsWith('/api/scoring')) return Response.json({weights: serverDefaults, revision: 6});
      return meResponse(customWeights, WEIGHTS, true, 'v2', session?.userId ?? 'none', 'https://bankandbend.com/api/me', 4);
    },
  });
  const store = createWeightsStore({storage, getSession: () => session, client});
  await store.hydrate();
  await store.refresh();
  assert.deepEqual(store.getEffectiveWeights(WEIGHTS, 1), customWeights);
  assert.ok(storage.map.has(ACCOUNT_WEIGHTS_KEY));
  assert.ok(storage.map.has(DEFAULT_WEIGHTS_KEY));

  // Offline reload as same user keeps cached custom weights.
  const offlineStore = createWeightsStore({
    storage,
    getSession: () => sessionA,
    client: createMobileWeightsClient({getSession: () => sessionA, fetch: async () => { throw new TypeError('offline'); }}),
  });
  await offlineStore.hydrate();
  await offlineStore.refresh();
  assert.deepEqual(offlineStore.getEffectiveWeights(WEIGHTS, 1), customWeights);

  // Signing out clears account weights and refreshes default weights from /api/scoring.
  session = null;
  store.clearAccount();
  await store.refresh();
  assert.deepEqual(store.getEffectiveWeights(WEIGHTS, 5), serverDefaults);
  assert.ok(!storage.map.has(ACCOUNT_WEIGHTS_KEY));

  // Hydrating a different user never leaks user A's cached weights.
  storage.map.set(ACCOUNT_WEIGHTS_KEY, JSON.stringify({
    userId: sessionA.userId,
    snapshot: {weights: customWeights, defaults: WEIGHTS, defaultsRevision: 4, custom: true, version: 'v2'},
  }));
  const otherUserStore = createWeightsStore({storage, getSession: () => sessionB, client});
  await otherUserStore.hydrate();
  assert.deepEqual(otherUserStore.getEffectiveWeights(WEIGHTS, 5), serverDefaults);
});

test('weights store picks the highest revision between catalog defaults and /api/scoring while keeping custom weights', async () => {
  let session: AccountSession | null = null;
  let serverRevision = 4;
  let serverPayload = serverDefaults;
  const storage = memoryStorage();
  const client = createMobileWeightsClient({
    getSession: () => session,
    fetch: async (input) => {
      if (String(input).endsWith('/api/scoring')) {
        return Response.json({weights: serverPayload, revision: serverRevision});
      }
      return meResponse(customWeights, serverPayload, true, 'v3', sessionA.userId, 'https://bankandbend.com/api/me', 4);
    },
  });
  const store = createWeightsStore({storage, getSession: () => session, client});
  await store.hydrate();
  await store.refresh();

  // Catalog rev 5 beats stored /api/scoring rev 4.
  assert.deepEqual(store.getEffectiveWeights(catalogDefaults, 5), catalogDefaults);

  // Foreground /api/scoring rev 6 beats catalog rev 5.
  serverRevision = 6;
  serverPayload = newerDefaults;
  await store.refresh();
  assert.deepEqual(store.getEffectiveWeights(catalogDefaults, 5), newerDefaults);

  // Lower revision /api/scoring response does not regress stored rev 6.
  serverRevision = 4;
  serverPayload = serverDefaults;
  await store.refresh();
  assert.deepEqual(store.getEffectiveWeights(catalogDefaults, 5), newerDefaults);

  // Signed-in custom account weights always override defaults regardless of catalog revision.
  session = sessionA;
  await store.refresh();
  assert.deepEqual(store.getEffectiveWeights(catalogDefaults, 99), customWeights);
});

test('signing in through the spot favorite prompt still refreshes account weights', async () => {
  let current: AccountSession | null = null;
  let sessionListener: ((change: AccountChange) => void) | undefined;
  let refreshCount = 0;
  const storage = memoryStorage();
  const weightsClient = createMobileWeightsClient({
    getSession: () => current,
    fetch: async () => meResponse(customWeights, serverDefaults, true, 'v1', 'user-a', 'https://bankandbend.com/api/me', 6),
  });
  const weightsStore = createWeightsStore({storage, getSession: () => current, client: weightsClient});
  const originalRefresh = weightsStore.refresh;
  weightsStore.refresh = async () => {
    refreshCount++;
    await originalRefresh();
  };

  const runtime = createAccountRuntime({
    store: storage,
    foregroundLocation: {
      read: async () => ({granted: false, canAskAgain: true}),
      request: async () => ({granted: false, canAskAgain: true}),
    },
    notifications: {
      read: async () => ({granted: false, canAskAgain: true}),
      request: async () => ({granted: false, canAskAgain: true}),
    },
    authentication: {
      email: async (_mode, _email, _password, signal) => {
        current = sessionA;
        sessionListener?.({session: current, operation: signal});
        return 'success';
      },
      provider: async () => 'cancelled',
      recover: async () => {},
      onError: () => {},
    },
    getSession: () => current,
    subscribeSession: (listener) => {
      sessionListener = listener;
      return () => { sessionListener = undefined; };
    },
    createFavoriteClient: () => ({
      getFavorites: async () => [],
      saveFavorite: async (spotId, favorite, revision) => ({spotId, favorite, revision: revision + 1}),
    }),
    onFirstLaunchError: () => {},
    onFavoriteError: () => {},
    weightsClient,
    weightsStore,
  });

  const controller = runtime.selectSpot('spearfish-lake');
  assert.ok(controller);
  await controller.save();
  assert.equal(controller.getState().prompt, true);
  const authPromise = controller.authenticate('login');
  await runtime.accountSession.submit('angler@example.com', 'password123');
  await authPromise;
  await new Promise((resolve) => setTimeout(resolve, 10));

  assert.equal(refreshCount, 1);
  assert.deepEqual(runtime.getEffectiveWeights(WEIGHTS, 5), customWeights);
  runtime.dispose();
});

test('cold-start offline restore keeps cached custom weights and username until a different account signs in', async () => {
  const storage = memoryStorage();
  storage.map.set(ACCOUNT_WEIGHTS_KEY, JSON.stringify({
    userId: sessionA.userId,
    snapshot: {weights: customWeights, defaults: serverDefaults, defaultsRevision: 4, custom: true, version: 'v2'},
  }));
  storage.map.set('account-profile-v1', JSON.stringify({userId: sessionA.userId, username: 'cached-angler'}));

  let current: AccountSession | null = null;
  let sessionListener: ((change: AccountChange) => void) | undefined;
  const offlineWeightsClient = createMobileWeightsClient({
    getSession: () => current,
    fetch: async () => { throw new TypeError('offline'); },
  });
  const weightsStore = createWeightsStore({storage, getSession: () => current, client: offlineWeightsClient});
  const runtime = createAccountRuntime({
    store: storage,
    profileStore: storage,
    foregroundLocation: {read: async () => ({granted: false, canAskAgain: true}), request: async () => ({granted: false, canAskAgain: true})},
    notifications: {read: async () => ({granted: false, canAskAgain: true}), request: async () => ({granted: false, canAskAgain: true})},
    authentication: {email: async () => 'cancelled', provider: async () => 'cancelled', recover: async () => {}, onError: () => {}},
    getSession: () => current,
    subscribeSession: (listener) => {
      sessionListener = listener;
      return () => { sessionListener = undefined; };
    },
    createFavoriteClient: () => ({getFavorites: async () => [], saveFavorite: async (spotId, favorite, revision) => ({spotId, favorite, revision: revision + 1})}),
    onFirstLaunchError: () => {},
    onFavoriteError: () => {},
    weightsClient: offlineWeightsClient,
    weightsStore,
  });

  await weightsStore.hydrate();
  await new Promise((resolve) => setTimeout(resolve, 10));
  // Async SecureStore restore finishes after hydrate while still offline.
  current = sessionA;
  sessionListener?.({session: current});
  await new Promise((resolve) => setTimeout(resolve, 10));

  assert.deepEqual(runtime.getEffectiveWeights(WEIGHTS, 10), customWeights);
  assert.equal(runtime.getCachedUsername(), 'cached-angler');
  assert.ok(storage.map.has(ACCOUNT_WEIGHTS_KEY));

  // Switching to a different account clears user A's cached weights and username.
  current = sessionB;
  sessionListener?.({session: current});
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.deepEqual(runtime.getEffectiveWeights(catalogDefaults, 10), catalogDefaults);
  assert.equal(runtime.getCachedUsername(), null);
  assert.ok(!storage.map.has(ACCOUNT_WEIGHTS_KEY));
  runtime.dispose();
});

test('readWeights and saveWeights conflict sync weightsStore and deleteAccount tolerates same-user token refresh', async () => {
  const storage = memoryStorage();
  let current: AccountSession | null = sessionA;
  const freshWeights: ScoreWeights = {...WEIGHTS, scenery: 91};
  const conflictWeights: ScoreWeights = {...WEIGHTS, bankQuality: 73};
  let posts = 0;
  let reads = 0;
  const weightsClient = createMobileWeightsClient({
    getSession: () => current,
    fetch: async (_input, init) => {
      if (init?.method === 'POST') {
        posts++;
        return Response.json({error: 'conflict'}, {status: 409});
      }
      reads++;
      if (reads === 1) return meResponse(freshWeights, serverDefaults, true, 'v1', 'user-a', 'https://bankandbend.com/api/me', 4);
      return meResponse(conflictWeights, serverDefaults, true, 'v2', 'user-a', 'https://bankandbend.com/api/me', 4);
    },
  });
  const profileClient = createMobileProfileClient({
    getSession: () => current,
    fetch: async (input, init) => {
      if (String(input).endsWith('/api/account') && init?.method === 'DELETE') {
        // Simulate auto-refresh rotating accessToken for the same userId mid-request.
        current = {userId: 'user-a', accessToken: 'token-a-refreshed'};
        return Response.json({deleted: true});
      }
      return Response.json({username: 'steelhead-dawn'});
    },
  });
  const weightsStore = createWeightsStore({storage, getSession: () => current, client: weightsClient});
  const runtime = createAccountRuntime({
    store: storage,
    profileStore: storage,
    foregroundLocation: {read: async () => ({granted: false, canAskAgain: true}), request: async () => ({granted: false, canAskAgain: true})},
    notifications: {read: async () => ({granted: false, canAskAgain: true}), request: async () => ({granted: false, canAskAgain: true})},
    authentication: {email: async () => 'cancelled', provider: async () => 'cancelled', recover: async () => {}, onError: () => {}},
    getSession: () => current,
    subscribeSession: () => () => {},
    createFavoriteClient: () => ({getFavorites: async () => [], saveFavorite: async (spotId, favorite, revision) => ({spotId, favorite, revision: revision + 1})}),
    onFirstLaunchError: () => {},
    onFavoriteError: () => {},
    profileClient,
    weightsClient,
    weightsStore,
  });

  const snap = await runtime.readWeights();
  assert.deepEqual(runtime.getEffectiveWeights(WEIGHTS, 5), freshWeights);

  const saved = await runtime.saveWeights(snap, customWeights);
  assert.equal(saved.kind, 'conflict');
  assert.equal(posts, 0);
  assert.deepEqual(runtime.getEffectiveWeights(WEIGHTS, 5), conflictWeights);

  assert.equal((await runtime.getProfile()).username, 'steelhead-dawn');
  assert.equal(runtime.getCachedUsername(), 'steelhead-dawn');

  await runtime.deleteAccount();
  assert.equal(runtime.getCachedUsername(), null);
  assert.ok(!storage.map.has('account-profile-v1'));
  runtime.dispose();
});

test('legacy revision-less cached defaults yield to a positive catalog revision', async () => {
  const storage = memoryStorage();
  storage.map.set(DEFAULT_WEIGHTS_KEY, JSON.stringify(serverDefaults));
  const store = createWeightsStore({
    storage,
    getSession: () => null,
    client: createMobileWeightsClient({getSession: () => null, fetch: async () => { throw new TypeError('offline'); }}),
  });
  await store.hydrate();
  assert.deepEqual(store.getEffectiveWeights(catalogDefaults, 1), catalogDefaults);
  assert.deepEqual(store.getEffectiveWeights(catalogDefaults, 0), serverDefaults);
});

test('clearAccount during hydrate still loads cached default weights and marks store hydrated', async () => {
  const storage = memoryStorage();
  storage.map.set(DEFAULT_WEIGHTS_KEY, JSON.stringify({weights: serverDefaults, revision: 9}));
  storage.map.set('account-scoring-weights-v1', JSON.stringify({
    userId: 'expired-user',
    snapshot: {weights: customWeights, defaults: serverDefaults, defaultsRevision: 9, custom: true, version: 'v1'},
  }));
  let releaseRead!: () => void;
  const readGate = new Promise<void>((resolve) => { releaseRead = resolve; });
  const slowStorage = {
    ...storage,
    getItem: async (key: string) => {
      await readGate;
      return storage.getItem(key);
    },
  };
  const store = createWeightsStore({
    storage: slowStorage,
    getSession: () => null,
    client: createMobileWeightsClient({getSession: () => null, fetch: async () => { throw new TypeError('offline'); }}),
  });
  const hydratePromise = store.hydrate();
  store.clearAccount();
  releaseRead();
  await hydratePromise;
  assert.equal(store.isHydrated(), true);
  assert.deepEqual(store.getEffectiveWeights(catalogDefaults, 5), serverDefaults);
  assert.equal(store.getSnapshot(), null);
});
