import { useCallback, useEffect, useMemo, useState } from 'react';
import type L from 'leaflet';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type { Position } from '@shared/map/area';
import { BaseMap, type MapView } from '@shared/map/BaseMap';
import markers from '@shared/map/markers.module.css';
import { useMarkers, type MapPoint } from '@shared/map/useMarkers';
import { categoryOf, STATUS_NAMES, type Period } from '@shared/reportNames';
import { getDisorders, getLamps, getSite } from '@/api/mapData';
import { SiteHeader } from '@/components/SiteHeader';
import ui from '@/components/ui.module.css';
import { useLoaded } from '@/hooks/useLoaded';
import { usePageTitle, usePreferences } from '@/i18n/Preferences';
import { DisorderPanel } from './DisorderPanel';
import { DisorderWindow } from './DisorderWindow';
import { LampWindow } from './LampWindow';
import { LayerSwitch } from './LayerSwitch';
import { Legend } from './Legend';
import { LocationButton } from './LocationButton';
import styles from './MapPage.module.css';
import { NewPlaceWindow } from './NewPlaceWindow';
import { PickPanel } from './PickPanel';
import { usePlaceClick } from './usePlaceClick';

const PERIODS: Period[] = ['month', 'half-year', 'year', 'all'];
/** A narrower map has room either for a window or for the buttons above the map. */
const ROOMY_WIDTH = 480;
const LOCATION_BUTTON_HEIGHT = 56;
const NO_POINTS: MapPoint[] = [];

/** What the window above the map is about: a lamp or a disorder of the map, or a place somebody clicked. */
type Subject = { id: MapPoint['id'] } | { place: Position };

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
  const [returning] = useState(() => lastView !== null);
  const [subject, setSubject] = useState<Subject | null>(null);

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

  const selectedId = subject && 'id' in subject ? subject.id : null;
  const newPlace = subject && 'place' in subject ? subject.place : null;
  const lamp = layer === 'lamp' ? lamps.data?.find(({ id }) => id === selectedId) : undefined;
  const disorder = layer === 'disorder' ? disorders.data?.find(({ id }) => id === selectedId) : undefined;

  const select = useCallback((id: MapPoint['id']) => setSubject({ id }), []);
  const closeWindow = useCallback(() => setSubject(null), []);
  const ignore = useCallback(() => undefined, []);
  useMarkers(map, map ? points : NO_POINTS, picking ? ignore : select);
  usePlaceClick(
    picking ? null : map,
    // Where no lamp stands there is nothing to report about lamps.
    useCallback((place: Position) => setSubject(layer === 'disorder' ? { place } : null), [layer]),
  );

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
    setSubject(null);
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
    // A new entry in the history: "Back" on a phone cancels the choice instead of leaving the site.
    change({ pick: '1' }, false);
  };
  const report = ({ latitude, longitude }: Position) => void navigate(`/report?place=${latitude},${longitude}`);

  const roomy = map !== null && map.getSize().x >= ROOMY_WIDTH;
  const opened = lamp ?? disorder ?? newPlace;
  const windowProps = { covered: roomy ? LOCATION_BUTTON_HEIGHT : 0, onClose: closeWindow };
  const failed = Boolean(site.error || (layer === 'lamp' ? lamps.error : disorders.error));
  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <SiteHeader titleAs="h1" />
      </div>
      <div
        className={styles.map}
        role="region"
        aria-label={text.region}
        data-window={opened ? (roomy ? 'roomy' : 'narrow') : undefined}
      >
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
        {picking && (
          <span className={styles.pinInMiddle} aria-hidden="true">
            <span className={markers.pin} />
          </span>
        )}
        {site.data && (
          <div className={styles.location}>
            <LocationButton map={map} area={site.data.area} follow={!returning} />
          </div>
        )}
        {map && lamp && <LampWindow key={lamp.id} map={map} lamp={lamp} {...windowProps} />}
        {map && disorder && <DisorderWindow key={disorder.id} map={map} disorder={disorder} {...windowProps} />}
        {map && newPlace && site.data && (
          <NewPlaceWindow
            map={map}
            area={site.data.area}
            place={newPlace}
            onReport={() => report(newPlace)}
            {...windowProps}
          />
        )}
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
        {!tilesArrive && <p className={styles.notice}>{text.mapFailed}</p>}
        {picking && map && site.data ? (
          <PickPanel map={map} area={site.data.area} onCancel={() => change({ pick: null })} onConfirm={report} />
        ) : layer === 'lamp' ? (
          <>
            <p className={styles.intro}>{text.lampIntro}</p>
            <Legend
              items={[
                ['lamp', text.lamp],
                ['reported', text.reportedLamp],
              ]}
            />
          </>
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
