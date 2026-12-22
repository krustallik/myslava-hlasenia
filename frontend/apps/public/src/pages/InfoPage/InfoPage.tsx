import { getSite } from '@/api/mapData';
import { Page } from '@/components/Page';
import ui from '@/components/ui.module.css';
import { CONSENT_VERSION, OFFICE } from '@/config/office';
import { useLoaded } from '@/hooks/useLoaded';
import { usePageTitle, usePreferences } from '@/i18n/Preferences';

const phoneLink = (phone: string) => `tel:+421${phone.replace(/\D/g, '').slice(1)}`;

export function InfoPage() {
  const { messages, formatDate } = usePreferences();
  const text = messages.info;
  usePageTitle(text.title);
  const { data: site, error, reload } = useLoaded(getSite);
  return (
    <Page title={text.title}>
      <section className={ui.card}>
        <h2>{text.contact}</h2>
        <address>
          <strong>{OFFICE.name}</strong>
          <br />
          {OFFICE.address}
          <br />
          <a href={phoneLink(OFFICE.phone)}>{OFFICE.phone}</a>
          <br />
          <a href={`mailto:${OFFICE.email}`}>{OFFICE.email}</a>
          <br />
          <a href={OFFICE.website}>{text.website}</a>
        </address>
      </section>
      <section className={ui.card}>
        <h2>{text.privacy}</h2>
        {site ? (
          text.paragraphs(site.retention).map(([title, paragraph]) => (
            <div key={title}>
              <h3 className={ui.subtitle}>{title}</h3>
              <p>{paragraph}</p>
            </div>
          ))
        ) : error ? (
          <p role="alert">
            {messages.map.dataFailed}{' '}
            <button type="button" className={ui.secondary} onClick={reload}>
              {messages.retry}
            </button>
          </p>
        ) : (
          <p role="status">{messages.loading}</p>
        )}
        <p className={ui.muted}>{text.version(formatDate(CONSENT_VERSION))}</p>
      </section>
    </Page>
  );
}
