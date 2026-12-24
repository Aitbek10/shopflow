import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { useI18n } from '../../../i18n';
import { cn } from '../../../lib/cn';
import type { ModelSlug } from '../../../lib/productModels';
import { productTransitionDone } from '../../../lib/productTransition';
import { usePrefersReducedMotion } from '../../../lib/usePrefersReducedMotion';
import { whenIdle } from '../../../lib/whenIdle';
import type { ModelAction } from '../../../three/models';
import type { ProductScene } from '../../../three/ProductScene';
import { Button, Icon, IconButton } from '../../../ui';
import styles from './ProductViewer.module.css';

const TURN = Math.PI / 4;
/** A pointer that has not moved for this long is held in place: the model stays as it was left. */
const HELD_MS = 80;

/** Button labels: [while in use, while at rest]. */
const ACTION_LABELS = {
  open: ['product.modelClose', 'product.modelOpen'],
  power: ['product.modelOff', 'product.modelOn'],
  screen: ['product.modelOff', 'product.modelOn'],
  unfold: ['product.modelFold', 'product.modelUnfold'],
} as const satisfies Record<ModelAction, readonly [string, string]>;

export interface ProductViewerProps {
  slug: ModelSlug;
  name: string;
}

/**
 * Live 3D model laid over the product picture (its parent is the positioned frame). The picture
 * stays underneath until the first frame is drawn from the same angle, and for good when the 3D
 * code cannot be loaded or the graphics context is lost.
 */
export function ProductViewer({ slug, name }: ProductViewerProps) {
  const { t } = useI18n();
  const still = usePrefersReducedMotion();
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ProductScene | null>(null);
  const pointer = useRef<{ id: number; x: number; y: number; time: number } | null>(null);
  const [action, setAction] = useState<ModelAction | null>(null);
  const [inUse, setInUse] = useState(true);
  const [touched, setTouched] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([import('../../../three/ProductScene'), productTransitionDone().then(() => whenIdle())])
      .then(([{ ProductScene: Scene }]) => {
        if (cancelled || !canvas.current) return;
        const created = new Scene({
          canvas: canvas.current,
          slug,
          still,
          onReady: () => setAction(created.action),
          onLost: () => {
            scene.current?.dispose();
            scene.current = null;
            setFailed(true);
          },
        });
        scene.current = created;
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      scene.current?.dispose();
      scene.current = null;
      // The picture is back until the next scene has drawn its first frame.
      setAction(null);
      setInUse(true);
    };
  }, [slug, still]);

  if (failed) return null;

  const onPointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    // A second finger zooms the page.
    if (event.button !== 0 || !event.isPrimary) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointer.current = { id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp };
  };
  const onPointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    const from = pointer.current;
    if (from?.id === event.pointerId) {
      scene.current?.drag(event.clientX - from.x, event.clientY - from.y, (event.timeStamp - from.time) / 1000);
      pointer.current = { id: from.id, x: event.clientX, y: event.clientY, time: event.timeStamp };
      setTouched(true);
    } else if (event.pointerType === 'mouse') {
      const box = event.currentTarget.getBoundingClientRect();
      scene.current?.look(
        ((event.clientX - box.left) / box.width) * 2 - 1,
        ((event.clientY - box.top) / box.height) * 2 - 1,
      );
    }
  };
  const onPointerEnd = (event: PointerEvent<HTMLCanvasElement>) => {
    const from = pointer.current;
    if (from?.id !== event.pointerId) return;
    pointer.current = null;
    scene.current?.release(event.timeStamp - from.time > HELD_MS);
  };
  const turn = (angle: number) => {
    setTouched(true);
    scene.current?.turn(angle);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    turn(event.key === 'ArrowLeft' ? -TURN : TURN);
  };
  const toggle = () => {
    scene.current?.setPower(!inUse);
    setInUse(!inUse);
  };

  return (
    <div
      className={cn(styles.viewer, action && styles.ready)}
      data-3d={action ? 'ready' : 'loading'}
      role="group"
      aria-label={t('product.view3d', { name })}
    >
      <canvas
        // A disposed scene leaves its canvas without a context: the next one needs a new element.
        key={`${slug}-${still}`}
        ref={canvas}
        className={styles.canvas}
        aria-hidden="true"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onPointerLeave={() => scene.current?.look(0, 0)}
      />
      {action ? (
        <div className={styles.controls} onKeyDown={onKeyDown}>
          <span className={cn(styles.hint, touched && styles.hintGone)} aria-hidden="true">
            {t('product.view3dHint')}
          </span>
          <span className={styles.buttons}>
            <Button size="sm" variant="secondary" onClick={toggle}>
              {t(ACTION_LABELS[action][inUse ? 0 : 1])}
            </Button>
            <IconButton
              size="sm"
              variant="secondary"
              label={t('product.rotateLeft')}
              icon={<Icon name="rotateLeft" size={16} />}
              onClick={() => turn(-TURN)}
            />
            <IconButton
              size="sm"
              variant="secondary"
              label={t('product.rotateRight')}
              icon={<Icon name="rotateRight" size={16} />}
              onClick={() => turn(TURN)}
            />
          </span>
        </div>
      ) : null}
    </div>
  );
}
