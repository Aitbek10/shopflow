import { Link } from 'react-router';
import { useI18n } from '../i18n';
import { catalogUrl } from '../lib/catalogUrl';
import { PROJECT_STACK } from '../lib/demo';
import { Badge } from '../ui/Badge';
import { Icon } from '../ui/Icon';
import { localName } from '../lib/localized';
import styles from './Footer.module.css';
import { useCategories } from './useCategories';

export function Footer() {
  const { t } = useI18n();
  const { data: categories } = useCategories();
  return (
    <footer className={styles.footer}>
      <div className="container">
        <div className={styles.grid}>
          <div className={styles.brand}>
            <p className={styles.brandName}>ShopFlow</p>
            <p>{t('layout.footerAbout', { note: t('demo.petProject') })}</p>
            <p className={styles.notice}>
              <Icon name="info" size={16} />
              <span>{t('demo.notice')}</span>
            </p>
            <div className={styles.stack} aria-label={t('layout.technologies')}>
              {PROJECT_STACK.map((tech) => (
                <Badge key={tech} tone="neutral">
                  {tech}
                </Badge>
              ))}
            </div>
          </div>

          <nav aria-label={t('layout.footerCatalog')}>
            <p className={styles.title}>{t('common.catalog')}</p>
            <ul className={styles.links}>
              <li>
                <Link to="/catalog">{t('common.allProducts')}</Link>
              </li>
              {categories?.map((c) => (
                <li key={c.id}>
                  <Link to={catalogUrl({ category: c.slug })}>{localName(c)}</Link>
                </li>
              ))}
            </ul>
          </nav>

          <nav aria-label={t('common.aboutProject')}>
            <p className={styles.title}>{t('common.aboutProject')}</p>
            <ul className={styles.links}>
              <li>
                <a href="/docs" target="_blank" rel="noopener">
                  {t('common.apiDocs')}
                  <Icon name="externalLink" size={14} />
                  <span className="visually-hidden">{t('common.opensInNewTab')}</span>
                </a>
              </li>
              <li>
                <Link to="/account/orders">{t('layout.myDemoOrders')}</Link>
              </li>
              <li>
                <Link to="/cart">{t('common.cart')}</Link>
              </li>
            </ul>
          </nav>
        </div>
      </div>
      <div className={styles.bottom}>
        <div className="container">{t('layout.footerBottom', { note: t('demo.petProject') })}</div>
      </div>
    </footer>
  );
}
