import { useMutation } from '@tanstack/react-query';
import { useId, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { catalogApi, errorMessage } from '../../../api';
import type { ProductRead } from '../../../api/types';
import { cn } from '../../../lib/cn';
import { validateProductImageFile } from '../../../lib/productImages';
import { Button, ConfirmDialog, Icon, ProductImage, Spinner, useToast } from '../../../ui';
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
  const toast = useToast();
  const inputId = useId();
  const hintId = useId();
  const errorId = useId();
  const readToken = useRef(0);
  const [error, setError] = useState<string | null>(null);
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
      toast.success('Фото товара загружено');
    },
    onError: (e) => setError(errorMessage(e)),
  });

  const remove = useMutation({
    mutationFn: () => catalogApi.deleteProductImage(product?.id ?? 0),
    onSuccess: (saved) => {
      setConfirmDelete(false);
      setError(null);
      onImageChanged?.(saved);
      toast.success('Фото товара удалено');
    },
    onError: (e) => {
      setConfirmDelete(false);
      setError(errorMessage(e));
    },
  });

  const busy = disabled || upload.isPending || remove.isPending;

  const pick = (file: File | undefined) => {
    if (!file || busy) return;
    const problem = validateProductImageFile(file);
    const token = ++readToken.current;
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    readAsDataUrl(file).then(
      (preview) => {
        if (token === readToken.current) onSelect({ file, preview });
      },
      () => {
        if (token === readToken.current) setError('Не удалось прочитать файл. Попробуйте выбрать его ещё раз.');
      },
    );
  };

  const onInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    pick(event.target.files?.[0]);
    // Allow picking the same file again after "Отменить".
    event.target.value = '';
  };

  const onDragOver = (event: DragEvent<HTMLElement>) => {
    if (busy || !Array.from(event.dataTransfer.types).includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    setDragOver(true);
  };

  const onDrop = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    setDragOver(false);
    if (busy) return;
    const files = event.dataTransfer.files;
    if (files.length > 1) {
      setError('Перетащите один файл.');
      return;
    }
    pick(files[0]);
  };

  const previewSrc = selected?.preview ?? currentUrl;
  const alt = selected ? `Выбранное фото: ${selected.file.name}` : name.trim() || 'Изображение товара';

  let status = '';
  if (upload.isPending) status = 'Загружаем фото…';
  else if (remove.isPending) status = 'Удаляем фото…';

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
            aria-describedby={cn(hintId, error ? errorId : undefined)}
            aria-invalid={error ? true : undefined}
            onChange={onInputChange}
          />
          <Icon name="plus" size={22} className={styles.dropIcon} />
          <span className={styles.dropText}>
            Перетащите фото сюда или <span className={styles.dropLink}>выберите файл</span>
          </span>
          <span id={hintId} className={styles.dropHint} aria-hidden="true">
            PNG, JPEG или WebP, не больше 2 МБ.
          </span>
        </label>

        {error ? (
          <p id={errorId} className={styles.error} role="alert">
            <Icon name="alertCircle" size={16} />
            {error}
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
                >
                  Загрузить фото
                </Button>
                <Button size="sm" variant="secondary" disabled={upload.isPending} onClick={() => onSelect(null)}>
                  Отменить
                </Button>
              </div>
            ) : (
              <>
                <p className={styles.note}>Фото загрузится сразу после создания товара.</p>
                <div className={styles.actions}>
                  <Button size="sm" variant="secondary" disabled={disabled} onClick={() => onSelect(null)}>
                    Убрать фото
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
              disabled={busy}
              onClick={() => setConfirmDelete(true)}
            >
              Удалить фото
            </Button>
          </div>
        ) : null}

        {isEdit && uploaded && !product.is_active ? (
          <p className={styles.note}>
            Товар скрыт с витрины, поэтому вместо загруженного фото здесь показывается заглушка. Фото снова будет
            видно, когда товар вернётся на витрину.
          </p>
        ) : null}

        <p role="status" className="visually-hidden">
          {status}
        </p>
      </div>

      {isEdit ? (
        <ConfirmDialog
          open={confirmDelete}
          tone="danger"
          title="Удалить фото товара?"
          message="Загруженное фото будет удалено. Вместо него на витрине появится стандартная картинка демо-товара или заглушка категории."
          confirmLabel="Удалить фото"
          loading={remove.isPending}
          onConfirm={() => remove.mutate()}
          onCancel={() => setConfirmDelete(false)}
        />
      ) : null}
    </div>
  );
}
