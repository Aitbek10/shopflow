import type { RuNamespace } from '../../types';

/** Admin users: list, blocking, admin rights. */
export const adminUsers = {
  description: 'Учётные записи демо-проекта: блокировка и права администратора.',
  selfHint:
    'Свою учётную запись нельзя заблокировать или лишить прав администратора — так вы не потеряете доступ к админ-панели.',
  selfLocked: 'Свою учётную запись изменить нельзя',
  loading: 'Загрузка пользователей…',
  loadError: 'Не удалось загрузить пользователей',
  emptyPageText: 'Вернитесь на первую страницу списка.',
  empty: 'Пользователей пока нет',
  pages: 'Страницы списка пользователей',
  colRegistered: 'Регистрация',
  colActive: 'Активен',
  colAdmin: 'Администратор',
  you: 'Вы',
  blocked: 'Заблокирован',
  activeSwitch: 'Учётная запись активна: {email}',
  adminSwitch: 'Права администратора: {email}',
  // confirmations
  blockTitle: 'Заблокировать пользователя?',
  blockText:
    '{email} не сможет войти в аккаунт и оформлять демо-заказы. Его заказы сохранятся, разблокировать можно в любой момент.',
  block: 'Заблокировать',
  grantTitle: 'Выдать права администратора?',
  grantText: '{email} получит доступ к админ-панели: товарам, категориям, заказам и пользователям.',
  grant: 'Выдать права',
  revokeTitle: 'Снять права администратора?',
  revokeText: '{email} потеряет доступ к админ-панели.',
  revoke: 'Снять права',
  // results
  unblockedDone: '{email} разблокирован',
  blockedDone: '{email} заблокирован',
  grantedDone: '{email} теперь администратор',
  revokedDone: '{email} больше не администратор',
} as const satisfies RuNamespace;
