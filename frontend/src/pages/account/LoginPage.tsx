import { useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router';
import { ApiError } from '../../api';
import { useAuth } from '../../auth/AuthContext';
import { formatRetryAfter } from '../../lib/format';
import { safeNextPath } from '../../lib/navigation';
import { useDocumentTitle } from '../../lib/useDocumentTitle';
import { Alert, Button, FormField, Input, Spinner, useToast } from '../../ui';
import authStyles from './components/AuthForm.module.css';
import { AuthShell } from './components/AuthShell';
import { PasswordInput } from './components/PasswordInput';
import { useApiFormError } from './hooks/useApiFormError';
import { isPasswordResetDone, withNext, type ForgotPasswordState } from './links';
import { hasErrors, validateEmail, validateLoginPassword, type FieldErrors } from './validation';

type Field = 'email' | 'password';

/** Hint above the form when the user was sent here from a protected page. */
function nextNotice(next: string | null): string | null {
  if (!next) return null;
  if (next.startsWith('/checkout')) {
    return 'Войдите, чтобы оформить заказ. Товары из корзины сохранятся и перенесутся в ваш аккаунт.';
  }
  if (next.startsWith('/admin')) return 'Войдите учётной записью администратора, чтобы открыть админ-панель.';
  return 'Войдите, чтобы продолжить.';
}

export default function LoginPage() {
  useDocumentTitle('Вход');
  const { login, status } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [params] = useSearchParams();
  const location = useLocation();
  const passwordReset = isPasswordResetDone(location.state);
  const rawNext = params.get('next');
  const next = safeNextPath(rawNext);
  /** Only a validated, non-default ?next is passed on to links. */
  const safeNext = next !== '/' ? next : null;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<FieldErrors<Field>>({});
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const formError = useApiFormError();

  // Already logged in (e.g. opened /login from history): go where the user was heading.
  if (status === 'authenticated' && !submitting) return <Navigate to={next} replace />;
  if (status === 'loading') {
    return (
      <div className="container page">
        <Spinner centered size="lg" label="Проверяем вход…" />
      </div>
    );
  }

  const validate = (): FieldErrors<Field> => ({
    email: validateEmail(email),
    password: validateLoginPassword(password),
  });

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submittingRef.current || formError.retryIn > 0) return;
    const found = validate();
    setErrors(found);
    if (hasErrors(found)) {
      (found.email ? emailRef : passwordRef).current?.focus();
      return;
    }
    submittingRef.current = true;
    setSubmitting(true);
    formError.clear();
    try {
      const user = await login(email.trim(), password);
      toast.success(user.full_name ? `Здравствуйте, ${user.full_name}!` : 'Вы вошли в аккаунт');
      navigate(next, { replace: true });
    } catch (error) {
      formError.report(error);
      if (error instanceof ApiError && error.hasFieldErrors) {
        setErrors({
          email: error.fieldErrors.username ?? error.fieldErrors.email,
          password: error.fieldErrors.password,
        });
      }
      if (error instanceof ApiError && error.status === 401) {
        setPassword('');
        passwordRef.current?.focus();
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const onFieldChange = (field: Field, value: string) => {
    if (field === 'email') setEmail(value);
    else setPassword(value);
    if (errors[field]) {
      setErrors((prev) => ({
        ...prev,
        [field]: field === 'email' ? validateEmail(value) : validateLoginPassword(value),
      }));
    }
  };

  const notice = passwordReset ? null : nextNotice(safeNext);
  const locked = formError.retryIn > 0;

  return (
    <AuthShell
      title="Вход"
      description="Войдите, чтобы оформлять демо-заказы и смотреть их историю."
      notice={
        passwordReset ? (
          <Alert tone="success" role="status" title="Пароль изменён">
            Войдите с новым паролем.
          </Alert>
        ) : notice ? (
          <Alert tone="info">{notice}</Alert>
        ) : null
      }
      footer={
        <>
          Нет аккаунта? <Link to={withNext('/register', safeNext)}>Зарегистрироваться</Link>
        </>
      }
    >
      <form className={authStyles.form} onSubmit={onSubmit} noValidate aria-label="Вход в аккаунт">
        <FormField label="Email" error={errors.email} required>
          <Input
            ref={emailRef}
            type="email"
            name="email"
            autoComplete="username"
            inputMode="email"
            autoCapitalize="none"
            spellCheck={false}
            value={email}
            onChange={(e) => onFieldChange('email', e.target.value)}
            placeholder="name@example.com"
          />
        </FormField>
        <FormField label="Пароль" error={errors.password} required>
          <PasswordInput
            ref={passwordRef}
            name="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => onFieldChange('password', e.target.value)}
          />
        </FormField>
        <Link
          to="/forgot-password"
          state={{ email: email.trim() } satisfies ForgotPasswordState}
          className={authStyles.forgot}
        >
          Забыли пароль?
        </Link>

        {formError.message ? (
          <Alert tone="danger" role="alert">
            {formError.message}
          </Alert>
        ) : null}

        <Button
          type="submit"
          size="lg"
          fullWidth
          className={authStyles.submit}
          loading={submitting}
          loadingLabel="Входим…"
          disabled={locked}
        >
          {locked ? `Повторите через ${formatRetryAfter(formError.retryIn)}` : 'Войти'}
        </Button>
      </form>
    </AuthShell>
  );
}
