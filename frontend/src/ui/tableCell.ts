import styles from './Table.module.css';

/** Class names for table cells: <td className={tableCell.num}>. */
export const tableCell = {
  num: styles.num,
  actions: styles.actions,
  nowrap: styles.nowrap,
  muted: styles.muted,
  empty: styles.empty,
} as const;
