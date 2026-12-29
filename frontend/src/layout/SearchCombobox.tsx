import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import { catalogApi } from '../api';
import { SUGGEST_QUERY_MAX } from '../api/types';
import { useI18n } from '../i18n';
import { catalogUrl, productUrl } from '../lib/catalogUrl';
import { cn } from '../lib/cn';
import { focusMain } from '../lib/focusMain';
import { queryKeys } from '../lib/queryKeys';
import { useDebouncedValue } from '../lib/useDebouncedValue';
import { Highlight } from '../pages/storefront/components/Highlight';
import { IconButton } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { Input } from '../ui/Input';
import { Price } from '../ui/Price';
import { ProductImage } from '../ui/ProductImage';
import { localName } from '../lib/localized';
import styles from './SearchCombobox.module.css';
import {
  SUGGEST_DEBOUNCE_MS,
  SUGGEST_LIMIT,
  SUGGEST_MIN_CHARS,
  buildSearchOptions,
  moveActiveIndex,
  type SearchOption,
} from './searchOptions';

export interface SearchComboboxProps {
  /** id of the input (unique per instance: header, mobile header, drawer). */
  id: string;
  /** Called after a search was submitted or a suggestion picked (closes the mobile drawer). */
  onSubmitted?: () => void;
}

/**
 * Header catalog search: a WAI-ARIA 1.2 combobox with a listbox popup of suggestions
 * (GET /products/suggest, debounced, from 2 characters). Enter without an active option submits
 * the normal catalog search (/catalog?q=).
 */
export function SearchCombobox(props: SearchComboboxProps) {
  const location = useLocation();
  const [params] = useSearchParams();
  const currentQ = location.pathname === '/catalog' ? (params.get('q') ?? '') : '';
  // A new catalog query in the URL resets the text.
  return <SearchComboboxField key={currentQ} initialValue={currentQ} {...props} />;
}

function SearchComboboxField({ id, onSubmitted, initialValue }: SearchComboboxProps & { initialValue: string }) {
  const { lang, t, rich } = useI18n();
  const navigate = useNavigate();
  const location = useLocation();
  const baseId = useId();
  const listboxId = `${baseId}-listbox`;
  const [value, setValue] = useState(initialValue);
  /** The popup is open for this location only: any navigation closes it. */
  const [openAt, setOpenAt] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  /** Set by the arrow keys: aria-activedescendant alone does not scroll the list. */
  const scrollToActive = useRef(false);

  const term = value.trim();
  // The suggest endpoint accepts at most 100 characters (the catalog search itself allows 200).
  const debounced = useDebouncedValue(term.slice(0, SUGGEST_QUERY_MAX), SUGGEST_DEBOUNCE_MS);
  const ready = term.length >= SUGGEST_MIN_CHARS && debounced.length >= SUGGEST_MIN_CHARS;
  const suggestQuery = useQuery({
    queryKey: queryKeys.products.suggest(debounced.toLowerCase(), SUGGEST_LIMIT, lang),
    queryFn: ({ signal }) => catalogApi.suggestProducts(debounced, SUGGEST_LIMIT, lang, signal),
    enabled: ready,
    staleTime: 5 * 60 * 1000,
    retry: false,
    placeholderData: keepPreviousData,
  });
  const data = ready && !suggestQuery.isError ? suggestQuery.data : undefined;
  const loading = term.length >= SUGGEST_MIN_CHARS && !data && !suggestQuery.isError;

  const open = openAt === location.key && term.length >= SUGGEST_MIN_CHARS;
  const options = buildSearchOptions(baseId, data);
  const activeIndex = open ? options.findIndex((o) => o.id === activeId) : -1;
  const active = activeIndex >= 0 ? options[activeIndex] : undefined;
  const highlight = data?.did_you_mean?.trim() || term;

  useEffect(() => {
    if (!scrollToActive.current) return;
    scrollToActive.current = false;
    if (activeId) document.getElementById(activeId)?.scrollIntoView?.({ block: 'nearest' });
  }, [activeId]);

  const close = () => {
    setOpenAt(null);
    setActiveId(null);
  };

  /** After a navigation: on to the results, which also hides the on-screen keyboard of a phone. */
  const finish = () => {
    focusMain();
    onSubmitted?.();
  };

  const searchFor = (text: string) => {
    close();
    navigate(catalogUrl({ q: text }));
    finish();
  };

  const activateFromKeyboard = (option: SearchOption | undefined) => {
    scrollToActive.current = true;
    setActiveId(option?.id ?? null);
  };

  const choose = (option: SearchOption) => {
    close();
    switch (option.kind) {
      case 'fix':
        setValue(option.text);
        navigate(catalogUrl({ q: option.text }));
        break;
      case 'product':
        navigate(productUrl(option.product.slug));
        break;
      case 'category':
        navigate(catalogUrl({ category: option.category.slug }));
        break;
      case 'all':
        navigate(catalogUrl({ q: term }));
        break;
    }
    finish();
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    searchFor(term);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    // An input method (Chinese, Japanese...) uses the same keys for its own candidate list.
    if (event.nativeEvent.isComposing) return;
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        if (term.length < SUGGEST_MIN_CHARS) return;
        event.preventDefault();
        if (!open) setOpenAt(location.key);
        activateFromKeyboard(options[moveActiveIndex(open ? activeIndex : -1, options.length, event.key)]);
        return;
      }
      case 'Home':
      case 'End': {
        // With an active option the keys move inside the list, otherwise they move the caret.
        if (!open || activeIndex < 0) return;
        event.preventDefault();
        activateFromKeyboard(options[moveActiveIndex(activeIndex, options.length, event.key)]);
        return;
      }
      case 'Enter': {
        if (active) {
          event.preventDefault();
          choose(active);
        }
        return;
      }
      case 'Escape': {
        if (open) {
          event.preventDefault();
          close();
        } else if (value) {
          event.preventDefault();
          setValue('');
        }
        return;
      }
      default:
        return;
    }
  };

  const productOptions = options.filter((o) => o.kind === 'product');
  const categoryOptions = options.filter((o) => o.kind === 'category');
  const fixOption = options.find((o) => o.kind === 'fix');
  const allOption = options[options.length - 1];

  let status = '';
  if (open && data) {
    const parts: string[] = [];
    if (data.products.length > 0) parts.push(t('common.productCount', { count: data.products.length }));
    if (data.categories.length > 0) parts.push(t('common.categoryCount', { count: data.categories.length }));
    const [first, second] = parts;
    if (first === undefined) status = t('search.statusNone');
    else status = t('search.statusFound', { items: second ? t('search.statusJoin', { first, second }) : first });
    if (fixOption?.kind === 'fix') status = `${t('search.didYouMean', { text: fixOption.text })}. ${status}`;
  }

  const optionProps = (option: SearchOption) => ({
    id: option.id,
    role: 'option' as const,
    'aria-selected': option.id === active?.id,
    className: cn(styles.option, option.id === active?.id && styles.optionActive),
    onMouseMove: () => {
      if (activeId !== option.id) setActiveId(option.id);
    },
    onClick: () => choose(option),
  });

  return (
    <form role="search" className={styles.form} onSubmit={onSubmit}>
      <label htmlFor={id} className="visually-hidden">
        {t('search.label')}
      </label>
      <div className={styles.field}>
        <Input
          id={id}
          className={styles.input}
          name="q"
          type="search"
          role="combobox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={active?.id}
          value={value}
          placeholder={t('search.placeholder')}
          autoComplete="off"
          spellCheck={false}
          maxLength={200}
          enterKeyHint="search"
          iconLeft={<Icon name="search" size={18} />}
          onChange={(e) => {
            setValue(e.target.value);
            setActiveId(null);
            setOpenAt(location.key);
          }}
          onKeyDown={onKeyDown}
          onBlur={close}
        />
        {/* Kept in the DOM (aria-controls must point to an element); hidden while closed. */}
        <div
          className={styles.popup}
          hidden={!open}
          // Keep the focus in the input while clicking an option.
          onMouseDown={(e) => e.preventDefault()}
        >
          {loading ? (
            <p className={styles.note} aria-hidden="true">
              {t('search.searching')}
            </p>
          ) : null}
          {open && data && data.products.length === 0 && data.categories.length === 0 && !fixOption ? (
            <p className={styles.note} aria-hidden="true">
              {t('search.nothing')}
            </p>
          ) : null}
          <div id={listboxId} role="listbox" aria-label={t('search.suggestions')} className={styles.listbox}>
            {open ? (
              <>
                {fixOption?.kind === 'fix' ? (
                  <div {...optionProps(fixOption)}>
                    <Icon name="sparkles" size={18} className={styles.optionIcon} />
                    <span className={styles.optionText}>
                      <span>{rich('search.didYouMean', { text: <strong>{fixOption.text}</strong> })}</span>
                    </span>
                  </div>
                ) : null}
                {productOptions.length > 0 ? (
                  <div role="group" aria-labelledby={`${baseId}-products`} className={styles.group}>
                    <div id={`${baseId}-products`} role="presentation" className={styles.groupLabel}>
                      {t('common.products')}
                    </div>
                    {productOptions.map((option) =>
                      option.kind === 'product' ? (
                        <div key={option.id} {...optionProps(option)}>
                          <span className={styles.thumb} aria-hidden="true">
                            <ProductImage
                              src={option.product.image_url}
                              alt=""
                              categorySlug={option.product.category?.slug}
                              size="sm"
                              rounded="sm"
                            />
                          </span>
                          <span className={styles.optionText}>
                            <span className={styles.productName}>
                              <Highlight text={localName(option.product)} query={highlight} />
                            </span>
                            {option.product.category ? (
                              <span className={styles.optionMeta}>{localName(option.product.category)}</span>
                            ) : null}
                          </span>
                          <Price value={option.product.price} size="sm" className={styles.price} />
                        </div>
                      ) : null,
                    )}
                  </div>
                ) : null}
                {categoryOptions.length > 0 ? (
                  <div role="group" aria-labelledby={`${baseId}-categories`} className={styles.group}>
                    <div id={`${baseId}-categories`} role="presentation" className={styles.groupLabel}>
                      {t('common.categories')}
                    </div>
                    {categoryOptions.map((option) =>
                      option.kind === 'category' ? (
                        <div key={option.id} {...optionProps(option)}>
                          <Icon name="tag" size={18} className={styles.optionIcon} />
                          <span className={styles.optionText}>
                            <span>
                              <span className="visually-hidden">{t('search.categoryPrefix')}</span>{' '}
                              <Highlight text={localName(option.category)} query={highlight} />
                            </span>
                          </span>
                        </div>
                      ) : null,
                    )}
                  </div>
                ) : null}
                <div {...optionProps(allOption)} className={cn(optionProps(allOption).className, styles.allOption)}>
                  <Icon name="search" size={18} className={styles.optionIcon} />
                  <span className={styles.optionText}>
                    {term ? t('search.showAllFor', { query: term }) : t('search.showAll')}
                  </span>
                  <Icon name="arrowRight" size={16} className={styles.optionIcon} />
                </div>
              </>
            ) : null}
          </div>
        </div>
      </div>
      <IconButton
        type="submit"
        variant="secondary"
        label={t('search.submit')}
        icon={<Icon name="search" size={18} />}
      />
      <p role="status" className="visually-hidden">
        {status}
      </p>
    </form>
  );
}
