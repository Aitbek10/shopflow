import { useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router';
import { ApiError } from '../../api';
import { useAuth } from '../../auth/AuthContext';
import { DemoLoginActions } from '../../auth/DemoLoginActions';
import { useI18n, type PlainKey } from '../../i18n';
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
function nextNotice(next: string | null): PlainKey | null {
  if (!next) return null;
  if (next.startsWith('/checkout')) return 'auth.noticeCheckout';
  if (next.startsWith('/admin')) return 'auth.noticeAdmin';
  return 'auth.noticeContinue';
}

export default function LoginPage() {
  const { t, tm, rich } = useI18n();
  useDocumentTitle(t('auth.loginTitle'));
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
  /** A one-click demo login is running (it navigates by itself: to `next` or to /admin). */
  const [demoPending, setDemoPending] = useState(false);
  const submittingRef = useRef(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const formError = useApiFormError();

  // Already logged in (e.g. opened /login from history): go where the user was heading.
  if (status === 'authenticated' && !submitting && !demoPending) return <Navigate to={next} replace />;
  if (status === 'loading') {
    return (
      <div className="container page">
        <Spinner centered size="lg" label={t('common.checkingSession')} />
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
      toast.success(user.full_name ? t('auth.welcome', { name: user.full_name }) : t('auth.loggedIn'));
      navigate(next, { replace: true });
    } catch (error) {
      formError.report(error);
      if (error instanceof ApiError && error.hasFieldErrors) {
        setErrors({
          email: error.fieldMessages.username ?? error.fieldMessages.email,
          password: error.fieldMessages.password,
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
      title={t('auth.loginTitle')}
      description={t('auth.loginDescription')}
      notice={
        passwordReset ? (
          <Alert tone="success" role="status" title={t('auth.passwordChangedTitle')}>
            {t('auth.passwordChangedText')}
          </Alert>
        ) : notice ? (
          <Alert tone="info">{t(notice)}</Alert>
        ) : null
      }
      footer={rich('auth.noAccount', {
        link: <Link to={withNext('/register', safeNext)}>{t('common.register')}</Link>,
      })}
      aside={
        <DemoLoginActions
          description={t('demo.loginPageText')}
          customerTarget={next}
          onPendingChange={setDemoPending}
        />
      }
    >
      <form className={authStyles.form} onSubmit={onSubmit} noValidate aria-label={t('auth.loginForm')}>
        <FormField label={t('common.email')} error={tm(errors.email)} required>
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
        <FormField label={t('common.password')} error={tm(errors.password)} required>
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
          {t('auth.forgotPassword')}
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
          loadingLabel={t('auth.loggingIn')}
          disabled={locked}
        >
          {locked ? t('common.retryIn', { wait: formatRetryAfter(formError.retryIn) }) : t('common.logIn')}
        </Button>
      </form>
    </AuthShell>
  );
}
