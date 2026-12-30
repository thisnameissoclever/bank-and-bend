import type {ScoreWeights, Spot} from '@bank-and-bend/core/model';
import {
  decideFavoriteNotifications,
  decideNearbyNotifications,
  type NearbyType,
  type NotificationEnvelope,
  type NotificationSnapshot,
} from '@bank-and-bend/core/notification-decisions';
import {notificationSnapshot, notificationSnapshotPair} from '@bank-and-bend/core/notification-snapshot';
import {pacificDate, validSeasonDate} from '@bank-and-bend/core/seasonality';
import {destination, directMiles, type Origin} from '@bank-and-bend/core/travel';
import {FAVORITE_IDS_CACHE_KEY} from './account-runtime.ts';
import {
  ACCOUNT_WEIGHTS_KEY,
  DEFAULT_WEIGHTS_KEY,
  validWeights,
  type StorageAdapter,
} from './account-settings-client.ts';
import {
  DEFAULT_FAVORITE_NOTIFICATION_SETTINGS,
  parseFavoriteNotificationSettings,
} from './notifications-client.ts';

export const NEARBY_LAST_POSITION_KEY = 'nearby-last-position-v1';
export const NEARBY_SETTINGS_KEY = 'nearby-notification-settings-v1';
export const NEARBY_BASELINE_KEY = 'nearby-notification-baseline-v1';
const FAVORITE_SETTINGS_CACHE_PREFIX = 'favorite-notification-settings-v1:';

export type NearbyNotificationSettings = {
  stocked: boolean;
  newSpot: boolean;
  goodSpot: boolean;
  stockedMiles: number;
  newSpotMiles: number;
  goodSpotMiles: number;
  goodSpotThreshold: number;
};

export const DEFAULT_NEARBY_NOTIFICATION_SETTINGS: NearbyNotificationSettings = {
  stocked: false,
  newSpot: false,
  goodSpot: false,
  stockedMiles: 25,
  newSpotMiles: 25,
  goodSpotMiles: 20,
  goodSpotThreshold: 8,
};

export type FavoriteBaselineContext = {
  userId: string;
  favoriteIds: string[];
  stockedEnabled: boolean;
} | null;

type NearbyBaseline = {
  day: string;
  spots: ProjectedNearbySpot[];
  seen: NotificationSnapshot;
  settings: NearbyNotificationSettings;
  favoriteBaseline?: FavoriteBaselineContext;
};

type ProjectedNearbySpot = Pick<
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

export type LocalNotificationPayload = {
  title: string;
  body: string;
  data: {
    kind: 'nearby-notification';
    spotIds: string[];
    reasons: NotificationEnvelope<NearbyType>['reasons'];
    day: string;
  };
};

export type NearbyEvaluationResult = {
  status: 'initialized' | 'completed' | 'empty';
  scheduled: boolean;
  envelope: NotificationEnvelope<NearbyType> | null;
  payload: LocalNotificationPayload | null;
};

let operationQueue: Promise<unknown> = Promise.resolve();
function serialize<T>(work: () => Promise<T>): Promise<T> {
  const next = operationQueue.then(work, work);
  operationQueue = next.then(() => undefined, () => undefined);
  return next;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

const isValidOrigin = (value: unknown): value is Origin =>
  isObject(value) &&
  typeof value.lat === 'number' &&
  typeof value.lng === 'number' &&
  Number.isFinite(value.lat) &&
  Number.isFinite(value.lng) &&
  value.lat >= -90 &&
  value.lat <= 90 &&
  value.lng >= -180 &&
  value.lng <= 180;

export function nearbySettingsEqual(
  a: NearbyNotificationSettings,
  b: NearbyNotificationSettings,
): boolean {
  return (
    a.stocked === b.stocked &&
    a.newSpot === b.newSpot &&
    a.goodSpot === b.goodSpot &&
    a.stockedMiles === b.stockedMiles &&
    a.newSpotMiles === b.newSpotMiles &&
    a.goodSpotMiles === b.goodSpotMiles &&
    a.goodSpotThreshold === b.goodSpotThreshold
  );
}

export function parseNearbyNotificationSettings(input: unknown): NearbyNotificationSettings | null {
  if (!isObject(input)) return null;
  const validMiles = (value: unknown): value is number =>
    typeof value === 'number' && Number.isFinite(value) && value >= 1 && value <= 250;
  const validThreshold = (value: unknown): value is number =>
    typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 10;
  if (
    typeof input.stocked !== 'boolean' ||
    typeof input.newSpot !== 'boolean' ||
    typeof input.goodSpot !== 'boolean' ||
    !validMiles(input.stockedMiles) ||
    !validMiles(input.newSpotMiles) ||
    !validMiles(input.goodSpotMiles) ||
    !validThreshold(input.goodSpotThreshold)
  ) {
    return null;
  }
  return {
    stocked: input.stocked,
    newSpot: input.newSpot,
    goodSpot: input.goodSpot,
    stockedMiles: input.stockedMiles,
    newSpotMiles: input.newSpotMiles,
    goodSpotMiles: input.goodSpotMiles,
    goodSpotThreshold: input.goodSpotThreshold,
  };
}

// Keep baseline snapshots free of coordinates so disk usage stays small and geographic fixes stay isolated.
export function projectSpotsForNearbyBaseline(spots: readonly Spot[]): ProjectedNearbySpot[] {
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
      waterSpeed: spot.waterSpeed,
      region: spot.region,
      driveMinutes: spot.driveMinutes,
      species: spot.species,
      scores: spot.scores,
      availability: spot.availability
        ? (({internalNote: _in, activeReason: _ar, ...rest}) => {
            void _in;
            void _ar;
            return {
              ...rest,
              ...(rest.closureSchedules
                ? {
                    closureSchedules: rest.closureSchedules.map(({internalNote: _cin, ...period}) => {
                      void _cin;
                      return period;
                    }),
                  }
                : {}),
            };
          })(spot.availability)
        : undefined,
      scheduledClosures: spot.scheduledClosures?.map(({internalNote: _in, ...period}) => {
        void _in;
        return period;
      }),
      recurringClosures: spot.recurringClosures?.map(({internalNote: _in, ...period}) => {
        void _in;
        return period;
      }),
      seasonality: spot.seasonality,
      seasonalOverride: spot.seasonalOverride,
      seasonalCheckedAt: spot.seasonalCheckedAt,
      waterQuality: spot.waterQuality,
      currentStatus: spot.currentStatus,
      lat: 0,
      lng: 0,
      sources: minimalSources,
      parking: null,
      fishing: null,
      visualVerification: {status: '', method: '', notes: '', sourceIds: []},
      walk: {minutes: null, description: ''},
      accessNotes: '',
      retentionNotes: '',
      seasonNotes: '',
      crowdNotes: '',
      description: '',
      scoreReasons: spot.scoreReasons,
      history: {visited: false, notes: ''},
      unknowns: [],
      researchLog: [],
      stocking: spot.stocking
        ? {
            events: spot.stocking.events.map((event) => ({
              date: event.date,
              through: event.through,
              datePrecision: event.datePrecision,
              species: event.species,
              quantity: null,
              size: null,
              status: event.status,
              sourceIds: [],
              deliveryId: event.deliveryId,
            })),
          }
        : undefined,
      accessAudit: spot.accessAudit
        ? {
            status: spot.accessAudit.status,
            checkedAt: spot.accessAudit.checkedAt,
            summary: '',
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

export async function readLastForegroundPosition(store: StorageAdapter): Promise<Origin | null> {
  try {
    const raw = await store.getItem(NEARBY_LAST_POSITION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    return isValidOrigin(parsed) ? {lat: parsed.lat, lng: parsed.lng} : null;
  } catch {
    return null;
  }
}

// Moving to a new place only updates local coordinates and never triggers a notification.
export async function saveLastForegroundPosition(store: StorageAdapter, point: Origin): Promise<boolean> {
  if (!isValidOrigin(point)) return false;
  try {
    await store.setItem(NEARBY_LAST_POSITION_KEY, JSON.stringify({lat: point.lat, lng: point.lng}));
    return true;
  } catch {
    return false;
  }
}

export const LAST_KNOWN_MAX_AGE_MS = 15 * 60 * 1000;

export async function readForegroundPositionWithFallback(deps: {
  getCurrentPosition: () => Promise<{coords: {latitude: number; longitude: number}}>;
  getLastKnownPosition: () => Promise<{coords: {latitude: number; longitude: number}} | null>;
  timeoutMs?: number;
  lastKnownTimeoutMs?: number;
  signal?: AbortSignal;
}): Promise<Origin> {
  const timeoutMs = deps.timeoutMs ?? 3500;
  const lastKnownTimeoutMs = deps.lastKnownTimeoutMs ?? 1500;
  if (deps.signal?.aborted) {
    throw new Error('Location request cancelled');
  }
  const withDeadline = async <T>(work: () => Promise<T>, ms: number): Promise<T> => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let onAbort: (() => void) | undefined;
    try {
      return await Promise.race([
        work(),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error('Location request timed out')), ms);
          if (deps.signal) {
            onAbort = () => reject(new Error('Location request cancelled'));
            if (deps.signal.aborted) {
              onAbort();
              return;
            }
            deps.signal.addEventListener('abort', onAbort, {once: true});
          }
        }),
      ]);
    } finally {
      if (timer !== undefined) clearTimeout(timer);
      if (deps.signal && onAbort) deps.signal.removeEventListener('abort', onAbort);
    }
  };

  try {
    const fix = await withDeadline(deps.getCurrentPosition, timeoutMs);
    if (deps.signal?.aborted) {
      throw new Error('Location request cancelled');
    }
    const candidate = {lat: fix?.coords?.latitude, lng: fix?.coords?.longitude};
    if (isValidOrigin(candidate)) {
      return candidate;
    }
  } catch {
    if (deps.signal?.aborted) {
      throw new Error('Location request cancelled');
    }
    // Fall back to the operating system's last known foreground fix when an active GPS fix stalls or fails.
  }

  if (deps.signal?.aborted) {
    throw new Error('Location request cancelled');
  }
  const lastKnown = await withDeadline(deps.getLastKnownPosition, lastKnownTimeoutMs).catch(() => null);
  if (deps.signal?.aborted) {
    throw new Error('Location request cancelled');
  }
  const fallback = {lat: lastKnown?.coords?.latitude, lng: lastKnown?.coords?.longitude};
  if (lastKnown && isValidOrigin(fallback)) {
    return fallback;
  }
  throw new Error('Current location unavailable');
}

export async function clearLastForegroundPosition(store: StorageAdapter): Promise<void> {
  await store.removeItem(NEARBY_LAST_POSITION_KEY).catch(() => {});
}

export async function ensureForegroundLocationForNearby(deps: {
  getPermission: () => Promise<{granted: boolean; canAskAgain: boolean}>;
  requestPermission: () => Promise<{granted: boolean; canAskAgain: boolean}>;
  readPosition: () => Promise<Origin>;
  savePosition: (point: Origin) => Promise<boolean>;
  hasSavedPosition: () => Promise<boolean>;
  promptOpenSettings: () => void;
}): Promise<{permission: 'granted' | 'denied' | 'settings'; hasPosition: boolean}> {
  let perm = await deps.getPermission();
  if (!perm.granted && perm.canAskAgain) {
    perm = await deps.requestPermission();
  }
  if (!perm.granted) {
    if (!perm.canAskAgain) {
      deps.promptOpenSettings();
      return {permission: 'settings', hasPosition: false};
    }
    return {permission: 'denied', hasPosition: false};
  }
  if (await deps.hasSavedPosition()) {
    return {permission: 'granted', hasPosition: true};
  }
  try {
    const point = await deps.readPosition();
    const saved = await deps.savePosition(point);
    return {permission: 'granted', hasPosition: saved};
  } catch {
    return {permission: 'granted', hasPosition: false};
  }
}

export function intersectNearbyFavoriteBaseline(
  store: StorageAdapter,
  userId: string,
  favSettings: {enabled: boolean; stocked: boolean},
): Promise<void> {
  return serialize(async () => {
    const rawBaseline = await store.getItem(NEARBY_BASELINE_KEY).catch(() => null);
    if (!rawBaseline) return;
    const parsed = readBaseline(rawBaseline);
    if (!parsed?.favoriteBaseline || parsed.favoriteBaseline.userId !== userId) return;
    const nextStocked = parsed.favoriteBaseline.stockedEnabled && favSettings.enabled && favSettings.stocked;
    if (nextStocked === parsed.favoriteBaseline.stockedEnabled) return;
    const updated: NearbyBaseline = {
      ...parsed,
      favoriteBaseline: {
        ...parsed.favoriteBaseline,
        stockedEnabled: nextStocked,
      },
    };
    await store.setItem(NEARBY_BASELINE_KEY, JSON.stringify(updated)).catch(() => {});
  });
}

export async function readNearbyNotificationSettings(
  store: StorageAdapter,
): Promise<NearbyNotificationSettings> {
  try {
    const raw = await store.getItem(NEARBY_SETTINGS_KEY);
    if (!raw) return {...DEFAULT_NEARBY_NOTIFICATION_SETTINGS};
    return parseNearbyNotificationSettings(JSON.parse(raw)) ?? {...DEFAULT_NEARBY_NOTIFICATION_SETTINGS};
  } catch {
    return {...DEFAULT_NEARBY_NOTIFICATION_SETTINGS};
  }
}

export function saveNearbyNotificationSettings(
  store: StorageAdapter,
  nextInput: NearbyNotificationSettings,
): Promise<NearbyNotificationSettings> {
  const next = parseNearbyNotificationSettings(nextInput);
  if (!next) return Promise.reject(new RangeError('Invalid nearby notification settings'));
  return serialize(async () => {
    await store.setItem(NEARBY_SETTINGS_KEY, JSON.stringify(next));
    // Intersect enabled rules with the existing baseline so turning a toggle on or changing bounds releases no backlog.
    const rawBaseline = await store.getItem(NEARBY_BASELINE_KEY).catch(() => null);
    if (rawBaseline) {
      try {
        const parsed = JSON.parse(rawBaseline) as NearbyBaseline;
        const prevSettings = parseNearbyNotificationSettings(parsed?.settings);
        if (parsed && validSeasonDate(parsed.day) && Array.isArray(parsed.spots) && isObject(parsed.seen) && prevSettings) {
          const updatedBaseline: NearbyBaseline = {
            ...parsed,
            settings: {
              stocked: prevSettings.stocked && next.stocked,
              newSpot: prevSettings.newSpot && next.newSpot,
              goodSpot: prevSettings.goodSpot && next.goodSpot,
              stockedMiles: prevSettings.stockedMiles === next.stockedMiles ? next.stockedMiles : prevSettings.stockedMiles,
              newSpotMiles: prevSettings.newSpotMiles === next.newSpotMiles ? next.newSpotMiles : prevSettings.newSpotMiles,
              goodSpotMiles: prevSettings.goodSpotMiles === next.goodSpotMiles ? next.goodSpotMiles : prevSettings.goodSpotMiles,
              goodSpotThreshold:
                prevSettings.goodSpotThreshold === next.goodSpotThreshold
                  ? next.goodSpotThreshold
                  : prevSettings.goodSpotThreshold,
            },
          };
          await store.setItem(NEARBY_BASELINE_KEY, JSON.stringify(updatedBaseline));
        }
      } catch {
        // Corrupt baseline will re-initialize silently on the next wake.
      }
    }
    return next;
  });
}

async function readCachedFavoriteContext(
  store: StorageAdapter,
): Promise<{userId: string; favoriteIds: string[]; stockedEnabled: boolean} | null> {
  try {
    const rawFavs = await store.getItem(FAVORITE_IDS_CACHE_KEY);
    if (!rawFavs) return null;
    const parsedFavs = JSON.parse(rawFavs) as unknown;
    if (
      !isObject(parsedFavs) ||
      typeof parsedFavs.userId !== 'string' ||
      !parsedFavs.userId.trim() ||
      !Array.isArray(parsedFavs.favoriteIds)
    ) {
      return null;
    }
    const favoriteIds = parsedFavs.favoriteIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0);
    const rawSettings = await store.getItem(`${FAVORITE_SETTINGS_CACHE_PREFIX}${parsedFavs.userId}`);
    const parsedSettings = rawSettings
      ? parseFavoriteNotificationSettings(JSON.parse(rawSettings))
      : DEFAULT_FAVORITE_NOTIFICATION_SETTINGS;
    const favSettings = parsedSettings ?? DEFAULT_FAVORITE_NOTIFICATION_SETTINGS;
    return {
      userId: parsedFavs.userId,
      favoriteIds,
      stockedEnabled: favSettings.enabled && favSettings.stocked,
    };
  } catch {
    return null;
  }
}

async function resolveEffectiveWeightsFromStorage(
  store: StorageAdapter,
  catalogWeights: ScoreWeights,
  catalogWeightsRevision: number,
  activeUserId: string | null,
): Promise<ScoreWeights> {
  try {
    const [rawDefaults, rawAccount] = await Promise.all([
      store.getItem(DEFAULT_WEIGHTS_KEY),
      store.getItem(ACCOUNT_WEIGHTS_KEY),
    ]);
    let best: {weights: ScoreWeights; revision: number} = {
      weights: catalogWeights,
      revision: catalogWeightsRevision,
    };
    let defaultRevision: number | null = null;
    if (rawDefaults) {
      const parsed = JSON.parse(rawDefaults) as unknown;
      if (isObject(parsed) && validWeights(parsed.weights)) {
        const rev = Number.isSafeInteger(parsed.revision) && (parsed.revision as number) >= 0 ? (parsed.revision as number) : null;
        defaultRevision = rev;
        const beats = rev !== null ? rev >= best.revision : best.revision <= 0;
        if (beats) best = {weights: {...parsed.weights}, revision: rev ?? best.revision};
      } else if (validWeights(parsed) && best.revision <= 0) {
        best = {weights: {...parsed}, revision: best.revision};
      }
    }
    if (rawAccount && activeUserId) {
      const parsed = JSON.parse(rawAccount) as unknown;
      if (
        isObject(parsed) &&
        parsed.userId === activeUserId &&
        isObject(parsed.snapshot) &&
        validWeights(parsed.snapshot.weights) &&
        validWeights(parsed.snapshot.defaults) &&
        typeof parsed.snapshot.custom === 'boolean'
      ) {
        if (parsed.snapshot.custom) return {...parsed.snapshot.weights};
        const snapRev =
          Number.isSafeInteger(parsed.snapshot.defaultsRevision) && (parsed.snapshot.defaultsRevision as number) >= 0
            ? (parsed.snapshot.defaultsRevision as number)
            : null;
        if (snapRev !== null) {
          if (snapRev >= best.revision) best = {weights: {...parsed.snapshot.defaults}, revision: snapRev};
        } else if (defaultRevision === null || defaultRevision <= catalogWeightsRevision) {
          best = {weights: {...parsed.snapshot.defaults}, revision: best.revision};
        }
      }
    }
    return best.weights;
  } catch {
    return catalogWeights;
  }
}

function readBaseline(raw: string | null): NearbyBaseline | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (
      !isObject(parsed) ||
      !validSeasonDate(parsed.day) ||
      !Array.isArray(parsed.spots) ||
      !isObject(parsed.seen)
    ) {
      return null;
    }
    const settings = parseNearbyNotificationSettings(parsed.settings);
    if (!settings) return null;
    let favoriteBaseline: FavoriteBaselineContext = null;
    if (isObject(parsed.favoriteBaseline)) {
      const fb = parsed.favoriteBaseline;
      if (
        typeof fb.userId === 'string' &&
        fb.userId.trim().length > 0 &&
        Array.isArray(fb.favoriteIds) &&
        typeof fb.stockedEnabled === 'boolean'
      ) {
        favoriteBaseline = {
          userId: fb.userId,
          favoriteIds: fb.favoriteIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0),
          stockedEnabled: fb.stockedEnabled,
        };
      }
    }
    return {
      day: parsed.day,
      spots: parsed.spots as ProjectedNearbySpot[],
      seen: parsed.seen as NotificationSnapshot,
      settings,
      favoriteBaseline,
    };
  } catch {
    return null;
  }
}

const REASON_LABELS: Record<NearbyType, string> = {
  stocked: 'confirmed fish delivery nearby',
  newSpot: 'new fishing spot nearby',
  goodSpot: 'overall fit reached your minimum',
};

export function formatNearbyNotification(
  envelope: NotificationEnvelope<NearbyType>,
  spotNames: ReadonlyMap<string, string>,
  day: string,
): LocalNotificationPayload {
  const nameFor = (id: string) => spotNames.get(id) ?? 'Fishing spot';
  const count = envelope.spotIds.length;
  const title =
    count === 1
      ? nameFor(envelope.spotIds[0])
      : `${count} nearby fishing spots updated`;
  const parts = envelope.reasons.map((group) => {
    const label = REASON_LABELS[group.type];
    if (count === 1) return label[0].toUpperCase() + label.slice(1);
    const n = group.spotIds.length;
    return `${n} ${n === 1 ? 'spot' : 'spots'}: ${label}`;
  });
  return {
    title,
    body: parts.join('. ') + '.',
    data: {
      kind: 'nearby-notification',
      spotIds: envelope.spotIds,
      reasons: envelope.reasons,
      day,
    },
  };
}

export type EvaluateNearbyOptions = {
  store: StorageAdapter;
  effectiveSpots: readonly Spot[];
  catalogWeights: ScoreWeights;
  catalogWeightsRevision?: number;
  day?: string;
  getPermission: () => Promise<{granted: boolean}>;
  getLocationPermission?: () => Promise<{granted: boolean}>;
  scheduleLocalNotification: (payload: LocalNotificationPayload) => Promise<void>;
};

export function evaluateNearbyNotifications(
  options: EvaluateNearbyOptions,
): Promise<NearbyEvaluationResult> {
  return serialize(async () => {
    if (options.effectiveSpots.length === 0) {
      return {status: 'empty', scheduled: false, envelope: null, payload: null};
    }
    const day = options.day ?? pacificDate();
    if (!validSeasonDate(day)) throw new Error('Invalid Pacific calendar day');

    const [settings, rawBaseline, favoriteContext, rawPosition] = await Promise.all([
      readNearbyNotificationSettings(options.store),
      options.store.getItem(NEARBY_BASELINE_KEY).catch(() => null),
      readCachedFavoriteContext(options.store),
      readLastForegroundPosition(options.store),
    ]);

    let lastPosition = rawPosition;
    if (options.getLocationPermission) {
      const locPerm = await options.getLocationPermission().catch(() => ({granted: false}));
      if (!locPerm.granted) {
        await clearLastForegroundPosition(options.store);
        lastPosition = null;
      }
    }

    const effectiveWeights = await resolveEffectiveWeightsFromStorage(
      options.store,
      options.catalogWeights,
      options.catalogWeightsRevision ?? 0,
      favoriteContext?.userId ?? null,
    );
    const projected = projectSpotsForNearbyBaseline(options.effectiveSpots);
    const previousBaseline = readBaseline(rawBaseline);

    if (!previousBaseline) {
      const seen = notificationSnapshot(options.effectiveSpots, day, effectiveWeights);
      const nextBaseline: NearbyBaseline = {
        day,
        spots: projected,
        seen,
        settings,
        favoriteBaseline: favoriteContext,
      };
      await options.store.setItem(NEARBY_BASELINE_KEY, JSON.stringify(nextBaseline));
      return {status: 'initialized', scheduled: false, envelope: null, payload: null};
    }

    // Use current effective weights on both sides so personal weight edits never trigger goodSpot.
    const pair = notificationSnapshotPair(
      previousBaseline.spots as unknown as Spot[],
      previousBaseline.day,
      options.effectiveSpots,
      day,
      effectiveWeights,
      previousBaseline.seen,
    );

    // Suppress Stocking nearby silently only when BOTH the previous baseline and current state qualify for Favorite stocked.
    const prevFav = previousBaseline.favoriteBaseline ?? null;
    const currFav = favoriteContext;
    const favoriteEnvelope =
      prevFav && currFav
        ? decideFavoriteNotifications(
            {
              snapshot: pair.before,
              settings: {
                accountId: prevFav.userId,
                favoriteIds: prevFav.favoriteIds,
                enabled: prevFav.stockedEnabled,
                stocked: prevFav.stockedEnabled,
                prospects: false,
                reopened: false,
                advisory: false,
              },
            },
            {
              snapshot: pair.after,
              settings: {
                accountId: currFav.userId,
                favoriteIds: currFav.favoriteIds,
                enabled: currFav.stockedEnabled,
                stocked: currFav.stockedEnabled,
                prospects: false,
                reopened: false,
                advisory: false,
              },
            },
          )
        : null;

    const spotById = new Map(options.effectiveSpots.map((spot) => [spot.id, spot]));
    const spotNames = new Map(options.effectiveSpots.map((spot) => [spot.id, spot.name]));
    const distanceMiles = (spotId: string): number | null => {
      if (!lastPosition) return null;
      const spot = spotById.get(spotId);
      return spot ? directMiles(lastPosition, destination(spot)) : null;
    };

    const envelope = decideNearbyNotifications(
      {snapshot: pair.before, settings: previousBaseline.settings},
      {snapshot: pair.after, settings},
      distanceMiles,
      favoriteEnvelope,
    );

    const nextBaseline: NearbyBaseline = {
      day,
      spots: projected,
      seen: pair.seen,
      settings,
      favoriteBaseline: currFav,
    };
    await options.store.setItem(NEARBY_BASELINE_KEY, JSON.stringify(nextBaseline));

    const anyEnabled = settings.stocked || settings.newSpot || settings.goodSpot;
    if (!envelope || !anyEnabled) {
      return {status: 'completed', scheduled: false, envelope: null, payload: null};
    }

    const perm = await options.getPermission().catch(() => ({granted: false}));
    if (!perm.granted) {
      return {status: 'completed', scheduled: false, envelope, payload: null};
    }

    const payload = formatNearbyNotification(envelope, spotNames, day);
    await options.scheduleLocalNotification(payload);
    return {status: 'completed', scheduled: true, envelope, payload};
  });
}
