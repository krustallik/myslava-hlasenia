import { Card } from '@admin/components/Card/Card';
import shared from '@admin/styles/adminShared.module.css';
import type { MailState, SmsState } from '@admin/types/settings';
import styles from './AdminSettingsPage.module.css';

function mailReasonOf(reason: string, from: string): string {
  switch (reason) {
    case 'login':
      return `Poštový server neprijal meno alebo heslo schránky ${from}.`;
    case 'connection':
      return 'K poštovému serveru sa nedá pripojiť.';
    case 'sender':
      return `Poštový server nedovolí posielať správy z adresy ${from}.`;
    case 'silent':
      return 'Program, ktorý správy posiela, sa prestal ozývať.';
    default:
      return 'Poštový server odpovedal chybou.';
  }
}

function smsReasonOf(reason: string): string {
  switch (reason) {
    case 'auth':
      return 'SMS brána neprijala API kľúč.';
    case 'credit':
      return 'Na SMS účte nie je kredit na odosielanie kódov.';
    case 'connection':
      return 'K SMS bráne sa nedá pripojiť.';
    case 'silent':
      return 'Program, ktorý SMS posiela, sa prestal ozývať.';
    default:
      return 'SMS brána odpovedala chybou.';
  }
}

function formatCredit(balance: number, currency: string): string {
  const formatted = balance.toLocaleString('sk-SK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${formatted} ${currency === 'EUR' ? '€' : currency}`;
}

interface Props {
  mail: MailState;
  sms?: SmsState;
}

/** Live health of both outgoing channels (SMTP e-mail and seven.io SMS). Credentials stay only on the server. */
export function MailCard({ mail, sms = { state: 'off' } }: Props) {
  return (
    <Card
      title="Odosielanie správ"
      help={
        <>
          <p>
            Server pravidelne testuje pripojenie k poštovej schránke (SMTP) aj dostupnosť a zostatok SMS brány (HTTP
            kontrola bez odoslania SMS).
          </p>
          <p>
            Keď e-mail funguje, obyvateľ automaticky dostane odkaz na svoje hlásenie po odoslaní aj správu po jeho
            uzavretí. Ak niektorá služba zlyhá, správy čakajú až týždeň a problém nahláste správcovi servera.
          </p>
        </>
      }
    >
      <div className={styles.serviceList}>
        <div className={styles.serviceRow}>
          <div className={styles.serviceMeta}>
            <strong>E-maily obyvateľom</strong>
            {mail.state !== 'off' && <span className={shared.muted}>{mail.from}</span>}
          </div>
          <span className={styles.statusPill} data-state={mail.state}>
            {mail.state === 'works' ? 'Funguje' : mail.state === 'broken' ? 'Neodchádzajú' : 'Vypnuté'}
          </span>
          {mail.state === 'broken' && (
            <p className={`${shared.error} ${styles.serviceDetail}`}>{mailReasonOf(mail.reason, mail.from)}</p>
          )}
          {mail.state === 'off' && <p className={`${shared.muted} ${styles.serviceDetail}`}>Zapína správca servera.</p>}
        </div>

        <div className={styles.serviceRow}>
          <div className={styles.serviceMeta}>
            <strong>SMS overovanie</strong>
            {sms.state !== 'off' && <span className={shared.muted}>Odosielateľ: {sms.from}</span>}
          </div>
          <span
            className={styles.statusPill}
            data-state={sms.state === 'works' && sms.balance !== null && sms.balance < 1 ? 'warn' : sms.state}
          >
            {sms.state === 'works'
              ? sms.balance !== null
                ? `Funguje · ${formatCredit(sms.balance, sms.currency)}`
                : 'Funguje'
              : sms.state === 'broken'
                ? 'Nefunguje'
                : 'Vypnuté'}
          </span>
          {sms.state === 'broken' && (
            <p className={`${shared.error} ${styles.serviceDetail}`}>{smsReasonOf(sms.reason)}</p>
          )}
          {sms.state === 'off' && (
            <p className={`${shared.muted} ${styles.serviceDetail}`}>SMS brána nie je nastavená na serveri.</p>
          )}
        </div>
      </div>
    </Card>
  );
}
