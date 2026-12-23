import { useCallback, useEffect, useRef, useState } from 'react';

interface DevicePosition {
  latitude: number;
  longitude: number;
  accuracy: number | null;
}

type GeolocationStatus = 'idle' | 'requesting' | 'available' | 'denied' | 'timeout' | 'unavailable' | 'unsupported';

export interface GeolocationState {
  status: GeolocationStatus;
  position: DevicePosition | null;
}

const REQUEST_OPTIONS: PositionOptions = {
  enableHighAccuracy: true,
  maximumAge: 0,
  timeout: 10_000,
};

export function useGeolocation(): GeolocationState & {
  /** The visitor has not told this browser yet whether the site may know the position. */
  undecided: boolean;
  requestPosition: () => void;
} {
  const [state, setState] = useState<GeolocationState>({
    status: 'idle',
    position: null,
  });
  const [undecided, setUndecided] = useState(false);
  const mounted = useRef(false);
  const requestSequence = useRef(0);

  const requestPosition = useCallback(() => {
    const sequence = ++requestSequence.current;
    setUndecided(false);
    setState({ status: 'requesting', position: null });

    try {
      const geolocation = navigator.geolocation;
      if (!geolocation?.getCurrentPosition) {
        if (mounted.current) setState({ status: 'unsupported', position: null });
        return;
      }

      geolocation.getCurrentPosition(
        (position) => {
          if (!mounted.current || sequence !== requestSequence.current) return;
          const { latitude, longitude, accuracy } = position.coords;
          if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
            setState({ status: 'unavailable', position: null });
            return;
          }

          setState({
            status: 'available',
            position: {
              latitude,
              longitude,
              accuracy: Number.isFinite(accuracy) && accuracy >= 0 ? accuracy : null,
            },
          });
        },
        (error) => {
          if (!mounted.current || sequence !== requestSequence.current) return;
          const status = error.code === 1 ? 'denied' : error.code === 3 ? 'timeout' : 'unavailable';
          setState({ status, position: null });
        },
        REQUEST_OPTIONS,
      );
    } catch {
      if (mounted.current && sequence === requestSequence.current) {
        setState({ status: 'unavailable', position: null });
      }
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    let cancelled = false;
    // Deferring one task lets React StrictMode clean up its development probe before
    // the one-shot browser request is issued.
    const timer = window.setTimeout(() => {
      if (!navigator.geolocation?.getCurrentPosition) {
        if (mounted.current) setState({ status: 'unsupported', position: null });
        return;
      }
      // On entry the browser is asked only when the visitor has already allowed the position. A request
      // made without a tap is refused at once by browsers with quiet prompts, and a refusal is
      // remembered. So the page explains the question first and the tap on its answer asks the browser.
      const unknown = () => !cancelled && setUndecided(true);
      const permissions = navigator.permissions;
      if (!permissions?.query) return void unknown();
      permissions.query({ name: 'geolocation' }).then((result) => {
        if (cancelled) return;
        if (result.state === 'granted') requestPosition();
        else setUndecided(result.state === 'prompt');
      }, unknown);
    }, 0);

    return () => {
      cancelled = true;
      mounted.current = false;
      requestSequence.current += 1;
      window.clearTimeout(timer);
    };
  }, [requestPosition]);

  return { ...state, undecided, requestPosition };
}
