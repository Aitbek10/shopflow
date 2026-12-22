import type { RuNamespace } from '../../types';

/** Admin reviews: moderation list. */
export const adminReviews = {
  description: 'Модерация отзывов, которые посетители оставили на демо-витрине.',
  filters: 'Фильтры отзывов',
  allRatings: 'Все оценки',
  stars: { one: '{count} звезда', few: '{count} звезды', many: '{count} звёзд', other: '{count} звезды' },
  hiddenProduct: '{name} (скрыт)',
  unknownProduct: 'Товар ID {id}',
  productsError: 'Не удалось загрузить список товаров.',
  loading: 'Загрузка отзывов…',
  nothingFoundText: 'Попробуйте изменить или сбросить фильтры.',
  empty: 'Отзывов пока нет',
  emptyText: 'Отзывы появятся, когда посетители оценят товары на витрине.',
  pages: 'Страницы списка отзывов',
  colReview: 'Отзыв',
  colAuthor: 'Автор',
  expand: 'Показать полностью',
  collapse: 'Свернуть',
  productInStore: '«{name}» на витрине',
  noText: 'Без текста',
  verified: 'Покупал(а) товар',
  edited: 'изменён',
  editedAt: 'Изменён {date}',
  // deleting
  deleteNamed: 'Удалить отзыв {author} о «{name}»',
  deleteText:
    'Отзыв {author} о «{name}» (оценка {rating} из 5) будет удалён без возможности восстановления, а рейтинг товара пересчитан.',
  deleted: 'Отзыв о «{name}» удалён',
} as const satisfies RuNamespace;
