import { useDocumentTitle } from '../../lib/useDocumentTitle';
import { NotFoundState } from './components/NotFoundState';

/** Route "*": friendly 404 with links home / to the catalog. */
export default function NotFoundPage() {
  useDocumentTitle('Страница не найдена');
  return (
    <div className="container page">
      <NotFoundState
        title="Страница не найдена"
        description="Возможно, ссылка устарела или в адресе опечатка. Давайте вернёмся туда, где есть что посмотреть."
      />
    </div>
  );
}
