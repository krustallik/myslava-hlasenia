import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { applyScheme, getSystemScheme, readStoredScheme, storeScheme, type ColorScheme } from '@/utils/colorScheme';
import { en } from './en';
import { sk, type Messages } from './sk';

export type Locale = 'sk' | 'en';
const MESSAGES: Record<Locale, Messages> = { sk, en };
const LOCALE_KEY = 'myslava-locale';

function readStoredLocale(): Locale {
  try {
    return localStorage.getItem(LOCALE_KEY) === 'en' ? 'en' : 'sk';
  } catch {
    return 'sk';
  }
}

interface Preferences {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  theme: ColorScheme;
  setTheme: (theme: ColorScheme) => void;
  messages: Messages;
  formatDate: (date: string) => string;
}

const PreferencesContext = createContext<Preferences | null>(null);

/** The language and the look, chosen once for the whole site. */
export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState(readStoredLocale);
  const [theme, setThemeState] = useState<ColorScheme>(() => readStoredScheme() ?? getSystemScheme());

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    try {
      localStorage.setItem(LOCALE_KEY, next);
    } catch {
      // A browser with storage switched off keeps the choice only on the open page.
    }
  }, []);
  const setTheme = useCallback((next: ColorScheme) => {
    setThemeState(next);
    storeScheme(next);
  }, []);

  useEffect(() => applyScheme(theme), [theme]);
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  // Follow the phone when it turns dark in the evening, until somebody chooses the look here.
  useEffect(() => {
    const system = window.matchMedia?.('(prefers-color-scheme: dark)');
    const follow = () => readStoredScheme() ?? setThemeState(getSystemScheme());
    system?.addEventListener('change', follow);
    return () => system?.removeEventListener('change', follow);
  }, []);

  const value = useMemo(() => {
    const format = new Intl.DateTimeFormat(locale === 'sk' ? 'sk-SK' : 'en-GB', { dateStyle: 'medium' });
    return {
      locale,
      setLocale,
      theme,
      setTheme,
      messages: MESSAGES[locale],
      formatDate: (date: string) => format.format(new Date(date)),
    };
  }, [locale, setLocale, theme, setTheme]);
  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function usePreferences(): Preferences {
  const value = useContext(PreferencesContext);
  if (!value) throw new Error('usePreferences needs PreferencesProvider around it');
  return value;
}

/** The name of the page in the tab of the browser. */
export function usePageTitle(title?: string): void {
  const site = usePreferences().messages.title;
  useEffect(() => {
    document.title = title ? `${title} – ${site}` : site;
  }, [title, site]);
}
