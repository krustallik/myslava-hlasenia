import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type L from 'leaflet';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { BaseMap, type MapView } from '@shared/map/BaseMap';
import { useHighlight, useMarkers, type MapPoint } from '@shared/map/useMarkers';
import { categoryOf, STATUS_NAMES, type Period } from '@shared/reportNames';
import { getDisorders, getLamps, getSite, type Lamp } from '@/api/mapData';
import { SiteHeader } from '@/components/SiteHeader';
import ui from '@/components/ui.module.css';
import { useLoaded } from '@/hooks/useLoaded';
import { usePageTitle, usePreferences } from '@/i18n/Preferences';
import { DisorderCard } from './DisorderCard';
import { DisorderPanel } from './DisorderPanel';
import { LampCard } from './LampCard';
import { LampPanel } from './LampPanel';
import { LayerSwitch } from './LayerSwitch';
import { LocationButton } from './LocationButton';
import { PickPanel } from './PickPanel';
import styles from './MapPage.module.css';

const PERIODS: Period[] = ['month', 'half-year', 'year', 'all'];
const PICK_ZOOM = 17;
const NO_POINTS: MapPoint[] = [];

/** Coming back from the form shows the same part of the map. */
let lastView: MapView | null = null;

export function MapPage() {
  const { locale, theme, messages, formatDate } = usePreferences();
  const text = messages.map;
  usePageTitle();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const layer = params.get('layer') === 'disorder' ? 'disorder' : 'lamp';
  const period = PERIODS.find((known) => known === params.get('period')) ?? 'month';
  const picking = layer === 'disorder' && params.has('pick');

  const site = useLoaded(getSite);
  const lamps = useLoaded(getLamps);
  const disorders = useLoaded(useCallback(() => getDisorders(period), [period]));
  const [map, setMap] = useState<L.Map | null>(null);
  // A few missing tiles are normal; this is false only when none of the last batch arrived.
  const [tilesArrive, setTilesArrive] = useState(true);
  const [selectedId, setSelectedId] = useState<MapPoint['id'] | null>(null);

  const points = useMemo<MapPoint[]>(() => {
    if (layer === 'lamp') {
      return (lamps.data ?? []).map(({ id, number, latitude, longitude, reportedAt }) => ({
        id,
        latitude,
        longitude,
        look: reportedAt ? 'reported' : 'lamp',
        label: `${text.lampNumber(number)}${reportedAt ? `, ${text.reportedLamp.toLocaleLowerCase(locale)}` : ''}`,
      }));
    }
    return (disorders.data ?? []).map(({ id, latitude, longitude, category, status, submittedAt }) => ({
      id,
      latitude,
      longitude,
      look: status,
      icon: categoryOf('disorder', category).icon,
      label: `${categoryOf('disorder', category)[locale]}, ${STATUS_NAMES[status][locale]}, ${formatDate(submittedAt)}`,
    }));
  }, [layer, lamps.data, disorders.data, locale, text, formatDate]);

  const lamp = layer === 'lamp' ? lamps.data?.find(({ id }) => id === selectedId) : undefined;
  const disorder = layer === 'disorder' && !picking ? disorders.data?.find(({ id }) => id === selectedId) : undefined;
  const selected = lamp ?? disorder ?? null;
  const region = useRef<HTMLDivElement>(null);

  const select = useCallback((id: MapPoint['id']) => setSelectedId(id), []);
  const ignore = useCallback(() => undefined, []);
  useMarkers(map, map ? points : NO_POINTS, picking ? ignore : select);
  useHighlight(map, selected);

  useEffect(() => {
    if (map && selected) map.panTo([selected.latitude, selected.longitude]);
  }, [map, selected]);
  useEffect(() => {
    if (!map) return;
    const remember = () => {
      const { lat: latitude, lng: longitude } = map.getCenter();
      lastView = { center: { latitude, longitude }, zoom: map.getZoom() };
    };
    map.on('moveend', remember);
    return () => {
      map.off('moveend', remember);
    };
  }, [map]);

  const change = (values: Record<string, string | null>, replace = true) => {
    setSelectedId(null);
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        for (const [name, value] of Object.entries(values)) {
          if (value === null) next.delete(name);
          else next.set(name, value);
        }
        return next;
      },
      { replace },
    );
  };
  const startPicking = () => {
    if (map && map.getZoom() < PICK_ZOOM) map.setZoom(PICK_ZOOM);
    // A new entry in the history: "Back" on a phone cancels the choice instead of leaving the site.
    change({ pick: '1' }, false);
  };
  const showLamp = ({ id, latitude, longitude }: Lamp) => {
    map?.setView([latitude, longitude], 18);
    setSelectedId(id);
  };
  const closeCard = () => {
    setSelectedId(null);
    region.current?.querySelector<HTMLElement>('.leaflet-container')?.focus();
  };

  const failed = Boolean(site.error || (layer === 'lamp' ? lamps.error : disorders.error));
  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <SiteHeader titleAs="h1" />
      </div>
      <div ref={region} className={styles.map} role="region" aria-label={text.region}>
        {site.data && (
          <BaseMap
            area={site.data.area}
            theme={theme}
            labels={text}
            view={lastView}
            onReady={setMap}
            onTiles={setTilesArrive}
          />
        )}
        {picking && <span className={styles.pin} aria-hidden="true" />}
        {site.data && <LocationButton map={map} area={site.data.area} />}
      </div>
      <main className={styles.panel}>
        {!picking && (
          <LayerSwitch layer={layer} onChange={(next) => change({ layer: next === 'lamp' ? null : next })} />
        )}
        {failed && (
          <p className={ui.error} role="alert">
            {messages.map.dataFailed}{' '}
            <button
              type="button"
              className={styles.link}
              onClick={() => [site, lamps, disorders].forEach(({ reload }) => reload())}
            >
              {messages.retry}
            </button>
          </p>
        )}
        {!tilesArrive && layer === 'lamp' && <p className={styles.notice}>{text.mapFailed}</p>}
        {picking && map && site.data ? (
          <PickPanel
            map={map}
            area={site.data.area}
            onCancel={() => change({ pick: null })}
            onConfirm={(place) => navigate(`/report?place=${place.latitude},${place.longitude}`)}
          />
        ) : lamp ? (
          <LampCard key={lamp.id} lamp={lamp} onClose={closeCard} />
        ) : disorder ? (
          <DisorderCard key={disorder.id} disorder={disorder} onClose={closeCard} />
        ) : layer === 'lamp' ? (
          <LampPanel lamps={lamps.data ?? []} onSelect={showLamp} />
        ) : (
          <DisorderPanel
            count={disorders.data?.length ?? null}
            period={period}
            periods={PERIODS}
            onPeriod={(next) => change({ period: next === 'month' ? null : next })}
            onReport={startPicking}
          />
        )}
        {!picking && (
          <p className={styles.footer}>
            <Link to="/info">{messages.contactAndPrivacy}</Link>
          </p>
        )}
      </main>
    </div>
  );
}
