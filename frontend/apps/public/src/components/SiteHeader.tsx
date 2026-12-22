import { Link } from 'react-router-dom';
import { usePreferences, type Locale } from '@/i18n/Preferences';
import styles from './SiteHeader.module.css';

const LOCALES: Array<[Locale, name: string]> = [
  ['sk', 'Slovensky'],
  ['en', 'English'],
];

export function SiteHeader({ titleAs: Title = 'p' }: { titleAs?: 'h1' | 'p' }) {
  const { locale, setLocale, theme, setTheme, messages } = usePreferences();
  const otherTheme = theme === 'light' ? 'dark' : 'light';
  return (
    <header className={styles.header}>
      <Title className={styles.title}>
        <Link to="/map">
          <img src="/favicon.svg" alt="" width="32" height="32" />
          {messages.title}
        </Link>
      </Title>
      <div className={styles.languages} role="group" aria-label={messages.language}>
        {LOCALES.map(([code, name]) => (
          <button
            key={code}
            type="button"
            lang={code}
            title={name}
            aria-label={`${code.toUpperCase()} – ${name}`}
            aria-pressed={locale === code}
            onClick={() => setLocale(code)}
          >
            {code.toUpperCase()}
          </button>
        ))}
      </div>
      <button
        type="button"
        className={styles.theme}
        title={messages.theme[otherTheme]}
        aria-label={messages.theme[otherTheme]}
        onClick={() => setTheme(otherTheme)}
      >
        <span aria-hidden="true">{theme === 'light' ? '☾' : '☀'}</span>
      </button>
    </header>
  );
}
