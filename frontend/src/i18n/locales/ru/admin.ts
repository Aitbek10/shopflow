import type { RuNamespace } from '../../types';

/** Texts shared by the admin pages: titles, lists, table columns, form hints and errors. */
export const admin = {
  pageTitle: '{section} — админ-панель',
  // lists
  total: 'Всего: {items}',
  found: 'Найдено: {items}',
  all: 'Все',
  emptyPage: 'На этой странице ничего нет',
  emptyPageText: 'Похоже, список изменился. Вернитесь на первую страницу.',
  toFirstPage: 'На первую страницу',
  loading: 'загрузка',
  noData: 'нет данных',
  onStorefront: 'На витрине',
  // table columns
  colActions: 'Действия',
  colCustomer: 'Покупатель',
  colDate: 'Дата',
  colAmount: 'Сумма',
  colStatus: 'Статус',
  // forms
  fieldName: 'Название',
  fieldNameEn: 'Английское название',
  fieldDescriptionEn: 'Английское описание',
  englishHint: 'Показывается в английской версии сайта. Если оставить пустым, там будет русский текст.',
  noChanges: 'Изменений нет — сохранять нечего.',
  checkFields: 'Проверьте выделенные поля.',
  slugAuto: 'Заполняется автоматически из названия.',
  slugGenerate: 'Сгенерировать slug из названия',
  slugRequired: 'Укажите slug — адрес страницы на витрине.',
  slugFormat: 'Только строчные латинские буквы, цифры и одиночные дефисы (например, my-product-1).',
  tooManyDecimals: 'Не более 2 знаков после запятой.',
} as const satisfies RuNamespace;
