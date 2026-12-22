import type { RuNamespace } from '../../types';

/** Admin orders: list, filters, order details, changing the status. */
export const adminOrders = {
  description: 'Демо-заказы всех покупателей: оплата и доставка не выполняются, статус меняется вручную.',
  listTitle: 'Список заказов',
  loading: 'Загрузка заказов…',
  pages: 'Страницы списка заказов',
  // filter by customer
  customerFilter: 'Фильтр по покупателю',
  customerId: 'ID покупателя',
  customerIdPlaceholder: 'Например, 2',
  customerIdInvalid: 'Введите ID пользователя — целое число больше нуля.',
  customerIdApply: 'Показать заказы покупателя',
  customerChip: 'Покупатель: {customer}',
  resetCustomer: 'Сбросить фильтр по покупателю',
  // empty list
  nothingFound: 'Заказов не найдено',
  nothingFoundText: 'С такими фильтрами заказов нет. Попробуйте другой статус или сбросьте фильтры.',
  emptyText: 'Демо-заказы появятся здесь, когда покупатели оформят их на витрине.',
  // table
  colItems: 'Товаров',
  unknownCustomer: 'Пользователь ID {id}',
  ordersOf: 'Показать заказы покупателя {customer}',
  ordersOfTitle: 'Показать все заказы этого покупателя',
  details: 'Детали',
  detailsOf: 'Детали заказа {number}',
  // details
  data: 'Данные заказа',
  address: 'Адрес (демо)',
  noComment: 'нет',
  created: 'Создан',
  deletedItem: 'удалён',
  deletedItemTitle: 'Товар удалён из каталога, название и цена сохранены в заказе',
  // status
  currentStatus: 'Сейчас: {status}',
  statusNote: 'Демо-режим: оплата и доставка не выполняются, статус меняется вручную.',
  changeStatus: 'Сменить статус заказа {number}',
  statusChanged: 'Заказ {number}: статус «{status}»',
  finalStatus: 'Статус «{status}» финальный — изменить его нельзя.',
  cancelText: 'Товары из заказа вернутся на склад. Отменённый заказ нельзя вернуть в работу.',
} as const satisfies RuNamespace;
