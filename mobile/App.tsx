import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {AppState, BackHandler, Keyboard, StatusBar, Text, View} from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import * as Notifications from 'expo-notifications';
import Storage from 'expo-sqlite/kv-store';
import {SafeAreaProvider, SafeAreaView} from 'react-native-safe-area-context';
import {pacificDate} from '@bank-and-bend/core/seasonality';
import {availabilityFor, nextAvailabilityTransitionMs, type Filters as FilterValues, type Spot} from '@bank-and-bend/core/model';
import {DEFAULT_STOCKING, normalizeStocking, type StockingOptions} from '@bank-and-bend/core/stocking-view';
import {ExploreList} from './src/ExploreList';
import {ExploreHeader} from './src/ExploreHeader';
import {ExploreMap} from './src/ExploreMap';
import {exploreResults, initialExploreState} from './src/explore-model';
import {openCatalog} from './src/open-catalog';
import {createOfflineTracker, netInfoConnection} from './src/offline-tracker';
import {SpotDetails} from './src/SpotDetails';
import {Filters} from './src/Filters';
import {StockingFilters} from './src/StockingFilters';
import {StockingList} from './src/StockingList';
import {stockedSpecies, stockingCount, stockingResults} from './src/stocking-model';
import {useTravel} from './src/use-travel';
import {FirstLaunchGate} from './src/FirstLaunch';
import {useMobileAccount, type MobileAccountRuntime} from './src/mobile-account';
import {type MobileFavoriteController} from './src/account-favorites';
import {AccountSettingsScreen} from './src/AccountSettingsScreen';
import {NotificationSettingsScreen, syncDeviceExpoPushToken, type LeaveGuard} from './src/NotificationSettingsScreen';
import {refreshCatalogForWake} from './src/background-refresh';
import {StoreUpdate} from './src/StoreUpdate';
import {ToastHost} from './src/toast';

Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    const data = notification.request.content.data as {kind?: unknown} | undefined;
    const isWake = data?.kind === 'catalog-wake';
    return {
      shouldShowBanner: !isWake,
      shouldShowList: !isWake,
      shouldPlaySound: !isWake,
      shouldSetBadge: false,
    };
  },
});

type Cache = Awaited<ReturnType<typeof openCatalog>>;
type Snapshot = Cache['snapshot'];
const sorts = [
  {value: 'overall', label: 'Best fit'},
  {value: 'name', label: 'Name'},
  {value: 'drive', label: 'Drive time'},
] as const;

const stockingSorts = [{value: 'recent', label: 'Recent'}, ...sorts] as const;

function Explore({account}: {account: MobileAccountRuntime}) {
  const [state, setState] = useState(initialExploreState);
  const [favorites, setFavorites] = useState(account.getFavorites);
  const [weightsVersion, setWeightsVersion] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  // Set while the Notifications & refresh screen is mounted, from either place that opens it.
  const leaveGuardRef = useRef<LeaveGuard | null>(null);
  useEffect(() => {
    const update = () => setFavorites(account.getFavorites());
    update();
    const unsubscribe = account.subscribeFavorites(update);
    const unsubscribeWeights = account.subscribeWeights(() => setWeightsVersion((n) => n + 1));
    const app = AppState.addEventListener('change', next => {
      if (next === 'active') {
        void account.refreshFavorites();
        void account.refreshWeights();
        if (account.getFavorites().userId) void account.notificationsClient.getSettings().catch(() => {});
      }
    });
    return () => { unsubscribe(); unsubscribeWeights(); app.remove(); };
  }, [account]);
  useEffect(() => {
    void syncDeviceExpoPushToken(account);
    if (favorites.userId) void account.notificationsClient.getSettings().catch(() => {});
  }, [account, favorites.userId]);
  const previousUser = useRef(favorites.userId);
  useEffect(() => {
    if (previousUser.current === favorites.userId) return;
    previousUser.current = favorites.userId;
    if (!favorites.userId) setSettingsOpen(false);
    const clear = (filters: FilterValues) => ({...filters, favorites: false, visited: [], minRating: 0});
    setState(current => ({...current, filters: clear(current.filters)}));
    setDraftFilters(clear);
  }, [favorites.userId]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [favoriteController, setFavoriteController] = useState<MobileFavoriteController | null>(null);
  useEffect(() => {
    setFavoriteController(account.selectSpot(selectedId));
    return () => { account.selectSpot(null); };
  }, [account, selectedId]);
  const [tab, setTab] = useState<'explore' | 'stocking'>('explore');
  const [satellite, setSatellite] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [stockingView, setStockingView] = useState<'list' | 'map'>('list');
  const [stocking, setStocking] = useState<StockingOptions>(DEFAULT_STOCKING);
  const [sheet, setSheet] = useState<'stocking' | 'shared' | null>(null);
  const [draftStocking, setDraftStocking] = useState<StockingOptions>(DEFAULT_STOCKING);
  const [draftFilters, setDraftFilters] = useState<FilterValues>(initialExploreState().filters);
  const [startAtStocking, setStartAtStocking] = useState(false);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState(false);
  const [preferencesLoaded, setPreferencesLoaded] = useState(false);
  const [preferencesWritable, setPreferencesWritable] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const day = useMemo(() => pacificDate(new Date(nowMs)), [nowMs]);
  const latestClockRef = useRef<{spots: Spot[]; day: string; availKey: string}>({spots: [], day: '', availKey: ''});
  const updateClock = useCallback(() => {
    const now = Date.now();
    const cur = latestClockRef.current;
    const nextDay = pacificDate(new Date(now));
    const nextKey = cur.spots.map((s) => availabilityFor(s, now).active ? '1' : '0').join('');
    if (nextDay !== cur.day || nextKey !== cur.availKey) setNowMs(now);
  }, []);
  const cacheRef = useRef<Cache | null>(null);
  const alive = useRef(true);
  const preferenceWrites = useRef<Promise<void>>(Promise.resolve());
  useEffect(() => {
    const received = Notifications.addNotificationReceivedListener((notification) => {
      const data = notification.request.content.data as {catalogWake?: unknown; kind?: unknown} | undefined;
      if (data?.kind === 'catalog-wake' || data?.catalogWake === true) {
        void refreshCatalogForWake().then(() => {
          const cache = cacheRef.current;
          if (alive.current && cache) setSnapshot(cache.snapshot);
        });
      }
    });
    const openFromData = (raw: unknown) => {
      const data = raw as {spotIds?: unknown} | undefined;
      const spotIds = Array.isArray(data?.spotIds) ? data.spotIds : [];
      if (spotIds.length === 1 && typeof spotIds[0] === 'string') {
        const spotId = spotIds[0];
        const openSpot = () => {
          setSettingsOpen(false);
          setNotificationsOpen(false);
          setStartAtStocking(false);
          setSelectedId(spotId);
        };
        if (leaveGuardRef.current) leaveGuardRef.current(openSpot);
        else openSpot();
      }
    };
    const responded = Notifications.addNotificationResponseReceivedListener((response) => {
      openFromData(response.notification.request.content.data);
    });
    void Notifications.getLastNotificationResponseAsync()
      .then((response) => {
        if (alive.current && response) openFromData(response.notification.request.content.data);
      })
      .catch(() => {});
    return () => {
      received.remove();
      responded.remove();
    };
  }, []);
  useEffect(() => {
    alive.current = true;
    const tracker = createOfflineTracker({
      refresh: async () => {
        const cache = cacheRef.current;
        // NetInfo can report a network before the catalog has opened.
        if (!cache) return {status: 'idle', unreachable: false};
        try {
          await cache.refresh();
        } catch (error) {
          if (alive.current) console.warn('Catalog refresh failed unexpectedly.');
          throw error;
        }
        return {status: cache.status, unreachable: cache.unreachable};
      },
      onRefreshed: () => {
        const cache = cacheRef.current;
        if (alive.current && cache) setSnapshot(cache.snapshot);
      },
      setOffline,
      isActive: () => AppState.currentState === 'active',
      setTimer: (run, ms) => setTimeout(run, ms),
      clearTimer: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
    });
    // The warning is logged above, where the tracker's own retries pass through it too.
    const refresh = () => tracker.refresh().catch(() => {});
    void Storage.getItem('explore-preferences')
      .then((raw) => {
        if (!alive.current) return;
        try {
          if (raw) {
            const saved = JSON.parse(raw);
            const restored = initialExploreState(saved);
            setState({...restored, filters: {...restored.filters, favorites: false, visited: [], minRating: 0}});
            setStocking(normalizeStocking(saved?.stocking));
          }
          setPreferencesWritable(true);
        } catch {
          console.warn('Unable to read Explore preferences.');
        }
      })
      .catch(() => {
        console.warn('Unable to read Explore preferences.');
      })
      .finally(() => {
        if (alive.current) setPreferencesLoaded(true);
      });
    void openCatalog()
      .then((cache) => {
        if (!alive.current) return;
        cacheRef.current = cache;
        setSnapshot(cache.snapshot);
        void refresh();
        if (tracker.connection() !== false) void account.refreshWeights();
      })
      .catch(() => {
        if (alive.current) setError(true);
      });
    const unsubscribe = NetInfo.addEventListener((net) => {
      const next = netInfoConnection(net);
      const changed = next !== tracker.connection();
      tracker.connectionChanged(next, net.isConnected === true && net.isInternetReachable === false);
      if (changed && next === true) void account.refreshWeights();
    });
    const app = AppState.addEventListener('change', (next) => {
      if (next === 'active') {
        updateClock();
        const cache = cacheRef.current;
        if (cache) {
          setSnapshot(cache.snapshot);
          void cache.reconcile().then(() => {
            if (!alive.current) return;
            setSnapshot(cache.snapshot);
            void refresh();
          });
        }
      }
    });
    const timer = setInterval(updateClock, 60000);
    return () => {
      alive.current = false;
      tracker.dispose();
      unsubscribe();
      app.remove();
      clearInterval(timer);
    };
  }, [account]);
  useEffect(() => {
    if (!preferencesLoaded || !preferencesWritable) return;
    const {query, favorites: _favorites, visited: _visited, minRating: _minRating, ...filters} = state.filters;
    const value = JSON.stringify({filters, sort: state.sort, stocking});
    preferenceWrites.current = preferenceWrites.current
      .then(() => Storage.setItem('explore-preferences', value))
      .catch(() => {
        console.warn('Unable to save Explore preferences.');
      });
  }, [state.filters, state.sort, stocking, preferencesLoaded, preferencesWritable]);
  const allSpots = useMemo(() => snapshot?.effectiveSpots ?? [], [snapshot]);
  const availabilityKey = useMemo(() => allSpots.map((s) => availabilityFor(s, nowMs).active ? '1' : '0').join(''), [allSpots, nowMs]);
  useEffect(() => {
    latestClockRef.current = {spots: allSpots, day, availKey: availabilityKey};
  }, [allSpots, day, availabilityKey]);
  useEffect(() => {
    const nextMs = nextAvailabilityTransitionMs(allSpots, nowMs);
    if (nextMs === null) return;
    const delay = Math.min(Math.max(nextMs - Date.now(), 0) + 50, 86400000);
    const transitionTimer = setTimeout(() => setNowMs(Date.now()), delay);
    return () => clearTimeout(transitionTimer);
  }, [allSpots, nowMs]);
  const effectiveWeights = useMemo(
    () => (snapshot ? account.getEffectiveWeights(snapshot.list.weights, snapshot.list.weightsRevision) : null),
    [account, snapshot, favorites.userId, weightsVersion],
  );
  const travel = useTravel(allSpots, offline);
  const [locationRevision, setLocationRevision] = useState(0);
  const locate = useCallback(async () => {
    const fix = await travel.locate();
    setLocationRevision(value => value + 1);
    return fix;
  }, [travel.locate]);
  const explore = useMemo(
    () =>
      snapshot && effectiveWeights && tab === 'explore'
        ? exploreResults(
            allSpots,
            state.filters,
            state.sort,
            effectiveWeights,
            favorites.journal,
            travel.comparison,
            nowMs,
          )
        : [],
    [snapshot, effectiveWeights, tab, allSpots, state.filters, state.sort, day, nowMs, travel.comparison, favorites.journal],
  );
  const stocked = useMemo(
    () =>
      snapshot && effectiveWeights && tab === 'stocking'
        ? stockingResults(allSpots, state.filters, stocking, day, effectiveWeights, travel.comparison, favorites.journal, nowMs)
        : [],
    [snapshot, effectiveWeights, tab, allSpots, state.filters, stocking, day, nowMs, travel.comparison, favorites.journal],
  );
  const results = tab === 'stocking' ? stocked : explore;
  const species = useMemo(() => sheet === 'stocking' ? stockedSpecies(allSpots) : [], [sheet, allSpots]);
  const selected = allSpots.find((spot) => spot.id === selectedId);
  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      // The notifications screen answers back itself, so it can ask about unsaved changes.
      // Returning false passes the press to its listener, whichever of the two was added last.
      if (notificationsOpen || leaveGuardRef.current) return false;
      if (menuOpen) {
        Keyboard.dismiss();
        setMenuOpen(false);
        return true;
      }
      if (settingsOpen) {
        setSettingsOpen(false);
        return true;
      }
      if (sheet) {
        setSheet(sheet === 'shared' && tab === 'stocking' ? 'stocking' : null);
        return true;
      }
      if (selectedId) {
        setSelectedId(null);
        return true;
      }
      return false;
    });
    return () => listener.remove();
  }, [notificationsOpen, settingsOpen, sheet, tab, selectedId, menuOpen]);
  travel.priority.current = [
    ...(selected ? [selected.id] : []),
    ...results.slice(0, 15).map((spot) => spot.id),
  ];
  useEffect(() => {
    if (snapshot && selectedId && !selected) setSelectedId(null);
  }, [snapshot, selectedId, selected]);
  const onSpot = useCallback((spot: Spot, history = false) => { setStartAtStocking(history); setSelectedId(spot.id); }, []);
  const onHistory = useCallback((spot: Spot) => { setStartAtStocking(true); setSelectedId(spot.id); }, []);
  const stockingProp = useMemo(() => tab === 'stocking' ? {options: stocking, day} : undefined, [tab, stocking, day]);
  const choices = tab === 'stocking' ? stockingSorts : sorts;
  const sortValue = tab === 'stocking' ? stocking.sort : state.sort;
  const sortIndex = choices.findIndex((item) => item.value === sortValue);
  const view = tab === 'stocking' ? stockingView : state.view;
  const countFor = (filters: FilterValues, options: StockingOptions) => stockingCount(allSpots, filters, options, day, effectiveWeights ?? snapshot!.list.weights, travel.comparison, favorites.journal, nowMs);
  if (!snapshot || !effectiveWeights || !preferencesLoaded)
    return (
      <View style={{flex: 1, backgroundColor: '#0c1b16', justifyContent: 'center', alignItems: 'center'}}>
        <Text style={{color: '#f1f6f2'}}>{error ? 'Unable to load saved spots.' : 'Loading spots…'}</Text>
      </View>
    );
  const showSettings = settingsOpen && !!favorites.userId && !notificationsOpen;
  const showNotifications = notificationsOpen;
  return (
    <View style={{flex: 1, backgroundColor: '#0c1b16'}}>
      <View style={{flex: 1, display: selected || showSettings || showNotifications ? 'none' : 'flex'}}>
        <ExploreHeader
          open={menuOpen}
          onOpenChange={setMenuOpen}
          offline={offline}
          tab={tab}
          onTabChange={setTab}
          count={results.length}
          query={state.filters.query}
          onQueryChange={(query) =>
            setState((current) => ({...current, filters: {...current.filters, query}}))
          }
          sortLabel={choices[sortIndex]?.label ?? (tab === 'stocking' ? 'Recent' : 'Best fit')}
          onSort={() => {
            const next = choices[(sortIndex + 1) % choices.length].value;
            if (tab === 'stocking') setStocking((current) => ({...current, sort: next}));
            else setState((current) => ({...current, sort: next}));
          }}
          onFilters={() => {
            setDraftStocking(stocking);
            setDraftFilters(state.filters);
            setSheet(tab === 'stocking' ? 'stocking' : 'shared');
          }}
          view={view}
          onViewChange={(next) => {
            if (tab === 'stocking') setStockingView(next);
            else setState((current) => ({...current, view: next}));
          }}
          satellite={satellite}
          onSatelliteChange={setSatellite}
          signedIn={!!favorites.userId}
          onNotifications={() => setNotificationsOpen(true)}
          onAccount={() => {
            if (favorites.userId) setSettingsOpen(true);
            else void account.accountSession.present('login');
          }}
        />
        <View accessibilityElementsHidden={menuOpen} importantForAccessibility={menuOpen ? 'no-hide-descendants' : 'auto'} style={{flex: 1, display: view === 'map' ? 'flex' : 'none'}}>
          <ExploreMap
            spots={results}
            searchQuery={state.filters.query}
            weights={effectiveWeights}
            offline={offline}
            satellite={satellite}
            onSpot={onSpot}
            onLocation={locate}
            visible={view === 'map' && !selected && !showSettings && !showNotifications && !sheet}
            locationRevision={locationRevision}
            locationRoute={`${tab}:${view}:${selectedId ?? ''}:${sheet ?? ''}`}
            stocking={stockingProp}
            day={day}
          />
        </View>
        <View accessibilityElementsHidden={menuOpen} importantForAccessibility={menuOpen ? 'no-hide-descendants' : 'auto'} style={{flex: 1, display: view === 'list' ? 'flex' : 'none'}}>
          {tab === 'stocking' ? <StockingList
            spots={results} weights={effectiveWeights} day={day} nowMs={nowMs} options={stocking}
            onSpot={onSpot} onHistory={onHistory}
            travelLabel={travel.origin ? travel.description : undefined}
          /> : <ExploreList
            spots={results} weights={effectiveWeights} onSpot={onSpot} day={day}
            travelLabel={travel.origin ? travel.description : undefined}
          />}
        </View>
      </View>
      {selected && !showSettings && !showNotifications && (
        <SpotDetails
          key={`${selected.id}-${startAtStocking}`}
          spot={selected}
          account={account}
          favoriteController={favoriteController ?? undefined}
          startAtStocking={startAtStocking}
          backLabel={tab === 'stocking' ? 'Stocking' : 'Explore'}
          allSpots={allSpots}
          day={day}
          nowMs={nowMs}
          weights={effectiveWeights}
          offline={offline}
          onClose={() => setSelectedId(null)}
          travelLabel={travel.origin ? travel.description(selected) : undefined}
        />
      )}
      {showSettings && (
        <AccountSettingsScreen
          account={account}
          fallbackDefaults={snapshot.list.weights}
          fallbackRevision={snapshot.list.weightsRevision}
          onClose={() => setSettingsOpen(false)}
          leaveGuardRef={leaveGuardRef}
        />
      )}
      {showNotifications && (
        <NotificationSettingsScreen
          account={account}
          backLabel={tab === 'stocking' ? 'Stocking' : 'Explore'}
          onClose={() => setNotificationsOpen(false)}
          leaveGuardRef={leaveGuardRef}
        />
      )}
      {sheet === 'stocking' && (
        <StockingFilters options={draftStocking} species={species}
          countFor={(options) => countFor(draftFilters, options)}
          onApply={(options) => { setStocking(options); setState((current) => ({...current, filters: draftFilters})); setSheet(null); }}
          onSpotFilters={(options) => { setDraftStocking(options); setSheet('shared'); }}
          onClose={() => setSheet(null)} />
      )}
      {sheet === 'shared' && (
        <Filters
          key={favorites.userId ?? 'guest'}
          filters={tab === 'stocking' ? draftFilters : state.filters}
          spots={allSpots}
          weights={effectiveWeights}
          favoritesJournal={favorites.available ? favorites.journal : undefined}
          drive={travel.comparison}
          hasLocation={!!travel.origin}
          onLocation={() => {
            void locate();
          }}
          countFor={tab === 'stocking' ? (filters) => countFor(filters, draftStocking) : undefined}
          onApply={(filters) => {
            if (tab === 'stocking') { setDraftFilters(filters); setSheet('stocking'); }
            else { setState((current) => ({...current, filters})); setSheet(null); }
          }}
          onClose={() => setSheet(tab === 'stocking' ? 'stocking' : null)}
          nowMs={nowMs}
        />
      )}
    </View>
  );
}
export default function App() {
  const account = useMobileAccount();
  return (
    <SafeAreaProvider>
      <SafeAreaView style={{flex: 1, backgroundColor: '#0c1b16'}}>
        <StatusBar barStyle="light-content" />
        {account && <StoreUpdate><FirstLaunchGate session={account.firstLaunchSession} accountSession={account.accountSession}>
          <Explore account={account} />
        </FirstLaunchGate></StoreUpdate>}
      </SafeAreaView>
      <ToastHost />
    </SafeAreaProvider>
  );
}
