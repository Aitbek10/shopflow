import { Spinner } from '../ui/Spinner';

/** Suspense fallback for lazy pages. */
export function PageFallback() {
  return (
    <div className="container page">
      <Spinner centered size="lg" label="Загружаем страницу…" />
    </div>
  );
}
