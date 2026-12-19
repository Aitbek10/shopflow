import { Fragment } from 'react';
import styles from './Highlight.module.css';

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export interface HighlightProps {
  text: string;
  /** Search query; every case-insensitive occurrence is wrapped in <mark>. */
  query?: string | null;
}

/** Renders `text` with the search query highlighted (plain React nodes, no HTML injection). */
export function Highlight({ text, query }: HighlightProps) {
  const needle = query?.trim();
  if (!needle) return <>{text}</>;
  const parts = text.split(new RegExp(`(${escapeRegExp(needle)})`, 'gi'));
  if (parts.length === 1) return <>{text}</>;
  // split() with a capturing group puts the matches at odd indexes.
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <mark key={i} className={styles.mark}>
            {part}
          </mark>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        ),
      )}
    </>
  );
}
