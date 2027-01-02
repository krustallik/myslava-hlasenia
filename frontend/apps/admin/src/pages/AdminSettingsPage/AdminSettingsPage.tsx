import { RequestError } from '@admin/components/RequestError/RequestError';
import { useAdminRequest } from '@admin/hooks/useAdminRequest';
import { adminApi } from '@admin/services/adminApi';
import shared from '@admin/styles/adminShared.module.css';
import styles from './AdminSettingsPage.module.css';
import { ContactChecksCard } from './ContactChecksCard';
import { MailCard } from './MailCard';
import { OwnChoices } from './OwnChoices';
import { RetentionCard } from './RetentionCard';

export function AdminSettingsPage() {
  const {
    data: office,
    error,
    reload,
  } = useAdminRequest(adminApi.getSettings, { failure: 'Nastavenia sa nepodarilo načítať' });
  return (
    <section className={shared.page}>
      <h1 className={shared.heading}>Nastavenia</h1>
      <div className={styles.group}>
        <h2>Iba pre vás</h2>
        <p className={shared.muted}>Každý administrátor má tieto dve nastavenia vlastné.</p>
        <OwnChoices />
      </div>
      <div className={styles.group}>
        <h2>Pre celý úrad</h2>
        <p className={shared.muted}>Platí pre všetkých administrátorov a pre stránku, ktorú vidia obyvatelia.</p>
        {!office && !error && <p role="status">Načítavam…</p>}
        <RequestError message={error} onRetry={reload} />
        {office && (
          <div className={styles.cards}>
            <ContactChecksCard loaded={office.contactChecks} mail={office.mail} sms={office.sms} />
            <MailCard mail={office.mail} />
            <RetentionCard loaded={office.retention} />
          </div>
        )}
      </div>
    </section>
  );
}
