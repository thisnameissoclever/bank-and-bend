import {createHash, randomBytes} from 'node:crypto';
import type {AvailabilityRecords} from './availability.ts';
import type {Database} from './database.ts';
import {
  isValidExpoPushToken,
  sendExpoPushMessages,
  type ExpoPushBatchResult,
  type ExpoPushMessage,
} from './expo-push.ts';
import {
  availabilityFor,
  type AvailabilityTime,
  type ScoreWeights,
  type Spot,
} from './model.ts';
import {
  decideFavoriteNotifications,
  type FavoriteSettings,
  type FavoriteType,
  type NotificationEnvelope,
  type NotificationSnapshot,
} from './notification-decisions.ts';
import {notificationSnapshot, notificationSnapshotPair} from './notification-snapshot.ts';
import {resolvePersonalScoring} from './personal-scoring.ts';
import {pacificDate, pacificInstant, pacificStartOfDayMs, validAdvisoryEnd, validSeasonDate} from './seasonality.ts';
import {
  isAllowedWebPushEndpoint,
  sendWebPush,
  validateWebPushSubscription,
  type VapidConfig,
  type WebPushSendResult,
  type WebPushSubscription,
} from './web-push.ts';

export type NotificationSettingsRecord = {
  enabled: boolean;
  stocked: boolean;
  prospects: boolean;
  reopened: boolean;
  advisory: boolean;
  prospectsThreshold: number;
};

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettingsRecord = {
  enabled: true,
  stocked: true,
  prospects: true,
  reopened: true,
  advisory: true,
  prospectsThreshold: 8,
};

type UserBaseline = {
  day: string;
  favoriteIds: string[];
  settings: NotificationSettingsRecord;
};

type SubscriptionRow = {
  id: string;
  channel: 'web' | 'expo';
  user_id: string | null;
  endpoint: string;
  p256dh: string | null;
  auth_secret: string | null;
};

type SettingsRow = {
  user_id: string;
  enabled: boolean;
  stocked: boolean;
  prospects: boolean;
  reopened: boolean;
  advisory: boolean;
  prospects_threshold: number;
  baseline_json: string | null;
};

type RunStateRow = {
  pacific_day: string;
  run_version: number | string;
  spots_json: string;
  seen_json: string;
  updated_at?: string | Date;
};

export type PushPayload = {
  title: string;
  body: string;
  url: string;
  tag: string;
  spotIds: string[];
  reasons: NotificationEnvelope<FavoriteType>['reasons'];
  catalogWake?: boolean;
};

export type NotificationJobResult = {
  status: 'initialized' | 'completed' | 'busy';
  day: string;
  catalogChanged: boolean;
  sentUsers: number;
  sentWeb: number;
  sentExpo: number;
  wokenExpo: number;
  prunedSubscriptions: number;
  messages: Array<{userId: string; channel: 'web' | 'expo'; payload: PushPayload}>;
};

export type ProjectedSpot = Pick<
  Spot,
  | 'id'
  | 'name'
  | 'state'
  | 'waterType'
  | 'waterSpeed'
  | 'region'
  | 'driveMinutes'
  | 'species'
  | 'scores'
  | 'availability'
  | 'scheduledClosures'
  | 'recurringClosures'
  | 'seasonality'
  | 'seasonalOverride'
  | 'seasonalCheckedAt'
  | 'waterQuality'
  | 'currentStatus'
> & {
  lat: 0;
  lng: 0;
  sources: Array<{id: string; title: ''; url: ''; checkedAt: ''; kind: ''; supports: ''}>;
  parking: null;
  fishing: null;
  visualVerification: {status: ''; method: ''; notes: ''; sourceIds: []};
  walk: {minutes: null; description: ''};
  accessNotes: '';
  retentionNotes: '';
  seasonNotes: '';
  crowdNotes: '';
  description: '';
  scoreReasons: Spot['scoreReasons'];
  history: {visited: false; notes: ''};
  unknowns: [];
  researchLog: [];
  stocking?: {events: NonNullable<Spot['stocking']>['events']};
  accessAudit?: {
    status: NonNullable<Spot['accessAudit']>['status'];
    checkedAt: string;
    summary: string;
    parkingVerified: boolean;
    fishingVerified: boolean;
    routeVerified: boolean;
    sourceIds: [];
    findings: [];
  };
  privacyReview?: {
    checkedAt: string;
    sourceIds: [];
    limitations: [];
    physicalSpaceScore: number | null;
    physicalSpaceReason: '';
  };
};

// Keep only the non-geographic fields required by snapshot evaluation, advisories, and message labels.
export function projectSpotsForNotifications(spots: readonly Spot[]): ProjectedSpot[] {
  return spots.map((spot) => {
    const waterSourceIds = new Set(spot.waterQuality?.sourceIds ?? []);
    const minimalSources =
      waterSourceIds.size > 0
        ? spot.sources
            .filter((source) => waterSourceIds.has(source.id))
            .map((source) => ({
              id: source.id,
              title: '' as const,
              url: '' as const,
              checkedAt: '' as const,
              kind: '' as const,
              supports: '' as const,
            }))
        : [];
    return {
      id: spot.id,
      name: spot.name,
      state: spot.state,
      waterType: spot.waterType,
      waterSpeed: [],
      region: spot.region,
      lat: 0,
      lng: 0,
      driveMinutes: null,
      species: [],
      description: '',
      scores: {...spot.scores},
      scoreReasons: {
        seclusion: '',
        bankQuantity: '',
        bankQuality: '',
        accessEase: '',
        waterManageability: '',
        scenery: '',
        seasonalProspects: '',
        evidence: '',
      },
      sources: minimalSources,
      parking: null,
      fishing: null,
      visualVerification: {status: '', method: '', notes: '', sourceIds: []},
      walk: {minutes: null, description: ''},
      accessNotes: '',
      currentStatus: {label: '', summary: '', checkedAt: spot.currentStatus.checkedAt},
      retentionNotes: '',
      seasonNotes: '',
      crowdNotes: '',
      history: {visited: false, notes: ''},
      unknowns: [],
      researchLog: [],
      availability: spot.availability
        ? (({internalNote: _in, activeReason: _ar, ...rest}) => {
            void _in;
            void _ar;
            return {
              ...rest,
              sourceUrls: [],
              ...(rest.closureSchedules
                ? {
                    closureSchedules: rest.closureSchedules.map(({internalNote: _cin, ...period}) => {
                      void _cin;
                      return {...period, sourceIds: [], sourceUrls: []};
                    }),
                  }
                : {}),
            };
          })(spot.availability)
        : undefined,
      scheduledClosures: spot.scheduledClosures?.map(({internalNote: _in, ...period}) => {
        void _in;
        return {...period, sourceIds: []};
      }),
      recurringClosures: spot.recurringClosures?.map(({internalNote: _in, ...period}) => {
        void _in;
        return {...period, sourceIds: [], sourceUrls: []};
      }),
      seasonality: spot.seasonality,
      seasonalOverride: spot.seasonalOverride,
      seasonalCheckedAt: spot.seasonalCheckedAt,
      waterQuality: spot.waterQuality
        ? {
            advisoryId: spot.waterQuality.advisoryId,
            category: spot.waterQuality.category,
            advisoryKind: spot.waterQuality.advisoryKind,
            advisoryEnd: validAdvisoryEnd(spot.waterQuality.advisoryEnd)
              ? {through: spot.waterQuality.advisoryEnd.through, basis: spot.waterQuality.advisoryEnd.basis, reason: 'Validated end date.', includesMealAdvice: spot.waterQuality.advisoryEnd.includesMealAdvice}
              : undefined,
            status: spot.waterQuality.status,
            mealAdvice: spot.waterQuality.mealAdvice,
            summary: '',
            checkedAt: spot.waterQuality.checkedAt,
            nextReviewAt: spot.waterQuality.nextReviewAt,
            nextReviewAction: '',
            sourceIds: [...spot.waterQuality.sourceIds],
          }
        : undefined,
      stocking: spot.stocking?.events?.length
        ? {
            events: spot.stocking.events
              .filter((event) => event.status === 'confirmed')
              .map((event) => ({
                deliveryId: event.deliveryId,
                date: event.date,
                through: event.through,
                datePrecision: event.datePrecision,
                species: event.species,
                status: event.status,
                quantity: null,
                size: null,
                sourceIds: [],
              })),
          }
        : undefined,
      accessAudit: spot.accessAudit
        ? {
            status: spot.accessAudit.status,
            checkedAt: spot.accessAudit.checkedAt,
            summary: spot.accessAudit.summary,
            parkingVerified: spot.accessAudit.parkingVerified,
            fishingVerified: spot.accessAudit.fishingVerified,
            routeVerified: spot.accessAudit.routeVerified,
            sourceIds: [],
            findings: [],
          }
        : undefined,
      privacyReview: spot.privacyReview
        ? {
            checkedAt: spot.privacyReview.checkedAt,
            sourceIds: [],
            limitations: [],
            physicalSpaceScore: spot.privacyReview.physicalSpaceScore,
            physicalSpaceReason: '',
          }
        : undefined,
    };
  });
}

export function applyAvailabilityRecords(
  baseSpots: readonly Spot[],
  records: AvailabilityRecords,
): Spot[] {
  return baseSpots.map((spot) =>
    Object.hasOwn(records, spot.id) ? {...spot, availability: records[spot.id]} : spot,
  );
}

function joinWithOxfordComma(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`;
}

function reasonLabel(type: FavoriteType): string {
  if (type === 'stocked') return 'confirmed fish delivery';
  if (type === 'prospects') return 'current-season prospects reached your threshold';
  if (type === 'reopened') return 'reopened';
  return 'water-quality advisory';
}

export function formatFavoriteNotification(
  envelope: NotificationEnvelope<FavoriteType>,
  spotNames: ReadonlyMap<string, string>,
  day: string,
): PushPayload {
  const names = envelope.spotIds.map((id) => spotNames.get(id) ?? id);
  const digest = createHash('sha256')
    .update(JSON.stringify({day, reasons: envelope.reasons}))
    .digest('hex')
    .slice(0, 12);
  if (envelope.spotIds.length === 1) {
    const spotId = envelope.spotIds[0];
    const reasons = joinWithOxfordComma(envelope.reasons.map((group) => reasonLabel(group.type)));
    return {
      title: names[0],
      body: `${reasons.charAt(0).toUpperCase()}${reasons.slice(1)}.`,
      url: `/?spot=${encodeURIComponent(spotId)}`,
      tag: `favorite-${day}-${digest}`,
      spotIds: [...envelope.spotIds],
      reasons: envelope.reasons,
      catalogWake: true,
    };
  }
  const summaryNames =
    names.length <= 3
      ? joinWithOxfordComma(names)
      : `${names[0]}, ${names[1]}, and ${names.length - 2} more`;
  const kindLabels = joinWithOxfordComma(
    envelope.reasons.map((group) =>
      group.type === 'stocked'
        ? 'stocking'
        : group.type === 'prospects'
          ? 'prospects'
          : group.type === 'reopened'
            ? 'reopening'
            : 'advisory',
    ),
  );
  return {
    title: `${envelope.spotIds.length} favorite spots updated`,
    body: `${summaryNames} (${kindLabels}).`,
    url: '/',
    tag: `favorite-${day}-${digest}`,
    spotIds: [...envelope.spotIds],
    reasons: envelope.reasons,
    catalogWake: true,
  };
}

function parseSettingsRow(row: SettingsRow | null | undefined): NotificationSettingsRecord {
  if (!row) return {...DEFAULT_NOTIFICATION_SETTINGS};
  const threshold = Number.isInteger(row.prospects_threshold)
    ? Math.min(10, Math.max(1, row.prospects_threshold))
    : 8;
  return {
    enabled: Boolean(row.enabled),
    stocked: Boolean(row.stocked),
    prospects: Boolean(row.prospects),
    reopened: Boolean(row.reopened),
    advisory: Boolean(row.advisory),
    prospectsThreshold: threshold,
  };
}

function parseUserBaseline(raw: string | null | undefined): UserBaseline | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<UserBaseline>;
    if (
      typeof parsed?.day !== 'string' ||
      !validSeasonDate(parsed.day) ||
      !Array.isArray(parsed.favoriteIds) ||
      !parsed.settings ||
      typeof parsed.settings !== 'object'
    ) {
      return null;
    }
    const settings = parsed.settings as Partial<NotificationSettingsRecord>;
    return {
      day: parsed.day,
      favoriteIds: parsed.favoriteIds.filter((id): id is string => typeof id === 'string'),
      settings: {
        enabled: settings.enabled !== false,
        stocked: settings.stocked !== false,
        prospects: settings.prospects !== false,
        reopened: settings.reopened !== false,
        advisory: settings.advisory !== false,
        prospectsThreshold:
          typeof settings.prospectsThreshold === 'number' &&
          Number.isInteger(settings.prospectsThreshold) &&
          settings.prospectsThreshold >= 1 &&
          settings.prospectsThreshold <= 10
            ? settings.prospectsThreshold
            : 8,
      },
    };
  } catch {
    return null;
  }
}

function favoriteIdsFromRows(rows: readonly {spot_id: string; payload: string}[]): string[] {
  const ids: string[] = [];
  for (const row of rows) {
    try {
      const parsed = JSON.parse(row.payload) as {favorite?: unknown};
      if (parsed.favorite === true) ids.push(row.spot_id);
    } catch {
      // Skip unreadable record entries rather than failing the whole job.
    }
  }
  return ids.sort();
}

function toFavoriteSettings(
  accountId: string,
  favoriteIds: readonly string[],
  settings: NotificationSettingsRecord,
): FavoriteSettings {
  return {
    accountId,
    favoriteIds,
    enabled: settings.enabled,
    stocked: settings.stocked,
    prospects: settings.prospects,
    reopened: settings.reopened,
    advisory: settings.advisory,
    prospectsThreshold: settings.prospectsThreshold,
  };
}

function catalogSignature(
  spots: readonly ProjectedSpot[],
  day: string,
  defaultWeights: ScoreWeights,
  at?: AvailabilityTime,
): string {
  const snapshot = notificationSnapshot(spots as unknown as Spot[], day, defaultWeights, undefined, at);
  return createHash('sha256')
    .update(JSON.stringify({day, ids: Object.keys(snapshot).sort(), snapshot}))
    .digest('hex');
}

function hasAnyAvailabilityShift(
  previous: readonly ProjectedSpot[],
  previousDay: string,
  current: readonly ProjectedSpot[],
  currentDay: string,
  previousAt?: AvailabilityTime,
  currentAt?: AvailabilityTime,
): boolean {
  if (previousDay !== currentDay || previous.length !== current.length) return true;
  const byId = new Map(previous.map((spot) => [spot.id, spot]));
  const beforeTime = previousAt ?? previousDay;
  const afterTime = currentAt ?? currentDay;
  for (const spot of current) {
    const old = byId.get(spot.id);
    if (!old) return true;
    if (
      availabilityFor(old as unknown as Spot, beforeTime).active !==
      availabilityFor(spot as unknown as Spot, afterTime).active
    ) {
      return true;
    }
  }
  return false;
}

export function createSubscriptionId(): string {
  return `sub_${randomBytes(12).toString('base64url')}`;
}

export async function getNotificationSettings(
  db: Database,
  userId: string,
): Promise<NotificationSettingsRecord> {
  const row = await db
    .prepare(
      'SELECT user_id, enabled, stocked, prospects, reopened, advisory, prospects_threshold, baseline_json FROM notification_settings WHERE user_id = $1',
    )
    .bind(userId)
    .first<SettingsRow>();
  return parseSettingsRow(row);
}

export async function saveNotificationSettings(
  db: Database,
  userId: string,
  input: NotificationSettingsRecord,
): Promise<NotificationSettingsRecord> {
  const existing = await db
    .prepare('SELECT baseline_json FROM notification_settings WHERE user_id = $1')
    .bind(userId)
    .first<{baseline_json: string | null}>();
  const baseline = parseUserBaseline(existing?.baseline_json);
  // Intersect enabled rules so enabling a toggle or changing a threshold never leaks backlog events.
  // Keep baseline_json null if the user has never completed a server notification run.
  const nextBaselineJson = baseline
    ? JSON.stringify({
        ...baseline,
        settings: {
          enabled: baseline.settings.enabled && input.enabled,
          stocked: baseline.settings.stocked && input.stocked,
          prospects:
            baseline.settings.prospects &&
            input.prospects &&
            baseline.settings.prospectsThreshold === input.prospectsThreshold,
          reopened: baseline.settings.reopened && input.reopened,
          advisory: baseline.settings.advisory && input.advisory,
          prospectsThreshold: baseline.settings.prospectsThreshold,
        },
      })
    : null;
  await db
    .prepare(`
      INSERT INTO notification_settings (
        user_id, enabled, stocked, prospects, reopened, advisory, prospects_threshold, baseline_json, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, now())
      ON CONFLICT (user_id) DO UPDATE SET
        enabled = EXCLUDED.enabled,
        stocked = EXCLUDED.stocked,
        prospects = EXCLUDED.prospects,
        reopened = EXCLUDED.reopened,
        advisory = EXCLUDED.advisory,
        prospects_threshold = EXCLUDED.prospects_threshold,
        baseline_json = EXCLUDED.baseline_json,
        updated_at = now()
    `)
    .bind(
      userId,
      input.enabled,
      input.stocked,
      input.prospects,
      input.reopened,
      input.advisory,
      input.prospectsThreshold,
      nextBaselineJson,
    )
    .run();
  return input;
}

export async function ensureUserNotificationBaseline(
  db: Database,
  userId: string,
): Promise<void> {
  // Leave baseline_json null so the user's first server job records a baseline without sending backlog.
  await db
    .prepare(`
      INSERT INTO notification_settings (user_id, updated_at)
      VALUES ($1, now())
      ON CONFLICT (user_id) DO NOTHING
    `)
    .bind(userId)
    .run();
}

export async function savePushSubscription(
  db: Database,
  input:
    | {channel: 'web'; userId: string; endpoint: string; p256dh: string; auth: string}
    | {channel: 'expo'; userId: string | null; endpoint: string},
  options?: {allowedWebOrigins?: readonly string[]},
): Promise<{id: string; channel: 'web' | 'expo'}> {
  if (input.channel === 'web') {
    const validated = validateWebPushSubscription(
      {endpoint: input.endpoint, p256dh: input.p256dh, auth: input.auth},
      options?.allowedWebOrigins,
    );
    const id = createSubscriptionId();
    const row = await db
      .prepare(`
        INSERT INTO push_subscriptions (id, channel, user_id, endpoint, p256dh, auth_secret, updated_at)
        VALUES ($1, 'web', $2, $3, $4, $5, now())
        ON CONFLICT (endpoint) DO UPDATE SET
          channel = 'web',
          user_id = EXCLUDED.user_id,
          p256dh = EXCLUDED.p256dh,
          auth_secret = EXCLUDED.auth_secret,
          updated_at = now()
        RETURNING id
      `)
      .bind(id, input.userId, validated.endpoint, validated.p256dh, validated.auth)
      .first<{id: string}>();
    await ensureUserNotificationBaseline(db, input.userId);
    return {id: row?.id ?? id, channel: 'web'};
  }
  if (!isValidExpoPushToken(input.endpoint)) {
    throw new RangeError('Invalid Expo push token.');
  }
  const token = input.endpoint.trim();
  const id = createSubscriptionId();
  const row = input.userId
    ? await db
        .prepare(`
          INSERT INTO push_subscriptions (id, channel, user_id, endpoint, p256dh, auth_secret, updated_at)
          VALUES ($1, 'expo', $2, $3, NULL, NULL, now())
          ON CONFLICT (endpoint) DO UPDATE SET
            channel = 'expo',
            user_id = EXCLUDED.user_id,
            p256dh = NULL,
            auth_secret = NULL,
            updated_at = now()
          RETURNING id
        `)
        .bind(id, input.userId, token)
        .first<{id: string}>()
    : await db
        .prepare(`
          INSERT INTO push_subscriptions (id, channel, user_id, endpoint, p256dh, auth_secret, updated_at)
          VALUES ($1, 'expo', NULL, $2, NULL, NULL, now())
          ON CONFLICT (endpoint) DO UPDATE SET
            updated_at = now()
          WHERE push_subscriptions.channel = 'expo' AND push_subscriptions.user_id IS NULL
          RETURNING id
        `)
        .bind(id, token)
        .first<{id: string}>();
  if (input.userId) await ensureUserNotificationBaseline(db, input.userId);
  return {id: row?.id ?? id, channel: 'expo'};
}

export async function getUserWebPushEndpoints(
  db: Database,
  userId: string,
): Promise<string[]> {
  const result = await db
    .prepare("SELECT endpoint FROM push_subscriptions WHERE user_id = $1 AND channel = 'web'")
    .bind(userId)
    .all<{endpoint: string}>();
  return result.results.map((row) => row.endpoint);
}

export async function removePushSubscription(
  db: Database,
  endpoint: string,
  userId: string | null,
): Promise<boolean> {
  if (userId) {
    const res = await db
      .prepare('DELETE FROM push_subscriptions WHERE endpoint = $1 AND (user_id = $2 OR (channel = $3 AND user_id IS NULL))')
      .bind(endpoint, userId, 'expo')
      .run();
    return res.meta.changes > 0;
  }
  // Signed-out callers may only delete an unbound Expo push token.
  if (!isValidExpoPushToken(endpoint)) return false;
  const res = await db
    .prepare("DELETE FROM push_subscriptions WHERE endpoint = $1 AND channel = 'expo' AND user_id IS NULL")
    .bind(endpoint.trim())
    .run();
  return res.meta.changes > 0;
}

export async function unbindExpoSubscription(
  db: Database,
  token: string,
  userId: string,
): Promise<boolean> {
  if (!isValidExpoPushToken(token)) throw new RangeError('Invalid Expo push token.');
  const res = await db
    .prepare("UPDATE push_subscriptions SET user_id = NULL, updated_at = now() WHERE endpoint = $1 AND channel = 'expo' AND user_id = $2")
    .bind(token.trim(), userId)
    .run();
  return res.meta.changes > 0;
}

export type RunNotificationJobDeps = {
  db: Database;
  effectiveSpots: readonly Spot[];
  defaultWeights: ScoreWeights;
  day?: string;
  at?: AvailabilityTime;
  vapid?: VapidConfig | null;
  allowedWebOrigins?: readonly string[];
  sendWeb?: (sub: WebPushSubscription, payloadJson: string) => Promise<WebPushSendResult>;
  sendExpo?: (messages: readonly ExpoPushMessage[]) => Promise<ExpoPushBatchResult>;
  captureMessages?: boolean;
};

// Serialize runs across processes with a leased DB lock and monotonic run_version check.
export async function runNotificationJob(deps: RunNotificationJobDeps): Promise<NotificationJobResult> {
  const explicitAt = deps.at !== undefined
    ? (deps.at instanceof Date
      ? deps.at
      : typeof deps.at === 'string' && validSeasonDate(deps.at)
        ? new Date(pacificStartOfDayMs(deps.at))
        : new Date(deps.at))
    : null;
  const day = deps.day ?? pacificDate(explicitAt ?? new Date());
  if (!validSeasonDate(day)) throw new Error('Invalid Pacific calendar day');
  const afterAt: AvailabilityTime = explicitAt ?? (deps.day ? deps.day : new Date());

  const lockToken = randomBytes(16).toString('base64url');
  const lease = await deps.db
    .prepare(`
      INSERT INTO notification_job_lock (id, lock_token, locked_until)
      VALUES ('singleton', $1, now() + interval '5 minutes')
      ON CONFLICT (id) DO UPDATE SET
        lock_token = EXCLUDED.lock_token,
        locked_until = EXCLUDED.locked_until
      WHERE notification_job_lock.locked_until < now()
      RETURNING lock_token
    `)
    .bind(lockToken)
    .first<{lock_token: string}>();
  if (!lease || lease.lock_token !== lockToken) {
    return {
      status: 'busy',
      day,
      catalogChanged: false,
      sentUsers: 0,
      sentWeb: 0,
      sentExpo: 0,
      wokenExpo: 0,
      prunedSubscriptions: 0,
      messages: [],
    };
  }

  try {
    return await executeLockedNotificationJob(deps, day, afterAt, lockToken);
  } finally {
    await deps.db
      .prepare("DELETE FROM notification_job_lock WHERE id = 'singleton' AND lock_token = $1")
      .bind(lockToken)
      .run()
      .catch(() => {});
  }
}

async function executeLockedNotificationJob(
  deps: RunNotificationJobDeps,
  day: string,
  afterAt: AvailabilityTime,
  lockToken: string,
): Promise<NotificationJobResult> {
  const projected = projectSpotsForNotifications(deps.effectiveSpots);
  const currentSpotsJson = JSON.stringify(projected);
  const spotNames = new Map(projected.map((spot) => [spot.id, spot.name]));

  const runState = await deps.db
    .prepare("SELECT pacific_day, run_version, spots_json, seen_json, updated_at FROM notification_run_state WHERE id = 'singleton'")
    .first<RunStateRow>();

  const [subsResult, settingsResult] = await Promise.all([
    deps.db
      .prepare('SELECT id, channel, user_id, endpoint, p256dh, auth_secret FROM push_subscriptions')
      .all<SubscriptionRow>(),
    deps.db
      .prepare(
        'SELECT user_id, enabled, stocked, prospects, reopened, advisory, prospects_threshold, baseline_json FROM notification_settings',
      )
      .all<SettingsRow>(),
  ]);

  const subs = subsResult.results;
  const settingsByUser = new Map(settingsResult.results.map((row) => [row.user_id, row]));
  const subsByUser = new Map<string, SubscriptionRow[]>();
  const expoSubs: SubscriptionRow[] = [];
  for (const sub of subs) {
    if (sub.channel === 'expo') expoSubs.push(sub);
    if (sub.user_id) {
      const list = subsByUser.get(sub.user_id) ?? [];
      list.push(sub);
      subsByUser.set(sub.user_id, list);
    }
  }

  const candidateUsers = new Set<string>([...subsByUser.keys(), ...settingsByUser.keys()]);
  const captured: NotificationJobResult['messages'] = [];

  const afterAtIso=afterAt instanceof Date?afterAt.toISOString():typeof afterAt==='number'?new Date(afterAt).toISOString():validSeasonDate(afterAt)?pacificInstant(afterAt,'00:00'):new Date(Date.parse(afterAt)).toISOString();
  if (!runState) {
    const seen = notificationSnapshot(projected as unknown as Spot[], day, deps.defaultWeights, undefined, afterAt);
    const statements = [
      deps.db
        .prepare(`
          UPDATE notification_job_lock
          SET locked_until = now() + interval '1 minute'
          WHERE id = 'singleton' AND lock_token = $1 AND locked_until >= now()
        `)
        .bind(lockToken),
      deps.db
        .prepare(`
          INSERT INTO notification_run_state (id, pacific_day, run_version, last_lock_token, spots_json, seen_json, updated_at)
          SELECT 'singleton', $1, 1, $4, $2, $3, $5::timestamptz
          WHERE EXISTS (
            SELECT 1 FROM notification_job_lock
            WHERE id = 'singleton' AND lock_token = $4 AND locked_until >= now()
          )
          ON CONFLICT (id) DO NOTHING
        `)
        .bind(day, currentSpotsJson, JSON.stringify(seen), lockToken, afterAtIso),
    ];
    for (const userId of candidateUsers) {
      const records = await deps.db
        .prepare('SELECT spot_id, payload FROM personal_records WHERE user_id = $1')
        .bind(userId)
        .all<{spot_id: string; payload: string}>();
      const settings = parseSettingsRow(settingsByUser.get(userId));
      const baseline: UserBaseline = {
        day,
        favoriteIds: favoriteIdsFromRows(records.results),
        settings,
      };
      // Only create or update rows when this run won the singleton state write and the account still exists.
      statements.push(
        deps.db
          .prepare(`
            INSERT INTO notification_settings (user_id, enabled, stocked, prospects, reopened, advisory, prospects_threshold, baseline_json, updated_at)
            SELECT $1, $2, $3, $4, $5, $6, $7, $8, now()
            WHERE EXISTS (
              SELECT 1 FROM notification_run_state
              WHERE id = 'singleton' AND last_lock_token = $9
            )
            AND EXISTS (
              SELECT 1 FROM auth.users u
              LEFT JOIN account_links l ON l.auth_user_id = u.id::text
              WHERE COALESCE(l.legacy_user_id, u.id::text) = $1
            )
            ON CONFLICT (user_id) DO UPDATE SET
              baseline_json = COALESCE(notification_settings.baseline_json, EXCLUDED.baseline_json),
              updated_at = now()
          `)
          .bind(
            userId,
            settings.enabled,
            settings.stocked,
            settings.prospects,
            settings.reopened,
            settings.advisory,
            settings.prospectsThreshold,
            JSON.stringify(baseline),
            lockToken,
          ),
      );
    }
    const initResults = await deps.db.batch(statements);
    if ((initResults[1]?.meta.changes ?? 0) === 0) {
      return {
        status: 'busy',
        day,
        catalogChanged: false,
        sentUsers: 0,
        sentWeb: 0,
        sentExpo: 0,
        wokenExpo: 0,
        prunedSubscriptions: 0,
        messages: [],
      };
    }
    return {
      status: 'initialized',
      day,
      catalogChanged: false,
      sentUsers: 0,
      sentWeb: 0,
      sentExpo: 0,
      wokenExpo: 0,
      prunedSubscriptions: 0,
      messages: captured,
    };
  }

  const prevSpots = JSON.parse(runState.spots_json) as ProjectedSpot[];
  const prevSeen = JSON.parse(runState.seen_json) as NotificationSnapshot;
  const prevDay = runState.pacific_day;
  const prevVersion = Number(runState.run_version);
  const prevUpdatedMs = runState.updated_at instanceof Date
    ? runState.updated_at.getTime()
    : runState.updated_at
      ? Date.parse(runState.updated_at)
      : Number.NaN;
  const beforeAt: AvailabilityTime = Number.isFinite(prevUpdatedMs) ? new Date(prevUpdatedMs) : prevDay;
  const catalogChanged =
    catalogSignature(prevSpots, prevDay, deps.defaultWeights, beforeAt) !==
      catalogSignature(projected, day, deps.defaultWeights, afterAt) ||
    hasAnyAvailabilityShift(prevSpots, prevDay, projected, day, beforeAt, afterAt);

  const webSender =
    deps.sendWeb ??
    (deps.vapid
      ? (sub: WebPushSubscription, payloadJson: string) =>
          sendWebPush(sub, payloadJson, deps.vapid!, {allowedOrigins: deps.allowedWebOrigins})
      : null);
  const expoSender = deps.sendExpo ?? ((messages: readonly ExpoPushMessage[]) => sendExpoPushMessages(messages));

  let sentUsers = 0;
  let sentWeb = 0;
  let sentExpo = 0;
  const goneEndpoints = new Set<string>();
  const notifiedExpoEndpoints = new Set<string>();
  const baselineUpdates: Array<{userId: string; settings: NotificationSettingsRecord; baseline: UserBaseline; hadRow: boolean}> = [];
  let nextSeen: NotificationSnapshot = prevSeen;

  const basePair = notificationSnapshotPair(
    prevSpots as unknown as Spot[],
    prevDay,
    projected as unknown as Spot[],
    day,
    deps.defaultWeights,
    prevSeen,
    beforeAt,
    afterAt,
  );
  nextSeen = basePair.seen;

  for (const userId of candidateUsers) {
    const [recordsRes, prefRes] = await Promise.all([
      deps.db
        .prepare('SELECT spot_id, payload FROM personal_records WHERE user_id = $1')
        .bind(userId)
        .all<{spot_id: string; payload: string}>(),
      deps.db.prepare('SELECT payload FROM preferences WHERE user_id = $1').bind(userId).first<{payload: string}>(),
    ]);
    const currentFavorites = favoriteIdsFromRows(recordsRes.results);
    const settingsRow = settingsByUser.get(userId);
    const currentSettings = parseSettingsRow(settingsRow);
    const previousBaseline = parseUserBaseline(settingsRow?.baseline_json);
    const nextBaseline: UserBaseline = {
      day,
      favoriteIds: currentFavorites,
      settings: currentSettings,
    };
    baselineUpdates.push({userId, settings: currentSettings, baseline: nextBaseline, hadRow: !!settingsRow});

    // A user with no baseline (new sign-in or first subscription) receives zero earlier events.
    if (!previousBaseline) continue;

    let parsedPrefs: unknown = null;
    if (prefRes?.payload) {
      try {
        parsedPrefs = JSON.parse(prefRes.payload);
      } catch {
        parsedPrefs = null;
      }
    }
    const {weights} = resolvePersonalScoring(parsedPrefs, deps.defaultWeights);
    const pair = notificationSnapshotPair(
      prevSpots as unknown as Spot[],
      prevDay,
      projected as unknown as Spot[],
      day,
      weights,
      prevSeen,
      beforeAt,
      afterAt,
    );

    const envelope = decideFavoriteNotifications(
      {
        snapshot: pair.before,
        settings: toFavoriteSettings(userId, previousBaseline.favoriteIds, previousBaseline.settings),
      },
      {
        snapshot: pair.after,
        settings: toFavoriteSettings(userId, currentFavorites, currentSettings),
      },
    );
    if (!envelope) continue;

    const userSubs = subsByUser.get(userId) ?? [];
    if (userSubs.length === 0) continue;

    const payload = formatFavoriteNotification(envelope, spotNames, day);
    // Keep Web Push payload compact so grouped updates across hundreds of spots stay under 4079 bytes.
    const webPayloadJson = JSON.stringify({
      title: payload.title,
      body: payload.body,
      url: payload.url,
      tag: payload.tag,
    });
    let deliveredToUser = false;

    const expoMessages: ExpoPushMessage[] = [];
    for (const sub of userSubs) {
      if (sub.channel === 'web' && sub.p256dh && sub.auth_secret) {
        if (!webSender) continue;
        if (!isAllowedWebPushEndpoint(sub.endpoint, deps.allowedWebOrigins)) {
          goneEndpoints.add(sub.endpoint);
          continue;
        }
        try {
          const outcome = await webSender(
            {endpoint: sub.endpoint, p256dh: sub.p256dh, auth: sub.auth_secret},
            webPayloadJson,
          );
          if (outcome.status === 'sent') {
            sentWeb++;
            deliveredToUser = true;
            if (deps.captureMessages) captured.push({userId, channel: 'web', payload});
          } else if (outcome.status === 'gone') {
            goneEndpoints.add(sub.endpoint);
          }
        } catch {
          // Skip a single failing subscription without stalling other users or baseline commits.
        }
      } else if (sub.channel === 'expo') {
        notifiedExpoEndpoints.add(sub.endpoint);
        expoMessages.push({
          to: sub.endpoint,
          title: payload.title,
          body: payload.body,
          sound: 'default',
          channelId: 'spots',
          priority: 'high',
          data: {
            kind: 'favorite-notification',
            spotIds: payload.spotIds,
            reasons: payload.reasons,
            catalogWake: true,
            day,
          },
        });
      }
    }

    if (expoMessages.length > 0) {
      try {
        const outcome = await expoSender(expoMessages);
        sentExpo += outcome.sent;
        for (const token of outcome.goneTokens) goneEndpoints.add(token);
        if (outcome.sent > 0) {
          deliveredToUser = true;
          if (deps.captureMessages) {
            for (let i = 0; i < outcome.sent; i++) captured.push({userId, channel: 'expo', payload});
          }
        }
      } catch {
        // Isolate Expo push transport errors from the rest of the notification run.
      }
    }

    if (deliveredToUser) sentUsers++;
  }

  let wokenExpo = 0;
  if (catalogChanged) {
    const wakeMessages: ExpoPushMessage[] = expoSubs
      .filter((sub) => !notifiedExpoEndpoints.has(sub.endpoint) && !goneEndpoints.has(sub.endpoint))
      .map((sub) => ({
        to: sub.endpoint,
        _contentAvailable: true,
        priority: 'normal',
        data: {kind: 'catalog-wake', day},
      }));
    if (wakeMessages.length > 0) {
      try {
        const wakeOutcome = await expoSender(wakeMessages);
        wokenExpo = wakeOutcome.sent;
        for (const token of wakeOutcome.goneTokens) goneEndpoints.add(token);
      } catch {
        // Do not roll back favorite notification commits on silent wake transport failures.
      }
    }
  }

  const statements = [
    deps.db
      .prepare(`
        UPDATE notification_job_lock
        SET locked_until = now() + interval '1 minute'
        WHERE id = 'singleton' AND lock_token = $1 AND locked_until >= now()
      `)
      .bind(lockToken),
    deps.db
      .prepare(`
        UPDATE notification_run_state
        SET pacific_day = $1, run_version = run_version + 1, last_lock_token = $5, spots_json = $2, seen_json = $3, updated_at = $6::timestamptz
        WHERE id = 'singleton'
          AND run_version = $4
          AND EXISTS (
            SELECT 1 FROM notification_job_lock
            WHERE id = 'singleton' AND lock_token = $5 AND locked_until >= now()
          )
      `)
      .bind(day, currentSpotsJson, JSON.stringify(nextSeen), prevVersion, lockToken, afterAtIso),
  ];
  for (const update of baselineUpdates) {
    if (update.hadRow) {
      statements.push(
        deps.db
          .prepare(`
            UPDATE notification_settings
            SET baseline_json = $2, updated_at = now()
            WHERE user_id = $1
              AND EXISTS (
                SELECT 1 FROM notification_run_state
                WHERE id = 'singleton' AND last_lock_token = $3
              )
          `)
          .bind(update.userId, JSON.stringify(update.baseline), lockToken),
      );
    } else {
      statements.push(
        deps.db
          .prepare(`
            INSERT INTO notification_settings (user_id, enabled, stocked, prospects, reopened, advisory, prospects_threshold, baseline_json, updated_at)
            SELECT $1, $2, $3, $4, $5, $6, $7, $8, now()
            WHERE EXISTS (
              SELECT 1 FROM notification_run_state
              WHERE id = 'singleton' AND last_lock_token = $9
            )
            AND EXISTS (
              SELECT 1 FROM auth.users u
              LEFT JOIN account_links l ON l.auth_user_id = u.id::text
              WHERE COALESCE(l.legacy_user_id, u.id::text) = $1
            )
            ON CONFLICT (user_id) DO NOTHING
          `)
          .bind(
            update.userId,
            update.settings.enabled,
            update.settings.stocked,
            update.settings.prospects,
            update.settings.reopened,
            update.settings.advisory,
            update.settings.prospectsThreshold,
            JSON.stringify(update.baseline),
            lockToken,
          ),
      );
    }
  }
  for (const endpoint of goneEndpoints) {
    statements.push(
      deps.db
        .prepare(`
          DELETE FROM push_subscriptions
          WHERE endpoint = $1
            AND EXISTS (
              SELECT 1 FROM notification_run_state
              WHERE id = 'singleton' AND last_lock_token = $2
            )
        `)
        .bind(endpoint, lockToken),
    );
  }
  const batchResults = await deps.db.batch(statements);
  if ((batchResults[1]?.meta.changes ?? 0) === 0) {
    return {
      status: 'busy',
      day,
      catalogChanged: false,
      sentUsers: 0,
      sentWeb: 0,
      sentExpo: 0,
      wokenExpo: 0,
      prunedSubscriptions: 0,
      messages: [],
    };
  }

  return {
    status: 'completed',
    day,
    catalogChanged,
    sentUsers,
    sentWeb,
    sentExpo,
    wokenExpo,
    prunedSubscriptions: goneEndpoints.size,
    messages: captured,
  };
}
