import type { OrderRead, OrderStatus } from '../../../api';
import { useI18n, type PlainKey } from '../../../i18n';
import { cn } from '../../../lib/cn';
import { formatDateTime } from '../../../lib/format';
import { Icon } from '../../../ui';
import styles from './OrderTimeline.module.css';

const FLOW: OrderStatus[] = ['pending', 'paid', 'shipped', 'delivered'];

type StepState = 'done' | 'current' | 'upcoming' | 'cancelled';

interface Step {
  key: string;
  label: PlainKey;
  state: StepState;
  date?: string;
}

const STATE_KEYS: Record<StepState, PlainKey> = {
  done: 'orderStatus.stepDone',
  current: 'orderStatus.stepCurrent',
  upcoming: 'orderStatus.stepUpcoming',
  cancelled: 'orderStatus.stepCancelled',
};

/** Builds the steps: pending -> paid -> shipped -> delivered, or "placed" -> "cancelled". */
function buildSteps(order: Pick<OrderRead, 'status' | 'created_at' | 'updated_at'>): Step[] {
  if (order.status === 'cancelled') {
    return [
      { key: 'created', label: 'orderStatus.created', state: 'done', date: order.created_at },
      { key: 'cancelled', label: 'orderStatus.cancelled', state: 'cancelled', date: order.updated_at },
    ];
  }
  const index = FLOW.indexOf(order.status);
  return FLOW.map((status, i) => {
    const state: StepState = i < index ? 'done' : i === index ? 'current' : 'upcoming';
    let date: string | undefined;
    if (i === 0) date = order.created_at;
    else if (i === index) date = order.updated_at;
    return { key: status, label: `orderStatus.${status}`, state, date };
  });
}

/** Simple status timeline (ordered list, current step marked with aria-current="step"). */
export function OrderTimeline({ order }: { order: OrderRead }) {
  const { t } = useI18n();
  const steps = buildSteps(order);
  return (
    <ol className={styles.timeline} aria-label={t('orderStatus.timeline')}>
      {steps.map((step) => (
        <li
          key={step.key}
          className={cn(styles.step, styles[step.state])}
          aria-current={step.state === 'current' || step.state === 'cancelled' ? 'step' : undefined}
        >
          <span className={styles.marker} aria-hidden="true">
            {step.state === 'done' ? <Icon name="check" size={14} strokeWidth={2.6} /> : null}
            {step.state === 'cancelled' ? <Icon name="close" size={14} strokeWidth={2.6} /> : null}
          </span>
          <span className={styles.text}>
            <span className={styles.label}>
              {t(step.label)}
              <span className="visually-hidden"> — {t(STATE_KEYS[step.state])}</span>
            </span>
            {step.date ? (
              <time className={styles.date} dateTime={step.date}>
                {formatDateTime(step.date)}
              </time>
            ) : null}
          </span>
        </li>
      ))}
    </ol>
  );
}
