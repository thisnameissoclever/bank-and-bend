import type {AccountDatabase, AccountIdentity, Database} from './database.ts';
import type {StoreFailure} from './comment-store.ts';
import type {PublicCommentPhoto} from './comment-store.ts';

export type ModerationAction = 'approve' | 'remove' | 'remove_and_block';

export type ModerationQueueItem = {
  id: string;
  spotId: string;
  spotName: string;
  authorKind: 'account' | 'guest';
  authorName: string;
  authorUserId: string | null;
  body: string;
  moderationStatus: 'approved' | 'held';
  moderationReason: string | null;
  createdAt: string;
  updatedAt: string;
  reportCount: number;
  reportReasons: string[];
  photos: PublicCommentPhoto[];
};

export type AdminAccountRow = {
  userId: string;
  username: string;
  publicCommentCount: number;
  blocked: boolean;
  blockReason: string;
  updatedAt: string | null;
};

type QueueCommentRow = {
  id: string;
  spot_id: string;
  author_kind: 'account' | 'guest';
  author_user_id: string | null;
  author_name: string;
  profile_username: string | null;
  body: string;
  moderation_status: 'approved' | 'held';
  moderation_reason: string | null;
  created_at: string | Date;
  updated_at: string | Date;
};

type ReportRow = {
  comment_id: string;
  reason: string;
};

type PhotoRow = {
  id: string;
  comment_id: string;
  width: number;
  height: number;
  position: number;
};

type AccountQueryRow = {
  user_id: string;
  username: string;
  public_comment_count: number | string;
  blocked: boolean | null;
  block_reason: string | null;
  updated_at: string | Date | null;
};

function isoString(value: string | Date): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

function safeDisplayName(row: Pick<QueueCommentRow, 'author_kind' | 'author_name' | 'profile_username'>): string {
  const candidate = row.author_kind === 'account' ? (row.profile_username ?? row.author_name) : row.author_name;
  return candidate.includes('@') ? 'Angler' : candidate;
}

function escapeLike(value: string): string {
  return value.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_');
}

function cleanReason(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim().slice(0, 500) : '';
}

export async function listModerationQueue(
  db: Database,
  spotNames: ReadonlyMap<string, string>,
): Promise<ModerationQueueItem[]> {
  const commentsResult = await db.prepare(`
    SELECT c.id, c.spot_id, c.author_kind, c.author_user_id, c.author_name,
           ap.username AS profile_username, c.body, c.moderation_status,
           c.moderation_reason, c.created_at, c.updated_at
    FROM spot_comments c
    LEFT JOIN account_profiles ap ON ap.user_id = c.author_user_id
    WHERE c.visibility = 'public'
      AND c.moderation_status <> 'removed'
      AND (
        c.moderation_status = 'held'
        OR EXISTS (
          SELECT 1 FROM comment_reports r
          WHERE r.comment_id = c.id AND r.status = 'open'
        )
      )
    ORDER BY c.updated_at DESC, c.id DESC
    LIMIT 200
  `).all<QueueCommentRow>();

  const rows = commentsResult.results;
  if (rows.length === 0) return [];
  const ids = rows.map(row => row.id);
  const placeholders = ids.map((_, index) => `$${index + 1}`).join(', ');

  const [reportsResult, photosResult] = await Promise.all([
    db.prepare(`
      SELECT comment_id, reason
      FROM comment_reports
      WHERE status = 'open' AND comment_id IN (${placeholders})
      ORDER BY created_at ASC, id ASC
    `).bind(...ids).all<ReportRow>(),
    db.prepare(`
      SELECT id, comment_id, width, height, position
      FROM comment_photos
      WHERE comment_id IN (${placeholders})
      ORDER BY position ASC, created_at ASC
    `).bind(...ids).all<PhotoRow>(),
  ]);

  const reportCountByComment = new Map<string, number>();
  const reportReasonsByComment = new Map<string, string[]>();
  for (const report of reportsResult.results) {
    reportCountByComment.set(report.comment_id, (reportCountByComment.get(report.comment_id) ?? 0) + 1);
    const trimmed = report.reason.trim();
    if (!trimmed) continue;
    const list = reportReasonsByComment.get(report.comment_id) ?? [];
    if (!list.includes(trimmed)) list.push(trimmed);
    reportReasonsByComment.set(report.comment_id, list);
  }

  const photosByComment = new Map<string, PublicCommentPhoto[]>();
  for (const photo of photosResult.results) {
    const list = photosByComment.get(photo.comment_id) ?? [];
    list.push({
      id: photo.id,
      url: `/api/comments/photos/${encodeURIComponent(photo.id)}`,
      width: photo.width,
      height: photo.height,
    });
    photosByComment.set(photo.comment_id, list);
  }

  return rows.map(row => ({
    id: row.id,
    spotId: row.spot_id,
    spotName: spotNames.get(row.spot_id) ?? row.spot_id,
    authorKind: row.author_kind,
    authorName: safeDisplayName(row),
    authorUserId: row.author_kind === 'account' ? row.author_user_id : null,
    body: row.body,
    moderationStatus: row.moderation_status,
    moderationReason: row.moderation_reason,
    createdAt: isoString(row.created_at),
    updatedAt: isoString(row.updated_at),
    reportCount: reportCountByComment.get(row.id) ?? 0,
    reportReasons: reportReasonsByComment.get(row.id) ?? [],
    photos: photosByComment.get(row.id) ?? [],
  }));
}

export async function listAdminAccounts(db: Database, query = ''): Promise<AdminAccountRow[]> {
  const trimmed = query.trim().slice(0, 80);
  const pattern = `%${escapeLike(trimmed)}%`;
  const where = trimmed ? "WHERE ap.username ILIKE $1 ESCAPE '\\'" : '';
  const stmt = db.prepare(`
    SELECT ap.user_id,
           ap.username,
           COUNT(c.id) AS public_comment_count,
           ma.blocked,
           ma.reason AS block_reason,
           ma.updated_at
    FROM account_profiles ap
    LEFT JOIN moderated_accounts ma ON ma.user_id = ap.user_id
    LEFT JOIN spot_comments c
      ON c.author_user_id = ap.user_id
     AND c.visibility = 'public'
     AND c.moderation_status <> 'removed'
    ${where}
    GROUP BY ap.user_id, ap.username, ma.blocked, ma.reason, ma.updated_at
    ORDER BY lower(ap.username) ASC, ap.user_id ASC
    LIMIT 100
  `);
  const result = trimmed ? await stmt.bind(pattern).all<AccountQueryRow>() : await stmt.all<AccountQueryRow>();
  return result.results.map(row => ({
    userId: row.user_id,
    username: row.username.includes('@') ? 'Angler' : row.username,
    publicCommentCount: Number(row.public_comment_count) || 0,
    blocked: row.blocked === true,
    blockReason: row.block_reason ?? '',
    updatedAt: row.updated_at ? isoString(row.updated_at) : null,
  }));
}

export async function applyModerationAction(
  db: AccountDatabase,
  adminIdentity: AccountIdentity,
  input: {commentId: string; action: ModerationAction; reason?: string},
): Promise<{ok: true; updatedAccount?: AdminAccountRow} | StoreFailure> {
  const reason = cleanReason(input.reason);
  return db.withAccountWrite(adminIdentity, async tx => {
    const target = await tx.prepare(`
      SELECT id, visibility, author_kind, author_user_id, moderation_status
      FROM spot_comments
      WHERE id = $1
      FOR UPDATE
    `).bind(input.commentId).first<{
      id: string;
      visibility: 'public' | 'private';
      author_kind: 'account' | 'guest';
      author_user_id: string | null;
      moderation_status: 'approved' | 'held' | 'removed' | 'private';
    }>();

    // Private or already removed comments cannot be moderated or resurrected.
    if (!target || target.visibility !== 'public' || target.moderation_status === 'removed') {
      return {ok: false, status: 404, code: 'not-found', error: 'Comment not found.'};
    }
    if (input.action === 'remove_and_block') {
      if (target.author_kind !== 'account' || !target.author_user_id) {
        return {ok: false, status: 400, code: 'guest-cannot-be-blocked', error: 'Only signed-in accounts can be blocked.'};
      }
      if (target.author_user_id === adminIdentity.storageId) {
        return {ok: false, status: 400, code: 'cannot-block-admin', error: 'You cannot block the administrator account.'};
      }
    }

    const now = new Date().toISOString();
    if (input.action === 'approve') {
      const updated = await tx.prepare(`
        UPDATE spot_comments
        SET moderation_status = 'approved', moderation_reason = NULL, updated_at = $2
        WHERE id = $1 AND visibility = 'public' AND moderation_status <> 'removed'
      `).bind(target.id, now).run();
      if (updated.meta.changes === 0) {
        return {ok: false, status: 404, code: 'not-found', error: 'Comment not found.'};
      }
      await tx.prepare(`
        UPDATE comment_reports
        SET status = 'resolved'
        WHERE comment_id = $1 AND status = 'open'
      `).bind(target.id).run();
    } else {
      const moderationReason = reason || (input.action === 'remove_and_block' ? 'Removed and account blocked' : 'Removed by administrator');
      const updated = await tx.prepare(`
        UPDATE spot_comments
        SET moderation_status = 'removed', moderation_reason = $2, updated_at = $3
        WHERE id = $1 AND visibility = 'public' AND moderation_status <> 'removed'
      `).bind(target.id, moderationReason, now).run();
      if (updated.meta.changes === 0) {
        return {ok: false, status: 404, code: 'not-found', error: 'Comment not found.'};
      }
      await tx.prepare(`
        UPDATE comment_reports
        SET status = 'resolved'
        WHERE comment_id = $1 AND status = 'open'
      `).bind(target.id).run();
      if (input.action === 'remove_and_block' && target.author_user_id) {
        await tx.prepare(`
          INSERT INTO moderated_accounts (user_id, blocked, reason, updated_at, updated_by)
          VALUES ($1, true, $2, $3, $4)
          ON CONFLICT (user_id)
          DO UPDATE SET blocked = true, reason = EXCLUDED.reason, updated_at = EXCLUDED.updated_at, updated_by = EXCLUDED.updated_by
        `).bind(target.author_user_id, reason || 'Blocked during comment moderation', now, adminIdentity.storageId).run();
      }
    }
    let updatedAccount: AdminAccountRow | undefined;
    if (target.author_kind === 'account' && target.author_user_id) {
      const acctRow = await tx.prepare(`
        SELECT ap.user_id,
               ap.username,
               COUNT(c.id) AS public_comment_count,
               ma.blocked,
               ma.reason AS block_reason,
               ma.updated_at
        FROM account_profiles ap
        LEFT JOIN moderated_accounts ma ON ma.user_id = ap.user_id
        LEFT JOIN spot_comments c
          ON c.author_user_id = ap.user_id
         AND c.visibility = 'public'
         AND c.moderation_status <> 'removed'
        WHERE ap.user_id = $1
        GROUP BY ap.user_id, ap.username, ma.blocked, ma.reason, ma.updated_at
      `).bind(target.author_user_id).first<AccountQueryRow>();
      if (acctRow) {
        updatedAccount = {
          userId: acctRow.user_id,
          username: acctRow.username.includes('@') ? 'Angler' : acctRow.username,
          publicCommentCount: Number(acctRow.public_comment_count) || 0,
          blocked: acctRow.blocked === true,
          blockReason: acctRow.block_reason ?? '',
          updatedAt: acctRow.updated_at ? isoString(acctRow.updated_at) : null,
        };
      }
    }
    return {ok: true, ...(updatedAccount ? {updatedAccount} : {})};
  });
}

export async function setAccountBlocked(
  db: AccountDatabase,
  adminIdentity: AccountIdentity,
  input: {userId: string; blocked: boolean; reason?: string},
): Promise<{ok: true; account: AdminAccountRow} | StoreFailure> {
  const userId = input.userId.trim();
  if (!userId || userId.length > 160) {
    return {ok: false, status: 400, code: 'invalid-account', error: 'Invalid account identifier.'};
  }
  if (input.blocked && userId === adminIdentity.storageId) {
    return {ok: false, status: 400, code: 'cannot-block-admin', error: 'You cannot block the administrator account.'};
  }
  const reason = cleanReason(input.reason);
  return db.withAccountWrite(adminIdentity, async tx => {
    const existing = await tx.prepare(`
      SELECT ap.user_id, ap.username
      FROM account_profiles ap
      WHERE ap.user_id = $1
    `).bind(userId).first<{user_id: string; username: string}>();
    if (!existing) {
      return {ok: false, status: 404, code: 'not-found', error: 'Account not found.'};
    }

    const now = new Date().toISOString();
    await tx.prepare(`
      INSERT INTO moderated_accounts (user_id, blocked, reason, updated_at, updated_by)
      VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (user_id)
      DO UPDATE SET blocked = EXCLUDED.blocked, reason = EXCLUDED.reason, updated_at = EXCLUDED.updated_at, updated_by = EXCLUDED.updated_by
    `).bind(existing.user_id, input.blocked, input.blocked ? reason : '', now, adminIdentity.storageId).run();

    const countRow = await tx.prepare(`
      SELECT COUNT(id) AS public_comment_count
      FROM spot_comments
      WHERE author_user_id = $1
        AND visibility = 'public'
        AND moderation_status <> 'removed'
    `).bind(existing.user_id).first<{public_comment_count: number | string}>();

    return {
      ok: true,
      account: {
        userId: existing.user_id,
        username: existing.username.includes('@') ? 'Angler' : existing.username,
        publicCommentCount: Number(countRow?.public_comment_count) || 0,
        blocked: input.blocked,
        blockReason: input.blocked ? reason : '',
        updatedAt: now,
      },
    };
  });
}
