import type { RuNamespace } from '../../types';

/** Favorites page and the merge of guest favorites. */
export const favorites = {
  description: 'Товары, которые вы отметили сердечком. Это демо-витрина: товары вымышленные.',
  emptyTitle: 'В избранном пока пусто',
  emptyText: 'Нажимайте на сердечко у товаров в каталоге, чтобы отложить их сюда.',
  loading: 'Загружаем избранное…',
  loadError: 'Не удалось загрузить избранное',
  partialError: 'Не удалось загрузить часть товаров',
  summary: 'В избранном: {items}',
  listLabel: 'Избранные товары',
  pages: 'Страницы избранного',
  goneOne: 'Один товар больше недоступен в каталоге.',
  goneMany: '{items} больше недоступны в каталоге.',
  guestNote: 'Избранное сохранено только в этом браузере. {link}, чтобы перенести его в аккаунт.',
  guestLink: 'Войдите',
  mergeLimitTitle: 'Не всё избранное перенесено',
  mergeLimitText: 'В избранном аккаунта уже {limit} товаров — это максимум.',
  merged: 'Избранное из браузера перенесено в аккаунт: {items}',
} as const satisfies RuNamespace;
