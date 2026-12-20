import { useRef, useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router';
import { ApiError, authApi } from '../../api';
import { DEMO_RESET_EMAIL_NOTE } from '../../lib/demo';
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

/** The same text for any email: the page never tells whether an account exists. */
const RESET_REQUESTED_MESSAGE =
  'Если аккаунт с таким email существует и активен, мы создали ссылку для сброса пароля. Она действует ограниченное время.';

export default function ForgotPasswordPage() {
  useDocumentTitle('Восстановление пароля');
  const location = useLocation();
  const [email, setEmail] = useState(() => initialEmail(location.state));
  const [error, setError] = useState<string | undefined>();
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
      if (e instanceof ApiError && e.fieldErrors.email) setError(e.fieldErrors.email);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Восстановление пароля"
      description="Укажите email аккаунта — мы создадим ссылку, по которой можно задать новый пароль."
      footer={
        <>
          Вспомнили пароль? <Link to="/login">Войти</Link>
        </>
      }
    >
      {sent ? (
        <div ref={doneRef} tabIndex={-1} className={authStyles.form}>
          <Alert tone="success" role="status" title="Запрос принят">
            {RESET_REQUESTED_MESSAGE}
          </Alert>
          <Alert tone="info" title="Демо-режим">
            {DEMO_RESET_EMAIL_NOTE}
          </Alert>
          <Button
            variant="secondary"
            fullWidth
            onClick={() => {
              setSent(false);
              formError.clear();
            }}
          >
            Отправить запрос ещё раз
          </Button>
        </div>
      ) : (
        <form className={authStyles.form} onSubmit={onSubmit} noValidate aria-label="Восстановление пароля">
          <FormField label="Email" error={error} required>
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

          <Alert tone="info">{DEMO_RESET_EMAIL_NOTE}</Alert>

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
            loadingLabel="Отправляем…"
            disabled={locked}
          >
            {locked ? `Повторите через ${formatRetryAfter(formError.retryIn)}` : 'Получить ссылку'}
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
