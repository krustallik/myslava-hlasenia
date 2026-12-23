import { useId, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import L from 'leaflet';
import type { Position } from './area';
import styles from './MapPopup.module.css';

interface Props {
  map: L.Map;
  place: Position;
  /** Pixels between the place and the window, so that the marker stays visible. */
  lift: number;
  /** Pixels at the top of the map that something else covers. */
  covered?: number;
  /** The map comes at least this close to the place. */
  zoom?: number;
  title: ReactNode;
  /** What takes the focus in place of the title: the field that a click on the map is about. */
  focusOn?: RefObject<HTMLElement | null>;
  closeLabel: string;
  onClose: () => void;
  children: ReactNode;
}

/** A narrower map has room either for a window or for the buttons above the map. */
export const ROOMY_WIDTH = 480;
/** The look of the button a window is about. */
export const MAIN_BUTTON = styles.mainButton;
const MARGIN = 12;
/** The frame of the window and its arrow, which Leaflet adds to the content. */
const FRAME_WIDTH = 36;
const FRAME_HEIGHT = 52;
const LEAST_HEIGHT = 120;
const NO_LIMITS = L.latLngBounds([]);

/** A window above a place on the map. It takes the focus, so a screen reader starts reading here. */
export function MapPopup({
  map,
  place: { latitude, longitude },
  lift,
  covered = 0,
  zoom = 0,
  title,
  focusOn,
  closeLabel,
  onClose,
  children,
}: Props) {
  const [popup, setPopup] = useState<L.Popup | null>(null);
  const content = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const headingId = useId();

  useLayoutEffect(() => {
    const created = L.popup({
      autoClose: false,
      autoPan: false,
      closeButton: false,
      closeOnClick: false,
      closeOnEscapeKey: false,
      offset: [0, -lift],
      autoPanPaddingTopLeft: [MARGIN, covered + MARGIN],
      autoPanPaddingBottomRight: [MARGIN, MARGIN],
    })
      .setLatLng([latitude, longitude])
      .addTo(map);
    const element = created.getElement()!;
    // Leaflet recognises a click in the window by where the button stands. The button that closes the window is
    // already gone by then, and the map would take the click for a place somebody chose.
    L.DomEvent.on(element, 'click', L.DomEvent.stopPropagation);
    setPopup(created);
    return () => {
      created.remove();
      // Leaflet lets the window fade out, but its content is already gone.
      element.remove();
    };
  }, [map, latitude, longitude, lift, covered]);

  // A phone hides the buttons for zooming under the window; two fingers still zoom.
  useLayoutEffect(() => {
    const container = map.getContainer();
    const mark = () => container.toggleAttribute('data-window-only', map.getSize().x < ROOMY_WIDTH);
    mark();
    map.on('resize', mark);
    return () => {
      map.off('resize', mark);
      container.removeAttribute('data-window-only');
    };
  }, [map]);

  // Close to the border the map has to move further than it normally may, to show the whole window.
  useLayoutEffect(() => {
    const limits = map.options.maxBounds;
    map.setMaxBounds(NO_LIMITS);
    return () => {
      if (limits) map.setMaxBounds(limits);
    };
  }, [map]);

  useLayoutEffect(() => {
    if (!popup) return;
    const fit = () => {
      const { x: width, y: height } = map.getSize();
      popup.options.maxWidth = width - 2 * MARGIN - FRAME_WIDTH;
      popup.options.maxHeight = Math.max(LEAST_HEIGHT, height - lift - covered - 2 * MARGIN - FRAME_HEIGHT);
      popup.update();
    };
    const makeRoom = () => {
      if (!popup.isOpen()) return;
      popup.options.autoPan = true;
      fit();
    };
    if (map.getZoom() < zoom) {
      // Moving aside in the middle of zooming would spoil both.
      map.once('zoomend', () => map.once('moveend', makeRoom));
      map.setView(popup.getLatLng()!, zoom);
    } else {
      makeRoom();
    }
    const observer = new ResizeObserver(fit);
    observer.observe(content.current!);
    map.on('resize', fit);
    // Without scrolling: the browser would shift the content of the map.
    (focusOn?.current ?? heading.current)?.focus({ preventScroll: true });
    return () => {
      observer.disconnect();
      map.off('resize', fit);
    };
  }, [map, popup, lift, covered, zoom, focusOn]);

  const close = () => {
    map.getContainer().focus({ preventScroll: true });
    onClose();
  };
  const frame = popup?.getElement()?.querySelector('.leaflet-popup-content');
  return (
    frame &&
    createPortal(
      <div
        ref={content}
        className={styles.content}
        role="dialog"
        aria-labelledby={headingId}
        onKeyDown={(event) => event.key === 'Escape' && close()}
      >
        <div className={styles.head}>
          <h2 ref={heading} id={headingId} tabIndex={-1}>
            {title}
          </h2>
          <button type="button" className={styles.close} aria-label={closeLabel} title={closeLabel} onClick={close}>
            <span aria-hidden="true">×</span>
          </button>
        </div>
        {children}
      </div>,
      frame,
    )
  );
}
