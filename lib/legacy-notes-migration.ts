import {createHash, randomBytes} from 'node:crypto';
import type {Database} from './database.ts';
import {previewLegacyComments} from './comment-import.ts';
import {createAccountProfileStore} from './account-profile.ts';

export type LegacyMigrationRecordSummary = {
  spotId: string;
  isOwner: boolean;
  draftCount: number;
  publicCount: number;
  privateCount: number;
};

export type LegacyMigrationReport = {
  dryRun: boolean;
  recordsInspected: number;
  recordsWithNotes: number;
  totalDrafts: number;
  publicDrafts: number;
  privateDrafts: number;
  inserted: number;
  perRecord: LegacyMigrationRecordSummary[];
};

export function draftApprovalHash(spotId: string, draftText: string): string {
  return createHash('sha256').update(`${spotId}\n${draftText.trim()}`).digest('hex');
}

function legacySourceHash(userId: string, spotId: string, draftIndex: number, sourceSegment: string): string {
  return createHash('sha256').update(`${userId}\n${spotId}\n${draftIndex}\n${sourceSegment}`).digest('hex');
}

function parseNotes(payload: string): string {
  try {
    const parsed = JSON.parse(payload) as {notes?: unknown};
    return typeof parsed?.notes === 'string' ? parsed.notes : '';
  } catch {
    return '';
  }
}

/**
 * Copy legacy `personal_records.notes` into `spot_comments` without modifying `personal_records`.
 * Non-owner drafts always migrate as `private`. Owner drafts migrate as `public` only when
 * their `(spotId, text)` SHA-256 hash appears in `approvedOwnerPublicHashes`.
 */
export async function migrateLegacyNotes(
  db: Database,
  options: {
    ownerUserId?: string;
    approvedOwnerPublicHashes?: ReadonlySet<string>;
    dryRun?: boolean;
  } = {},
): Promise<LegacyMigrationReport> {
  const dryRun = options.dryRun !== false;
  const approvedHashes = options.approvedOwnerPublicHashes ?? new Set<string>();
  const ownerUserId = options.ownerUserId?.trim() || null;

  const rows = await db.prepare(
    'SELECT user_id, spot_id, payload, updated_at FROM personal_records ORDER BY user_id ASC, spot_id ASC',
  ).all<{user_id: string; spot_id: string; payload: string; updated_at: string | null}>();

  let recordsWithNotes = 0;
  let totalDrafts = 0;
  let publicDrafts = 0;
  let privateDrafts = 0;
  let inserted = 0;
  const perRecord: LegacyMigrationRecordSummary[] = [];

  const profileStore = createAccountProfileStore(db);
  const usernameCache = new Map<string, string>();
  const resolveUsername = async (userId: string): Promise<string> => {
    const cached = usernameCache.get(userId);
    if (cached) return cached;
    if (dryRun) {
      const existing = await db.prepare('SELECT username FROM account_profiles WHERE user_id = $1')
        .bind(userId).first<{username: string}>();
      const name = existing?.username ?? 'Angler';
      usernameCache.set(userId, name);
      return name;
    }
    const profile = await profileStore.getOrCreate(userId);
    usernameCache.set(userId, profile.username);
    return profile.username;
  };

  for (const row of rows.results) {
    const notes = parseNotes(row.payload);
    if (!notes.trim()) continue;
    recordsWithNotes++;
    const isOwner = ownerUserId !== null && row.user_id === ownerUserId;
    const preview = previewLegacyComments(notes, row.updated_at, isOwner);
    let recordPublic = 0;
    let recordPrivate = 0;

    for (let i = 0; i < preview.drafts.length; i++) {
      const draft = preview.drafts[i];
      const text = draft.text.trim();
      if (!text) continue;
      const approvalHash = draftApprovalHash(row.spot_id, text);
      const visibility: 'public' | 'private' = isOwner && approvedHashes.has(approvalHash) ? 'public' : 'private';
      const moderationStatus: 'approved' | 'private' = visibility === 'public' ? 'approved' : 'private';
      if (visibility === 'public') {
        publicDrafts++;
        recordPublic++;
      } else {
        privateDrafts++;
        recordPrivate++;
      }
      totalDrafts++;

      if (!dryRun) {
        const authorName = await resolveUsername(row.user_id);
        const commentId = `cmt_${randomBytes(12).toString('hex')}`;
        const sourceHash = legacySourceHash(row.user_id, row.spot_id, i, draft.source);
        const createdAt = draft.date ? `${draft.date}T12:00:00-08:00` : (row.updated_at ?? new Date().toISOString());
        const result = await db.prepare(`
          INSERT INTO spot_comments (
            id, spot_id, author_kind, author_user_id, author_guest_id,
            author_name, visibility, body, moderation_status, moderation_reason,
            display_date, legacy_source_hash, created_at, updated_at
          ) VALUES ($1, $2, 'account', $3, NULL, $4, $5, $6, $7, NULL, $8, $9, $10::timestamptz, $10::timestamptz)
          ON CONFLICT (author_user_id, spot_id, legacy_source_hash) WHERE legacy_source_hash IS NOT NULL
          DO NOTHING
        `).bind(
          commentId,
          row.spot_id,
          row.user_id,
          authorName,
          visibility,
          text.slice(0, 4000),
          moderationStatus,
          draft.date,
          sourceHash,
          createdAt,
        ).run();
        inserted += result.meta.changes;
      }
    }

    perRecord.push({
      spotId: row.spot_id,
      isOwner,
      draftCount: recordPublic + recordPrivate,
      publicCount: recordPublic,
      privateCount: recordPrivate,
    });
  }

  return {
    dryRun,
    recordsInspected: rows.results.length,
    recordsWithNotes,
    totalDrafts,
    publicDrafts,
    privateDrafts,
    inserted,
    perRecord,
  };
}
