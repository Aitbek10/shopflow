import { useMutation } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent } from 'react';
import { flushSync } from 'react-dom';
import { useNavigate } from 'react-router';
import { catalogApi, errorMessage } from '../../../api';
import type { CategoryRead, ProductRead } from '../../../api/types';
import { formatMoney } from '../../../lib/format';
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
import { focusFirstError, mapApiError } from './apiFormErrors';
import { ProductImageField, type SelectedImage } from './ProductImageField';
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
  slug: 'product-slug',
  categoryId: 'product-category',
  description: 'product-description',
  price: 'product-price',
  stock: 'product-stock',
  isActive: 'product-active',
  imageUrl: 'product-image-url',
};

export interface ProductFormProps {
  /** Edit mode when set (PATCH with only the changed fields); otherwise create (POST). */
  product?: ProductRead;
  categories: CategoryRead[];
  categoriesError?: boolean;
  onSaved: (product: ProductRead, mode: 'create' | 'update') => void;
  /** Where "Отмена" leads. */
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
  const toast = useToast();
  const navigate = useNavigate();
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
  const [formError, setFormError] = useState<string | null>(null);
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
          title: 'Товар создан, но фото не загрузилось',
          message: imageError,
          action: { label: 'Открыть товар', onClick: () => navigate(`/admin/products/${saved.id}`) },
        });
      }
    },
    onError: (error) => {
      const mapped = mapApiError(error, PRODUCT_API_FIELDS, PRODUCT_API_DETAILS);
      flushSync(() => {
        setServerErrors(mapped.fieldErrors);
        setFormError(mapped.formError ?? 'Не удалось сохранить товар: исправьте ошибки в форме.');
      });
      focusFirstError(PRODUCT_FIELD_ORDER, mapped.fieldErrors, (f) => FIELD_IDS[f]);
    },
  });

  const dirty = isProductDirty(values, initialValues) || image !== null;
  const guardUnload = dirty && !mutation.isPending && !mutation.isSuccess;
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
    if (mutation.isPending) return;
    const errors = validateProduct(values);
    setSubmitted(true);
    setServerErrors({});
    if (Object.keys(errors).length > 0) {
      flushSync(() => {
        setClientErrors(errors);
        setFormError('Проверьте выделенные поля.');
      });
      focusFirstError(PRODUCT_FIELD_ORDER, errors, (f) => FIELD_IDS[f]);
      return;
    }
    setClientErrors({});
    setFormError(null);
    if (product && Object.keys(buildUpdatePayload(values, product)).length === 0) {
      toast.info('Изменений нет — сохранять нечего.');
      return;
    }
    mutation.mutate(values);
  };

  // Category options: keep the product's current category even if the list failed to load.
  const categoryOptions = categories.map((c) => ({ value: String(c.id), label: c.name }));
  if (product?.category && !categories.some((c) => c.id === product.category?.id)) {
    categoryOptions.push({ value: String(product.category.id), label: product.category.name });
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
      <form className={styles.form} onSubmit={onSubmit} noValidate aria-label={isEdit ? 'Редактирование товара' : 'Новый товар'}>
        <Card as="section" padding="lg" title="Основное" className={styles.section}>
          <div className={styles.fields}>
            <FormField label="Название" id={FIELD_IDS.name} required error={errorFor('name')}>
              <Input
                value={values.name}
                maxLength={PRODUCT_NAME_MAX}
                autoComplete="off"
                placeholder="Например, Смартфон Nova X1"
                onChange={(e) => {
                  const name = e.target.value;
                  change(slugAuto ? { name, slug: productSlug(name) } : { name });
                }}
              />
            </FormField>

            <FormField
              label="Slug (адрес страницы)"
              id={FIELD_IDS.slug}
              required
              error={errorFor('slug')}
              hint={
                <>
                  {slugAuto ? 'Заполняется автоматически из названия. ' : null}
                  Адрес на витрине: <span className={styles.mono}>/product/{slugPreview}</span>
                </>
              }
            >
              <Input
                value={values.slug}
                maxLength={PRODUCT_SLUG_MAX}
                autoComplete="off"
                spellCheck={false}
                autoCapitalize="none"
                placeholder="smartfon-nova-x1"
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
                      change({ slug: productSlug(values.name) });
                    }}
                  />
                }
              />
            </FormField>

            <FormField
              label="Категория"
              id={FIELD_IDS.categoryId}
              error={errorFor('categoryId')}
              hint={categoriesError ? 'Не удалось загрузить список категорий — попробуйте обновить страницу.' : undefined}
            >
              <Select
                value={values.categoryId}
                placeholder="Без категории"
                options={categoryOptions}
                onChange={(e) => change({ categoryId: e.target.value })}
              />
            </FormField>

            <FormField label="Описание" id={FIELD_IDS.description} optional error={errorFor('description')}>
              <Textarea
                value={values.description}
                rows={5}
                placeholder="Пара предложений о вымышленном товаре"
                onChange={(e) => change({ description: e.target.value })}
              />
            </FormField>
          </div>
        </Card>

        <Card as="section" padding="lg" title="Цена и наличие" className={styles.section}>
          <div className={styles.fields}>
            <div className={styles.row}>
              <FormField
                label="Цена"
                id={FIELD_IDS.price}
                required
                error={errorFor('price')}
                hint={price.value ? `На витрине: ${formatMoney(price.value)}` : 'Например, 1990 или 1990,50.'}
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
                label="Остаток на складе, шт."
                id={FIELD_IDS.stock}
                required
                error={errorFor('stock')}
                hint="0 — товар будет показан как «Нет в наличии»."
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
              label="Показывать на витрине"
              description="Скрытые товары видны только в админ-панели."
              checked={values.isActive}
              onCheckedChange={(isActive) => change({ isActive })}
            />
          </div>
        </Card>

        <Card as="section" padding="lg" title="Изображение" className={styles.section}>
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
              label="Ссылка на изображение"
              id={FIELD_IDS.imageUrl}
              optional
              error={errorFor('imageUrl')}
              hint="Вместо загрузки файла можно указать адрес https:// или путь на этом сайте. Без изображения показывается заглушка категории."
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

        {formError ? (
          <Alert tone="danger" role="alert">
            {formError}
          </Alert>
        ) : null}

        <div className={styles.actions}>
          <LinkButton to={cancelTo} variant="secondary">
            Отмена
          </LinkButton>
          <Button type="submit" loading={mutation.isPending} iconLeft={<Icon name="check" size={18} />}>
            {isEdit ? 'Сохранить изменения' : 'Создать товар'}
          </Button>
        </div>
      </form>

      <aside className={styles.previewColumn} aria-label="Предпросмотр карточки">
        <Card padding="md" className={styles.preview}>
          <p className={styles.previewLabel}>Предпросмотр</p>
          <ProductImage
            src={image?.preview ?? imageUrl}
            alt={values.name.trim() || 'Изображение товара'}
            categorySlug={selectedCategory?.slug}
            aspect="landscape"
          />
          <div className={styles.previewBody}>
            <p className={styles.previewCategory}>{selectedCategory?.name ?? 'Без категории'}</p>
            <p className={styles.previewName}>{values.name.trim() || 'Название товара'}</p>
            {price.value ? <Price value={price.value} size="lg" /> : <span className="muted">Цена не указана</span>}
            <div className={styles.previewBadges}>
              {stockNumber === null ? null : stockNumber > 0 ? (
                <Badge tone="success">В наличии: {stockNumber} шт.</Badge>
              ) : (
                <Badge tone="danger">Нет в наличии</Badge>
              )}
              {values.isActive ? <Badge tone="teal">На витрине</Badge> : <Badge tone="gray">Скрыт</Badge>}
            </div>
          </div>
        </Card>
      </aside>
    </div>
  );
}
