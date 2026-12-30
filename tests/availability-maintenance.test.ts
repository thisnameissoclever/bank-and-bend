import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {once} from 'node:events';
import {createServer} from 'node:net';
import {PGlite} from '@electric-sql/pglite';
import postgres from 'postgres';
import {type Spot} from '../lib/model.ts';
import {
  AVAILABILITY_MAINTENANCE_ACTOR,
  processAvailabilityProposal,
  validateAvailabilityProposal,
} from '../scripts/availability-maintenance.ts';

const spots = [
  {id: 'a-bank'},
  {id: 'b-bank', accessAudit: {status: 'supported', routeVerified: true}},
] as Spot[];
const closed = {
  active: false,
  reason: 'The access road is closed.',
  checkedAt: '2026-12-12',
  sourceUrls: ['https://example.gov/park'],
};
const reopened = {...closed, active: true, reason: 'The park reopened and the bank route was verified.'};
const proposal = (records: unknown[]) => validateAvailabilityProposal({applied: false, records}, spots);

async function database() {
  const pg = new PGlite();
  await pg.exec('CREATE ROLE anon; CREATE ROLE authenticated;');
  await pg.exec(readFileSync(new URL('../db/001-initial.sql', import.meta.url), 'utf8'));
  return pg;
}

async function run(pg: PGlite, records: ReturnType<typeof proposal>, apply: boolean) {
  return pg.transaction(async tx => {
    if (!apply) await tx.exec('SET TRANSACTION READ ONLY');
    const query = async <Row extends Record<string, unknown>>(text: string, params: string[]) =>
      (await tx.query<Row>(text, params)).rows;
    return processAvailabilityProposal(query, records, apply);
  });
}

test('operator proposals require exact and unique IDs, supported active access, and a valid payload', () => {
  const record = {spotId: 'a-bank', expectedRevision: 0, availability: closed};
  assert.throws(() => proposal([{...record, spotId: 'A-BANK'}]), /unknown fishing location ID/);
  assert.throws(() => proposal([record, record]), /Duplicate fishing location ID a-bank/);
  assert.throws(() => proposal([{...record, availability: reopened}]), /supported parking-to-bank route/);
  assert.throws(() => proposal([{...record, availability: {...closed, reactivateAt: '2027-04-16T08:00:00-07:00'}}]), /supported parking-to-bank route/);
  assert.throws(() => proposal([{...record, availability: {...closed, revision: 7}}]), /records\.0\.availability/);
  assert.throws(() => proposal([{...record, expectedRevision: '0'}]), /records\.0\.expectedRevision/);
  // Existing unapplied proposal file remains schema-valid under backwards compatibility.
  const dec31 = JSON.parse(readFileSync(new URL('../data/availability-proposals-2026-12-31.json', import.meta.url), 'utf8'));
  const allSpots = JSON.parse(readFileSync(new URL('../data/spots.json', import.meta.url), 'utf8')) as Spot[];
  assert.ok(validateAvailabilityProposal(dec31, allSpots).length > 0);
});

test('the PostgreSQL driver verifies writes and replays without a second audit', {timeout: 15000}, async t => {
  const pg = await database();
  t.after(() => pg.close());
  // Forward PostgreSQL messages to the isolated engine so postgres performs its real parameter binding.
  const server = createServer(socket => {
    let pending = Buffer.alloc(0);
    let startup = true;
    socket.on('data', chunk => {
      pending = Buffer.concat([pending, chunk]);
      while (pending.length >= (startup ? 4 : 5)) {
        const length = startup ? pending.readUInt32BE(0) : 1 + pending.readUInt32BE(1);
        if (pending.length < length) break;
        const message = pending.subarray(0, length);
        pending = pending.subarray(length);
        if (startup) {
          startup = false;
          // AuthenticationOk, followed by ReadyForQuery in idle state.
          socket.write(Buffer.from('5200000008000000005a0000000549', 'hex'));
        } else if (message[0] === 88) {
          socket.end();
        } else {
          const response = pg.execProtocolRawSync(message);
          if (response.byteLength) socket.write(response);
        }
      }
    });
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const sql = postgres({
    host: '127.0.0.1', port: address.port, user: 'test', database: 'test',
    password: 'test', ssl: false, prepare: false, max: 1, connect_timeout: 2,
  });
  t.after(async () => {
    await sql.end({timeout: 1});
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  });
  const runWithDriver = async (records: ReturnType<typeof proposal>, apply: boolean) =>
    sql.begin(apply ? 'read write' : 'isolation level repeatable read read only', tx =>
      processAvailabilityProposal((text, params) => tx.unsafe(text, params), records, apply));

  const initial = proposal([{spotId: 'a-bank', expectedRevision: 0, availability: closed, applied: false, kind: 'closure'}]);
  assert.deepEqual(await runWithDriver(initial, false), [{spotId: 'a-bank', revision: 0, status: 'would-write'}]);
  assert.deepEqual((await pg.query('SELECT spot_id FROM availability_overrides')).rows, []);

  const legacyClosure = {...closed, reason: 'The access road\u0000 is closed.'};
  const updatedAccess = {...reopened, reason: 'The park reopened\u0000 and the bank route was verified.'};
  const {sourceUrls, checkedAt, reason, active} = legacyClosure;
  const reverseKeyOrder = {sourceUrls, checkedAt, reason, active};
  await pg.query('INSERT INTO availability_overrides VALUES ($1,$2,1,$3,$4,$5)',
    ['b-bank', JSON.stringify(reverseKeyOrder), '2026-12-12', 'existing-actor', 'existing-change']);
  const samePayload = proposal([{spotId: 'b-bank', expectedRevision: 0, availability: legacyClosure}]);
  assert.deepEqual(await runWithDriver(samePayload, true), [{spotId: 'b-bank', revision: 1, status: 'identical'}]);
  assert.deepEqual((await pg.query('SELECT spot_id FROM availability_audit')).rows, []);

  const batch = proposal([...initial, {spotId: 'b-bank', expectedRevision: 1, availability: updatedAccess}]);
  assert.deepEqual(await runWithDriver(batch, true), [
    {spotId: 'a-bank', revision: 1, status: 'written'},
    {spotId: 'b-bank', revision: 2, status: 'written'},
  ]);
  assert.deepEqual(await runWithDriver(batch, true), [
    {spotId: 'a-bank', revision: 1, status: 'identical'},
    {spotId: 'b-bank', revision: 2, status: 'identical'},
  ]);
  const audit = await pg.query<{payload: string}>(`
    SELECT spot_id, revision, actor_id, payload FROM availability_audit ORDER BY id`);
  assert.deepEqual(audit.rows.map(row => ({...row, payload: JSON.parse(row.payload)})), [
    {spot_id: 'a-bank', revision: 1, actor_id: AVAILABILITY_MAINTENANCE_ACTOR, payload: closed},
    {spot_id: 'b-bank', revision: 2, actor_id: AVAILABILITY_MAINTENANCE_ACTOR, payload: updatedAccess},
  ]);
});

test('a materially different newer revision rolls back the whole proposal', async t => {
  const pg = await database();
  t.after(() => pg.close());
  await pg.query('INSERT INTO availability_overrides VALUES ($1,$2,2,$3,$4,$5)',
    ['b-bank', JSON.stringify(closed), '2026-12-12', 'existing-actor', 'existing-change']);
  const batch = proposal([
    {spotId: 'a-bank', expectedRevision: 0, availability: closed},
    {spotId: 'b-bank', expectedRevision: 1, availability: reopened},
  ]);
  await assert.rejects(run(pg, batch, true), /b-bank has revision 2, expected 1/);
  assert.deepEqual((await pg.query('SELECT spot_id, revision, payload::jsonb AS payload FROM availability_overrides')).rows,
    [{spot_id: 'b-bank', revision: 2, payload: closed}]);
  assert.deepEqual((await pg.query('SELECT spot_id FROM availability_audit')).rows, []);
});

test('a failed audit readback rolls back the override', async t => {
  const pg = await database();
  t.after(() => pg.close());
  await pg.exec(`
    CREATE FUNCTION skip_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NULL; END; $$;
    CREATE TRIGGER skip_audit BEFORE INSERT ON availability_audit FOR EACH ROW EXECUTE FUNCTION skip_audit();`);
  const batch = proposal([{spotId: 'a-bank', expectedRevision: 0, availability: closed}]);
  await assert.rejects(run(pg, batch, true), /could not be verified for a-bank/);
  assert.deepEqual((await pg.query('SELECT spot_id FROM availability_overrides')).rows, []);
  assert.deepEqual((await pg.query('SELECT spot_id FROM availability_audit')).rows, []);
});
