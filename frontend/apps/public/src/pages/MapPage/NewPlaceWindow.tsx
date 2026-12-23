import { isInArea, type Area, type Position } from '@shared/map/area';
import { PIN_HEIGHT, usePin } from '@shared/map/usePin';
import ui from '@/components/ui.module.css';
import { usePreferences } from '@/i18n/Preferences';
import { PICK_ZOOM } from './PickPanel';
import { PlaceWindow, type WindowProps } from './PlaceWindow';
import styles from './MapPage.module.css';

interface Props extends WindowProps {
  area: Area;
  place: Position;
  onReport: () => void;
}

/** Somebody clicked the map: a pin marks the place and the window offers to report it. */
export function NewPlaceWindow({ area, place, onReport, ...props }: Props) {
  const text = usePreferences().messages.map;
  const inside = isInArea(area, place);
  usePin(props.map, place);
  return (
    <PlaceWindow
      {...props}
      place={place}
      lift={PIN_HEIGHT}
      zoom={PICK_ZOOM}
      title={inside ? text.hereTitle : text.outsideTitle}
    >
      <p className={styles.small}>{inside ? text.hereHint : text.outsideHint}</p>
      {inside && (
        <button type="button" className={ui.primary} onClick={onReport}>
          {text.reportDisorder}
        </button>
      )}
    </PlaceWindow>
  );
}
