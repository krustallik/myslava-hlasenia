import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ViewSwitch } from '@admin/components/ViewSwitch/ViewSwitch';
import { adminPath } from '@admin/config/adminRoutes';
import { useAdminAuth } from '@admin/context/AdminAuthContext';
import shared from '@admin/styles/adminShared.module.css';
import { updateAdminQuery } from '@admin/utils/adminUrlState';
import { LampsList } from './LampsList';
import { LampsMap } from './LampsMap';

const VIEWS = [
  ['list', 'Zoznam'],
  ['map', 'Mapa'],
] as const;

export function AdminStreetLightsPage() {
  const [params, setParams] = useSearchParams();
  const favourite = useAdminAuth().admin?.preferences.lampsView ?? 'list';
  const view = VIEWS.find(([value]) => value === params.get('view'))?.[0] ?? favourite;
  const [count, setCount] = useState<number | null>(null);
  return (
    <section className={`${shared.page} ${shared.widePage}`}>
      <header className={shared.header}>
        <div>
          <h1 className={shared.heading}>Svetelné body{count !== null && ` (${count.toLocaleString('sk-SK')})`}</h1>
          {view === 'map' ? (
            <p>
              Novú lampu pridáte kliknutím na miesto, kde stojí. Ak poznáte jej presné súradnice,{' '}
              <Link to={adminPath('street-lights/new')}>zadajte ich ručne</Link>.
            </p>
          ) : (
            <p className={shared.muted}>
              Svetelný bod tvorí číslo stožiara a súradnice. Obyvatelia si ho vyberajú na mape.
            </p>
          )}
        </div>
        <div className={shared.actions}>
          {view === 'list' && (
            <Link to={adminPath('street-lights?view=map')} className={shared.button}>
              Nová lampa
            </Link>
          )}
          <ViewSwitch
            views={VIEWS}
            view={view}
            favourite={favourite}
            onChange={(next) => updateAdminQuery(setParams, { view: next === favourite ? null : next, lamp: null })}
          />
        </div>
      </header>
      {view === 'map' ? <LampsMap onCount={setCount} /> : <LampsList onCount={setCount} />}
    </section>
  );
}
