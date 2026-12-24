import { useId } from 'react';
import { useI18n } from '../i18n';
import { cn } from '../lib/cn';
import { useTheme } from '../lib/theme';
import { toggleTheme } from '../lib/themeTransition';
import { Icon } from '../ui/Icon';
import styles from './ThemeSwitch.module.css';

export interface ThemeSwitchProps {
  /** Show the "Dark theme" label next to the switch (menu drawer). */
  showLabel?: boolean;
  className?: string;
}

/** Light / dark theme. Follows the system until the visitor uses it; the choice is remembered in this browser. */
export function ThemeSwitch({ showLabel = false, className }: ThemeSwitchProps) {
  const { t } = useI18n();
  const dark = useTheme() === 'dark';
  const labelId = useId();
  return (
    <div className={cn(styles.root, className)}>
      <span id={labelId} className={showLabel ? styles.label : 'visually-hidden'}>
        {t('layout.darkTheme')}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={dark}
        aria-labelledby={labelId}
        title={t(dark ? 'layout.themeToLight' : 'layout.themeToDark')}
        className={styles.track}
        data-theme-switch=""
        onClick={(event) => toggleTheme(event.currentTarget)}
      >
        <span className={styles.knob}>
          <Icon name="sun" size={16} strokeWidth={2} className={styles.sun} />
          <Icon name="moon" size={16} strokeWidth={2} className={styles.moon} />
        </span>
      </button>
    </div>
  );
}
