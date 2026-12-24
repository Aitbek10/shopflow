import { useI18n } from '../i18n';
import { cn } from '../lib/cn';
import { Spinner } from '../ui/Spinner';
import styles from './PageFallback.module.css';

/** Suspense fallback for lazy pages. */
export function PageFallback() {
  const { t } = useI18n();
  return (
    <div className={cn('container page', styles.fallback)}>
      <Spinner centered size="lg" label={t('layout.loadingPage')} />
    </div>
  );
}
