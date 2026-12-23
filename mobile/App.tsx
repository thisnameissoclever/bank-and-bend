import React, {useEffect, useMemo, useRef, useState} from 'react';
import {AppState, BackHandler, StatusBar, Text, View} from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import Storage from 'expo-sqlite/kv-store';
import {SafeAreaProvider, SafeAreaView} from 'react-native-safe-area-context';
import {pacificDate} from '@bank-and-bend/core/seasonality';
import type {Spot} from '@bank-and-bend/core/model';
import {ExploreHeader, ExploreList} from './src/ExploreList';
import {ExploreMap} from './src/ExploreMap';
import {exploreResults, initialExploreState} from './src/explore-model';
import {openCatalog} from './src/open-catalog';
import {SpotDetails} from './src/SpotDetails';
import {Filters} from './src/Filters';
import {useTravel} from './src/use-travel';

type Cache = Awaited<ReturnType<typeof openCatalog>>;
type Snapshot = Cache['snapshot'];
const sorts = [
  {value: 'overall', label: 'Best fit'},
  {value: 'name', label: 'Name'},
  {value: 'drive', label: 'Drive time'},
] as const;

function Explore() {
  const [state, setState] = useState(initialExploreState);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [groupIds, setGroupIds] = useState<string[] | null>(null);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState(false);
  const [preferencesLoaded, setPreferencesLoaded] = useState(false);
  const [preferencesWritable, setPreferencesWritable] = useState(false);
  const [day, setDay] = useState(pacificDate);
  const cacheRef = useRef<Cache | null>(null);
  const alive = useRef(true);
  const preferenceWrites = useRef<Promise<void>>(Promise.resolve());
  useEffect(() => {
    alive.current = true;
    let connectionEpoch = 0;
    let connection: boolean | null = null;
    const refresh = async () => {
      const epoch = connectionEpoch;
      const cache = cacheRef.current;
      if (!cache) return;
      try {
        const next = await cache.refresh();
        if (!alive.current) return;
        setSnapshot(next);
        if (epoch !== connectionEpoch) return;
        const failure = cache.lastError;
        if (
          cache.status === 'refresh-error' &&
          (failure instanceof TypeError ||
            (failure instanceof Error && failure.message === 'Catalog refresh timed out'))
        )
          setOffline(true);
        else if (
          connection !== false &&
          (cache.status === 'updated' || cache.status === 'unchanged' || cache.status === 'storage-error')
        )
          setOffline(false);
      } catch {
        if (alive.current) console.warn('Catalog refresh failed unexpectedly.');
      }
    };
    void Storage.getItem('explore-preferences')
      .then((raw) => {
        if (!alive.current) return;
        try {
          if (raw) setState(initialExploreState(JSON.parse(raw)));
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
      })
      .catch(() => {
        if (alive.current) setError(true);
      });
    const unsubscribe = NetInfo.addEventListener((net) => {
      const next =
        net.isConnected === false || net.isInternetReachable === false
          ? false
          : net.isConnected === true && net.isInternetReachable === true
            ? true
            : null;
      if (next === connection) return;
      connection = next;
      connectionEpoch++;
      if (next === false) setOffline(true);
      else if (next === true) {
        setOffline(false);
        void refresh();
      }
    });
    const app = AppState.addEventListener('change', (next) => {
      if (next === 'active') {
        setDay(pacificDate());
        void refresh();
      }
    });
    const timer = setInterval(() => setDay(pacificDate()), 60000);
    return () => {
      alive.current = false;
      unsubscribe();
      app.remove();
      clearInterval(timer);
    };
  }, []);
  useEffect(() => {
    if (!preferencesLoaded || !preferencesWritable) return;
    const {query, ...filters} = state.filters;
    const value = JSON.stringify({filters, sort: state.sort});
    preferenceWrites.current = preferenceWrites.current
      .then(() => Storage.setItem('explore-preferences', value))
      .catch(() => {
        console.warn('Unable to save Explore preferences.');
      });
  }, [state.filters, state.sort, preferencesLoaded, preferencesWritable]);
  const allSpots = useMemo(() => snapshot?.effectiveSpots ?? [], [snapshot]);
  const travel = useTravel(allSpots, offline);
  const results = useMemo(
    () =>
      snapshot
        ? exploreResults(
            allSpots,
            state.filters,
            state.sort,
            snapshot.list.weights,
            {},
            travel.comparison,
          )
        : [],
    [snapshot, allSpots, state.filters, state.sort, day, travel.comparison],
  );
  const selected = allSpots.find((spot) => spot.id === selectedId);
  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      if (filtersOpen) {
        setFiltersOpen(false);
        return true;
      }
      if (selectedId) {
        setSelectedId(null);
        return true;
      }
      return false;
    });
    return () => listener.remove();
  }, [filtersOpen, selectedId]);
  useEffect(() => {
    setGroupIds(null);
  }, [state.filters]);
  useEffect(() => {
    setGroupIds((current) => {
      if (!current) return null;
      const available = new Set(results.map((spot) => spot.id));
      const remaining = current.filter((id) => available.has(id));
      return remaining.length === current.length ? current : remaining;
    });
  }, [results]);
  const displayed = useMemo(
    () => (groupIds === null ? results : results.filter((spot) => groupIds.includes(spot.id))),
    [results, groupIds],
  );
  travel.priority.current = [
    ...(selected ? [selected.id] : []),
    ...displayed.slice(0, 15).map((spot) => spot.id),
  ];
  useEffect(() => {
    if (snapshot && selectedId && !selected) setSelectedId(null);
  }, [snapshot, selectedId, selected]);
  const onSpot = (spot: Spot) => setSelectedId(spot.id);
  const sortIndex = sorts.findIndex((item) => item.value === state.sort);
  if (!snapshot || !preferencesLoaded)
    return (
      <View style={{flex: 1, backgroundColor: '#0c1b16', justifyContent: 'center', alignItems: 'center'}}>
        <Text style={{color: '#f1f6f2'}}>{error ? 'Unable to load saved spots.' : 'Loading spots…'}</Text>
      </View>
    );
  return (
    <View style={{flex: 1, backgroundColor: '#0c1b16'}}>
      <View style={{flex: 1, display: selected ? 'none' : 'flex'}}>
        <ExploreHeader
          offline={offline}
          count={displayed.length}
          query={state.filters.query}
          onQueryChange={(query) =>
            setState((current) => ({...current, filters: {...current.filters, query}}))
          }
          sortLabel={sorts[sortIndex]?.label ?? 'Best fit'}
          onSort={() =>
            setState((current) => ({...current, sort: sorts[(sortIndex + 1) % sorts.length].value}))
          }
          onFilters={() => setFiltersOpen(true)}
          view={state.view}
          onViewChange={(view) => {
            if (view === 'map') setGroupIds(null);
            setState((current) => ({...current, view}));
          }}
        />
        <View style={{flex: 1, display: state.view === 'map' ? 'flex' : 'none'}}>
          <ExploreMap
            spots={results}
            searchQuery={state.filters.query}
            weights={snapshot.list.weights}
            offline={offline}
            onSpot={onSpot}
            onLocation={travel.locate}
            onGroup={(spots) => {
              setGroupIds(spots.map((spot) => spot.id));
              setState((current) => ({...current, view: 'list'}));
            }}
          />
        </View>
        <View style={{flex: 1, display: state.view === 'list' ? 'flex' : 'none'}}>
          <ExploreList
            spots={displayed}
            weights={snapshot.list.weights}
            onSpot={onSpot}
            travelLabel={travel.origin ? travel.description : undefined}
          />
        </View>
      </View>
      {selected && (
        <SpotDetails
          spot={selected}
          allSpots={allSpots}
          day={day}
          weights={snapshot.list.weights}
          offline={offline}
          onClose={() => setSelectedId(null)}
          travelLabel={travel.origin ? travel.description(selected) : undefined}
        />
      )}
      {filtersOpen && (
        <Filters
          filters={state.filters}
          spots={allSpots}
          weights={snapshot.list.weights}
          drive={travel.comparison}
          hasLocation={!!travel.origin}
          onLocation={() => {
            void travel.locate();
          }}
          onApply={(filters) => {
            setState((current) => ({...current, filters}));
            setFiltersOpen(false);
          }}
          onClose={() => setFiltersOpen(false)}
        />
      )}
    </View>
  );
}
export default function App() {
  return (
    <SafeAreaProvider>
      <SafeAreaView style={{flex: 1, backgroundColor: '#0c1b16'}}>
        <StatusBar barStyle="light-content" />
        <Explore />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
