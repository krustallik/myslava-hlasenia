import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ReportsByLampPanel } from '@admin/components/ReportsByLampPanel/ReportsByLampPanel';
import { adminApi } from '@admin/services/adminApi';
import shared from '@admin/styles/adminShared.module.css';
import { updateAdminQuery } from '@admin/utils/adminUrlState';
import { errorMessage } from '@admin/utils/errorMessage';
import styles from './AdminReportsPage.module.css';
import { rememberReports } from './lastReports';
import { ReportFilterBar } from './ReportFilterBar';
import { readFilters } from './reportFilters';
import { ReportsList } from './ReportsList';
import { ReportsMap } from './ReportsMap';

const VIEWS = [
  ['list', 'Zoznam'],
  ['map', 'Mapa'],
  ['lamps', 'Podľa lámp'],
] as const;
const SEARCH_DELAY_MS = 300;

/** Kept while moving between pages, but never in the address: people search by names and e-mails. */
let lastSearch = '';

export function AdminReportsPage() {
  const [params, setParams] = useSearchParams();
  const view = VIEWS.find(([value]) => value === params.get('view'))?.[0] ?? 'list';
  const [text, setText] = useState(lastSearch);
  const [search, setSearch] = useState(lastSearch);
  const [exportState, setExportState] = useState<{ busy: boolean; error?: string }>({ busy: false });
  const address = params.toString();
  useEffect(() => rememberReports(address && `?${address}`), [address]);
  const filters = useMemo(() => ({ ...readFilters(new URLSearchParams(address)), search }), [address, search]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const next = text.trim();
      if (next === lastSearch) return;
      lastSearch = next;
      setSearch(next);
      updateAdminQuery(setParams, { page: null }, true);
    }, SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [text, setParams]);

  const exportCsv = async () => {
    setExportState({ busy: true });
    try {
      await adminApi.exportReports(filters);
      setExportState({ busy: false });
    } catch (error) {
      setExportState({ busy: false, error: errorMessage(error, 'Export zlyhal') });
    }
  };

  return (
    <section className={`${shared.page} ${shared.widePage}`}>
      <header className={shared.header}>
        <h1 className={shared.heading}>Hlásenia</h1>
        <div className={styles.views} role="group" aria-label="Zobrazenie">
          {VIEWS.map(([value, name]) => (
            <button
              key={value}
              type="button"
              aria-pressed={view === value}
              onClick={() => updateAdminQuery(setParams, { view: value === 'list' ? null : value })}
            >
              {name}
            </button>
          ))}
        </div>
      </header>
      {view === 'lamps' ? (
        <ReportsByLampPanel />
      ) : (
        <>
          <ReportFilterBar filters={filters} search={text} onSearch={setText} setParams={setParams}>
            <button
              type="button"
              className={shared.buttonSecondary}
              title="Bez kontaktov a opisov od obyvateľov"
              disabled={exportState.busy}
              onClick={() => void exportCsv()}
            >
              {exportState.busy ? 'Exportujem…' : 'Export CSV'}
            </button>
          </ReportFilterBar>
          {exportState.error && (
            <p className={shared.error} role="alert">
              {exportState.error}
            </p>
          )}
          {filters.lightPointId && (
            <p>
              Iba hlásenia jednej lampy.{' '}
              <button
                type="button"
                className={shared.linkButton}
                onClick={() => updateAdminQuery(setParams, { lamp: null, page: null })}
              >
                Zobraziť všetky
              </button>
            </p>
          )}
          {view === 'map' ? <ReportsMap filters={filters} /> : <ReportsList filters={filters} />}
        </>
      )}
    </section>
  );
}
