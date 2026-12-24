import type { RuNamespace } from '../../types';

/** Product card, product page, stock, "add to cart" toasts, favorite and compare toggles. */
export const product = {
  product: 'Товар',
  notFoundTitle: 'Товар не найден',
  notFoundText:
    'Возможно, его убрали из демо-каталога или в ссылке опечатка. Загляните в каталог — там много вымышленных гаджетов.',
  loadError: 'Не удалось загрузить товар',
  loading: 'Загружаем товар…',
  // stock
  hiddenBadge: 'Скрыт из каталога',
  stockLeft: 'Осталось {count} шт.',
  hiddenTitle: 'Товар скрыт из каталога',
  hiddenText: 'Его видят только администраторы, добавить в корзину нельзя.',
  soldOutText: 'Этот товар закончился. Посмотрите похожие товары ниже.',
  // buying
  addingToCart: 'Добавляем в корзину…',
  inCart: 'В корзине: {count} шт. {link}',
  maxInCart: 'В корзине уже максимальное количество, доступное для заказа.',
  demoNote: 'Демо-товар: купить его нельзя. Оформление заказа работает в учебном режиме — без оплаты и доставки.',
  description: 'Описание',
  noDescription: 'Описание пока не добавлено.',
  specs: 'Характеристики',
  // 3D viewer
  view3d: '3D-модель: {name}',
  view3dHint: 'Потяните, чтобы повернуть',
  rotateLeft: 'Повернуть влево',
  rotateRight: 'Повернуть вправо',
  modelOpen: 'Открыть',
  modelClose: 'Закрыть',
  modelOn: 'Включить',
  modelOff: 'Выключить',
  modelUnfold: 'Разложить',
  modelFold: 'Сложить',
  // similar products
  similar: 'Похожие товары',
  allInCategory: 'Все в категории',
  loadingSimilar: 'Загружаем похожие товары…',
  // "add to cart" toasts
  addedTitle: 'Товар добавлен в корзину',
  addedOne: '«{name}»',
  addedMany: '«{name}» — {count} шт.',
  addedOnly: 'Добавлено только {count} шт.',
  limitedTitle: 'Количество ограничено',
  limitedText: 'В корзине {count} шт. «{name}» — это максимум, доступный для заказа.',
  // favorite toggle
  favoriteNamed: 'В избранное: {name}',
  favoriteAdd: 'Добавить в избранное',
  favoriteRemove: 'Убрать из избранного',
  favoriteOff: 'В избранное',
  favoriteOn: 'В избранном',
  // compare toggle
  compareNamed: 'Сравнить: {name}',
  compareAdd: 'Добавить к сравнению',
  compareRemove: 'Убрать из сравнения',
  compareOff: 'Сравнить',
  compareOn: 'В сравнении',
  compareAdded: '«{name}» добавлен к сравнению',
  compareOpen: 'Открыть сравнение',
  compareFullTitle: 'В сравнении уже {items}',
  compareFullText:
    'Сравнивать можно не больше {max} товаров сразу. Уберите один из них, чтобы добавить «{name}».',
} as const satisfies RuNamespace;
