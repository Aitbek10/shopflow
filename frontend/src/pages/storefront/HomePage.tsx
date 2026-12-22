import { useQuery } from '@tanstack/react-query';
import { useId } from 'react';
import { Link } from 'react-router';
import { catalogApi } from '../../api';
import type { ProductListParams } from '../../api/types';
import { useAuth } from '../../auth/AuthContext';
import { DemoLoginActions } from '../../auth/DemoLoginActions';
import { useI18n } from '../../i18n';
import { useCategories } from '../../layout/useCategories';
import { catalogUrl } from '../../lib/catalogUrl';
import { cn } from '../../lib/cn';
import { PROJECT_FEATURES, PROJECT_STACK } from '../../lib/demo';
import { queryKeys } from '../../lib/queryKeys';
import { useDocumentTitle } from '../../lib/useDocumentTitle';
import { Badge, EmptyState, ErrorState, Icon, LinkButton } from '../../ui';
import { CategoryTile, CategoryTileSkeleton } from './components/CategoryTile';
import { CATEGORY_ICONS } from './components/categoryVisual';
import { ProductGrid, ProductGridSkeleton } from './components/ProductGrid';
import { RecentlyViewedSection } from './components/RecentlyViewedSection';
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
  const { t, rich } = useI18n();
  return (
    <section className={styles.hero} aria-labelledby="home-title">
      <div className={styles.heroText}>
        <Badge tone="amber" size="md" dot>
          {t('home.heroBadge')}
        </Badge>
        <h1 id="home-title" className={styles.heroTitle}>
          {rich('home.heroTitle', { accent: <span className={styles.heroAccent}>{t('home.heroAccent')}</span> })}
        </h1>
        <p className={styles.heroLead}>{t('home.heroLead')}</p>
        <div className={styles.heroActions}>
          <LinkButton to="/catalog" size="lg" iconRight={<Icon name="arrowRight" size={18} />}>
            {t('common.goToCatalog')}
          </LinkButton>
          <a href="#about" className={styles.heroLink}>
            {t('home.heroAbout')}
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
  const { t } = useI18n();
  const headingId = useId();
  const { data, isPending, isError, error, refetch, isFetching } = useCategories();

  let content;
  if (isPending) {
    content = (
      <>
        <p role="status" className="visually-hidden">
          {t('home.loadingCategories')}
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
        title={t('home.categoriesError')}
        error={error}
        onRetry={() => void refetch()}
        retrying={isFetching}
      />
    );
  } else if (data.length === 0) {
    content = <EmptyState compact headingAs="h3" icon="tag" title={t('home.noCategories')} />;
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
      <SectionHeader id={headingId} title={t('common.categories')} link={{ to: '/catalog', label: t('common.allProducts') }} />
      {content}
    </section>
  );
}

function NewProducts() {
  const { t } = useI18n();
  const headingId = useId();
  const { data, isPending, isError, error, refetch, isFetching } = useQuery({
    queryKey: queryKeys.products.list(NEW_PRODUCTS_PARAMS),
    queryFn: ({ signal }) => catalogApi.listProducts(NEW_PRODUCTS_PARAMS, signal),
  });

  let content;
  if (isPending) {
    content = <ProductGridSkeleton count={8} variant="wide" label={t('home.loadingNew')} />;
  } else if (isError) {
    content = (
      <ErrorState
        compact
        headingAs="h3"
        title={t('home.newError')}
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
        title={t('home.noProducts')}
        description={t('home.noProductsText')}
      />
    );
  } else {
    content = <ProductGrid products={data.items} variant="wide" label={t('home.newProducts')} />;
  }

  return (
    <section className={styles.section} aria-labelledby={headingId}>
      <SectionHeader
        id={headingId}
        title={t('home.newProducts')}
        link={{ to: catalogUrl({ sort: 'newest' }), label: t('home.wholeCatalog') }}
      />
      {content}
    </section>
  );
}

function AboutProject() {
  const { t } = useI18n();
  const { status } = useAuth();
  return (
    <section id="about" className={styles.about} aria-labelledby="about-title">
      <div className={styles.aboutIntro}>
        <h2 id="about-title" className={styles.sectionTitle}>
          {t('common.aboutProject')}
        </h2>
        <p className={styles.aboutLead}>{t('home.aboutLead', { note: t('demo.petProject') })}</p>
      </div>

      {/* One-click demo access for visitors who are not logged in yet. */}
      {status === 'anonymous' ? (
        <DemoLoginActions
          variant="plain"
          headingAs="h3"
          title={t('demo.homeLoginTitle')}
          description={t('demo.homeLoginText')}
          className={styles.demoLogin}
        />
      ) : null}

      <ul role="list" className={styles.features}>
        {PROJECT_FEATURES.map((feature) => (
          <li key={feature.title} className={styles.feature}>
            <span className={styles.featureIcon} aria-hidden="true">
              <Icon name={feature.icon} size={22} />
            </span>
            <h3 className={styles.featureTitle}>{t(feature.title)}</h3>
            <p className={styles.featureText}>{t(feature.text)}</p>
          </li>
        ))}
      </ul>

      <div className={styles.stack}>
        <span className={styles.stackLabel}>
          <Icon name="code" size={18} />
          {t('home.stack')}
        </span>
        <ul role="list" className={styles.stackList} aria-label={t('home.stackLabel')}>
          {PROJECT_STACK.map((tech) => (
            <li key={tech}>
              <Badge tone="teal" size="md">
                {tech}
              </Badge>
            </li>
          ))}
        </ul>
        <a className={styles.docsLink} href="/docs" target="_blank" rel="noreferrer">
          {t('common.apiDocs')}
          <Icon name="externalLink" size={16} />
          <span className="visually-hidden"> {t('common.opensInNewTab')}</span>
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
      <RecentlyViewedSection className={styles.section} titleClassName={styles.sectionTitle} />
      <AboutProject />
    </div>
  );
}
