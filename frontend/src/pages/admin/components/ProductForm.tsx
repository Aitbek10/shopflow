import { useMutation } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent } from 'react';
import { flushSync } from 'react-dom';
import { useNavigate } from 'react-router';
import { catalogApi, errorMessage } from '../../../api';
import type { CategoryRead, ProductRead } from '../../../api/types';
import { msg, translate, useI18n } from '../../../i18n/admin';
import { formatMoney } from '../../../lib/format';
import { localName } from '../../../lib/localized';
import {
  Alert,
  Badge,
  Button,
  Card,
  FormField,
  Icon,
  IconButton,
  Input,
  LinkButton,
  Price,
  ProductImage,
  Select,
  Switch,
  Textarea,
  useToast,
} from '../../../ui';
import { useAdminReadOnly } from '../hooks/useAdminReadOnly';
import { failureText, focusFirstError, mapApiError, type FormFailure } from './apiFormErrors';
import { ProductImageField, type SelectedImage } from './ProductImageField';
import { ReadOnlyFormNote } from './ReadOnlyFormNote';
import { SpecsEditor } from './SpecsEditor';
import { firstInvalidSpecInput, validateSpecs } from './specsModel';
import {
  EMPTY_PRODUCT_VALUES,
  PRODUCT_API_DETAILS,
  PRODUCT_API_FIELDS,
  PRODUCT_FIELD_ORDER,
  PRODUCT_NAME_MAX,
  PRODUCT_SLUG_MAX,
  IMAGE_URL_MAX,
  buildCreatePayload,
  buildUpdatePayload,
  isProductDirty,
  parsePrice,
  previewImageUrl,
  productSlug,
  productToValues,
  validateProduct,
  type ProductField,
  type ProductFormErrors,
  type ProductFormValues,
} from './productFormModel';
import styles from './ProductForm.module.css';

const FIELD_IDS: Record<ProductField, string> = {
  name: 'product-name',
  nameEn: 'product-name-en',
  slug: 'product-slug',
  categoryId: 'product-category',
  description: 'product-description',
  descriptionEn: 'product-description-en',
  price: 'product-price',
  stock: 'product-stock',
  isActive: 'product-active',
  imageUrl: 'product-image-url',
  specs: 'product-specs',
};

export interface ProductFormProps {
  /** Edit mode when set (PATCH with only the changed fields); otherwise create (POST). */
  product?: ProductRead;
  categories: CategoryRead[];
  categoriesError?: boolean;
  onSaved: (product: ProductRead, mode: 'create' | 'update') => void;
  /** Where the cancel link leads. */
  cancelTo: string;
  /** Edit mode: the photo was uploaded or deleted (the product is saved on the server already). */
  onImageChanged?: (product: ProductRead) => void;
}

interface SaveResult {
  saved: ProductRead;
  /** Create mode: the product was created but its photo failed to upload. */
  imageError?: string;
}

function omit(errors: ProductFormErrors, keys: string[]): ProductFormErrors {
  const next = { ...errors };
  for (const key of keys) delete next[key as ProductField];
  return next;
}

export function ProductForm({
  product,
  categories,
  categoriesError = false,
  onSaved,
  cancelTo,
  onImageChanged,
}: ProductFormProps) {
  const { t, tm, rich } = useI18n();
  const toast = useToast();
  const navigate = useNavigate();
  const { readOnly, lock } = useAdminReadOnly();
  const isEdit = product !== undefined;
  const [initialValues, setInitialValues] = useState<ProductFormValues>(() =>
    product ? productToValues(product) : EMPTY_PRODUCT_VALUES,
  );
  const [values, setValues] = useState<ProductFormValues>(initialValues);
  /** In create mode the slug follows the name until the user edits the slug by hand. */
  const [slugAuto, setSlugAuto] = useState(!isEdit);
  const [submitted, setSubmitted] = useState(false);
  const [clientErrors, setClientErrors] = useState<ProductFormErrors>({});
  const [serverErrors, setServerErrors] = useState<ProductFormErrors>({});
  const [formError, setFormError] = useState<FormFailure | null>(null);
  /** Photo picked in the uploader (create mode: uploaded right after the product is created). */
  const [image, setImage] = useState<SelectedImage | null>(null);

  const mutation = useMutation({
    mutationFn: async (v: ProductFormValues): Promise<SaveResult> => {
      if (product) return { saved: await catalogApi.updateProduct(product.id, buildUpdatePayload(v, product)) };
      const created = await catalogApi.createProduct(buildCreatePayload(v));
      if (!image) return { saved: created };
      try {
        return { saved: await catalogApi.uploadProductImage(created.id, image.file) };
      } catch (error) {
        return { saved: created, imageError: errorMessage(error) };
      }
    },
    onSuccess: ({ saved, imageError }) => {
      onSaved(saved, product ? 'update' : 'create');
      if (imageError) {
        toast.show({
          tone: 'warning',
          title: translate('adminProducts.imageFailedTitle'),
          message: imageError,
          action: {
            label: translate('adminProducts.imageFailedOpen'),
            onClick: () => navigate(`/admin/products/${saved.id}`),
          },
        });
      }
    },
    onError: (error) => {
      const mapped = mapApiError(error, PRODUCT_API_FIELDS, PRODUCT_API_DETAILS);
      flushSync(() => {
        setServerErrors(mapped.fieldErrors);
        setFormError(mapped.formError ?? { message: msg('adminProducts.saveError') });
      });
      focusFirstError(PRODUCT_FIELD_ORDER, mapped.fieldErrors, (f) => FIELD_IDS[f]);
    },
  });

  const dirty = isProductDirty(values, initialValues) || image !== null;
  // The read-only demo admin cannot save anyway: no "unsaved changes" prompt for them.
  const guardUnload = dirty && !readOnly && !mutation.isPending && !mutation.isSuccess;
  useEffect(() => {
    if (!guardUnload) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [guardUnload]);

  const change = (patch: Partial<ProductFormValues>) => {
    const next = { ...values, ...patch };
    setValues(next);
    setServerErrors((prev) => omit(prev, Object.keys(patch)));
    if (submitted) setClientErrors(validateProduct(next));
  };

  const errorFor = (field: ProductField) => clientErrors[field] ?? serverErrors[field];

  // The photo is saved on the server right away: keep the URL field (and the "unchanged" baseline)
  // in sync, so saving the form later does not overwrite the new image_url with the old one.
  const imageChanged = (saved: ProductRead) => {
    const imageUrl = saved.image_url ?? '';
    setValues((prev) => ({ ...prev, imageUrl }));
    setInitialValues((prev) => ({ ...prev, imageUrl }));
    setServerErrors((prev) => omit(prev, ['imageUrl']));
    setClientErrors((prev) => omit(prev, ['imageUrl']));
    onImageChanged?.(saved);
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (mutation.isPending || readOnly) return;
    const errors = validateProduct(values);
    setSubmitted(true);
    setServerErrors({});
    if (Object.keys(errors).length > 0) {
      flushSync(() => {
        setClientErrors(errors);
        setFormError({ message: msg('admin.checkFields') });
      });
      // Specifications: focus the first invalid row input (the group itself for list errors).
      const specInput = firstInvalidSpecInput(values.specs, validateSpecs(values.specs));
      focusFirstError(PRODUCT_FIELD_ORDER, errors, (f) => (f === 'specs' && specInput ? specInput : FIELD_IDS[f]));
      return;
    }
    setClientErrors({});
    setFormError(null);
    if (product && Object.keys(buildUpdatePayload(values, product)).length === 0) {
      toast.info(translate('admin.noChanges'));
      return;
    }
    mutation.mutate(values);
  };

  // Category options: keep the product's current category even if the list failed to load.
  const categoryOptions = categories.map((c) => ({ value: String(c.id), label: localName(c) }));
  if (product?.category && !categories.some((c) => c.id === product.category?.id)) {
    categoryOptions.push({ value: String(product.category.id), label: localName(product.category) });
  }
  const selectedCategory =
    categories.find((c) => String(c.id) === values.categoryId) ??
    (product?.category && String(product.category.id) === values.categoryId ? product.category : null);

  const price = parsePrice(values.price);
  const stockNumber = /^\d+$/.test(values.stock.trim()) ? Number(values.stock.trim()) : null;
  const imageUrl = previewImageUrl(values.imageUrl);
  const slugPreview = values.slug.trim() || '…';

  return (
    <div className={styles.layout}>
      <form
        className={styles.form}
        onSubmit={onSubmit}
        noValidate
        aria-label={isEdit ? t('adminProducts.editTitle') : t('adminProducts.newTitle')}
      >
        <Card as="section" padding="lg" title={t('adminProducts.sectionMain')} className={styles.section}>
          <div className={styles.fields}>
            <FormField label={t('admin.fieldName')} id={FIELD_IDS.name} required error={tm(errorFor('name'))}>
              <Input
                value={values.name}
                maxLength={PRODUCT_NAME_MAX}
                autoComplete="off"
                placeholder={t('adminProducts.namePlaceholder')}
                onChange={(e) => {
                  const name = e.target.value;
                  change(slugAuto ? { name, slug: productSlug(name) } : { name });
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
                maxLength={PRODUCT_NAME_MAX}
                lang="en"
                autoComplete="off"
                onChange={(e) => change({ nameEn: e.target.value })}
              />
            </FormField>

            <FormField
              label={t('adminProducts.slug')}
              id={FIELD_IDS.slug}
              required
              error={tm(errorFor('slug'))}
              hint={
                <>
                  {slugAuto ? `${t('admin.slugAuto')} ` : null}
                  {rich('adminProducts.slugPreview', {
                    path: <span className={styles.mono}>/product/{slugPreview}</span>,
                  })}
                </>
              }
            >
              <Input
                value={values.slug}
                maxLength={PRODUCT_SLUG_MAX}
                autoComplete="off"
                spellCheck={false}
                autoCapitalize="none"
                placeholder={t('adminProducts.slugPlaceholder')}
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
                      change({ slug: productSlug(values.name) });
                    }}
                  />
                }
              />
            </FormField>

            <FormField
              label={t('common.category')}
              id={FIELD_IDS.categoryId}
              error={tm(errorFor('categoryId'))}
              hint={categoriesError ? t('adminProducts.categoriesError') : undefined}
            >
              <Select
                value={values.categoryId}
                placeholder={t('adminProducts.noCategory')}
                options={categoryOptions}
                onChange={(e) => change({ categoryId: e.target.value })}
              />
            </FormField>

            <FormField
              label={t('product.description')}
              id={FIELD_IDS.description}
              optional
              error={tm(errorFor('description'))}
            >
              <Textarea
                value={values.description}
                rows={5}
                placeholder={t('adminProducts.descriptionPlaceholder')}
                onChange={(e) => change({ description: e.target.value })}
              />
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
                rows={5}
                onChange={(e) => change({ descriptionEn: e.target.value })}
              />
            </FormField>
          </div>
        </Card>

        <Card as="section" padding="lg" title={t('adminProducts.sectionPrice')} className={styles.section}>
          <div className={styles.fields}>
            <div className={styles.row}>
              <FormField
                label={t('common.price')}
                id={FIELD_IDS.price}
                required
                error={tm(errorFor('price'))}
                hint={
                  price.value
                    ? t('adminProducts.pricePreview', { price: formatMoney(price.value) })
                    : t('adminProducts.priceHint')
                }
              >
                <Input
                  value={values.price}
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="1990"
                  onChange={(e) => change({ price: e.target.value })}
                />
              </FormField>
              <FormField
                label={t('adminProducts.stock')}
                id={FIELD_IDS.stock}
                required
                error={tm(errorFor('stock'))}
                hint={t('adminProducts.stockHint')}
              >
                <Input
                  type="number"
                  min={0}
                  step={1}
                  inputMode="numeric"
                  value={values.stock}
                  onChange={(e) => change({ stock: e.target.value })}
                />
              </FormField>
            </div>
            <Switch
              id={FIELD_IDS.isActive}
              label={t('adminProducts.visible')}
              description={t('adminProducts.visibleHint')}
              checked={values.isActive}
              onCheckedChange={(isActive) => change({ isActive })}
            />
          </div>
        </Card>

        <Card as="section" padding="lg" title={t('adminProducts.sectionImage')} className={styles.section}>
          <div className={styles.fields}>
            <ProductImageField
              product={product}
              currentUrl={imageUrl}
              categorySlug={selectedCategory?.slug}
              name={values.name}
              selected={image}
              onSelect={setImage}
              onImageChanged={imageChanged}
              disabled={mutation.isPending}
            />
            <FormField
              label={t('adminProducts.imageUrl')}
              id={FIELD_IDS.imageUrl}
              optional
              error={tm(errorFor('imageUrl'))}
              hint={t('adminProducts.imageUrlHint')}
            >
              <Input
                type="url"
                value={values.imageUrl}
                maxLength={IMAGE_URL_MAX}
                autoComplete="off"
                spellCheck={false}
                placeholder="https://example.com/photo.png"
                onChange={(e) => change({ imageUrl: e.target.value })}
              />
            </FormField>
          </div>
        </Card>

        <Card as="section" padding="lg" title={t('adminProducts.sectionSpecs')} className={styles.section}>
          <SpecsEditor
            id={FIELD_IDS.specs}
            rows={values.specs}
            onChange={(specs) => change({ specs })}
            showErrors={submitted}
            error={serverErrors.specs}
            disabled={mutation.isPending}
          />
        </Card>

        {formError ? (
          <Alert tone="danger" role="alert">
            {failureText(formError)}
          </Alert>
        ) : null}

        {readOnly ? <ReadOnlyFormNote /> : null}

        <div className={styles.actions}>
          <LinkButton to={cancelTo} variant="secondary">
            {t('common.cancel')}
          </LinkButton>
          <Button type="submit" loading={mutation.isPending} iconLeft={<Icon name="check" size={18} />} {...lock}>
            {isEdit ? t('adminProducts.saveChanges') : t('adminProducts.create')}
          </Button>
        </div>
      </form>

      <aside className={styles.previewColumn} aria-label={t('adminProducts.previewLabel')}>
        <Card padding="md" className={styles.preview}>
          <p className={styles.previewLabel}>{t('adminProducts.preview')}</p>
          <ProductImage
            src={image?.preview ?? imageUrl}
            alt={values.name.trim() || t('adminProducts.imageAlt')}
            categorySlug={selectedCategory?.slug}
            aspect="landscape"
          />
          <div className={styles.previewBody}>
            <p className={styles.previewCategory}>
              {selectedCategory ? localName(selectedCategory) : t('adminProducts.noCategory')}
            </p>
            <p className={styles.previewName}>
              {localName({ name: values.name.trim(), name_en: values.nameEn.trim() }) || t('adminProducts.previewName')}
            </p>
            {price.value ? (
              <Price value={price.value} size="lg" />
            ) : (
              <span className="muted">{t('adminProducts.previewNoPrice')}</span>
            )}
            <div className={styles.previewBadges}>
              {stockNumber === null ? null : stockNumber > 0 ? (
                <Badge tone="success">{t('adminProducts.previewStock', { number: stockNumber })}</Badge>
              ) : (
                <Badge tone="danger">{t('common.outOfStock')}</Badge>
              )}
              {values.isActive ? (
                <Badge tone="teal">{t('admin.onStorefront')}</Badge>
              ) : (
                <Badge tone="gray">{t('adminProducts.hidden')}</Badge>
              )}
            </div>
          </div>
        </Card>
      </aside>
    </div>
  );
}
