import { useRef, useState, type FormEvent } from 'react';
import L from 'leaflet';
import { isNearArea, type Area, type Position } from '@shared/map/area';
import { MAIN_BUTTON, MapPopup } from '@shared/map/MapPopup';
import { PIN_HEIGHT, usePin } from '@shared/map/usePin';
import { MAX_METRES_OUTSIDE } from '@admin/components/LampPlacePicker/LampPlacePicker';
import { streetLightSchema } from '@admin/schemas/streetLightSchema';
import { adminApi } from '@admin/services/adminApi';
import shared from '@admin/styles/adminShared.module.css';
import type { LampPoint } from '@admin/types/admin';
import { errorMessage } from '@admin/utils/errorMessage';
import styles from './AdminStreetLightsPage.module.css';

/** Close enough to see on which side of the road the lamp stands. */
const PLACE_ZOOM = 18;

interface Props {
  map: L.Map;
  area: Area;
  place: Position;
  onAdded: (lamp: LampPoint) => void;
  onClose: () => void;
}

/** Somebody clicked the map: the pin marks the place, and only the number of the lamp has to be typed. */
export function NewLampWindow({ map, area, place, onAdded, onClose }: Props) {
  const [number, setNumber] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const inside = isNearArea(area, place, MAX_METRES_OUTSIDE);
  usePin(map, place);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const checked = streetLightSchema.safeParse({ inventoryNumber: number, ...place });
    if (!checked.success) {
      setError(checked.error.issues[0].message);
      field.current?.focus();
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const created = await adminApi.createStreetLight(checked.data);
      onAdded({
        id: created.id,
        number: created.inventory_number,
        latitude: Number(created.latitude),
        longitude: Number(created.longitude),
        reportedAt: null,
      });
    } catch (cause) {
      setError(errorMessage(cause, 'Lampu sa nepodarilo pridať'));
      setSaving(false);
    }
  };

  return (
    <MapPopup
      map={map}
      place={place}
      lift={PIN_HEIGHT}
      zoom={PLACE_ZOOM}
      title={inside ? 'Nová lampa' : 'Toto miesto je mimo Myslavy'}
      // On a phone the keyboard would cover the place before anybody has checked it.
      focusOn={L.Browser.mobile ? undefined : field}
      closeLabel="Zavrieť"
      onClose={onClose}
    >
      {inside ? (
        <form className={styles.newLamp} noValidate onSubmit={(event) => void submit(event)}>
          <label className={shared.field}>
            <span>Číslo stožiara</span>
            <input
              ref={field}
              autoComplete="off"
              aria-invalid={Boolean(error)}
              value={number}
              onChange={(event) => setNumber(event.target.value)}
            />
          </label>
          {error && (
            <p className={shared.error} role="alert">
              {error}
            </p>
          )}
          <p className={shared.muted}>
            Poloha: {place.latitude}, {place.longitude}. Ak nie je presná, kliknite na mapu znova.
          </p>
          <button type="submit" className={`${shared.button} ${MAIN_BUTTON}`} disabled={saving}>
            {saving ? 'Ukladám…' : 'Pridať lampu'}
          </button>
        </form>
      ) : (
        <p className={styles.state}>
          Lampa môže stáť najviac {MAX_METRES_OUTSIDE} m za hranicou. Kliknite bližšie k Myslave.
        </p>
      )}
    </MapPopup>
  );
}
