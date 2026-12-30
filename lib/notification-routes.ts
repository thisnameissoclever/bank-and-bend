import {timingSafeEqual} from 'node:crypto';
import {z} from 'zod';
import type {AccountDatabase, AccountIdentity} from './database.ts';
import type {Spot} from './model.ts';
import {createAvailabilityStore} from './availability-store.ts';
import {createScoringStore} from './scoring-settings.ts';
import {
  applyAvailabilityRecords,
  getNotificationSettings,
  getUserWebPushEndpoints,
  removePushSubscription,
  runNotificationJob,
  saveNotificationSettings,
  savePushSubscription,
  unbindExpoSubscription,
  type NotificationJobResult,
} from './notification-service.ts';
import {getConfiguredVapidConfig, type VapidConfig} from './web-push.ts';
import type {ExpoPushBatchResult, ExpoPushMessage} from './expo-push.ts';
import type {WebPushSendResult, WebPushSubscription} from './web-push.ts';

const settingsBodySchema = z
  .object({
    enabled: z.boolean(),
    stocked: z.boolean(),
    prospects: z.boolean(),
    reopened: z.boolean(),
    advisory: z.boolean(),
    prospectsThreshold: z.number().int().min(1).max(10),
  })
  .strict();

const webSubSchema = z
  .object({
    channel: z.literal('web'),
    endpoint: z.string().min(1).max(2048),
    p256dh: z.string().min(1).max(256),
    auth: z.string().min(1).max(128),
  })
  .strict();

const expoSubSchema = z
  .object({
    channel: z.literal('expo'),
    token: z.string().min(1).max(256),
    unbindAccount: z.boolean().optional(),
  })
  .strict();

const deleteSubSchema = z
  .object({
    endpoint: z.string().min(1).max(2048),
  })
  .strict();

const response = (body: unknown, status = 200, extra?: HeadersInit) =>
  Response.json(body, {
    status,
    headers: {'Cache-Control': 'private, no-store', ...(extra ?? {})},
  });

function hasValidOrigin(req: Request): boolean {
  const origin = req.headers.get('origin');
  return !origin || origin === new URL(req.url).origin;
}

function bearerPresent(req: Request): boolean {
  return /^Bearer\s+\S+$/i.test(req.headers.get('authorization') ?? '');
}

function checkAccountConfirmation(req: Request, identity: AccountIdentity): boolean {
  const confirmed = req.headers.get('x-confirmed-account');
  if (!bearerPresent(req) && confirmed === null) return false;
  return confirmed === null || confirmed === identity.authId;
}

export function verifyCronSecret(authHeader: string | null, expected: string | undefined): boolean {
  if (!expected || expected.trim().length === 0) return false;
  if (!authHeader || !/^Bearer\s+/i.test(authHeader)) return false;
  const supplied = Buffer.from(authHeader.replace(/^Bearer\s+/i, ''), 'utf8');
  const target = Buffer.from(expected.trim(), 'utf8');
  if (supplied.byteLength !== target.byteLength) return false;
  return timingSafeEqual(supplied, target);
}

export type NotificationRoutesDeps = {
  getDatabase: () => AccountDatabase;
  getAccountIdentity: (req: Request) => Promise<AccountIdentity | null>;
  spots: readonly Spot[] | (() => Promise<readonly Spot[]>);
  availabilityEditorId?: () => string | undefined;
  vapidConfig?: () => VapidConfig | null;
  cronSecret?: () => string | undefined;
  allowedWebOrigins?: readonly string[];
  day?: () => string;
  sendWeb?: (sub: WebPushSubscription, payloadJson: string) => Promise<WebPushSendResult>;
  sendExpo?: (messages: readonly ExpoPushMessage[]) => Promise<ExpoPushBatchResult>;
};

export function createNotificationRoutes(deps: NotificationRoutesDeps) {
  const vapidFor = () => (deps.vapidConfig ? deps.vapidConfig() : getConfiguredVapidConfig());

  async function executeJob(): Promise<NotificationJobResult> {
    const db = deps.getDatabase();
    const editorId = deps.availabilityEditorId?.();
    const [availability, scoring, spots] = await Promise.all([
      createAvailabilityStore(db, editorId).get(),
      createScoringStore(db, editorId).get(),
      typeof deps.spots === 'function' ? deps.spots() : Promise.resolve(deps.spots),
    ]);
    return runNotificationJob({
      db,
      effectiveSpots: applyAvailabilityRecords(spots, availability.records),
      defaultWeights: scoring.weights,
      day: deps.day?.(),
      vapid: vapidFor(),
      allowedWebOrigins: deps.allowedWebOrigins,
      sendWeb: deps.sendWeb,
      sendExpo: deps.sendExpo,
    });
  }

  return {
    executeJob,
    async getSettings(req: Request) {
      try {
        const identity = await deps.getAccountIdentity(req);
        if (!identity) return response({error: 'Sign in to manage notification settings.'}, 401);
        const confirmed = req.headers.get('x-confirmed-account');
        if (confirmed !== null && confirmed !== identity.authId) {
          return response({error: 'Account changed. Please reload and try again.'}, 412);
        }
        const [settings, webEndpoints] = await Promise.all([
          getNotificationSettings(deps.getDatabase(), identity.storageId),
          getUserWebPushEndpoints(deps.getDatabase(), identity.storageId),
        ]);
        return response(
          {settings, webEndpoints, vapidPublicKey: vapidFor()?.publicKey ?? null},
          200,
          {'X-Confirmed-Account': identity.authId},
        );
      } catch {
        return response({error: 'Could not load notification settings.'}, 503);
      }
    },

    async postSettings(req: Request) {
      if (!hasValidOrigin(req)) return response({error: 'Origin not allowed.'}, 403);
      const identity = await deps.getAccountIdentity(req);
      if (!identity) return response({error: 'Sign in to save notification settings.'}, 401);
      if (!checkAccountConfirmation(req, identity)) {
        return response({error: 'Account changed. Please reload and try again.'}, 412);
      }
      try {
        const raw = await req.text();
        if (raw.length > 4096) return response({error: 'Request too large.'}, 413);
        const parsed = settingsBodySchema.parse(JSON.parse(raw));
        const saved = await deps.getDatabase().withAccountWrite(identity, (tx) =>
          saveNotificationSettings(tx, identity.storageId, parsed),
        );
        return response({settings: saved});
      } catch (error) {
        if (error instanceof SyntaxError || (error as {name?: string}).name === 'ZodError') {
          return response({error: 'Check your notification settings and try again.'}, 400);
        }
        return response({error: 'Could not save notification settings.'}, 503);
      }
    },

    async postSubscription(req: Request) {
      if (!hasValidOrigin(req)) return response({error: 'Origin not allowed.'}, 403);
      try {
        const raw = await req.text();
        if (raw.length > 8192) return response({error: 'Request too large.'}, 413);
        const body = JSON.parse(raw) as unknown;
        const channel = body && typeof body === 'object' ? (body as {channel?: unknown}).channel : undefined;

        if (channel === 'web') {
          const identity = await deps.getAccountIdentity(req);
          if (!identity) return response({error: 'Sign in to enable browser notifications.'}, 401);
          if (!checkAccountConfirmation(req, identity)) {
            return response({error: 'Account changed. Please reload and try again.'}, 412);
          }
          const parsed = webSubSchema.parse(body);
          const saved = await deps.getDatabase().withAccountWrite(identity, (tx) =>
            savePushSubscription(
              tx,
              {
                channel: 'web',
                userId: identity.storageId,
                endpoint: parsed.endpoint,
                p256dh: parsed.p256dh,
                auth: parsed.auth,
              },
              {allowedWebOrigins: deps.allowedWebOrigins},
            ),
          );
          return response(saved, 200);
        }

        if (channel === 'expo') {
          const parsed = expoSubSchema.parse(body);
          if (parsed.unbindAccount) {
            const identity = await deps.getAccountIdentity(req);
            if (!identity) {
              return response({error: 'Sign in to update this device registration.'}, 401);
            }
            if (!checkAccountConfirmation(req, identity)) {
              return response({error: 'Account changed. Please reload and try again.'}, 412);
            }
            const unbound = await unbindExpoSubscription(
              deps.getDatabase(),
              parsed.token,
              identity.storageId,
            );
            return response({unbound, channel: 'expo'}, 200);
          }
          const hasAuth = bearerPresent(req) || req.headers.get('cookie')?.includes('sb-');
          const identity = hasAuth ? await deps.getAccountIdentity(req) : null;
          if (bearerPresent(req) && !identity) {
            return response({error: 'Session expired. Sign in again.'}, 401);
          }
          if (identity && !checkAccountConfirmation(req, identity)) {
            return response({error: 'Account changed. Please reload and try again.'}, 412);
          }
          const saved = identity
            ? await deps.getDatabase().withAccountWrite(identity, (tx) =>
                savePushSubscription(
                  tx,
                  {channel: 'expo', userId: identity.storageId, endpoint: parsed.token},
                ),
              )
            : await savePushSubscription(
                deps.getDatabase(),
                {channel: 'expo', userId: null, endpoint: parsed.token},
              );
          return response(saved, 200);
        }

        return response({error: 'Unsupported subscription channel.'}, 400);
      } catch (error) {
        if (error instanceof SyntaxError || error instanceof RangeError || (error as {name?: string}).name === 'ZodError') {
          return response({error: 'Invalid notification subscription.'}, 400);
        }
        return response({error: 'Could not save notification subscription.'}, 503);
      }
    },

    async deleteSubscription(req: Request) {
      if (!hasValidOrigin(req)) return response({error: 'Origin not allowed.'}, 403);
      try {
        const raw = await req.text();
        if (raw.length > 4096) return response({error: 'Request too large.'}, 413);
        const parsed = deleteSubSchema.parse(JSON.parse(raw));
        const hasAuth = bearerPresent(req) || req.headers.get('cookie')?.includes('sb-');
        const identity = hasAuth ? await deps.getAccountIdentity(req) : null;
        if (bearerPresent(req) && !identity) {
          return response({error: 'Session expired. Sign in again.'}, 401);
        }
        if (identity && !checkAccountConfirmation(req, identity)) {
          return response({error: 'Account changed. Please reload and try again.'}, 412);
        }
        const removed = await removePushSubscription(
          deps.getDatabase(),
          parsed.endpoint,
          identity?.storageId ?? null,
        );
        return response({removed}, 200);
      } catch (error) {
        if (error instanceof SyntaxError || (error as {name?: string}).name === 'ZodError') {
          return response({error: 'Invalid request.'}, 400);
        }
        return response({error: 'Could not remove notification subscription.'}, 503);
      }
    },

    async runJob(req: Request) {
      const secret = deps.cronSecret ? deps.cronSecret() : process.env.CRON_SECRET;
      if (!secret || !secret.trim()) {
        return response({error: 'Notification runner is not configured.'}, 503);
      }
      if (!verifyCronSecret(req.headers.get('authorization'), secret)) {
        return response({error: 'Unauthorized.'}, 401);
      }
      try {
        const result = await executeJob();
        return response({
          status: result.status,
          day: result.day,
          catalogChanged: result.catalogChanged,
          sentUsers: result.sentUsers,
          sentWeb: result.sentWeb,
          sentExpo: result.sentExpo,
          wokenExpo: result.wokenExpo,
          prunedSubscriptions: result.prunedSubscriptions,
        });
      } catch {
        return response({error: 'Notification run failed.'}, 503);
      }
    },
  };
}
