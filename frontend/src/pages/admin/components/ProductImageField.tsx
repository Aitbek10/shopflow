import { useMutation } from '@tanstack/react-query';
import { useId, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { catalogApi } from '../../../api';
import type { ProductRead } from '../../../api/types';
import { msg, translate, useI18n } from '../../../i18n/admin';
import { cn } from '../../../lib/cn';
import { validateProductImageFile } from '../../../lib/productImages';
import { DEMO_ADMIN_NOTICE_ID } from '../../../lib/demo';
import { Button, ConfirmDialog, Icon, ProductImage, Spinner, useToast } from '../../../ui';
import { useAdminReadOnly } from '../hooks/useAdminReadOnly';
import { failureText, type FormFailure } from './apiFormErrors';
import { PRODUCT_IMAGE_ACCEPT, formatFileSize, isUploadedProductImage, readAsDataUrl } from './productImageModel';
import styles from './ProductImageField.module.css';

/** A file picked in the uploader, with a data: URL for the preview. */
export interface SelectedImage {
  file: File;
  preview: string;
}

export interface ProductImageFieldProps {
  /** Edit mode: the saved product (the file is uploaded right away with PUT /products/{id}/image). */
  product?: ProductRead;
  /** Current image of the form (a valid image_url) or null. */
  currentUrl: string | null;
  categorySlug?: string | null;
  /** Product name for the alt text. */
  name: string;
  /** The picked file (create mode: uploaded after the product is created). */
  selected: SelectedImage | null;
  onSelect: (image: SelectedImage | null) => void;
  /** Edit mode: the image was uploaded or deleted. */
  onImageChanged?: (product: ProductRead) => void;
  /** Blocks picking while the form is being saved. */
  disabled?: boolean;
}

/**
 * Product photo uploader: file picker + drag and drop, client-side checks (PNG/JPEG/WebP, max 2 MB,
 * never SVG), preview, upload / delete. The backend checks the real file content again.
 */
export function ProductImageField({
  product,
  currentUrl,
  categorySlug,
  name,
  selected,
  onSelect,
  onImageChanged,
  disabled = false,
}: ProductImageFieldProps) {
  const { t, rich } = useI18n();
  const toast = useToast();
  // Read-only demo admin: picking, uploading and deleting are disabled (with an explanation).
  const { readOnly, lock } = useAdminReadOnly();
  const inputId = useId();
  const hintId = useId();
  const errorId = useId();
  const readToken = useRef(0);
  const [error, setError] = useState<FormFailure | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const isEdit = product !== undefined;
  const uploaded = isUploadedProductImage(currentUrl, product?.id);

  const upload = useMutation({
    mutationFn: (image: SelectedImage) => catalogApi.uploadProductImage(product?.id ?? 0, image.file),
    onSuccess: (saved) => {
      onSelect(null);
      setError(null);
      onImageChanged?.(saved);
      toast.success(translate('adminProducts.imageUploaded'));
    },
    onError: (e) => setError({ error: e }),
  });

  const remove = useMutation({
    mutationFn: () => catalogApi.deleteProductImage(product?.id ?? 0),
    onSuccess: (saved) => {
      setConfirmDelete(false);
      setError(null);
      onImageChanged?.(saved);
      toast.success(translate('adminProducts.imageDeleted'));
    },
    onError: (e) => {
      setConfirmDelete(false);
      setError({ error: e });
    },
  });

  const busy = disabled || readOnly || upload.isPending || remove.isPending;

  const pick = (file: File | undefined) => {
    if (!file || busy) return;
    const problem = validateProductImageFile(file);
    const token = ++readToken.current;
    if (problem) {
      setError({ message: problem });
      return;
    }
    setError(null);
    readAsDataUrl(file).then(
      (preview) => {
        if (token === readToken.current) onSelect({ file, preview });
      },
      () => {
        if (token === readToken.current) setError({ message: msg('adminProducts.imageReadError') });
      },
    );
  };

  const onInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    pick(event.target.files?.[0]);
    // Allow picking the same file again after cancelling.
    event.target.value = '';
  };

  const onDragOver = (event: DragEvent<HTMLElement>) => {
    if (!Array.from(event.dataTransfer.types).includes('Files')) return;
    // Accepted or not: otherwise the browser leaves the page and opens the dropped file.
    event.preventDefault();
    event.dataTransfer.dropEffect = busy ? 'none' : 'copy';
    if (!busy) setDragOver(true);
  };

  const onDrop = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    setDragOver(false);
    if (busy) return;
    const files = event.dataTransfer.files;
    if (files.length > 1) {
      setError({ message: msg('adminProducts.imageOneFile') });
      return;
    }
    pick(files[0]);
  };

  const previewSrc = selected?.preview ?? currentUrl;
  const alt = selected
    ? t('adminProducts.imageSelectedAlt', { file: selected.file.name })
    : name.trim() || t('adminProducts.imageAlt');

  let status = '';
  if (upload.isPending) status = t('adminProducts.imageUploading');
  else if (remove.isPending) status = t('adminProducts.imageDeleting');

  return (
    <div className={styles.root}>
      <div className={styles.preview}>
        <ProductImage src={previewSrc} alt={alt} categorySlug={categorySlug} aspect="square" />
        {upload.isPending || remove.isPending ? (
          <span className={styles.previewBusy} aria-hidden="true">
            <Spinner size="lg" />
          </span>
        ) : null}
      </div>

      <div className={styles.controls}>
        <label
          htmlFor={inputId}
          className={cn(styles.dropzone, dragOver && styles.dragOver, busy && styles.dropzoneDisabled)}
          title={readOnly ? t('demo.adminLockedTitle') : undefined}
          onDragOver={onDragOver}
          onDragEnter={onDragOver}
          onDragLeave={() => setDragOver(false)}
          onDrop={onDrop}
          data-testid="image-dropzone"
        >
          <input
            id={inputId}
            type="file"
            accept={PRODUCT_IMAGE_ACCEPT}
            className="visually-hidden"
            disabled={busy}
            aria-describedby={cn(hintId, error ? errorId : undefined, readOnly && DEMO_ADMIN_NOTICE_ID)}
            aria-invalid={error ? true : undefined}
            onChange={onInputChange}
          />
          <Icon name="plus" size={22} className={styles.dropIcon} />
          <span className={styles.dropText}>
            {rich('adminProducts.imageDrop', {
              choose: <span className={styles.dropLink}>{t('adminProducts.imageChoose')}</span>,
            })}
          </span>
          <span id={hintId} className={styles.dropHint} aria-hidden="true">
            {t('adminProducts.imageRules')}
          </span>
        </label>

        {error ? (
          <p id={errorId} className={styles.error} role="alert">
            <Icon name="alertCircle" size={16} />
            {failureText(error)}
          </p>
        ) : null}

        {selected ? (
          <div className={styles.selected}>
            <p className={styles.fileName}>
              <span className={styles.fileNameText}>{selected.file.name}</span>
              <span className={styles.fileSize}>{formatFileSize(selected.file.size)}</span>
            </p>
            {isEdit ? (
              <div className={styles.actions}>
                <Button
                  size="sm"
                  loading={upload.isPending}
                  iconLeft={<Icon name="check" size={16} />}
                  onClick={() => upload.mutate(selected)}
                  {...lock}
                >
                  {t('adminProducts.imageUpload')}
                </Button>
                <Button size="sm" variant="secondary" disabled={upload.isPending} onClick={() => onSelect(null)}>
                  {t('adminProducts.imageCancel')}
                </Button>
              </div>
            ) : (
              <>
                <p className={styles.note}>{t('adminProducts.imageLater')}</p>
                <div className={styles.actions}>
                  <Button size="sm" variant="secondary" disabled={disabled} onClick={() => onSelect(null)}>
                    {t('adminProducts.imageUnselect')}
                  </Button>
                </div>
              </>
            )}
          </div>
        ) : null}

        {isEdit && uploaded && !selected ? (
          <div className={styles.actions}>
            <Button
              size="sm"
              variant="ghost"
              iconLeft={<Icon name="trash" size={16} />}
              disabled={disabled || upload.isPending || remove.isPending}
              onClick={() => setConfirmDelete(true)}
              {...lock}
            >
              {t('adminProducts.imageDelete')}
            </Button>
          </div>
        ) : null}

        {isEdit && uploaded && !product.is_active ? (
          <p className={styles.note}>{t('adminProducts.imageHiddenNote')}</p>
        ) : null}

        <p role="status" className="visually-hidden">
          {status}
        </p>
      </div>

      {isEdit ? (
        <ConfirmDialog
          open={confirmDelete}
          tone="danger"
          title={t('adminProducts.imageDeleteTitle')}
          message={t('adminProducts.imageDeleteText')}
          confirmLabel={t('adminProducts.imageDelete')}
          loading={remove.isPending}
          onConfirm={() => remove.mutate()}
          onCancel={() => setConfirmDelete(false)}
        />
      ) : null}
    </div>
  );
}
