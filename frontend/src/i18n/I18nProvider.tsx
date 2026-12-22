import { useEffect, useSyncExternalStore, type ReactNode } from 'react';
import { I18N_VALUES, I18nContext } from './I18nContext';
import { getLang, subscribeLang } from './store';

/** Provides translations and keeps <html lang> in step with the language. Wraps the whole app. */
export function I18nProvider({ children }: { children: ReactNode }) {
  const lang = useSyncExternalStore(subscribeLang, getLang, getLang);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  return <I18nContext.Provider value={I18N_VALUES[lang]}>{children}</I18nContext.Provider>;
}
