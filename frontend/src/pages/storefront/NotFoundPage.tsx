import { useI18n } from '../../i18n';
import { useDocumentTitle } from '../../lib/useDocumentTitle';
import { NotFoundState } from './components/NotFoundState';

/** Route "*": friendly 404 with links home / to the catalog. */
export default function NotFoundPage() {
  const { t } = useI18n();
  useDocumentTitle(t('home.notFoundTitle'));
  return (
    <div className="container page">
      <NotFoundState title={t('home.notFoundTitle')} description={t('home.notFoundText')} />
    </div>
  );
}
