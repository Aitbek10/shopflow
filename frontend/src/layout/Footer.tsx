import { Link } from 'react-router';
import { catalogUrl } from '../lib/catalogUrl';
import { DEMO_NOTICE, PET_PROJECT_NOTE, PROJECT_STACK } from '../lib/demo';
import { Badge } from '../ui/Badge';
import { Icon } from '../ui/Icon';
import styles from './Footer.module.css';
import { useCategories } from './useCategories';

export function Footer() {
  const { data: categories } = useCategories();
  return (
    <footer className={styles.footer}>
      <div className="container">
        <div className={styles.grid}>
          <div className={styles.brand}>
            <p className={styles.brandName}>ShopFlow</p>
            <p>{PET_PROJECT_NOTE}: витрина интернет-магазина электроники для портфолио.</p>
            <p className={styles.notice}>
              <Icon name="info" size={16} />
              <span>{DEMO_NOTICE}</span>
            </p>
            <div className={styles.stack} aria-label="Технологии">
              {PROJECT_STACK.map((t) => (
                <Badge key={t} tone="neutral">
                  {t}
                </Badge>
              ))}
            </div>
          </div>

          <nav aria-label="Каталог (подвал)">
            <p className={styles.title}>Каталог</p>
            <ul className={styles.links}>
              <li>
                <Link to="/catalog">Все товары</Link>
              </li>
              {categories?.map((c) => (
                <li key={c.id}>
                  <Link to={catalogUrl({ category: c.slug })}>{c.name}</Link>
                </li>
              ))}
            </ul>
          </nav>

          <nav aria-label="О проекте">
            <p className={styles.title}>О проекте</p>
            <ul className={styles.links}>
              <li>
                <a href="/docs" target="_blank" rel="noopener">
                  Документация API (Swagger)
                  <Icon name="externalLink" size={14} />
                  <span className="visually-hidden">(откроется в новой вкладке)</span>
                </a>
              </li>
              <li>
                <Link to="/account/orders">Мои демо-заказы</Link>
              </li>
              <li>
                <Link to="/cart">Корзина</Link>
              </li>
            </ul>
          </nav>
        </div>
      </div>
      <div className={styles.bottom}>
        <div className="container">{PET_PROJECT_NOTE}. Не является реальным магазином: ничего купить нельзя.</div>
      </div>
    </footer>
  );
}
