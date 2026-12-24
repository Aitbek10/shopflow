import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { Link } from 'react-router';
import { catalogApi } from '../../../api';
import { useI18n, type PlainKey } from '../../../i18n';
import { productUrl } from '../../../lib/catalogUrl';
import { cn } from '../../../lib/cn';
import { modelRenderUrl, type ModelSlug } from '../../../lib/productModels';
import type { ProductVisualKind } from '../../../lib/productVisual';
import { queryKeys } from '../../../lib/queryKeys';
import { subscribeTheme } from '../../../lib/theme';
import { usePrefersReducedMotion } from '../../../lib/usePrefersReducedMotion';
import { whenIdle } from '../../../lib/whenIdle';
import type { ShowcaseScene } from '../../../three/ShowcaseScene';
import { canUse3D } from '../../../three/support';
import { Badge, Icon, IconButton, LinkButton, Price } from '../../../ui';
import styles from './Hero.module.css';

interface Exhibit {
  slug: ModelSlug;
  kind: Exclude<ProductVisualKind, 'other'>;
  label: PlainKey;
}

const EXHIBITS: readonly Exhibit[] = [
  { slug: 'vega-pro-16', kind: 'laptops', label: 'home.showcaseLaptop' },
  { slug: 'bassline-700', kind: 'audio', label: 'home.showcaseHeadphones' },
  { slug: 'nova-x-128gb', kind: 'smartphones', label: 'home.showcasePhone' },
  { slug: 'lumi-e27', kind: 'smart-home', label: 'home.showcaseBulb' },
  { slug: 'wave-tws', kind: 'audio', label: 'home.showcaseEarbuds' },
];

const KIND_CLASS: Record<Exhibit['kind'], string> = {
  smartphones: styles.smartphones,
  laptops: styles.laptops,
  audio: styles.audio,
  'smart-home': styles.smartHome,
};

/** Time each product stays in front while the showcase changes them by itself. */
const DWELL_MS = 6000;
/** A pointer that has not moved for this long is held in place, not flicked. */
const HELD_MS = 80;
const PRODUCT_STALE_MS = 5 * 60 * 1000;

function useShowcaseProduct(slug: ModelSlug, next: ModelSlug) {
  const client = useQueryClient();
  const options = (wanted: ModelSlug) => ({
    queryKey: queryKeys.products.bySlug(wanted),
    queryFn: ({ signal }: { signal: AbortSignal }) => catalogApi.getProductBySlug(wanted, signal),
    staleTime: PRODUCT_STALE_MS,
    retry: false,
  });
  const { data } = useQuery(options(slug));
  // The caption of the next product is ready before its turn comes.
  useEffect(() => {
    if (data) void client.prefetchQuery(options(next));
  }, [client, data, next]);
  return data;
}

/**
 * Home page opening: the headline and a ring of 3D products. The one in front comes to life (the
 * laptop opens, the bulb lights up) and tints the whole backdrop. Without 3D the same layout shows
 * the rendered pictures.
 */
export function Hero() {
  const { t, rich } = useI18n();
  const still = usePrefersReducedMotion();
  const [index, setIndex] = useState(0);
  /** Off after the pause button: nothing moves by itself. */
  const [moving, setMoving] = useState(true);
  /** The visitor has picked a product: it stays in front. */
  const [chosen, setChosen] = useState(false);
  const [state, setState] = useState<'picture' | 'live'>('picture');
  const [supported] = useState(canUse3D);
  const hero = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const anchor = useRef<HTMLDivElement>(null);
  const scene = useRef<ShowcaseScene | null>(null);
  const shown = useRef(0);
  // Products do not change while the visitor points at them, is among them with the keyboard or drags them.
  const hovered = useRef(false);
  const focused = useRef(false);
  const press = useRef<{ id: number; startX: number; x: number; time: number; speed: number } | null>(null);

  const active = EXHIBITS[index];
  const product = useShowcaseProduct(active.slug, EXHIBITS[(index + 1) % EXHIBITS.length].slug);
  const [failed, setFailed] = useState(false);
  const live = supported && !failed;

  const backdrop = useCallback(
    () => (hero.current ? getComputedStyle(hero.current).getPropertyValue('--stage-to').trim() : ''),
    [],
  );

  useEffect(() => {
    shown.current = index;
  }, [index]);

  // ----- the 3D scene -----
  useEffect(() => {
    if (!live) return undefined;
    let cancelled = false;
    void Promise.all([import('../../../three/ShowcaseScene'), whenIdle()])
      .then(([{ ShowcaseScene: Scene }]) => {
        if (cancelled || !canvas.current || !anchor.current) return;
        scene.current = new Scene({
          canvas: canvas.current,
          anchor: anchor.current,
          slugs: EXHIBITS.map((exhibit) => exhibit.slug),
          initial: shown.current,
          still,
          backdrop: backdrop(),
          onReady: () => setState('live'),
          onLost: () => setFailed(true),
          onSelect: (picked) => {
            setChosen(true);
            setIndex(picked);
          },
        });
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      scene.current?.dispose();
      scene.current = null;
      setState('picture');
    };
  }, [live, still, backdrop]);

  useEffect(() => {
    scene.current?.select(index);
    scene.current?.setBackdrop(backdrop());
  }, [index, state, backdrop]);

  useEffect(() => {
    scene.current?.setCalm(!moving);
  }, [moving, state]);

  // The colours of the backdrop follow the light or dark theme.
  useEffect(() => subscribeTheme(() => scene.current?.setBackdrop(backdrop(), true)), [backdrop]);

  useEffect(() => {
    if (!live) return undefined;
    const onScroll = () => {
      const box = hero.current?.getBoundingClientRect();
      if (box) scene.current?.setScroll(-box.top / box.height);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [live]);

  // ----- changing products by itself -----
  const rotating = moving && !chosen && !still;
  useEffect(() => {
    if (!rotating) return undefined;
    const timer = setInterval(() => {
      const box = hero.current?.getBoundingClientRect();
      // Not where nobody sees it either.
      if (hovered.current || focused.current || press.current || document.hidden || !box || box.bottom < 80) return;
      setIndex((current) => (current + 1) % EXHIBITS.length);
    }, DWELL_MS);
    return () => clearInterval(timer);
  }, [rotating, index]);

  const choose = (picked: number) => {
    setChosen(true);
    setIndex(picked);
  };

  // Without 3D the only movement is the change of products, and a choice has already ended it.
  const inMotion = moving && (state === 'live' || !chosen);
  const toggleMotion = () => {
    setMoving(!inMotion);
    if (inMotion) return;
    setChosen(false);
    // Asked for: it goes on although the pointer or the focus is still on the button.
    hovered.current = false;
    focused.current = false;
  };

  // ----- pointer -----
  const onHeroMove = (event: PointerEvent<HTMLElement>) => {
    if (event.pointerType !== 'mouse') return;
    const box = event.currentTarget.getBoundingClientRect();
    scene.current?.lookAt(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      ((event.clientY - box.top) / box.height) * 2 - 1,
    );
  };
  const onDown = (event: PointerEvent<HTMLCanvasElement>) => {
    // A second finger zooms the page.
    if (event.button !== 0 || !event.isPrimary) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const { clientX: x, timeStamp: time } = event;
    press.current = { id: event.pointerId, startX: x, x, time, speed: 0 };
  };
  const onMove = (event: PointerEvent<HTMLCanvasElement>) => {
    const from = press.current;
    if (from?.id !== event.pointerId) return;
    if (Math.abs(event.clientX - from.startX) < 6 && from.x === from.startX) return;
    const dx = event.clientX - from.x;
    const dt = (event.timeStamp - from.time) / 1000;
    scene.current?.drag(dx);
    press.current = {
      ...from,
      x: event.clientX,
      time: event.timeStamp,
      speed: dt > 0 ? from.speed * 0.5 + (dx / dt) * 0.5 : from.speed,
    };
  };
  const onUp = (event: PointerEvent<HTMLCanvasElement>) => {
    const from = press.current;
    if (from?.id !== event.pointerId) return;
    press.current = null;
    if (from.x !== from.startX) {
      // No flick when the pointer had already stopped.
      const flicked = event.type === 'pointerup' && event.timeStamp - from.time < HELD_MS;
      scene.current?.release(flicked ? from.speed : 0);
    } else if (event.type === 'pointerup') {
      const box = event.currentTarget.getBoundingClientRect();
      scene.current?.pick(event.clientX - box.left, event.clientY - box.top);
    }
  };

  return (
    <section
      ref={hero}
      className={cn(styles.hero, KIND_CLASS[active.kind], state === 'live' && styles.live)}
      aria-labelledby="home-title"
      onPointerMove={onHeroMove}
    >
      {live ? (
        <canvas
          // A disposed scene leaves its canvas without a context: the next one needs a new element.
          key={String(still)}
          ref={canvas}
          className={styles.canvas}
          aria-hidden="true"
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
        />
      ) : null}

      <div className={cn('container', styles.grid)}>
        <div className={styles.headline}>
          <Badge tone="amber" size="md" dot>
            {t('home.heroBadge')}
          </Badge>
          <h1 id="home-title" className={styles.title}>
            {rich('home.heroTitle', { accent: <span className={styles.accent}>{t('home.heroAccent')}</span> })}
          </h1>
        </div>

        <div className={styles.stage}>
          <div ref={anchor} className={styles.focus} aria-hidden="true">
            <img
              key={active.slug}
              className={styles.picture}
              src={modelRenderUrl(active.slug)}
              alt=""
              width={800}
              height={800}
              decoding="async"
              fetchPriority="high"
            />
          </div>
          <div
            className={styles.panel}
            role="group"
            aria-label={t('home.showcase')}
            onPointerEnter={(event) => {
              hovered.current = event.pointerType === 'mouse';
            }}
            onPointerLeave={() => {
              hovered.current = false;
            }}
            onFocus={(event) => {
              // Not after a tap, which leaves the focus behind on some phones.
              focused.current = event.target.matches(':focus-visible');
            }}
            onBlur={() => {
              focused.current = false;
            }}
          >
            <div className={styles.caption}>
              {product ? (
                <Link key={product.id} to={productUrl(product.slug)} className={styles.captionLink}>
                  <span className={styles.captionName}>{product.name}</span>
                  <span className={styles.captionPrice}>
                    <Price value={product.price} size="md" />
                    <Icon name="arrowRight" size={16} />
                  </span>
                </Link>
              ) : null}
            </div>
            <div className={styles.picker}>
              {EXHIBITS.map((exhibit, i) => (
                <button
                  key={exhibit.slug}
                  type="button"
                  className={cn(styles.thumb, KIND_CLASS[exhibit.kind])}
                  aria-label={t('home.showcaseShow', { name: t(exhibit.label) })}
                  aria-pressed={i === index}
                  onClick={() => choose(i)}
                >
                  <img src={modelRenderUrl(exhibit.slug)} alt="" width={56} height={56} decoding="async" />
                </button>
              ))}
              {still ? null : (
                <IconButton
                  variant="ghost"
                  label={t(inMotion ? 'home.showcasePause' : 'home.showcasePlay')}
                  icon={<Icon name={inMotion ? 'pause' : 'play'} size={18} />}
                  onClick={toggleMotion}
                />
              )}
            </div>
          </div>
        </div>

        <div className={styles.intro}>
          <p className={styles.lead}>{t('home.heroLead')}</p>
          <div className={styles.actions}>
            <LinkButton to="/catalog" size="lg" iconRight={<Icon name="arrowRight" size={18} />}>
              {t('common.goToCatalog')}
            </LinkButton>
            <a href="#about" className={styles.about}>
              {t('home.heroAbout')}
              <Icon name="chevronDown" size={16} />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
