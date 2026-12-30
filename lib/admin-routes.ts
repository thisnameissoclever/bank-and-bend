import {canEditAvailability} from './availability.ts';
import type {AvailabilityInput} from './availability.ts';
import type {RecurringClosure, ScheduledClosure} from './model.ts';
import {createScoringStore} from './scoring-settings.ts';
import type {AccountDatabase, AccountIdentity} from './database.ts';
import {
  applyModerationAction,
  listAdminAccounts,
  listModerationQueue,
  setAccountBlocked,
  type ModerationAction,
} from './admin-store.ts';
import type {StoreFailure} from './comment-store.ts';

const MAX_JSON_BYTES = 16 * 1024;
const VALID_ACTIONS = new Set<ModerationAction>(['approve', 'remove', 'remove_and_block']);

export type AdminSpotSummary = {
  id: string;
  name: string;
  region: string;
  state: string;
  accessSupported: boolean;
  accessSummary?: string;
  baseAvailability: AvailabilityInput;
  scheduledClosures?: ScheduledClosure[];
  recurringClosures?: RecurringClosure[];
  sources?: Array<{id: string; url: string}>;
};

type AdminCatalog = {spotNames: ReadonlyMap<string, string>; spots: readonly AdminSpotSummary[]};
export type AdminRouteDeps = {
  getDatabase: () => AccountDatabase;
  getAccountIdentity: (req: Request) => Promise<AccountIdentity | null>;
  adminUserId: string | undefined;
} & (AdminCatalog | {getAdminCatalog: () => Promise<AdminCatalog>});

function jsonResponse(body: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return Response.json(body, {
    status,
    headers: {
      'Cache-Control': 'private, no-store',
      Vary: 'Cookie, Authorization',
      ...extraHeaders,
    },
  });
}

function failureResponse(failure: StoreFailure): Response {
  return jsonResponse({error: failure.error, code: failure.code}, failure.status);
}

function isSameOriginAllowed(req: Request, hasBearer: boolean): boolean {
  const origin = req.headers.get('origin');
  if (origin) return origin === new URL(req.url).origin;
  return hasBearer;
}

async function readJsonBody(req: Request): Promise<{ok: true; value: unknown} | {ok: false; response: Response}> {
  if (!req.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
    return {ok: false, response: jsonResponse({error: 'Invalid request.'}, 415)};
  }
  const reader = req.body?.getReader();
  if (!reader) return {ok: false, response: jsonResponse({error: 'Invalid request.'}, 400)};
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_JSON_BYTES) {
        await reader.cancel().catch(() => {});
        return {ok: false, response: jsonResponse({error: 'Request too large.'}, 413)};
      }
      chunks.push(value);
    }
  } catch {
    return {ok: false, response: jsonResponse({error: 'Invalid request.'}, 400)};
  }
  if (total === 0) return {ok: false, response: jsonResponse({error: 'Invalid request.'}, 400)};
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return {ok: true, value: JSON.parse(new TextDecoder().decode(merged))};
  } catch {
    return {ok: false, response: jsonResponse({error: 'Invalid JSON.'}, 400)};
  }
}

async function requireAdmin(
  deps: AdminRouteDeps,
  req: Request,
  isWrite: boolean,
): Promise<{ok: true; identity: AccountIdentity} | {ok: false; response: Response}> {
  const hasBearer = /^Bearer\s+\S+$/i.test(req.headers.get('authorization') ?? '');
  if (isWrite && !isSameOriginAllowed(req, hasBearer)) {
    return {ok: false, response: jsonResponse({error: 'Origin not allowed.'}, 403)};
  }
  const identity = await deps.getAccountIdentity(req);
  if (!identity) {
    return {ok: false, response: jsonResponse({error: 'Sign in with the administrator account to continue.'}, 401)};
  }
  if (!canEditAvailability(identity.storageId, deps.adminUserId)) {
    return {ok: false, response: jsonResponse({error: 'Only the site administrator can access this panel.'}, 403)};
  }
  if (isWrite) {
    const confirmed = req.headers.get('x-confirmed-account');
    if ((!hasBearer && confirmed === null) || (confirmed !== null && confirmed !== identity.authId)) {
      return {ok: false, response: jsonResponse({error: 'Account changed. Reload the page to continue.', code: 'account-changed'}, 412)};
    }
  }
  return {ok: true, identity};
}

export function createAdminRoutes(deps: AdminRouteDeps) {
  const getCatalog = async (): Promise<AdminCatalog> => 'getAdminCatalog' in deps ? deps.getAdminCatalog() : deps;
  return {
    async getOverview(req: Request): Promise<Response> {
      try {
        const auth = await requireAdmin(deps, req, false);
        if (!auth.ok) return auth.response;
        const catalog = await getCatalog();
        const db = deps.getDatabase();
        const [queue, accounts, scoring] = await Promise.all([
          listModerationQueue(db, catalog.spotNames),
          listAdminAccounts(db),
          createScoringStore(db, deps.adminUserId).get(),
        ]);
        return jsonResponse(
          {
            canEdit: true,
            adminUserId: auth.identity.storageId,
            queue,
            accounts,
            scoring,
            spots: catalog.spots,
          },
          200,
          {'X-Confirmed-Account': auth.identity.authId},
        );
      } catch {
        return jsonResponse({error: 'Could not load the admin panel.'}, 503);
      }
    },

    async moderate(req: Request): Promise<Response> {
      try {
        const auth = await requireAdmin(deps, req, true);
        if (!auth.ok) return auth.response;
        const parsed = await readJsonBody(req);
        if (!parsed.ok) return parsed.response;
        const body = parsed.value as Record<string, unknown> | null;
        const commentId = typeof body?.commentId === 'string' ? body.commentId.trim() : '';
        const action = typeof body?.action === 'string' ? body.action as ModerationAction : '' as ModerationAction;
        if (!/^[A-Za-z0-9_-]+$/.test(commentId) || !VALID_ACTIONS.has(action)) {
          return jsonResponse({error: 'Invalid moderation action.'}, 400);
        }
        const catalog = await getCatalog();
        const db = deps.getDatabase();
        const result = await applyModerationAction(db, auth.identity, {
          commentId,
          action,
          reason: typeof body?.reason === 'string' ? body.reason : undefined,
        });
        if (!result.ok) return failureResponse(result);
        const [queue, accounts] = await Promise.all([
          listModerationQueue(db, catalog.spotNames),
          listAdminAccounts(db),
        ]);
        return jsonResponse({ok: true, queue, accounts, ...(result.updatedAccount ? {updatedAccount: result.updatedAccount} : {})});
      } catch {
        return jsonResponse({error: 'Could not update moderation status.'}, 503);
      }
    },

    async listAccounts(req: Request): Promise<Response> {
      try {
        const auth = await requireAdmin(deps, req, false);
        if (!auth.ok) return auth.response;
        const q = new URL(req.url).searchParams.get('q') ?? '';
        const accounts = await listAdminAccounts(deps.getDatabase(), q);
        return jsonResponse({accounts}, 200, {'X-Confirmed-Account': auth.identity.authId});
      } catch {
        return jsonResponse({error: 'Could not load accounts.'}, 503);
      }
    },

    async updateAccount(req: Request): Promise<Response> {
      try {
        const auth = await requireAdmin(deps, req, true);
        if (!auth.ok) return auth.response;
        const parsed = await readJsonBody(req);
        if (!parsed.ok) return parsed.response;
        const body = parsed.value as Record<string, unknown> | null;
        const userId = typeof body?.userId === 'string' ? body.userId : '';
        if (typeof body?.blocked !== 'boolean') {
          return jsonResponse({error: 'Choose whether to block or unblock the account.'}, 400);
        }
        const result = await setAccountBlocked(deps.getDatabase(), auth.identity, {
          userId,
          blocked: body.blocked,
          reason: typeof body?.reason === 'string' ? body.reason : undefined,
        });
        if (!result.ok) return failureResponse(result);
        return jsonResponse({ok: true, account: result.account});
      } catch {
        return jsonResponse({error: 'Could not update account status.'}, 503);
      }
    },
  };
}
