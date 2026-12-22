import { useEffect } from 'react';
import L from 'leaflet';
import 'leaflet.markercluster';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import type { Position } from './area';
import styles from './markers.module.css';

export type MarkerLook = 'lamp' | 'reported' | 'new' | 'in_progress' | 'resolved' | 'rejected';

export interface MapPoint extends Position {
  id: string | number;
  look: MarkerLook;
  /** A small picture in the marker. A lamp has none, it is a dot. */
  icon?: string;
  /** What a screen reader says and what appears under the mouse. */
  label: string;
}

const LOOKS: Record<MarkerLook, string> = {
  lamp: styles.lamp,
  reported: styles.reported,
  new: styles.new,
  in_progress: styles.in_progress,
  resolved: styles.resolved,
  rejected: styles.rejected,
};

const DOT = 26;
const SIGN = 36;

function pointIcon({ look, icon }: Pick<MapPoint, 'look' | 'icon'>): L.DivIcon {
  const size = icon ? SIGN : DOT;
  const inner = document.createElement('span');
  inner.textContent = icon ?? '';
  return L.divIcon({
    className: `${styles.marker} ${icon ? styles.sign : styles.dot} ${LOOKS[look]}`,
    html: inner,
    iconSize: [size, size],
  });
}

function clusterIcon(cluster: L.MarkerCluster): L.DivIcon {
  const count = cluster.getChildCount();
  const size = count < 10 ? 34 : count < 100 ? 40 : 46;
  const inner = document.createElement('span');
  inner.textContent = String(count);
  return L.divIcon({ className: `${styles.marker} ${styles.cluster}`, html: inner, iconSize: [size, size] });
}

/** One marker for each point; points close to each other are drawn as one circle with their count. */
export function useMarkers(
  map: L.Map | null,
  points: readonly MapPoint[],
  onSelect: (id: MapPoint['id']) => void,
): void {
  useEffect(() => {
    if (!map) return;
    const group = L.markerClusterGroup({
      showCoverageOnHover: false,
      maxClusterRadius: 44,
      disableClusteringAtZoom: 18,
      // A phone must not freeze while thousands of lamps are added.
      chunkedLoading: true,
      iconCreateFunction: clusterIcon,
    });
    group.addLayers(
      points.map((point) =>
        L.marker([point.latitude, point.longitude], { icon: pointIcon(point), title: point.label })
          .on('click', () => onSelect(point.id))
          .on('keypress', (event) => {
            if ((event as unknown as L.LeafletKeyboardEvent).originalEvent.key === 'Enter') onSelect(point.id);
          })
          .on('add', (event) => {
            const element = (event.target as L.Marker).getElement();
            element?.setAttribute('role', 'button');
            element?.setAttribute('aria-label', point.label);
          }),
      ),
    );
    map.addLayer(group);
    return () => {
      map.removeLayer(group);
    };
  }, [map, points, onSelect]);
}

/** A ring around the chosen point. */
export function useHighlight(map: L.Map | null, position: Position | null): void {
  const { latitude, longitude } = position ?? {};
  useEffect(() => {
    if (!map || latitude === undefined || longitude === undefined) return;
    const ring = L.circleMarker([latitude, longitude], {
      radius: 24,
      className: styles.ring,
      interactive: false,
    }).addTo(map);
    return () => {
      ring.remove();
    };
  }, [map, latitude, longitude]);
}
