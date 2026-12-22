import { useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { ApiError, authApi } from '../../api';
import { useAuth } from '../../auth/AuthContext';
import { useI18n } from '../../i18n';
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
  const { t, tm } = useI18n();
  useDocumentTitle(t('auth.newPassword'));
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
      <AuthShell title={t('auth.newPassword')}>
        <EmptyState
          plain
          compact
          icon="key"
          title={t(tokenInvalid ? 'auth.linkInvalid' : 'auth.linkIncomplete')}
          description={t('auth.linkText')}
          action={<LinkButton to="/forgot-password">{t('auth.requestNewLink')}</LinkButton>}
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
      if (e instanceof ApiError && e.fieldMessages.new_password) {
        setErrors({ password: e.fieldMessages.new_password });
        passwordRef.current?.focus();
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title={t('auth.newPassword')}
      description={t('auth.resetDescription')}
      footer={<Link to="/login">{t('auth.backToLogin')}</Link>}
    >
      <form className={authStyles.form} onSubmit={onSubmit} noValidate aria-label={t('auth.newPassword')}>
        <FormField
          label={t('auth.newPassword')}
          error={tm(errors.password)}
          required
          hint={t('auth.resetPasswordHint')}
        >
          <PasswordInput
            ref={passwordRef}
            name="new-password"
            autoComplete="new-password"
            value={values.password}
            onChange={(e) => onFieldChange('password', e.target.value)}
          />
        </FormField>
        <FormField label={t('auth.repeatPassword')} error={tm(errors.confirm)} required>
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
          loadingLabel={t('common.saving')}
          disabled={locked}
        >
          {locked ? t('common.retryIn', { wait: formatRetryAfter(formError.retryIn) }) : t('auth.savePassword')}
        </Button>
      </form>
    </AuthShell>
  );
}
