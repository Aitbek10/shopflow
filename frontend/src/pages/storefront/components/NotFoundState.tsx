import { useId } from 'react';
import { Link } from 'react-router';
import { useI18n } from '../../../i18n';
import { useCategories } from '../../../layout/useCategories';
import { catalogUrl } from '../../../lib/catalogUrl';
import { localName } from '../../../lib/localized';
import { Icon, LinkButton, type IconName } from '../../../ui';
import styles from './NotFoundState.module.css';

export interface NotFoundStateProps {
  title: string;
  description: string;
  /** Big decorative code/label above the title. Default "404". */
  code?: string;
  icon?: IconName;
  /** Heading level: h1 for whole-page states. Default h1. */
  headingAs?: 'h1' | 'h2';
}

/** Friendly "not found" block with links home / to the catalog and quick category links. */
export function NotFoundState({
  title,
  description,
  code = '404',
  icon = 'search',
  headingAs: Heading = 'h1',
}: NotFoundStateProps) {
  const { t } = useI18n();
  const { data: categories } = useCategories();
  const titleId = useId();

  return (
    <section className={styles.wrap} aria-labelledby={titleId}>
      <div className={styles.visual} aria-hidden="true">
        <span className={styles.code}>{code}</span>
        <span className={styles.icon}>
          <Icon name={icon} size={28} />
        </span>
      </div>
      <Heading id={titleId} className={styles.title}>
        {title}
      </Heading>
      <p className={styles.description}>{description}</p>
      <div className={styles.actions}>
        <LinkButton to="/catalog" iconRight={<Icon name="arrowRight" size={16} />}>
          {t('common.toCatalog')}
        </LinkButton>
        <LinkButton to="/" variant="secondary" iconLeft={<Icon name="home" size={16} />}>
          {t('common.toHome')}
        </LinkButton>
      </div>
      {categories && categories.length > 0 ? (
        <nav className={styles.suggestions} aria-label={t('home.popularCategories')}>
          <p className={styles.suggestionsTitle}>{t('home.orCategories')}</p>
          <ul role="list" className={styles.links}>
            {categories.map((c) => (
              <li key={c.id}>
                <Link to={catalogUrl({ category: c.slug })} className={styles.link}>
                  {localName(c)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
    </section>
  );
}
