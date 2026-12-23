import { OFFICE } from '../../config/office.js';

export interface EmailFacts {
  kind: 'received' | 'resolved' | 'rejected';
  locale: 'sk' | 'en';
  number: number;
  /** The number of the lamp; null for a disorder. */
  lamp: string | null;
  officeNote: string | null;
  link: string | null;
}

const WORDS = {
  sk: {
    hello: 'Dobrý deň,',
    received: {
      subject: (number: number) => `Hlásenie č. ${number} sme prijali`,
      text: 'vaše hlásenie sme prijali. Budeme vás kontaktovať ohľadom jeho riešenia.',
    },
    resolved: {
      subject: (number: number) => `Hlásenie č. ${number} je vyriešené`,
      text: 'to, čo ste nahlásili, je vyriešené. Ďakujeme, že ste nám dali vedieť.',
    },
    rejected: {
      subject: (number: number) => `Hlásenie č. ${number} je uzavreté`,
      text: 'vaše hlásenie sme preverili a uzavreli bez ďalšieho riešenia.',
    },
    what: 'Čo ste nahlásili',
    lamp: (number: string) => `lampa ${number}`,
    disorder: 'neporiadok',
    officeSays: 'Vyjadrenie úradu',
    open: 'Pozrieť hlásenie',
    linkHint:
      'Cez tento odkaz uvidíte, ako hlásenie pokračuje, a môžete vymazať svoje údaje. Je iba pre vás, nikomu ho neposielajte.',
    signature: 'Táto správa je automatická, neodpovedajte na ňu. Kontakt na úrad:',
  },
  en: {
    hello: 'Good day,',
    received: {
      subject: (number: number) => `We have received your report no. ${number}`,
      text: 'we have received your report. We will contact you about it.',
    },
    resolved: {
      subject: (number: number) => `Your report no. ${number} has been solved`,
      text: 'what you reported has been solved. Thank you for letting us know.',
    },
    rejected: {
      subject: (number: number) => `Your report no. ${number} is closed`,
      text: 'we have checked your report and closed it without further work.',
    },
    what: 'What you reported',
    lamp: (number: string) => `lamp ${number}`,
    disorder: 'disorder',
    officeSays: 'The office says',
    open: 'See the report',
    linkHint:
      'This link shows how the report goes on and lets you delete your data. It is only for you, do not send it to anybody.',
    signature: 'This message is automatic, please do not answer it. The office:',
  },
} as const;

const escapeHtml = (text: string) =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/\n/g, '<br>');

/**
 * A letter in the language of the report. It never repeats what was written in the form: anybody can type somebody
 * else's address there, and the letter would carry their words.
 */
export function emailText({ kind, locale, number, lamp, officeNote, link }: EmailFacts) {
  const words = WORDS[locale];
  const subject = words[kind].subject(number);
  const about = `${words.what}: ${lamp === null ? words.disorder : words.lamp(lamp)}`;
  const said = officeNote && `${words.officeSays}: ${officeNote}`;
  const office = [OFFICE.name, OFFICE.address, `${OFFICE.phone}, ${OFFICE.email}`];

  const paragraphs = [words.hello, words[kind].text, about, said].filter((paragraph) => paragraph !== null);
  const text = [...paragraphs, ...(link ? [`${words.open}:\n${link}`, words.linkHint] : [])]
    .concat(`--\n${words.signature}\n${office.join('\n')}`)
    .join('\n\n');

  const muted = 'color:#51606e;font-size:14px';
  const html = `<!doctype html>
<html lang="${locale}">
<body style="margin:0;padding:24px 12px;background:#eef2f6;color:#1b2733;font:16px/1.5 Arial,sans-serif">
<div style="max-width:560px;margin:0 auto;padding:24px;background:#ffffff;border-radius:12px">
<h1 style="margin:0 0 16px;font-size:20px">${escapeHtml(subject)}</h1>
${paragraphs.map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`).join('\n')}
${
  link
    ? `<p style="margin:24px 0"><a href="${escapeHtml(link)}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#1c5a8a;color:#ffffff;font-weight:bold;text-decoration:none">${words.open}</a></p>
<p style="${muted}">${escapeHtml(words.linkHint)}</p>`
    : ''
}
<p style="margin:24px 0 0;padding-top:16px;border-top:1px solid #d5dde5;${muted}">${escapeHtml([words.signature, ...office].join('\n'))}</p>
</div>
</body>
</html>`;
  return { subject, text, html };
}
