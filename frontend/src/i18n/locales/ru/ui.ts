import type { RuNamespace } from '../../types';

/** Default texts of the UI kit (src/ui). */
export const ui = {
  loading: 'Загрузка…',
  pleaseWait: 'Подождите…',
  optional: '(необязательно)',
  close: 'Закрыть',
  confirm: 'Подтвердить',
  loadErrorTitle: 'Не удалось загрузить данные',
  loadErrorHint: 'Попробуйте обновить страницу.',
  breadcrumbs: 'Навигационная цепочка',
  pages: 'Страницы',
  page: 'Страница {page}',
  previousPage: 'Предыдущая страница',
  previous: 'Назад',
  nextPage: 'Следующая страница',
  next: 'Вперёд',
  decreaseQuantity: 'Уменьшить количество',
  increaseQuantity: 'Увеличить количество',
  ratingLabel: 'Оценка {rating} из 5',
  notifications: 'Уведомления',
  closeNotification: 'Закрыть уведомление',
} as const satisfies RuNamespace;
