import { useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { ApiError, authApi } from '../../api';
import { useAuth } from '../../auth/AuthContext';
import { formatRetryAfter } from '../../lib/format';
import { useDocumentTitle } from '../../lib/useDocumentTitle';
import { Alert, Button, EmptyState, FormField, LinkButton } from '../../ui';
import authStyles from './components/AuthForm.module.css';
import { AuthShell } from './components/AuthShell';
import { PasswordInput } from './components/PasswordInput';
import { useApiFormError } from './hooks/useApiFormError';
import type { PasswordResetDoneState } from './links';
import { hasErrors, validateNewPassword, validatePasswordConfirm, type FieldErrors } from './validation';

type Field = 'password' | 'confirm';

const INVALID_TOKEN = 'Invalid or expired password reset token';
/** The backend issues 43-character tokens; anything else cannot be valid. */
const TOKEN_RE = /^[A-Za-z0-9_-]{16,200}$/;

export default function ResetPasswordPage() {
  useDocumentTitle('Новый пароль');
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const tokenLooksValid = TOKEN_RE.test(token);
  const navigate = useNavigate();
  const { isAuthenticated, logout } = useAuth();

  const [values, setValues] = useState<Record<Field, string>>({ password: '', confirm: '' });
  const [errors, setErrors] = useState<FieldErrors<Field>>({});
  const [submitting, setSubmitting] = useState(false);
  const [tokenInvalid, setTokenInvalid] = useState(false);
  const submittingRef = useRef(false);
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);
  const formError = useApiFormError();
  const locked = formError.retryIn > 0;

  if (!tokenLooksValid || tokenInvalid) {
    return (
      <AuthShell title="Новый пароль">
        <EmptyState
          plain
          compact
          icon="key"
          title={tokenInvalid ? 'Ссылка недействительна или устарела' : 'Ссылка неполная'}
          description="Запросите новую ссылку для сброса пароля: она действует ограниченное время и только один раз."
          action={
            <LinkButton to="/forgot-password">Запросить новую ссылку</LinkButton>
          }
        />
      </AuthShell>
    );
  }

  const validate = (all: Record<Field, string>): FieldErrors<Field> => ({
    password: validateNewPassword(all.password),
    confirm: validatePasswordConfirm(all.password, all.confirm),
  });

  const onFieldChange = (field: Field, value: string) => {
    const updated = { ...values, [field]: value };
    setValues(updated);
    setErrors((prev) => {
      if (!prev[field] && !(field === 'password' && prev.confirm)) return prev;
      const found = validate(updated);
      return { ...prev, [field]: found[field], ...(field === 'password' && prev.confirm ? { confirm: found.confirm } : {}) };
    });
  };

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submittingRef.current || locked) return;
    const found = validate(values);
    setErrors(found);
    if (hasErrors(found)) {
      (found.password ? passwordRef : confirmRef).current?.focus();
      return;
    }
    submittingRef.current = true;
    setSubmitting(true);
    formError.clear();
    try {
      await authApi.confirmPasswordReset(token, values.password);
      // Every old access token stops working: drop the local session too.
      if (isAuthenticated) logout();
      const state: PasswordResetDoneState = { passwordReset: true };
      navigate('/login', { replace: true, state });
    } catch (e) {
      if (e instanceof ApiError && e.status === 400 && e.detailText === INVALID_TOKEN) {
        setTokenInvalid(true);
        return;
      }
      formError.report(e);
      if (e instanceof ApiError && e.fieldErrors.new_password) {
        setErrors({ password: e.fieldErrors.new_password });
        passwordRef.current?.focus();
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Новый пароль"
      description="Придумайте новый пароль для аккаунта. После смены нужно будет войти заново на всех устройствах."
      footer={<Link to="/login">Вернуться ко входу</Link>}
    >
      <form className={authStyles.form} onSubmit={onSubmit} noValidate aria-label="Новый пароль">
        <FormField
          label="Новый пароль"
          error={errors.password}
          required
          hint="Не менее 8 символов. Не используйте пароль от других сервисов."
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
          loadingLabel="Сохраняем…"
          disabled={locked}
        >
          {locked ? `Повторите через ${formatRetryAfter(formError.retryIn)}` : 'Сохранить пароль'}
        </Button>
      </form>
    </AuthShell>
  );
}
