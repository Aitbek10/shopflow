import { useId } from 'react';
import { LANGS, useI18n, type Lang } from '../i18n';
import { cn } from '../lib/cn';
import styles from './LanguageSwitch.module.css';

/** Each language is named in itself, so people find theirs whatever the current one is. */
const LANGUAGE_NAMES: Record<Lang, string> = { ru: 'русский', en: 'English' };

export interface LanguageSwitchProps {
  /** Show the "Interface language" label next to the buttons (menu drawer). */
  showLabel?: boolean;
  className?: string;
}

/** RU / EN toggle buttons. The choice is applied at once and remembered in this browser. */
export function LanguageSwitch({ showLabel = false, className }: LanguageSwitchProps) {
  const { lang: current, setLang, t } = useI18n();
  const labelId = useId();
  return (
    <div className={cn(styles.root, className)}>
      <span id={labelId} className={showLabel ? styles.label : 'visually-hidden'}>
        {t('layout.language')}
      </span>
      <div role="group" aria-labelledby={labelId} className={styles.group}>
        {LANGS.map((lang) => (
          <button
            key={lang}
            type="button"
            lang={lang}
            className={styles.option}
            aria-label={`${lang.toUpperCase()} — ${LANGUAGE_NAMES[lang]}`}
            aria-pressed={lang === current}
            onClick={() => setLang(lang)}
          >
            {lang.toUpperCase()}
          </button>
        ))}
      </div>
    </div>
  );
}
