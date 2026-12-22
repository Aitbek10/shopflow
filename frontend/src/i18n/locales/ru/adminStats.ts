import type { RuNamespace } from '../../types';

/** Sales statistics page and the bar chart (also used on the overview). */
export const adminStats = {
  title: 'Статистика продаж',
  description: 'Демо-данные: выручка считается по демо-заказам, реальных платежей нет.',
  period: 'Период',
  days: { one: '{count} день', few: '{count} дня', many: '{count} дней', other: '{count} дня' },
  refreshing: 'Обновляем…',
  loading: 'Загрузка статистики…',
  loadError: 'Не удалось загрузить статистику',
  range: '{from} — {to} (дни по UTC, сегодня включительно)',
  // figures
  figures: 'Показатели за период',
  revenue: 'Выручка',
  revenueNote: 'оплаченные заказы, со скидками',
  orders: 'Заказов',
  ordersNote: 'без отменённых',
  averageOrder: 'Средний чек',
  cancelled: 'Отменено',
  // no orders
  empty: 'За этот период заказов нет',
  emptyText: 'Оформите демо-заказ на витрине или выберите другой период — графики появятся здесь.',
  showPeriod: 'Показать {period}',
  // charts
  ordersSeries: 'Заказы',
  chartLabel: '{title}: график по дням',
  chartHint: 'Стрелки влево и вправо переключают дни, Home и End — первый и последний день.',
  byDay: '{title} по дням',
  day: 'День',
  showTable: 'Показать таблицей',
  hideTable: 'Скрыть таблицу',
  seriesPeriod: '{from} — {to}',
  seriesNoDays: '{title}: нет данных.',
  seriesEmpty: '{title} по дням, {period}: за период нет данных.',
  seriesSummary: '{title} по дням, {period}. Всего: {total}. Максимум — {max}, {day}.',
  // by status
  byStatus: 'Заказы по статусам',
  share: '{percent} %',
  statusTotal: 'Всего за период: {orders}.',
  // top products
  top: 'Топ-5 товаров',
  topCaption: 'Топ-5 товаров по выручке',
  topNote: 'Выручка по ценам товаров, до скидок по промокодам.',
  colSold: 'Продано, шт.',
  deletedProduct: '(удалён)',
  noSales: 'Продаж пока нет',
  noSalesText: 'Товары появятся здесь, когда демо-заказы будут оплачены.',
} as const satisfies RuNamespace;
