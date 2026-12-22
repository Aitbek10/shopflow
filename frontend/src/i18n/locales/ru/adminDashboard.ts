import type { RuNamespace } from '../../types';

/** Admin overview: figures, revenue chart, recent orders, orders by status. */
export const adminDashboard = {
  description: 'Сводка по демо-магазину ShopFlow.',
  notice:
    'Это админ-панель учебного pet-проекта: товары вымышленные, оплата не принимается, заказы не доставляются.',
  // figures
  figures: 'Показатели',
  products: 'Товаров',
  productsNote: 'включая скрытые',
  outOfStockNote: 'остаток 0',
  categories: 'Категорий',
  orders: 'Заказов',
  pendingNote: 'ожидают оплаты: {number}',
  users: 'Пользователей',
  // revenue
  salesTitle: 'Выручка за {days} дней',
  salesMore: 'Подробная статистика',
  salesSummary: 'Выручка: {revenue} · {orders}',
  noSales: 'За {days} дней заказов нет',
  noSalesText: 'График выручки появится, когда на витрине оформят и оплатят демо-заказы.',
  // orders
  recentOrders: 'Последние заказы',
  noOrdersText: 'Демо-заказы появятся, когда покупатели оформят их на витрине.',
  openOrder: 'Открыть заказ {number}',
} as const satisfies RuNamespace;
