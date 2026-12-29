import { useId, useRef, useState, type FormEvent } from 'react';
import type { CategoryRead } from '../../../api/types';
import { useI18n } from '../../../i18n';
import { cn } from '../../../lib/cn';
import { localName } from '../../../lib/localized';
import { Button, Icon, Input, Skeleton, Switch } from '../../../ui';
import {
  CURRENCY_SIGN,
  PRICE_FORMAT_ERROR,
  activeFilterCount,
  normalizePrice,
  priceRangeError,
  type CatalogFilters,
} from '../catalogFilters';
import styles from './CatalogFiltersPanel.module.css';

export interface CatalogFiltersPanelProps {
  filters: CatalogFilters;
  categories: CategoryRead[] | undefined;
  categoriesLoading?: boolean;
  categoriesError?: boolean;
  onRetryCategories?: () => void;
  onChange: (patch: Partial<CatalogFilters>) => void;
  onReset: () => void;
  /** Show the "Reset filters" button at the bottom (the mobile dialog has its own). Default true. */
  showReset?: boolean;
  className?: string;
}

/** Category / price / availability filters. Every change is applied to the URL by the parent. */
export function CatalogFiltersPanel({
  filters,
  categories,
  categoriesLoading = false,
  categoriesError = false,
  onRetryCategories,
  onChange,
  onReset,
  showReset = true,
  className,
}: CatalogFiltersPanelProps) {
  const { t } = useI18n();
  const radioName = useId();
  const knownCategory = categories?.some((c) => c.slug === filters.category) ?? false;

  return (
    <div className={cn(styles.panel, className)}>
      <fieldset className={styles.group}>
        <legend className={styles.legend}>{t('common.category')}</legend>
        {categoriesLoading ? (
          <div className={styles.skeletons} aria-hidden="true">
            {Array.from({ length: 5 }, (_, i) => (
              <Skeleton key={i} height="2rem" />
            ))}
          </div>
        ) : (
          <div className={styles.options}>
            <label className={styles.option}>
              <input
                type="radio"
                name={radioName}
                value=""
                className={styles.radio}
                checked={!filters.category}
                onChange={() => onChange({ category: null })}
              />
              <span>{t('common.allProducts')}</span>
            </label>
            {categories?.map((category) => (
              <label key={category.id} className={styles.option}>
                <input
                  type="radio"
                  name={radioName}
                  value={category.slug}
                  className={styles.radio}
                  checked={filters.category === category.slug}
                  onChange={() => onChange({ category: category.slug })}
                />
                <span>{localName(category)}</span>
              </label>
            ))}
            {filters.category && categories && !knownCategory ? (
              <p className={styles.note}>{t('catalog.unknownCategory', { category: filters.category })}</p>
            ) : null}
            {categoriesError ? (
              <p className={styles.note}>
                {t('catalog.categoriesError')}{' '}
                {onRetryCategories ? (
                  <button type="button" className={styles.inlineButton} onClick={onRetryCategories}>
                    {t('common.retry')}
                  </button>
                ) : null}
              </p>
            ) : null}
          </div>
        )}
      </fieldset>

      <PriceFilter
        key={`${filters.minPrice}|${filters.maxPrice}`}
        minPrice={filters.minPrice}
        maxPrice={filters.maxPrice}
        onApply={(minPrice, maxPrice) => onChange({ minPrice, maxPrice })}
      />

      <fieldset className={styles.group}>
        <legend className={styles.legend}>{t('common.availability')}</legend>
        <Switch
          label={t('common.onlyInStock')}
          checked={filters.inStock}
          onCheckedChange={(checked) => onChange({ inStock: checked })}
        />
      </fieldset>

      {showReset && activeFilterCount(filters) > 0 ? (
        <Button variant="ghost" iconLeft={<Icon name="close" size={16} />} onClick={onReset} fullWidth>
          {t('catalog.resetFilters')}
        </Button>
      ) : null}
    </div>
  );
}

interface PriceFilterProps {
  minPrice: string;
  maxPrice: string;
  onApply: (minPrice: string, maxPrice: string) => void;
}

/**
 * Price range with local drafts (remounted when the URL values change).
 * Invalid input or min > max shows an inline hint and is never sent to the API.
 */
function PriceFilter({ minPrice, maxPrice, onApply }: PriceFilterProps) {
  const { t, tm } = useI18n();
  const id = useId();
  const minRef = useRef<HTMLInputElement>(null);
  const maxRef = useRef<HTMLInputElement>(null);
  const [minDraft, setMinDraft] = useState(minPrice);
  const [maxDraft, setMaxDraft] = useState(maxPrice);

  const min = normalizePrice(minDraft);
  const max = normalizePrice(maxDraft);
  const minInvalid = min === null;
  const maxInvalid = max === null;
  const rangeError = min !== null && max !== null ? priceRangeError(min, max) : null;
  const error = minInvalid || maxInvalid ? PRICE_FORMAT_ERROR : rangeError;
  const errorId = `${id}-error`;
  const changed = min !== minPrice || max !== maxPrice;
  const hasValue = minPrice !== '' || maxPrice !== '';

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (min === null) {
      minRef.current?.focus();
      return;
    }
    if (max === null || rangeError) {
      maxRef.current?.focus();
      return;
    }
    if (changed) onApply(min, max);
  };

  return (
    <form className={styles.priceForm} onSubmit={onSubmit} noValidate>
      <fieldset className={styles.group}>
        <legend className={styles.legend}>{t('catalog.priceLegend', { currency: CURRENCY_SIGN })}</legend>
        <div className={styles.priceRow}>
          <div className={styles.priceField}>
            <label htmlFor={`${id}-min`} className={styles.priceLabel}>
              {t('catalog.priceMin')}
            </label>
            <Input
              ref={minRef}
              id={`${id}-min`}
              name="min_price"
              inputMode="decimal"
              autoComplete="off"
              placeholder="0"
              maxLength={16}
              value={minDraft}
              onChange={(e) => setMinDraft(e.target.value)}
              invalid={minInvalid || Boolean(rangeError)}
              aria-describedby={error ? errorId : undefined}
            />
          </div>
          <span className={styles.dash} aria-hidden="true">
            –
          </span>
          <div className={styles.priceField}>
            <label htmlFor={`${id}-max`} className={styles.priceLabel}>
              {t('catalog.priceMax')}
            </label>
            <Input
              ref={maxRef}
              id={`${id}-max`}
              name="max_price"
              inputMode="decimal"
              autoComplete="off"
              maxLength={16}
              value={maxDraft}
              onChange={(e) => setMaxDraft(e.target.value)}
              invalid={maxInvalid || Boolean(rangeError)}
              aria-describedby={error ? errorId : undefined}
            />
          </div>
        </div>
        <div aria-live="polite">
          {error ? (
            <p id={errorId} className={styles.error}>
              <Icon name="alertCircle" size={14} />
              <span>{tm(error)}</span>
            </p>
          ) : null}
        </div>
        <div className={styles.priceActions}>
          <Button type="submit" variant="secondary" size="sm" disabled={!changed && !error}>
            {t('common.apply')}
          </Button>
          {hasValue ? (
            <Button variant="ghost" size="sm" onClick={() => onApply('', '')}>
              {t('catalog.resetPrice')}
            </Button>
          ) : null}
        </div>
      </fieldset>
    </form>
  );
}
