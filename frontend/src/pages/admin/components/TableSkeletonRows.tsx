import { Skeleton } from '../../../ui';

/** Placeholder rows for an admin table while the first page loads (decorative). */
export function TableSkeletonRows({ rows = 6, columns }: { rows?: number; columns: number }) {
  return (
    <>
      {Array.from({ length: rows }, (_, r) => (
        <tr key={r} aria-hidden="true">
          {Array.from({ length: columns }, (_, c) => (
            <td key={c}>
              <Skeleton variant="text" width={c === 0 ? '85%' : '55%'} />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}
