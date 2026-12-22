import { useI18n } from '../i18n';
import { Spinner } from '../ui/Spinner';

/** Suspense fallback for lazy pages. */
export function PageFallback() {
  const { t } = useI18n();
  return (
    <div className="container page">
      <Spinner centered size="lg" label={t('layout.loadingPage')} />
    </div>
  );
}
