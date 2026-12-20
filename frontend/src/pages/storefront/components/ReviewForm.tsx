import { useRef, useState, type FormEvent } from 'react';
import { ApiError, errorMessage } from '../../../api';
import { REVIEW_TEXT_MAX, type ReviewRead } from '../../../api/types';
import { Alert, Button, FormField, Textarea } from '../../../ui';
import styles from './ProductReviews.module.css';
import { StarRatingInput } from './StarRatingInput';

export interface ReviewFormValues {
  rating: number;
  /** Trimmed; null when empty. */
  text: string | null;
}

export interface ReviewFormProps {
  /** Edit mode when set. */
  initial?: ReviewRead | null;
  submitting: boolean;
  /** Last submit error (shown above the buttons). */
  error?: unknown;
  onSubmit: (values: ReviewFormValues) => void;
  onCancel?: () => void;
}

function charLength(value: string): number {
  return [...value].length;
}

/** Create / edit form for the current user's review. */
export function ReviewForm({ initial, submitting, error, onSubmit, onCancel }: ReviewFormProps) {
  const [rating, setRating] = useState(initial?.rating ?? 0);
  const [text, setText] = useState(initial?.text ?? '');
  const [ratingError, setRatingError] = useState<string | undefined>();
  const [textError, setTextError] = useState<string | undefined>();
  const formRef = useRef<HTMLFormElement>(null);
  const editing = Boolean(initial);

  const apiFieldErrors = error instanceof ApiError ? error.fieldErrors : {};

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    const rErr = rating >= 1 && rating <= 5 ? undefined : 'Поставьте оценку от 1 до 5 звёзд.';
    const tErr = charLength(text.trim()) > REVIEW_TEXT_MAX ? `Не более ${REVIEW_TEXT_MAX} символов.` : undefined;
    setRatingError(rErr);
    setTextError(tErr);
    if (rErr) {
      formRef.current?.querySelector<HTMLInputElement>('input[type="radio"]')?.focus();
      return;
    }
    if (tErr) return;
    onSubmit({ rating, text: text.trim() || null });
  };

  return (
    <form
      ref={formRef}
      className={styles.form}
      onSubmit={submit}
      noValidate
      aria-label={editing ? 'Изменить отзыв' : 'Написать отзыв'}
    >
      <StarRatingInput
        value={rating}
        onChange={(v) => {
          setRating(v);
          setRatingError(undefined);
        }}
        error={ratingError ?? apiFieldErrors.rating}
        disabled={submitting}
      />
      <FormField
        label="Комментарий"
        optional
        error={textError ?? apiFieldErrors.text}
        hint={`${charLength(text)} / ${REVIEW_TEXT_MAX}. Что понравилось или нет? Не указывайте личные данные.`}
      >
        <Textarea
          name="text"
          rows={4}
          maxLength={REVIEW_TEXT_MAX}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            if (textError) setTextError(undefined);
          }}
          disabled={submitting}
        />
      </FormField>
      {error ? (
        <Alert tone="danger" role="alert">
          {errorMessage(error)}
        </Alert>
      ) : null}
      <div className={styles.formActions}>
        <Button type="submit" loading={submitting} loadingLabel="Сохраняем…">
          {editing ? 'Сохранить отзыв' : 'Опубликовать отзыв'}
        </Button>
        {onCancel ? (
          <Button variant="ghost" onClick={onCancel} disabled={submitting}>
            Отмена
          </Button>
        ) : null}
      </div>
    </form>
  );
}
