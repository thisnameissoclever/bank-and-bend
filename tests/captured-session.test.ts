import { test } from 'node:test';
import assert from 'node:assert/strict';
import { captureConfirmedSession, clearCapturedSession, updateCapturedPassword } from '../lib/auth/captured-session.ts';

process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://project.example.test';
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'public';
const key = 'sb-project-auth-token';
const encode = (token: string) => 'base64-' + Buffer.from(JSON.stringify({ access_token: token })).toString('base64url');
function jar(value: string, chunked = false) {
 const values = new Map<string, string>([['other', 'keep'], [`${key}-code-verifier`, 'keep']]);
 function setSession(token: string) {
  for (const name of [...values.keys()]) if (name === key || name.startsWith(key + '.')) values.delete(name);
  const v = encode(token);
  if (chunked) { values.set(key + '.0', v.slice(0, 12)); values.set(key + '.1', v.slice(12)); } else values.set(key, v);
 }
 setSession(value);
 const doc = { get cookie() { return [...values].map(([k,v]) => `${k}=${v}`).join('; '); }, set cookie(v: string) { values.delete(v.split('=')[0]); } };
 return { doc, values, setSession };
}
test('captured token remains bound through verification, password update, cleanup and retry', async () => {
 const j = jar('A'); const requests: string[] = [];
 globalThis.fetch = async (input, init) => {
  const token = new Headers(init?.headers).get('authorization'); requests.push(`${init?.method || 'GET'} ${token}`);
  assert.equal(init?.credentials, 'omit'); assert.equal(init?.redirect, 'error');
  if (!init?.method) { j.setSession('B'); return Response.json({ id: 'user-A' }); }
  return Response.json({});
 };
 const captured = await captureConfirmedSession('user-A', j.doc);
 await updateCapturedPassword(captured, 'new-password');
 await clearCapturedSession(captured, j.doc);
 await clearCapturedSession(captured, j.doc);
 assert.deepEqual(requests, ['GET Bearer A', 'PUT Bearer A', 'POST Bearer A', 'POST Bearer A']);
 assert.equal(j.values.get(key), encode('B'));
});
test('single and chunked cookies clear on provider failure, preserving unrelated cookies', async () => {
 for (const chunks of [false, true]) {
  const j = jar('A', chunks);
  globalThis.fetch = async (_input, init) => init?.method === 'POST' ? new Response('', { status: 500 }) : Response.json({ id: 'user-A' });
  const captured = await captureConfirmedSession('user-A', j.doc);
  await clearCapturedSession(captured, j.doc);
  assert.deepEqual([...j.values.keys()].sort(), ['other', `${key}-code-verifier`].sort());
 }
});
test('verification and password failures propagate without clearing cookies', async () => {
 const j = jar('A');
 globalThis.fetch = async () => Response.json({ id: 'user-B' });
 await assert.rejects(captureConfirmedSession('user-A', j.doc));
 globalThis.fetch = async (_input, init) => init?.method === 'PUT' ? new Response('', { status: 500 }) : Response.json({ id: 'user-A' });
 const session = await captureConfirmedSession('user-A', j.doc);
 await assert.rejects(updateCapturedPassword(session, 'password'));
 assert.equal(j.values.get(key), encode('A'));
});
test('cleanup preserves a replacement session after the first chunk deletion', async () => {
 const j = jar('A', true);
 const doc = {
  get cookie() { return j.doc.cookie.replaceAll('; ', ';'); },
  set cookie(value: string) { j.doc.cookie = value; j.setSession('B'); },
 };
 globalThis.fetch = async (_input, init) => init?.method === 'POST' ? new Response('', { status: 500 }) : Response.json({ id: 'user-A' });
 const session = await captureConfirmedSession('user-A', doc);
 await clearCapturedSession(session, doc);
 assert.equal([...j.values.entries()].filter(([name]) => name.startsWith(key + '.')).map(([,value]) => value).join(''), encode('B'));
});
test('a failed local cookie deletion can be retried', async () => {
 const j = jar('A', true); let blocked = true; let writes = 0;
 const doc = { get cookie() { return j.doc.cookie; }, set cookie(value: string) { writes++; if (writes === 2 && blocked) return; j.doc.cookie = value; } };
 globalThis.fetch = async (_input, init) => init?.method === 'POST' ? new Response('', { status: 500 }) : Response.json({ id: 'user-A' });
 const session = await captureConfirmedSession('user-A', doc);
 await assert.rejects(clearCapturedSession(session, doc), /Session remains/);
 blocked = false;
 await clearCapturedSession(session, doc);
 assert.deepEqual([...j.values.keys()].sort(), ['other', `${key}-code-verifier`].sort());
});
test('switch during password update or logout leaves replacement cookies intact', async () => {
 for (const switchMethod of ['PUT', 'POST']) {
  const j = jar('A', true); const requests: string[] = [];
  globalThis.fetch = async (_input, init) => {
   requests.push(new Headers(init?.headers).get('authorization')!);
   if (init?.method === switchMethod) j.setSession('B');
   return Response.json(init?.method ? {} : { id: 'user-A' });
  };
  const session = await captureConfirmedSession('user-A', j.doc);
  await updateCapturedPassword(session, 'password');
  await clearCapturedSession(session, j.doc);
  assert.deepEqual(requests, ['Bearer A', 'Bearer A', 'Bearer A']);
  assert.equal([...j.values.entries()].filter(([name]) => name.startsWith(key + '.')).map(([,value]) => value).join(''), encode('B'));
 }
});
test('manual global sign-out uses the verified token and preserves a switched account', async () => {
 for (const switchAt of ['verify', 'logout']) {
  const j = jar('A', true); const calls: string[] = [];
  globalThis.fetch = async (input, init) => {
   const method = init?.method || 'GET';
   calls.push(`${method} ${new Headers(init?.headers).get('authorization')}`);
   if (method === 'GET' && switchAt === 'verify') j.setSession('B');
   if (method === 'POST') {
    assert.equal(new URL(String(input)).searchParams.get('scope'), 'global');
    if (switchAt === 'logout') j.setSession('B');
   }
   return Response.json(method === 'GET' ? { id: 'user-A' } : {});
  };
  const session = await captureConfirmedSession('user-A', j.doc);
  await clearCapturedSession(session, j.doc, 'global');
  assert.deepEqual(calls, ['GET Bearer A', 'POST Bearer A']);
  assert.equal([...j.values.entries()].filter(([name]) => name.startsWith(key + '.')).map(([,value]) => value).join(''), encode('B'));
 }
});
test('manual sign-out rejects an account mismatch before logout', async () => {
 const j = jar('B'); let calls = 0;
 globalThis.fetch = async () => { calls++; return Response.json({ id: 'user-B' }); };
 await assert.rejects(captureConfirmedSession('user-A', j.doc));
 assert.equal(calls, 1); assert.equal(j.values.get(key), encode('B'));
});
test('manual sign-out retains local session for retry on provider errors', async () => {
 for (const failure of ['500', 'network']) {
  const j = jar('A'); let rejectLogout = true;
  globalThis.fetch = async (_input, init) => {
   if (!init?.method) return Response.json({ id: 'user-A' });
   if (rejectLogout && failure === 'network') throw new Error('network');
   return rejectLogout ? new Response('', { status: 500 }) : new Response('', { status: 200 });
  };
  const session = await captureConfirmedSession('user-A', j.doc);
  await assert.rejects(clearCapturedSession(session, j.doc, 'global'));
  assert.equal(j.values.get(key), encode('A'));
  rejectLogout = false;
  await clearCapturedSession(session, j.doc, 'global');
  assert.equal(j.values.has(key), false);
 }
});
test('manual global sign-out requires provider acknowledgement', async () => {
 for (const status of [401, 403, 404, 500]) {
  const j = jar('A');
  globalThis.fetch = async (_input, init) => init?.method ? new Response('', { status }) : Response.json({ id: 'user-A' });
  const session = await captureConfirmedSession('user-A', j.doc);
  await assert.rejects(clearCapturedSession(session, j.doc, 'global'));
  assert.equal(j.values.get(key), encode('A'));
  assert.equal(session.globalAcknowledged, undefined);
 }
});
test('retry verifies the original owner before using a refreshed token', async () => {
 const j = jar('A'); const tokens: string[] = [];
 globalThis.fetch = async (_input, init) => {
  const token = new Headers(init?.headers).get('authorization')!; tokens.push(token);
  if (init?.method) return new Response('', {status: token === 'Bearer A' ? 401 : 200});
  return Response.json({id: token === 'Bearer B' ? 'user-B' : 'user-A'});
 };
 const first = await captureConfirmedSession('user-A', j.doc);
 await assert.rejects(clearCapturedSession(first, j.doc, 'global'));
 j.setSession('B');
 await assert.rejects(captureConfirmedSession('user-A', j.doc));
 j.setSession('A-refreshed');
 const refreshed = await captureConfirmedSession('user-A', j.doc);
 await clearCapturedSession(refreshed, j.doc, 'global');
 assert.deepEqual(tokens, ['Bearer A','Bearer A','Bearer B','Bearer A-refreshed','Bearer A-refreshed']);
 assert.equal(j.values.has(key), false);
});
test('acknowledged global logout retries cookie cleanup without contacting the provider again', async () => {
 const j = jar('A'); let blocked = true; let posts = 0;
 const doc = {get cookie() {return j.doc.cookie;}, set cookie(value:string) {if (!blocked) j.doc.cookie = value;}};
 globalThis.fetch = async (_input, init) => {if (init?.method) posts++; return Response.json(init?.method ? {} : {id:'user-A'});};
 const session = await captureConfirmedSession('user-A', doc);
 await assert.rejects(clearCapturedSession(session, doc, 'global'));
 blocked = false;
 await clearCapturedSession(session, doc, 'global');
 assert.equal(posts, 1);
 assert.equal(j.values.has(key), false);
});
