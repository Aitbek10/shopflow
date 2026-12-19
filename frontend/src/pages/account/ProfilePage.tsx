import { useMutation } from '@tanstack/react-query';
import { useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { ApiError, errorMessage, usersApi, type UserMeUpdated, type UserRead } from '../../api';
import { useAuth } from '../../auth/AuthContext';
import { formatDate, formatRetryAfter } from '../../lib/format';
import { useDocumentTitle } from '../../lib/useDocumentTitle';
import {
  Alert,
  Badge,
  Button,
  Card,
  FormField,
  Icon,
  Input,
  LinkButton,
  PageHeader,
  Spinner,
  useToast,
} from '../../ui';
import { AccountNav } from './components/AccountNav';
import { PasswordInput } from './components/PasswordInput';
import { useApiFormError } from './hooks/useApiFormError';
import styles from './ProfilePage.module.css';
import {
  FULL_NAME_MAX,
  hasErrors,
  optionalText,
  validateFullName,
  validateNewPassword,
  validatePasswordConfirm,
  type FieldErrors,
} from './validation';

const BREADCRUMBS = [{ label: 'Главная', to: '/' }, { label: 'Мой профиль' }];

/** Strips the token fields of PATCH /users/me before caching the user. */
function toUserRead(updated: UserMeUpdated): UserRead {
  return {
    id: updated.id,
    email: updated.email,
    full_name: updated.full_name,
    is_active: updated.is_active,
    is_admin: updated.is_admin,
    created_at: updated.created_at,
  };
}

function NameForm({ user }: { user: UserRead }) {
  const { setUser } = useAuth();
  const toast = useToast();
  const [name, setName] = useState(user.full_name ?? '');
  const [error, setError] = useState<string | undefined>();
  const saved = user.full_name ?? '';
  const changed = name.trim() !== saved.trim();

  const save = useMutation({
    mutationFn: (fullName: string | null) => usersApi.updateMe({ full_name: fullName }),
    onSuccess: (updated) => {
      setUser(toUserRead(updated));
      setName(updated.full_name ?? '');
      toast.success(updated.full_name ? 'Имя сохранено' : 'Имя удалено из профиля');
    },
    onError: (e) => {
      if (e instanceof ApiError && e.fieldErrors.full_name) setError(e.fieldErrors.full_name);
      toast.error(errorMessage(e));
    },
  });

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (save.isPending || !changed) return;
    const found = validateFullName(name);
    setError(found);
    if (found) return;
    save.mutate(optionalText(name));
  };

  return (
    <Card as="section" padding="lg" aria-labelledby="profile-name-title" className={styles.card}>
      <h2 id="profile-name-title" className={styles.cardTitle}>
        Личные данные
      </h2>
      <form className={styles.form} onSubmit={onSubmit} noValidate aria-labelledby="profile-name-title">
        <FormField label="Имя" optional error={error} hint="Отображается в шапке сайта и в админ-панели демо-проекта.">
          <Input
            name="full_name"
            autoComplete="name"
            maxLength={FULL_NAME_MAX}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (error) setError(validateFullName(e.target.value));
            }}
          />
        </FormField>
        <div className={styles.actions}>
          <Button type="submit" loading={save.isPending} disabled={!changed}>
            Сохранить
          </Button>
          {changed ? (
            <Button
              variant="ghost"
              onClick={() => {
                setName(saved);
                setError(undefined);
              }}
              disabled={save.isPending}
            >
              Отменить
            </Button>
          ) : null}
        </div>
      </form>
    </Card>
  );
}

type PasswordField = 'current' | 'password' | 'confirm';

function PasswordForm({ email }: { email: string }) {
  const { setUser, updateToken } = useAuth();
  const toast = useToast();
  const [values, setValues] = useState<Record<PasswordField, string>>({ current: '', password: '', confirm: '' });
  const [errors, setErrors] = useState<FieldErrors<PasswordField>>({});
  const formError = useApiFormError();
  const submittingRef = useRef(false);
  const currentRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);
  const refs = { current: currentRef, password: passwordRef, confirm: confirmRef };

  const validateField = (field: PasswordField, all: Record<PasswordField, string>): string | undefined => {
    if (field === 'current') return all.current ? undefined : 'Введите текущий пароль.';
    if (field === 'password') {
      const base = validateNewPassword(all.password);
      if (base) return base;
      return all.password === all.current ? 'Новый пароль должен отличаться от текущего.' : undefined;
    }
    return validatePasswordConfirm(all.password, all.confirm);
  };

  const change = useMutation({
    mutationFn: (data: { password: string; current_password: string }) => usersApi.updateMe(data),
    onSuccess: (updated) => {
      // Old tokens are revoked by the backend: keep the session alive with the new one.
      if (updated.access_token) updateToken(updated.access_token);
      setUser(toUserRead(updated));
      setValues({ current: '', password: '', confirm: '' });
      setErrors({});
      formError.clear();
      toast.success('Пароль изменён. Другие сеансы завершены.');
    },
    onError: (e) => {
      if (e instanceof ApiError && e.status === 400 && e.detailText === 'Current password is missing or incorrect') {
        setErrors((prev) => ({ ...prev, current: e.message }));
        currentRef.current?.focus();
        return;
      }
      formError.report(e);
      if (e instanceof ApiError && e.hasFieldErrors) {
        setErrors({
          current: e.fieldErrors.current_password,
          password: e.fieldErrors.password,
        });
      }
    },
    onSettled: () => {
      submittingRef.current = false;
    },
  });

  const onChange = (field: PasswordField, value: string) => {
    const updated = { ...values, [field]: value };
    setValues(updated);
    setErrors((prev) => {
      const next = { ...prev };
      if (prev[field]) next[field] = validateField(field, updated);
      if (field !== 'confirm' && prev.confirm) next.confirm = validateField('confirm', updated);
      if (field === 'current' && prev.password) next.password = validateField('password', updated);
      return next;
    });
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submittingRef.current || change.isPending || formError.retryIn > 0) return;
    const order: PasswordField[] = ['current', 'password', 'confirm'];
    const found: FieldErrors<PasswordField> = {};
    for (const f of order) found[f] = validateField(f, values);
    setErrors(found);
    if (hasErrors(found)) {
      const first = order.find((f) => found[f]);
      if (first) refs[first].current?.focus();
      return;
    }
    submittingRef.current = true;
    formError.clear();
    change.mutate({ password: values.password, current_password: values.current });
  };

  const locked = formError.retryIn > 0;

  return (
    <Card as="section" padding="lg" aria-labelledby="profile-password-title" className={styles.card}>
      <h2 id="profile-password-title" className={styles.cardTitle}>
        Смена пароля
      </h2>
      <p className={styles.cardText}>
        После смены пароля вход на других устройствах и в других браузерах будет сброшен.
      </p>
      <form className={styles.form} onSubmit={onSubmit} noValidate aria-labelledby="profile-password-title">
        {/* Hidden username helps password managers update the right entry. */}
        <input type="text" name="username" autoComplete="username" value={email} readOnly hidden />
        <FormField label="Текущий пароль" required error={errors.current}>
          <PasswordInput
            ref={currentRef}
            name="current-password"
            autoComplete="current-password"
            value={values.current}
            onChange={(e) => onChange('current', e.target.value)}
          />
        </FormField>
        <FormField label="Новый пароль" required error={errors.password} hint="Не менее 8 символов.">
          <PasswordInput
            ref={passwordRef}
            name="new-password"
            autoComplete="new-password"
            value={values.password}
            onChange={(e) => onChange('password', e.target.value)}
          />
        </FormField>
        <FormField label="Повторите новый пароль" required error={errors.confirm}>
          <PasswordInput
            ref={confirmRef}
            name="confirm-password"
            autoComplete="new-password"
            value={values.confirm}
            onChange={(e) => onChange('confirm', e.target.value)}
          />
        </FormField>
        {formError.message ? (
          <Alert tone="danger" role="alert">
            {formError.message}
          </Alert>
        ) : null}
        <div className={styles.actions}>
          <Button type="submit" loading={change.isPending} loadingLabel="Сохраняем пароль…" disabled={locked}>
            {locked ? `Повторите через ${formatRetryAfter(formError.retryIn)}` : 'Изменить пароль'}
          </Button>
        </div>
      </form>
    </Card>
  );
}

export default function ProfilePage() {
  useDocumentTitle('Мой профиль');
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  if (!user) {
    return (
      <div className="container page">
        <Spinner centered size="lg" label="Загружаем профиль…" />
      </div>
    );
  }

  const onLogout = () => {
    logout();
    toast.info('Вы вышли из аккаунта');
    navigate('/', { replace: true });
  };

  return (
    <div className="container page">
      <PageHeader
        title="Мой профиль"
        breadcrumbs={BREADCRUMBS}
        description="Личный кабинет демо-магазина: данные аккаунта, пароль и история демо-заказов."
        actions={
          <Button variant="secondary" iconLeft={<Icon name="logout" size={16} />} onClick={onLogout}>
            Выйти
          </Button>
        }
      />
      <AccountNav />

      <div className={styles.layout}>
        <div className={styles.main}>
          <Card as="section" padding="lg" aria-labelledby="profile-account-title" className={styles.card}>
            <h2 id="profile-account-title" className={styles.cardTitle}>
              Аккаунт
            </h2>
            <dl className={styles.facts}>
              <div className={styles.fact}>
                <dt>Email</dt>
                <dd className={styles.email}>{user.email}</dd>
              </div>
              <div className={styles.fact}>
                <dt>Роль</dt>
                <dd>
                  {user.is_admin ? (
                    <Badge tone="accent" size="md">
                      Администратор
                    </Badge>
                  ) : (
                    <Badge tone="neutral" size="md">
                      Покупатель
                    </Badge>
                  )}
                </dd>
              </div>
              <div className={styles.fact}>
                <dt>Зарегистрирован</dt>
                <dd>
                  <time dateTime={user.created_at}>{formatDate(user.created_at)}</time>
                </dd>
              </div>
            </dl>
          </Card>
          <NameForm key={user.id} user={user} />
          <PasswordForm key={`pw-${user.id}`} email={user.email} />
        </div>

        <aside className={styles.aside} aria-label="Быстрые ссылки">
          <Card padding="lg" className={styles.card}>
            <span className={styles.asideIcon}>
              <Icon name="package" size={24} />
            </span>
            <h2 className={styles.cardTitle}>Мои заказы</h2>
            <p className={styles.cardText}>Статусы и состав демо-заказов, отмена неоплаченных.</p>
            <LinkButton to="/account/orders" variant="secondary" iconRight={<Icon name="arrowRight" size={16} />}>
              Перейти к заказам
            </LinkButton>
          </Card>
          {user.is_admin ? (
            <Card padding="lg" className={styles.card}>
              <span className={styles.asideIcon}>
                <Icon name="shield" size={24} />
              </span>
              <h2 className={styles.cardTitle}>Админ-панель</h2>
              <p className={styles.cardText}>Товары, категории, заказы и пользователи демо-магазина.</p>
              <LinkButton to="/admin" variant="secondary" iconRight={<Icon name="arrowRight" size={16} />}>
                Открыть админ-панель
              </LinkButton>
            </Card>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
