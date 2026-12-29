import { useMutation } from '@tanstack/react-query';
import { useState, type FormEvent, type Ref } from 'react';
import { flushSync } from 'react-dom';
import { catalogApi } from '../../../api';
import type { CategoryRead } from '../../../api/types';
import { translate, useI18n } from '../../../i18n/admin';
import { localName } from '../../../lib/localized';
import { Alert, Button, Card, FormField, Icon, IconButton, Input, Textarea, useToast } from '../../../ui';
import { useAdminReadOnly } from '../hooks/useAdminReadOnly';
import { failureText, focusFirstError, mapApiError, type FormFailure } from './apiFormErrors';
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
import { ReadOnlyFormNote } from './ReadOnlyFormNote';

const FIELD_IDS: Record<CategoryField, string> = {
  name: 'category-name',
  nameEn: 'category-name-en',
  slug: 'category-slug',
  description: 'category-description',
  descriptionEn: 'category-description-en',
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
  const { t, tm } = useI18n();
  const toast = useToast();
  const { readOnly, lock } = useAdminReadOnly();
  const isEdit = category !== undefined;
  const [values, setValues] = useState<CategoryFormValues>(() =>
    category ? categoryToValues(category) : EMPTY_CATEGORY_VALUES,
  );
  const [slugAuto, setSlugAuto] = useState(!isEdit);
  const [submitted, setSubmitted] = useState(false);
  const [clientErrors, setClientErrors] = useState<CategoryFormErrors>({});
  const [serverErrors, setServerErrors] = useState<CategoryFormErrors>({});
  const [formError, setFormError] = useState<FormFailure | null>(null);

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
    if (mutation.isPending || readOnly) return;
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
      toast.info(translate('admin.noChanges'));
      return;
    }
    mutation.mutate(values);
  };

  const title = isEdit ? t('adminCategories.editTitle') : t('adminCategories.newTitle');

  return (
    <Card as="section" padding="md" title={title}>
      <div className={styles.body}>
        {isEdit ? (
          <p className={styles.editing}>{t('adminCategories.editing', { name: localName(category) })}</p>
        ) : null}
        <form className={styles.form} onSubmit={onSubmit} noValidate aria-label={title}>
          <FormField label={t('admin.fieldName')} id={FIELD_IDS.name} required error={tm(errorFor('name'))}>
            <Input
              ref={nameRef}
              value={values.name}
              maxLength={CATEGORY_NAME_MAX}
              autoComplete="off"
              placeholder={t('adminCategories.namePlaceholder')}
              onChange={(e) => {
                const name = e.target.value;
                change(slugAuto ? { name, slug: categorySlug(name) } : { name });
              }}
            />
          </FormField>
          <FormField
            label={t('admin.fieldNameEn')}
            id={FIELD_IDS.nameEn}
            optional
            error={tm(errorFor('nameEn'))}
            hint={t('admin.englishHint')}
          >
            <Input
              value={values.nameEn}
              maxLength={CATEGORY_NAME_MAX}
              lang="en"
              autoComplete="off"
              onChange={(e) => change({ nameEn: e.target.value })}
            />
          </FormField>
          <FormField
            label="Slug"
            id={FIELD_IDS.slug}
            required
            error={tm(errorFor('slug'))}
            hint={slugAuto ? t('admin.slugAuto') : t('adminCategories.slugHint')}
          >
            <Input
              value={values.slug}
              maxLength={CATEGORY_SLUG_MAX}
              autoComplete="off"
              spellCheck={false}
              autoCapitalize="none"
              placeholder={t('adminCategories.slugPlaceholder')}
              className={styles.mono}
              onChange={(e) => {
                const slug = e.target.value.toLowerCase();
                setSlugAuto(!isEdit && slug === '');
                change({ slug });
              }}
              endAdornment={
                <IconButton
                  label={t('admin.slugGenerate')}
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
          <FormField
            label={t('product.description')}
            id={FIELD_IDS.description}
            optional
            error={tm(errorFor('description'))}
          >
            <Textarea value={values.description} rows={3} onChange={(e) => change({ description: e.target.value })} />
          </FormField>
          <FormField
            label={t('admin.fieldDescriptionEn')}
            id={FIELD_IDS.descriptionEn}
            optional
            error={tm(errorFor('descriptionEn'))}
          >
            <Textarea
              value={values.descriptionEn}
              lang="en"
              rows={3}
              onChange={(e) => change({ descriptionEn: e.target.value })}
            />
          </FormField>
          {formError ? (
            <Alert tone="danger" role="alert">
              {failureText(formError)}
            </Alert>
          ) : null}
          {readOnly ? <ReadOnlyFormNote /> : null}
          <div className={styles.actions}>
            {isEdit && onCancel ? (
              <Button variant="secondary" onClick={onCancel} disabled={mutation.isPending}>
                {t('common.cancel')}
              </Button>
            ) : null}
            <Button
              type="submit"
              loading={mutation.isPending}
              iconLeft={<Icon name={isEdit ? 'check' : 'plus'} size={18} />}
              {...lock}
            >
              {isEdit ? t('common.save') : t('adminCategories.add')}
            </Button>
          </div>
        </form>
      </div>
    </Card>
  );
}
