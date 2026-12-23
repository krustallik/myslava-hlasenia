import shared from '@admin/styles/adminShared.module.css';
import type { MailState } from '@admin/types/settings';
import { SettingsCard } from './SettingsCard';

function reasonOf(reason: string, from: string): string {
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

/** Whether residents get their letters. The mailbox itself is set up on the server, so its password never comes here. */
export function MailCard({ mail }: { mail: MailState }) {
  return (
    <SettingsCard title="E-maily obyvateľom">
      {mail.state === 'off' && (
        <p>
          Vypnuté. Odkaz na svoje hlásenie vidí obyvateľ iba hneď po jeho odoslaní a správu o vybavení nedostane. Zapína
          ich správca servera.
        </p>
      )}
      {mail.state === 'works' && (
        <p>
          {`Fungujú. Obyvateľ dostane prvú správu, keď hlásenie prijmeme, a druhú, keď ho uzavriete. Odchádzajú z adresy ${mail.from}.`}
        </p>
      )}
      {mail.state === 'broken' && (
        <>
          <p className={shared.error}>{`Neodchádzajú. ${reasonOf(mail.reason, mail.from)}`}</p>
          <p>Dajte vedieť správcovi servera. Správy zatiaľ čakajú; ak sa to opraví do týždňa, odídu samy.</p>
        </>
      )}
    </SettingsCard>
  );
}
