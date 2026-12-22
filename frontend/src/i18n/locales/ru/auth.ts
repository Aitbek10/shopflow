import type { RuNamespace } from '../../types';

/** Login, registration and password reset. */
export const auth = {
  showPassword: 'Показать пароль',
  hidePassword: 'Скрыть пароль',
  repeatPassword: 'Повторите пароль',
  newPassword: 'Новый пароль',
  // login
  loginTitle: 'Вход',
  loginDescription: 'Войдите, чтобы оформлять демо-заказы и смотреть их историю.',
  loginForm: 'Вход в аккаунт',
  loggingIn: 'Входим…',
  welcome: 'Здравствуйте, {name}!',
  loggedIn: 'Вы вошли в аккаунт',
  forgotPassword: 'Забыли пароль?',
  noAccount: 'Нет аккаунта? {link}',
  noticeCheckout: 'Войдите, чтобы оформить заказ. Товары из корзины сохранятся и перенесутся в ваш аккаунт.',
  noticeAdmin: 'Войдите учётной записью администратора, чтобы открыть админ-панель.',
  noticeContinue: 'Войдите, чтобы продолжить.',
  passwordChangedTitle: 'Пароль изменён',
  passwordChangedText: 'Войдите с новым паролем.',
  // registration
  registerDescription: 'Создайте аккаунт, чтобы оформлять демо-заказы. Это займёт минуту.',
  registerCheckoutNotice: 'После регистрации товары из корзины сохранятся и вы сможете оформить заказ.',
  haveAccount: 'Уже есть аккаунт? {link}',
  emailTaken: 'Это ваш email? {link}.',
  emailTakenLink: 'Войдите в аккаунт',
  nameHint: 'Как к вам обращаться в личном кабинете.',
  passwordHint: 'Не менее 8 символов. Придумайте новый пароль — не используйте пароль от других сервисов.',
  registering: 'Создаём аккаунт…',
  registered: 'Аккаунт создан, вы вошли в демо-магазин',
  registeredOnlyTitle: 'Аккаунт создан, но войти автоматически не удалось',
  toLogin: 'Перейти ко входу',
  // forgot password
  forgotTitle: 'Восстановление пароля',
  forgotDescription: 'Укажите email аккаунта — мы создадим ссылку, по которой можно задать новый пароль.',
  remembered: 'Вспомнили пароль? {link}',
  requestAccepted: 'Запрос принят',
  /** The same text for any email: the page never tells whether an account exists. */
  requestAcceptedText:
    'Если аккаунт с таким email существует и активен, мы создали ссылку для сброса пароля. Она действует ограниченное время.',
  requestAgain: 'Отправить запрос ещё раз',
  sending: 'Отправляем…',
  getLink: 'Получить ссылку',
  // new password from the reset link
  resetDescription: 'Придумайте новый пароль для аккаунта. После смены нужно будет войти заново на всех устройствах.',
  resetPasswordHint: 'Не менее 8 символов. Не используйте пароль от других сервисов.',
  backToLogin: 'Вернуться ко входу',
  savePassword: 'Сохранить пароль',
  linkInvalid: 'Ссылка недействительна или устарела',
  linkIncomplete: 'Ссылка неполная',
  linkText: 'Запросите новую ссылку для сброса пароля: она действует ограниченное время и только один раз.',
  requestNewLink: 'Запросить новую ссылку',
} as const satisfies RuNamespace;
