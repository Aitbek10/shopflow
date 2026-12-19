import { useMutation } from '@tanstack/react-query';
import { useState, type FormEvent, type Ref } from 'react';
import { flushSync } from 'react-dom';
import { catalogApi } from '../../../api';
import type { CategoryRead } from '../../../api/types';
import { Alert, Button, Card, FormField, Icon, IconButton, Input, Textarea, useToast } from '../../../ui';
import { focusFirstError, mapApiError } from './apiFormErrors';
import {
  CATEGORY_API_DETAILS,
  CATEGORY_API_FIELDS,
  CATEGORY_FIELD_ORDER,
  CATEGORY_NAME_MAX,
  CATEGORY_SLUG_MAX,
  EMPTY_CATEGORY_VALUES,
  buildCategoryCreate,
  buildCategoryUpdate,
  categorySlug,
  categoryToValues,
  validateCategory,
  type CategoryField,
  type CategoryFormErrors,
  type CategoryFormValues,
} from './categoryFormModel';
import styles from './CategoryForm.module.css';

const FIELD_IDS: Record<CategoryField, string> = {
  name: 'category-name',
  slug: 'category-slug',
  description: 'category-description',
};

export interface CategoryFormProps {
  /** Edit mode when set; otherwise a "new category" form. Remount (key) to switch. */
  category?: CategoryRead;
  onSaved: (category: CategoryRead, mode: 'create' | 'update') => void;
  /** Leaves edit mode. */
  onCancel?: () => void;
  nameRef?: Ref<HTMLInputElement>;
}

export function CategoryForm({ category, onSaved, onCancel, nameRef }: CategoryFormProps) {
  const toast = useToast();
  const isEdit = category !== undefined;
  const [values, setValues] = useState<CategoryFormValues>(() =>
    category ? categoryToValues(category) : EMPTY_CATEGORY_VALUES,
  );
  const [slugAuto, setSlugAuto] = useState(!isEdit);
  const [submitted, setSubmitted] = useState(false);
  const [clientErrors, setClientErrors] = useState<CategoryFormErrors>({});
  const [serverErrors, setServerErrors] = useState<CategoryFormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: (v: CategoryFormValues) =>
      category
        ? catalogApi.updateCategory(category.id, buildCategoryUpdate(v, category))
        : catalogApi.createCategory(buildCategoryCreate(v)),
    onSuccess: (saved) => onSaved(saved, category ? 'update' : 'create'),
    onError: (error) => {
      const mapped = mapApiError(error, CATEGORY_API_FIELDS, CATEGORY_API_DETAILS);
      flushSync(() => {
        setServerErrors(mapped.fieldErrors);
        setFormError(mapped.formError);
      });
      focusFirstError(CATEGORY_FIELD_ORDER, mapped.fieldErrors, (f) => FIELD_IDS[f]);
    },
  });

  const change = (patch: Partial<CategoryFormValues>) => {
    const next = { ...values, ...patch };
    setValues(next);
    setServerErrors((prev) => {
      const rest = { ...prev };
      for (const key of Object.keys(patch)) delete rest[key as CategoryField];
      return rest;
    });
    setFormError(null);
    if (submitted) setClientErrors(validateCategory(next));
  };

  const errorFor = (field: CategoryField) => clientErrors[field] ?? serverErrors[field];

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (mutation.isPending) return;
    const errors = validateCategory(values);
    setSubmitted(true);
    setServerErrors({});
    setFormError(null);
    if (Object.keys(errors).length > 0) {
      flushSync(() => setClientErrors(errors));
      focusFirstError(CATEGORY_FIELD_ORDER, errors, (f) => FIELD_IDS[f]);
      return;
    }
    setClientErrors({});
    if (category && Object.keys(buildCategoryUpdate(values, category)).length === 0) {
      toast.info('Изменений нет — сохранять нечего.');
      return;
    }
    mutation.mutate(values);
  };

  const title = isEdit ? 'Изменить категорию' : 'Новая категория';

  return (
    <Card as="section" padding="md" title={title}>
      <div className={styles.body}>
        {isEdit ? <p className={styles.editing}>Редактируется: «{category.name}»</p> : null}
        <form className={styles.form} onSubmit={onSubmit} noValidate aria-label={title}>
          <FormField label="Название" id={FIELD_IDS.name} required error={errorFor('name')}>
            <Input
              ref={nameRef}
              value={values.name}
              maxLength={CATEGORY_NAME_MAX}
              autoComplete="off"
              placeholder="Например, Планшеты"
              onChange={(e) => {
                const name = e.target.value;
                change(slugAuto ? { name, slug: categorySlug(name) } : { name });
              }}
            />
          </FormField>
          <FormField
            label="Slug"
            id={FIELD_IDS.slug}
            required
            error={errorFor('slug')}
            hint={slugAuto ? 'Заполняется автоматически из названия.' : 'Используется в адресе каталога: /catalog?category=…'}
          >
            <Input
              value={values.slug}
              maxLength={CATEGORY_SLUG_MAX}
              autoComplete="off"
              spellCheck={false}
              autoCapitalize="none"
              placeholder="planshety"
              className={styles.mono}
              onChange={(e) => {
                const slug = e.target.value.toLowerCase();
                setSlugAuto(!isEdit && slug === '');
                change({ slug });
              }}
              endAdornment={
                <IconButton
                  label="Сгенерировать slug из названия"
                  icon={<Icon name="refresh" size={16} />}
                  size="sm"
                  disabled={!values.name.trim()}
                  onClick={() => {
                    if (!isEdit) setSlugAuto(true);
                    change({ slug: categorySlug(values.name) });
                  }}
                />
              }
            />
          </FormField>
          <FormField label="Описание" id={FIELD_IDS.description} optional error={errorFor('description')}>
            <Textarea
              value={values.description}
              rows={3}
              onChange={(e) => change({ description: e.target.value })}
            />
          </FormField>
          {formError ? (
            <Alert tone="danger" role="alert">
              {formError}
            </Alert>
          ) : null}
          <div className={styles.actions}>
            {isEdit && onCancel ? (
              <Button variant="secondary" onClick={onCancel} disabled={mutation.isPending}>
                Отмена
              </Button>
            ) : null}
            <Button
              type="submit"
              loading={mutation.isPending}
              iconLeft={<Icon name={isEdit ? 'check' : 'plus'} size={18} />}
            >
              {isEdit ? 'Сохранить' : 'Добавить категорию'}
            </Button>
          </div>
        </form>
      </div>
    </Card>
  );
}
