import {randomUUID} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {z} from 'zod';
import {availabilityWriteSchema} from '../lib/availability.ts';
import {accessIsSupported, type Spot} from '../lib/model.ts';

export const AVAILABILITY_MAINTENANCE_ACTOR = 'operator:availability-maintenance';

export class AvailabilityMaintenanceError extends Error {}

const proposalSchema = z.object({
  records: z.array(availabilityWriteSchema.strip()).min(1),
});

export function validateAvailabilityProposal(input: unknown, spots: readonly Spot[]) {
  const parsed = proposalSchema.safeParse(input);
  if (!parsed.success) {
    const field = parsed.error.issues[0].path.join('.');
    throw new AvailabilityMaintenanceError(`Invalid availability proposal at ${field || 'the root'}.`);
  }

  const byId = new Map(spots.map(spot => [spot.id, spot]));
  const seen = new Set<string>();
  for (const {spotId, availability} of parsed.data.records) {
    const spot = byId.get(spotId);
    if (!spot) throw new AvailabilityMaintenanceError('The proposal contains an unknown fishing location ID.');
    if (seen.has(spotId)) throw new AvailabilityMaintenanceError(`Duplicate fishing location ID ${spotId}.`);
    if ((availability.active || Boolean(availability.reactivateAt)) && !accessIsSupported(spot)) {
      throw new AvailabilityMaintenanceError(`${spotId} needs a supported parking-to-bank route before it can become active or be scheduled to reopen.`);
    }
    seen.add(spotId);
  }

  return parsed.data.records.sort((a, b) => a.spotId.localeCompare(b.spotId));
}

type ProposalRecords = ReturnType<typeof validateAvailabilityProposal>;
type Query = <Row extends Record<string, unknown>>(text: string, params: string[]) => Promise<readonly Row[]>;
type Result = {spotId: string; revision: number; status: 'identical' | 'would-write' | 'written'};

// Stored JSON text can contain escapes that PostgreSQL jsonb cannot represent.
const insertOverride = `
  INSERT INTO availability_overrides(spot_id,payload,revision,updated_at,updated_by,change_id)
  VALUES($1,$2,1,$3,$4,$5) ON CONFLICT(spot_id) DO NOTHING
  RETURNING revision`;

const updateOverride = `
  UPDATE availability_overrides SET payload=$2,revision=revision+1,updated_at=$3,updated_by=$4,change_id=$5
  WHERE spot_id=$1 AND revision=$6 RETURNING revision`;

async function writeAvailability(query: Query, spotId: string, payload: string, expectedRevision: number) {
  const changeId = randomUUID();
  const params = [spotId, payload, new Date().toISOString(), AVAILABILITY_MAINTENANCE_ACTOR, changeId];
  const rows = expectedRevision === 0
    ? await query(insertOverride, params)
    : await query(updateOverride, [...params, String(expectedRevision)]);
  if (rows.length !== 1) {
    throw new AvailabilityMaintenanceError(`${spotId} changed during the write. Read the current revision before trying again.`);
  }

  await query(`
    INSERT INTO availability_audit(spot_id,payload,revision,actor_id,changed_at,change_id)
    SELECT spot_id,payload,revision,updated_by,updated_at,change_id FROM availability_overrides
    WHERE spot_id=$1 AND change_id=$2`, [spotId, changeId]);

  const [saved] = await query<{revision: number; override_payload: string; audit_payload: string}>(`
    SELECT o.revision, o.payload AS override_payload, a.payload AS audit_payload
    FROM availability_overrides AS o
    JOIN availability_audit AS a USING (spot_id, revision, change_id)
    WHERE o.spot_id=$1 AND o.change_id=$2 AND a.actor_id=$3 AND o.updated_by=$3
      AND a.changed_at=o.updated_at`, [spotId, changeId, AVAILABILITY_MAINTENANCE_ACTOR]);
  const expectedPayload: unknown = JSON.parse(payload);
  if (saved?.revision !== expectedRevision + 1 ||
      !isDeepStrictEqual(JSON.parse(saved.override_payload), expectedPayload) ||
      !isDeepStrictEqual(JSON.parse(saved.audit_payload), expectedPayload)) {
    throw new AvailabilityMaintenanceError(`The saved availability and audit could not be verified for ${spotId}.`);
  }
  return saved.revision;
}

/** Run inside one transaction. Apply locks existing rows through commit. */
export async function processAvailabilityProposal(query: Query, records: ProposalRecords, apply: boolean): Promise<Result[]> {
  const results: Result[] = [];
  for (const {spotId, expectedRevision, availability} of records) {
    const payload = JSON.stringify(availability);
    const [current] = await query<{revision: number; payload: string}>(`
      SELECT revision, payload FROM availability_overrides WHERE spot_id=$1
      ${apply ? 'FOR UPDATE' : ''}`, [spotId]);
    const revision = current?.revision ?? 0;

    if (current && revision >= expectedRevision && isDeepStrictEqual(JSON.parse(current.payload), JSON.parse(payload))) {
      results.push({spotId, revision, status: 'identical'});
      continue;
    }
    if (revision !== expectedRevision) {
      throw new AvailabilityMaintenanceError(`${spotId} has revision ${revision}, expected ${expectedRevision}. Reconcile this proposal with the current record.`);
    }
    if (apply) {
      const savedRevision = await writeAvailability(query, spotId, payload, expectedRevision);
      results.push({spotId, revision: savedRevision, status: 'written'});
    } else {
      results.push({spotId, revision, status: 'would-write'});
    }
  }
  return results;
}
