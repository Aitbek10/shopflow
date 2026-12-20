import { useQuery } from '@tanstack/react-query';
import { useId } from 'react';
import { Link } from 'react-router';
import { catalogApi } from '../../api';
import type { ProductListParams } from '../../api/types';
import { useCategories } from '../../layout/useCategories';
import { catalogUrl } from '../../lib/catalogUrl';
import { cn } from '../../lib/cn';
import { PET_PROJECT_NOTE, PROJECT_FEATURES, PROJECT_STACK } from '../../lib/demo';
import { queryKeys } from '../../lib/queryKeys';
import { useDocumentTitle } from '../../lib/useDocumentTitle';
import { Badge, EmptyState, ErrorState, Icon, LinkButton } from '../../ui';
import { CategoryTile, CategoryTileSkeleton } from './components/CategoryTile';
import { CATEGORY_ICONS } from './components/categoryVisual';
import { ProductGrid, ProductGridSkeleton } from './components/ProductGrid';
import styles from './HomePage.module.css';

const NEW_PRODUCTS_PARAMS: ProductListParams = { sort: 'newest', limit: 8 };

/** Decorative demo art in the hero (the category icon stays underneath as a fallback). */
const HERO_ART = [
  { src: '/images/products/nova-x-128gb.svg', icon: CATEGORY_ICONS.smartphones, className: styles.artSmartphones },
  { src: '/images/products/vega-14.svg', icon: CATEGORY_ICONS.laptops, className: styles.artLaptops },
  { src: '/images/products/bassline-700.svg', icon: CATEGORY_ICONS.audio, className: styles.artAudio },
  { src: '/images/products/lumi-e27.svg', icon: CATEGORY_ICONS['smart-home'], className: styles.artSmartHome },
];

function Hero() {
  return (
    <section className={styles.hero} aria-labelledby="home-title">
      <div className={styles.heroText}>
        <Badge tone="amber" size="md" dot>
          Демо-витрина · pet-проект
        </Badge>
        <h1 id="home-title" className={styles.heroTitle}>
          Электроника, которую <span className={styles.heroAccent}>приятно выбирать</span>
        </h1>
        <p className={styles.heroLead}>
          Смартфоны, ноутбуки, аудио и умный дом в учебном интернет-магазине ShopFlow. Товары вымышленные: каталог,
          корзина и оформление заказа работают по-настоящему, но ничего не продаётся и не доставляется.
        </p>
        <div className={styles.heroActions}>
          <LinkButton to="/catalog" size="lg" iconRight={<Icon name="arrowRight" size={18} />}>
            Перейти в каталог
          </LinkButton>
          <a href="#about" className={styles.heroLink}>
            Что внутри проекта
            <Icon name="chevronDown" size={16} />
          </a>
        </div>
      </div>
      <div className={styles.heroArt} aria-hidden="true">
        {HERO_ART.map((art) => (
          <span key={art.src} className={cn(styles.artTile, art.className)}>
            <Icon name={art.icon} size={46} strokeWidth={1.4} />
            <img className={styles.artImage} src={art.src} alt="" width={400} height={400} decoding="async" />
          </span>
        ))}
      </div>
    </section>
  );
}

function SectionHeader({ id, title, link }: { id: string; title: string; link?: { to: string; label: string } }) {
  return (
    <div className={styles.sectionHeader}>
      <h2 id={id} className={styles.sectionTitle}>
        {title}
      </h2>
      {link ? (
        <Link to={link.to} className={styles.sectionLink}>
          {link.label}
          <Icon name="arrowRight" size={16} />
        </Link>
      ) : null}
    </div>
  );
}

function Categories() {
  const headingId = useId();
  const { data, isPending, isError, error, refetch, isFetching } = useCategories();

  let content;
  if (isPending) {
    content = (
      <>
        <p role="status" className="visually-hidden">
          Загружаем категории…
        </p>
        <ul role="list" className={styles.categoryGrid} aria-hidden="true">
          {Array.from({ length: 4 }, (_, i) => (
            <li key={i}>
              <CategoryTileSkeleton />
            </li>
          ))}
        </ul>
      </>
    );
  } else if (isError) {
    content = (
      <ErrorState
        compact
        headingAs="h3"
        title="Не удалось загрузить категории"
        error={error}
        onRetry={() => void refetch()}
        retrying={isFetching}
      />
    );
  } else if (data.length === 0) {
    content = <EmptyState compact headingAs="h3" icon="tag" title="Категорий пока нет" />;
  } else {
    content = (
      <ul role="list" className={styles.categoryGrid}>
        {data.map((category) => (
          <li key={category.id}>
            <CategoryTile category={category} />
          </li>
        ))}
      </ul>
    );
  }

  return (
    <section className={styles.section} aria-labelledby={headingId}>
      <SectionHeader id={headingId} title="Категории" link={{ to: '/catalog', label: 'Все товары' }} />
      {content}
    </section>
  );
}

function NewProducts() {
  const headingId = useId();
  const { data, isPending, isError, error, refetch, isFetching } = useQuery({
    queryKey: queryKeys.products.list(NEW_PRODUCTS_PARAMS),
    queryFn: ({ signal }) => catalogApi.listProducts(NEW_PRODUCTS_PARAMS, signal),
  });

  let content;
  if (isPending) {
    content = <ProductGridSkeleton count={8} variant="wide" label="Загружаем новинки…" />;
  } else if (isError) {
    content = (
      <ErrorState
        compact
        headingAs="h3"
        title="Не удалось загрузить новинки"
        error={error}
        onRetry={() => void refetch()}
        retrying={isFetching}
      />
    );
  } else if (data.items.length === 0) {
    content = (
      <EmptyState
        compact
        headingAs="h3"
        icon="box"
        title="Товаров пока нет"
        description="Администратор демо-проекта ещё не добавил товары."
      />
    );
  } else {
    content = <ProductGrid products={data.items} variant="wide" label="Новинки" />;
  }

  return (
    <section className={styles.section} aria-labelledby={headingId}>
      <SectionHeader id={headingId} title="Новинки" link={{ to: catalogUrl({ sort: 'newest' }), label: 'Весь каталог' }} />
      {content}
    </section>
  );
}

function AboutProject() {
  return (
    <section id="about" className={styles.about} aria-labelledby="about-title">
      <div className={styles.aboutIntro}>
        <h2 id="about-title" className={styles.sectionTitle}>
          О проекте
        </h2>
        <p className={styles.aboutLead}>
          {PET_PROJECT_NOTE} для портфолио. Магазин ненастоящий: товары и цены вымышленные, заказы не выполняются,
          оплата не принимается. Зато всё, что обычно скрыто за витриной, работает как в реальном проекте.
        </p>
      </div>

      <ul role="list" className={styles.features}>
        {PROJECT_FEATURES.map((feature) => (
          <li key={feature.title} className={styles.feature}>
            <span className={styles.featureIcon} aria-hidden="true">
              <Icon name={feature.icon} size={22} />
            </span>
            <h3 className={styles.featureTitle}>{feature.title}</h3>
            <p className={styles.featureText}>{feature.text}</p>
          </li>
        ))}
      </ul>

      <div className={styles.stack}>
        <span className={styles.stackLabel}>
          <Icon name="code" size={18} />
          Стек:
        </span>
        <ul role="list" className={styles.stackList} aria-label="Технологии проекта">
          {PROJECT_STACK.map((tech) => (
            <li key={tech}>
              <Badge tone="teal" size="md">
                {tech}
              </Badge>
            </li>
          ))}
        </ul>
        <a className={styles.docsLink} href="/docs" target="_blank" rel="noreferrer">
          Документация API (Swagger)
          <Icon name="externalLink" size={16} />
          <span className="visually-hidden"> (откроется в новой вкладке)</span>
        </a>
      </div>
    </section>
  );
}

export default function HomePage() {
  useDocumentTitle(null);
  return (
    <div className={cn('container page', styles.page)}>
      <Hero />
      <Categories />
      <NewProducts />
      <AboutProject />
    </div>
  );
}
