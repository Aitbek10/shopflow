import { useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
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
import { withNext } from './links';
import {
  FULL_NAME_MAX,
  hasErrors,
  optionalText,
  validateEmail,
  validateFullName,
  validateNewPassword,
  validatePasswordConfirm,
  type FieldErrors,
} from './validation';

type Field = 'email' | 'fullName' | 'password' | 'confirm';
const FIELD_ORDER: Field[] = ['email', 'fullName', 'password', 'confirm'];

export default function RegisterPage() {
  useDocumentTitle('Регистрация');
  const { register, status } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [params] = useSearchParams();
  const next = safeNextPath(params.get('next'));
  const safeNext = next !== '/' ? next : null;

  const [values, setValues] = useState<Record<Field, string>>({
    email: '',
    fullName: '',
    password: '',
    confirm: '',
  });
  const [errors, setErrors] = useState<FieldErrors<Field>>({});
  const [submitting, setSubmitting] = useState(false);
  /** Registered, but the automatic login failed (e.g. 429): offer to log in manually. */
  const [registeredOnly, setRegisteredOnly] = useState(false);
  /** 409: the email is already registered -> offer a login link. */
  const [emailTaken, setEmailTaken] = useState(false);
  const submittingRef = useRef(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const fullNameRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);
  const formError = useApiFormError();

  if (status === 'authenticated' && !submitting) return <Navigate to={next} replace />;
  if (status === 'loading') {
    return (
      <div className="container page">
        <Spinner centered size="lg" label="Проверяем вход…" />
      </div>
    );
  }

  const validateField = (field: Field, all: Record<Field, string>): string | undefined => {
    switch (field) {
      case 'email':
        return validateEmail(all.email);
      case 'fullName':
        return validateFullName(all.fullName);
      case 'password':
        return validateNewPassword(all.password);
      case 'confirm':
        return validatePasswordConfirm(all.password, all.confirm);
    }
  };

  const onFieldChange = (field: Field, value: string) => {
    const updated = { ...values, [field]: value };
    if (field === 'email') setEmailTaken(false);
    setValues(updated);
    setErrors((prev) => {
      const nextErrors = { ...prev };
      if (prev[field]) nextErrors[field] = validateField(field, updated);
      // Re-check the confirmation when the password changes after an error was shown.
      if (field === 'password' && prev.confirm) nextErrors.confirm = validateField('confirm', updated);
      return nextErrors;
    });
  };

  const focusFirst = (found: FieldErrors<Field>) => {
    const first = FIELD_ORDER.find((f) => found[f]);
    const target = { email: emailRef, fullName: fullNameRef, password: passwordRef, confirm: confirmRef };
    if (first) target[first].current?.focus();
  };

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submittingRef.current || formError.retryIn > 0) return;
    const found: FieldErrors<Field> = {};
    for (const f of FIELD_ORDER) found[f] = validateField(f, values);
    setErrors(found);
    if (hasErrors(found)) {
      focusFirst(found);
      return;
    }
    submittingRef.current = true;
    setSubmitting(true);
    setRegisteredOnly(false);
    formError.clear();
    try {
      await register({
        email: values.email.trim(),
        password: values.password,
        full_name: optionalText(values.fullName),
      });
      toast.success('Аккаунт создан, вы вошли в демо-магазин');
      navigate(next, { replace: true });
    } catch (error) {
      if (error instanceof ApiError && error.path.startsWith('/auth/login')) {
        // The account exists now; only the automatic login failed.
        setRegisteredOnly(true);
        formError.report(error);
      } else if (error instanceof ApiError && error.status === 409) {
        const found409 = { email: error.message };
        setEmailTaken(true);
        setErrors(found409);
        focusFirst(found409);
      } else {
        formError.report(error);
        if (error instanceof ApiError && error.hasFieldErrors) {
          const fromServer: FieldErrors<Field> = {
            email: error.fieldErrors.email,
            fullName: error.fieldErrors.full_name,
            password: error.fieldErrors.password,
          };
          setErrors(fromServer);
          focusFirst(fromServer);
        }
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const locked = formError.retryIn > 0;

  return (
    <AuthShell
      title="Регистрация"
      description="Создайте аккаунт, чтобы оформлять демо-заказы. Это займёт минуту."
      notice={
        safeNext?.startsWith('/checkout') ? (
          <Alert tone="info">После регистрации товары из корзины сохранятся и вы сможете оформить заказ.</Alert>
        ) : null
      }
      footer={
        <>
          Уже есть аккаунт? <Link to={withNext('/login', safeNext)}>Войти</Link>
        </>
      }
    >
      <form className={authStyles.form} onSubmit={onSubmit} noValidate aria-label="Регистрация">
        <FormField label="Email" error={errors.email} required>
          <Input
            ref={emailRef}
            type="email"
            name="email"
            autoComplete="email"
            inputMode="email"
            autoCapitalize="none"
            spellCheck={false}
            value={values.email}
            onChange={(e) => onFieldChange('email', e.target.value)}
            placeholder="name@example.com"
          />
        </FormField>
        {emailTaken ? (
          <p className="text-sm muted">
            Это ваш email? <Link to={withNext('/login', safeNext)}>Войдите в аккаунт</Link>.
          </p>
        ) : null}
        <FormField label="Имя" error={errors.fullName} optional hint="Как к вам обращаться в личном кабинете.">
          <Input
            ref={fullNameRef}
            name="full_name"
            autoComplete="name"
            maxLength={FULL_NAME_MAX}
            value={values.fullName}
            onChange={(e) => onFieldChange('fullName', e.target.value)}
          />
        </FormField>
        <FormField
          label="Пароль"
          error={errors.password}
          required
          hint="Не менее 8 символов. Придумайте новый пароль — не используйте пароль от других сервисов."
        >
          <PasswordInput
            ref={passwordRef}
            name="new-password"
            autoComplete="new-password"
            value={values.password}
            onChange={(e) => onFieldChange('password', e.target.value)}
          />
        </FormField>
        <FormField label="Повторите пароль" error={errors.confirm} required>
          <PasswordInput
            ref={confirmRef}
            name="confirm-password"
            autoComplete="new-password"
            value={values.confirm}
            onChange={(e) => onFieldChange('confirm', e.target.value)}
          />
        </FormField>

        {registeredOnly ? (
          <Alert tone="warning" role="alert" title="Аккаунт создан, но войти автоматически не удалось">
            {formError.message} <Link to={withNext('/login', safeNext)}>Перейти ко входу</Link>
          </Alert>
        ) : formError.message ? (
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
          loadingLabel="Создаём аккаунт…"
          disabled={locked}
        >
          {locked ? `Повторите через ${formatRetryAfter(formError.retryIn)}` : 'Зарегистрироваться'}
        </Button>
      </form>
    </AuthShell>
  );
}
