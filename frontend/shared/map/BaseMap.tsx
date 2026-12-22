import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { Area, Position } from './area';
import { mapTiles } from './mapTiles';
import styles from './BaseMap.module.css';

export interface MapView {
  center: Position;
  zoom: number;
}

interface Props {
  area: Area;
  theme: 'light' | 'dark';
  labels: { zoomIn: string; zoomOut: string };
  /** Where to start; the whole area when it is not given. */
  view?: MapView | null;
  /** A small picture of one place that cannot be moved. */
  still?: boolean;
  onReady: (map: L.Map | null) => void;
  /** Called after each batch of tiles: did at least one of them arrive? */
  onTiles?: (arrived: boolean) => void;
}

const boundsOf = ({ bounds }: Area) => L.latLngBounds([bounds.south, bounds.west], [bounds.north, bounds.east]);

/** The background map with the border of the area. The only component that creates a Leaflet map. */
export function BaseMap({ area, theme, labels, view, still = false, onReady, onTiles }: Props) {
  const container = useRef<HTMLDivElement>(null);
  // Only what the map starts with. Loading the same border again must not replace a map that has markers on it.
  const start = useRef({ view, area });
  const [map, setMap] = useState<L.Map | null>(null);
  const { url, attribution, maxZoom, darkened } = mapTiles(theme);
  const { zoomIn, zoomOut } = labels;

  useEffect(() => {
    const { view: first, area: shown } = start.current;
    const bounds = boundsOf(shown);
    const created = L.map(container.current!, {
      maxZoom,
      maxBounds: bounds.pad(0.25),
      maxBoundsViscosity: 1,
      zoomControl: false,
      ...(still
        ? { dragging: false, keyboard: false, scrollWheelZoom: false, doubleClickZoom: false, touchZoom: false }
        : {}),
    });
    if (first) created.setView([first.center.latitude, first.center.longitude], first.zoom);
    else created.fitBounds(bounds);
    const limitZoom = () => {
      // Reset first: a phone turned upright may zoom out less far than before.
      created.setMinZoom(0);
      created.setMinZoom(Math.max(0, created.getBoundsZoom(bounds.pad(0.1)) - 1));
    };
    limitZoom();
    created.on('resize', limitZoom);

    // Only the copyright of the map data stays; a phone has no room for more.
    created.attributionControl.setPrefix(false);

    // Everything outside the area is dimmed, so it is clear at a glance where reports are taken.
    const border = shown.boundary.map(([longitude, latitude]): L.LatLngTuple => [latitude, longitude]);
    const everything: L.LatLngTuple[] = [
      [-85, -180],
      [-85, 180],
      [85, 180],
      [85, -180],
    ];
    L.polygon([everything, border], { className: styles.outside, stroke: false, interactive: false }).addTo(created);
    L.polyline(border, { className: styles.border, interactive: false }).addTo(created);

    const observer = new ResizeObserver(() => created.invalidateSize());
    observer.observe(container.current!);
    setMap(created);
    onReady(created);
    return () => {
      observer.disconnect();
      onReady(null);
      setMap(null);
      created.remove();
    };
  }, [maxZoom, still, onReady]);

  useEffect(() => {
    if (!map) return;
    let arrived = false;
    const layer = L.tileLayer(url, { attribution, maxZoom })
      .on('loading', () => {
        arrived = false;
      })
      .on('tileload', () => {
        arrived = true;
      })
      .on('load', () => onTiles?.(arrived))
      .addTo(map);
    return () => {
      layer.remove();
    };
  }, [map, url, attribution, maxZoom, onTiles]);

  useEffect(() => {
    if (!map || still) return;
    const control = L.control
      .zoom({ position: 'bottomright', zoomInText: '+', zoomOutText: '−', zoomInTitle: zoomIn, zoomOutTitle: zoomOut })
      .addTo(map);
    return () => {
      control.remove();
    };
  }, [map, still, zoomIn, zoomOut]);

  return <div ref={container} className={styles.map} data-darkened={darkened} data-theme={theme} />;
}
