import type { RuNamespace } from '../../types';

/** Header search: combobox and suggestions. */
export const search = {
  label: 'Поиск по каталогу',
  placeholder: 'Поиск товаров…',
  submit: 'Найти',
  suggestions: 'Подсказки поиска',
  searching: 'Ищем…',
  nothing: 'Ничего не нашлось — попробуйте другой запрос.',
  didYouMean: 'Возможно, вы искали: {text}',
  categoryPrefix: 'Категория:',
  showAll: 'Показать все результаты',
  showAllFor: 'Показать все результаты по запросу «{query}»',
  // screen reader status
  statusFound: 'Подсказки: {items}. Выбирайте стрелками вверх и вниз.',
  statusJoin: '{first} и {second}',
  statusNone: 'Подсказок нет.',
} as const satisfies RuNamespace;
