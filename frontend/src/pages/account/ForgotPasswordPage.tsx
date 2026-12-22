import { useRef, useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router';
import { ApiError, authApi } from '../../api';
import { useI18n, type Message } from '../../i18n';
import { formatRetryAfter } from '../../lib/format';
import { useDocumentTitle } from '../../lib/useDocumentTitle';
import { Alert, Button, FormField, Input } from '../../ui';
import authStyles from './components/AuthForm.module.css';
import { AuthShell } from './components/AuthShell';
import { useApiFormError } from './hooks/useApiFormError';
import type { ForgotPasswordState } from './links';
import { validateEmail } from './validation';

function initialEmail(state: unknown): string {
  const email = (state as ForgotPasswordState | null)?.email;
  return typeof email === 'string' ? email.slice(0, 320) : '';
}

export default function ForgotPasswordPage() {
  const { t, tm, rich } = useI18n();
  useDocumentTitle(t('auth.forgotTitle'));
  const location = useLocation();
  const [email, setEmail] = useState(() => initialEmail(location.state));
  const [error, setError] = useState<Message | undefined>();
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const submittingRef = useRef(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const doneRef = useRef<HTMLDivElement>(null);
  const formError = useApiFormError();
  const locked = formError.retryIn > 0;

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submittingRef.current || locked) return;
    const found = validateEmail(email);
    setError(found);
    if (found) {
      emailRef.current?.focus();
      return;
    }
    submittingRef.current = true;
    setSubmitting(true);
    formError.clear();
    try {
      await authApi.requestPasswordReset(email);
      setSent(true);
      requestAnimationFrame(() => doneRef.current?.focus());
    } catch (e) {
      formError.report(e);
      if (e instanceof ApiError && e.fieldMessages.email) setError(e.fieldMessages.email);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title={t('auth.forgotTitle')}
      description={t('auth.forgotDescription')}
      footer={rich('auth.remembered', { link: <Link to="/login">{t('common.logIn')}</Link> })}
    >
      {sent ? (
        <div ref={doneRef} tabIndex={-1} className={authStyles.form}>
          <Alert tone="success" role="status" title={t('auth.requestAccepted')}>
            {/* The same text for any email: the page never tells whether an account exists. */}
            {t('auth.requestAcceptedText')}
          </Alert>
          <Alert tone="info" title={t('demo.mode')}>
            {t('demo.resetEmailNote')}
          </Alert>
          <Button
            variant="secondary"
            fullWidth
            onClick={() => {
              setSent(false);
              formError.clear();
            }}
          >
            {t('auth.requestAgain')}
          </Button>
        </div>
      ) : (
        <form className={authStyles.form} onSubmit={onSubmit} noValidate aria-label={t('auth.forgotTitle')}>
          <FormField label={t('common.email')} error={tm(error)} required>
            <Input
              ref={emailRef}
              type="email"
              name="email"
              autoComplete="email"
              inputMode="email"
              autoCapitalize="none"
              spellCheck={false}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) setError(validateEmail(e.target.value));
              }}
              placeholder="name@example.com"
            />
          </FormField>

          <Alert tone="info">{t('demo.resetEmailNote')}</Alert>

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
            loadingLabel={t('auth.sending')}
            disabled={locked}
          >
            {locked ? t('common.retryIn', { wait: formatRetryAfter(formError.retryIn) }) : t('auth.getLink')}
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
