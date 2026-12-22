import type { TranslationOf } from '../../types';
import type { adminUsers as ru } from '../ru/adminUsers';

export const adminUsers: TranslationOf<typeof ru> = {
  description: 'Accounts of the demo project: blocking and administrator rights.',
  selfHint:
    'You cannot block your own account or revoke its administrator rights, so you will not lose access to the admin panel.',
  selfLocked: 'You cannot change your own account',
  loading: 'Loading users…',
  loadError: 'Could not load the users',
  emptyPageText: 'Go back to the first page of the list.',
  empty: 'No users yet',
  pages: 'User list pages',
  colRegistered: 'Registered',
  colActive: 'Active',
  colAdmin: 'Administrator',
  you: 'You',
  blocked: 'Blocked',
  activeSwitch: 'Account is active: {email}',
  adminSwitch: 'Administrator rights: {email}',
  // confirmations
  blockTitle: 'Block this user?',
  blockText:
    '{email} will not be able to log in or place demo orders. Their orders are kept, and you can unblock the account at any time.',
  block: 'Block',
  grantTitle: 'Grant administrator rights?',
  grantText: '{email} will get access to the admin panel: products, categories, orders and users.',
  grant: 'Grant rights',
  revokeTitle: 'Revoke administrator rights?',
  revokeText: '{email} will lose access to the admin panel.',
  revoke: 'Revoke rights',
  // results
  unblockedDone: '{email} is unblocked',
  blockedDone: '{email} is blocked',
  grantedDone: '{email} is now an administrator',
  revokedDone: '{email} is no longer an administrator',
};
