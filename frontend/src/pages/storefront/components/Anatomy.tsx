import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Link } from 'react-router';
import { useI18n, type PlainKey } from '../../../i18n';
import { ANATOMY_PARTS, partAt, type AnatomyPart } from '../../../lib/anatomy';
import { productUrl } from '../../../lib/catalogUrl';
import { cn } from '../../../lib/cn';
import { usePrefersReducedMotion } from '../../../lib/usePrefersReducedMotion';
import { whenIdle } from '../../../lib/whenIdle';
import { SceneClient } from '../../../three/SceneClient';
import { canUse3D } from '../../../three/support';
import styles from './Anatomy.module.css';

const TEXTS: Record<AnatomyPart, readonly [title: PlainKey, text: PlainKey]> = {
  cushion: ['home.apartCushion', 'home.apartCushionText'],
  driver: ['home.apartDriver', 'home.apartDriverText'],
  battery: ['home.apartBattery', 'home.apartBatteryText'],
  board: ['home.apartBoard', 'home.apartBoardText'],
  shell: ['home.apartShell', 'home.apartShellText'],
};

/** How far the pinned view has travelled through its section, 0..1. */
function progressOf(section: HTMLElement, view: HTMLElement): number {
  const way = section.offsetHeight - view.offsetHeight;
  if (way <= 0) return 0;
  const top = Number.parseFloat(getComputedStyle(view).top) || 0;
  return Math.min(1, Math.max(0, (top - section.getBoundingClientRect().top) / way));
}

/**
 * Headphones that come apart and together again while the page is scrolled: the view stays on the
 * screen, the scroll position is the time line. Without 3D, or when the visitor prefers less movement,
 * it is a picture of the parts and a plain list.
 */
export function Anatomy() {
  const { t } = useI18n();
  const still = usePrefersReducedMotion();
  const section = useRef<HTMLElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const anchor = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<SceneClient<'anatomy'> | null>(null);
  const [part, setPart] = useState<number | null>(null);
  const [near, setNear] = useState(false);
  const [ready, setReady] = useState(false);
  /** Stopped later on, or never started (no graphics card behind the browser). */
  const [failed, setFailed] = useState<false | 'lost' | 'refused'>(false);
  const [supported] = useState(canUse3D);
  const live = supported && !failed && !still;
  /** Nothing would move while scrolling: no need for a long way then. */
  const plain = still || !supported || failed === 'refused';
  /** The part the captions are about; the plain version shows all of them at once. */
  const current = plain ? null : part;

  // The 3D code starts only when the visitor comes close.
  useEffect(() => {
    if (!live || !section.current) return undefined;
    const watcher = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setNear(true);
      },
      { rootMargin: '50% 0px' },
    );
    watcher.observe(section.current);
    return () => watcher.disconnect();
  }, [live]);

  useEffect(() => {
    if (!live || !near) return undefined;
    let cancelled = false;
    let drawn = false;
    const client = new SceneClient({
      name: 'anatomy',
      onReady: () => {
        drawn = true;
        setReady(true);
      },
      onLost: () => setFailed(drawn ? 'lost' : 'refused'),
    });
    void whenIdle().then(() => {
      if (cancelled || !canvas.current || !anchor.current || !section.current || !view.current) return;
      const progress = progressOf(section.current, view.current);
      client.start({ canvas: canvas.current, anchor: anchor.current, still: false, setup: { progress } });
      scene.current = client;
    });
    return () => {
      cancelled = true;
      client.dispose();
      scene.current = null;
      setReady(false);
    };
  }, [live, near]);

  useEffect(() => {
    if (plain) return undefined;
    const onScroll = () => {
      if (!section.current || !view.current) return;
      const progress = progressOf(section.current, view.current);
      setPart(partAt(progress));
      scene.current?.call('setProgress', progress);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [plain]);

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    if (event.pointerType !== 'mouse') return;
    scene.current?.call('lookAt', (event.clientX / window.innerWidth) * 2 - 1);
  };

  return (
    <section
      ref={section}
      className={cn(styles.section, plain && styles.plain)}
      aria-labelledby="apart-title"
      onPointerMove={onPointerMove}
    >
      <div ref={view} className={styles.view}>
        <div className={cn(styles.picture, ready && styles.replaced)}>
          <img
            src="/images/products/3d/bassline-700-apart.webp"
            alt=""
            width={1600}
            height={1120}
            loading="lazy"
            decoding="async"
          />
        </div>
        {live && near ? <canvas ref={canvas} className={cn(styles.canvas, ready && styles.ready)} aria-hidden="true" /> : null}
        <div className={cn('container', styles.content)}>
          <div ref={anchor} className={styles.anchor} aria-hidden="true" />
          <div className={cn(styles.heading, current !== null && styles.away)}>
            <h2 id="apart-title" className={styles.title}>
              {t('home.apartTitle')}
            </h2>
            {plain ? null : <p>{t('home.apartLead')}</p>}
            <p className={styles.note}>{t('home.apartNote')}</p>
            <Link to={productUrl('bassline-700')} className={styles.link}>
              {t('home.apartLink')}
            </Link>
          </div>
          <ul role="list" className={styles.parts}>
            {ANATOMY_PARTS.map((name, i) => (
              <li key={name} className={cn(styles.part, i === current && styles.current)}>
                <h3 className={styles.partTitle}>{t(TEXTS[name][0])}</h3>
                <p>{t(TEXTS[name][1])}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
