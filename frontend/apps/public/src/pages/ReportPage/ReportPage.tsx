import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { isInArea } from '@shared/map/area';
import { getLamps, getSite } from '@/api/mapData';
import { Page } from '@/components/Page';
import ui from '@/components/ui.module.css';
import { useLoaded } from '@/hooks/useLoaded';
import { usePageTitle, usePreferences } from '@/i18n/Preferences';
import { ReportForm } from './ReportForm';

function readPlace(value: string | null) {
  const [latitude, longitude] = (value ?? '').split(',').map((part) => (part.trim() ? Number(part) : NaN));
  return Number.isFinite(latitude) && Number.isFinite(longitude) ? { latitude, longitude } : null;
}

/** The address says what is reported: ?lamp=12 or ?place=48.71,21.19. */
export function ReportPage() {
  const { messages } = usePreferences();
  const text = messages.form;
  const [params] = useSearchParams();
  const lampId = params.get('lamp');
  const placeText = params.get('place');
  const place = useMemo(() => readPlace(placeText), [placeText]);
  const isLamp = lampId !== null;
  const title = isLamp ? text.lampTitle : text.disorderTitle;
  usePageTitle(title);

  const site = useLoaded(getSite);
  const lamps = useLoaded(getLamps);
  const lamp = isLamp ? lamps.data?.find(({ id }) => String(id) === lampId) : undefined;
  const error = site.error || (isLamp && lamps.error);
  const back = isLamp ? '/map' : '/map?layer=disorder';
  const choose = isLamp ? '/map' : '/map?layer=disorder&pick=1';

  let problem = '';
  if (isLamp ? lamps.data && !lamp : !place) problem = isLamp ? text.lampGone : text.placeMissing;
  else if (!isLamp && place && site.data && !isInArea(site.data.area, place)) problem = text.errors.place;

  const position = lamp ?? place;
  return (
    <Page title={title} back={back}>
      {problem ? (
        <div className={ui.card}>
          <p role="alert">{problem}</p>
          <p>
            <Link className={ui.primary} to={choose}>
              {messages.backToMap}
            </Link>
          </p>
        </div>
      ) : error ? (
        <div className={ui.card}>
          <p role="alert">{messages.map.dataFailed}</p>
          <p>
            <button
              type="button"
              className={ui.primary}
              onClick={() => {
                site.reload();
                lamps.reload();
              }}
            >
              {messages.retry}
            </button>
          </p>
        </div>
      ) : site.data && position && (!isLamp || lamp) ? (
        <ReportForm
          key={isLamp ? 'lamp' : 'disorder'}
          kind={isLamp ? 'lamp' : 'disorder'}
          area={site.data.area}
          position={position}
          lamp={lamp ?? null}
          checks={site.data.contactChecks}
          choosePlace={choose}
        />
      ) : (
        <p role="status">{messages.loading}</p>
      )}
    </Page>
  );
}
