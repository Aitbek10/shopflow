import { useI18n } from '../../../i18n/admin';
import { Icon } from '../../../ui';
import styles from './ReadOnlyFormNote.module.css';

/** Visible hint next to the save button of an admin form opened by the read-only demo admin. */
export function ReadOnlyFormNote({ id }: { id?: string }) {
  const { t } = useI18n();
  return (
    <p id={id} className={styles.note}>
      <Icon name="info" size={16} />
      <span>{t('demo.adminFormNote')}</span>
    </p>
  );
}
