import { describe, expect, it } from 'vitest';
import { emailText, type EmailFacts } from '../../src/services/emails/emailText.js';

const FACTS: EmailFacts = {
  kind: 'received',
  locale: 'sk',
  number: 12,
  lamp: 'L-3',
  officeNote: null,
  link: 'https://hlasenia.example.sk/moje#token',
};

describe('letters to residents', () => {
  it('say that the report has arrived, that the office will write, and where to follow it', () => {
    const { subject, text, html } = emailText(FACTS);
    expect(subject).toBe('Hlásenie č. 12 sme prijali');
    expect(text).toContain('Dobrý deň');
    expect(text).toContain('Budeme vás kontaktovať');
    expect(text).toContain('lampa L-3');
    for (const body of [text, html]) {
      expect(body).toContain('https://hlasenia.example.sk/moje#token');
      expect(body).toContain('055/685 31 12');
    }
  });

  it('announce the end with the words of the office', () => {
    const resolved = emailText({ ...FACTS, kind: 'resolved', officeNote: 'Vymenili sme výbojku.' });
    expect(resolved.subject).toBe('Hlásenie č. 12 je vyriešené');
    expect(resolved.text).toContain('Vyjadrenie úradu: Vymenili sme výbojku.');
    const rejected = emailText({ ...FACTS, kind: 'rejected', lamp: null, officeNote: 'Pozemok nie je náš.' });
    expect(rejected.subject).toBe('Hlásenie č. 12 je uzavreté');
    expect(rejected.text).toContain('Pozemok nie je náš.');
    expect(rejected.text).toContain('neporiadok');
  });

  it('speak the language of the report', () => {
    const { subject, text, html } = emailText({ ...FACTS, locale: 'en', officeNote: 'x' });
    expect(subject).toBe('We have received your report no. 12');
    expect(text).toContain('Good day');
    expect(html).toContain('<html lang="en">');
    expect(`${text}${html}`).not.toMatch(/Dobrý|Vyjadrenie|Kontakt na úrad/);
  });

  it('do without a link when the private link cannot be made any more', () => {
    const { text, html } = emailText({ ...FACTS, link: null });
    expect(`${text}${html}`).not.toMatch(/href|null|Odkaz/);
  });

  it('show the words of the office as text, never as a page', () => {
    const { html } = emailText({
      ...FACTS,
      kind: 'resolved',
      officeNote: '<a href="x">"klik"</a>\nDruhý riadok & koniec',
    });
    expect(html).not.toContain('<a href="x">');
    expect(html).toContain('&lt;a href=&quot;x&quot;&gt;&quot;klik&quot;&lt;/a&gt;<br>Druhý riadok &amp; koniec');
  });
});
