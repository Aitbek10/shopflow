import type { MouseEvent } from 'react';
import { useAuth } from '../../../auth/AuthContext';
import { useI18n } from '../../../i18n/admin';
import { DEMO_ADMIN_NOTICE_ID } from '../../../lib/demo';

/**
 * Props that make a mutating button inert for the read-only demo admin while keeping it focusable
 * and explained: aria-disabled, a tooltip and aria-describedby pointing to the admin notice.
 * Spread them AFTER the button's own onClick: the click is swallowed (a submit button does not submit).
 */
export interface LockProps {
  'aria-disabled'?: true;
  'aria-describedby'?: string;
  title?: string;
  onClick?: (event: MouseEvent<HTMLElement>) => void;
}

/** Everything but the tooltip, which depends on the language. */
const LOCKED: LockProps = {
  'aria-disabled': true,
  'aria-describedby': DEMO_ADMIN_NOTICE_ID,
  onClick: (event) => event.preventDefault(),
};

const UNLOCKED: LockProps = {};

export interface AdminReadOnly {
  /** The current user is the shared read-only demo admin: every change is refused. */
  readOnly: boolean;
  /** Spread on mutating buttons (empty for real admins). */
  lock: LockProps;
  /** For native controls that change data right away (switches, selects): disable them instead. */
  disabledProps: { disabled?: true; title?: string; 'aria-describedby'?: string };
}

export function useAdminReadOnly(): AdminReadOnly {
  const { t } = useI18n();
  const { isDemoAdmin } = useAuth();
  const title = t('demo.adminLockedTitle');
  return {
    readOnly: isDemoAdmin,
    lock: isDemoAdmin ? { ...LOCKED, title } : UNLOCKED,
    disabledProps: isDemoAdmin
      ? { disabled: true, title, 'aria-describedby': DEMO_ADMIN_NOTICE_ID }
      : {},
  };
}
