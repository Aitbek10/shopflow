import { useState } from 'react';
import { flushSync } from 'react-dom';
import { PRODUCT_SPECS_MAX, PRODUCT_SPEC_NAME_MAX, PRODUCT_SPEC_VALUE_MAX } from '../../../api/types';
import { msg, useI18n, type Message } from '../../../i18n/admin';
import { cn } from '../../../lib/cn';
import { Button, Icon, IconButton, Input } from '../../../ui';
import styles from './SpecsEditor.module.css';
import { moveSpecRow, newSpecRow, specInputId, validateSpecs, type SpecRowValue } from './specsModel';

export interface SpecsEditorProps {
  /** id of the group (the form focuses it on list-level errors). */
  id: string;
  rows: SpecRowValue[];
  onChange: (rows: SpecRowValue[]) => void;
  /** Show validation errors (after the first submit). */
  showErrors: boolean;
  /** List-level error from the server. */
  error?: Message;
  disabled?: boolean;
}

function focusById(id: string) {
  document.getElementById(id)?.focus();
}

/**
 * Editor of the product specifications ("Характеристики"): name/value rows that can be added,
 * removed and moved up/down. Validation mirrors the backend limits.
 */
export function SpecsEditor({ id, rows, onChange, showErrors, error, disabled = false }: SpecsEditorProps) {
  const { t, tm } = useI18n();
  const [announcement, setAnnouncement] = useState<Message | null>(null);
  const validation = validateSpecs(rows);
  const listError = (showErrors ? validation.list : undefined) ?? error;
  const full = rows.length >= PRODUCT_SPECS_MAX;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;

  /** The name of the row in button labels and announcements ("строка 2" while it is empty). */
  const label = (row: SpecRowValue, index: number): string | Message =>
    row.name.trim() || msg('adminProducts.specRow', { number: index + 1 });

  const update = (key: string, patch: Partial<SpecRowValue>) => {
    onChange(rows.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  };

  const add = () => {
    if (full) return;
    const row = newSpecRow();
    flushSync(() => onChange([...rows, row]));
    focusById(specInputId(row.key, 'name'));
  };

  const remove = (index: number) => {
    const row = rows[index];
    const next = rows.filter((_, i) => i !== index);
    flushSync(() => {
      onChange(next);
      setAnnouncement(msg('adminProducts.specDeleted', { spec: label(row, index) }));
    });
    const neighbour = next[Math.min(index, next.length - 1)];
    focusById(neighbour ? specInputId(neighbour.key, 'name') : `${id}-add`);
  };

  const move = (index: number, delta: -1 | 1) => {
    const row = rows[index];
    const target = index + delta;
    if (target < 0 || target >= rows.length) return;
    flushSync(() => {
      onChange(moveSpecRow(rows, index, delta));
      setAnnouncement(
        msg('adminProducts.specMoved', { spec: label(row, index), position: target + 1, total: rows.length }),
      );
    });
    // Keep the focus on the same button of the moved row (or the other one at the edge).
    const atEdge = target === 0 || target === rows.length - 1;
    const button = atEdge ? (delta === -1 ? 'down' : 'up') : delta === -1 ? 'up' : 'down';
    focusById(`${row.key}-${button}`);
  };

  return (
    <div
      id={id}
      role="group"
      aria-labelledby={`${id}-title`}
      aria-describedby={cn(hintId, listError && errorId) || undefined}
      tabIndex={-1}
      className={styles.root}
    >
      <p id={`${id}-title`} className="visually-hidden">
        {t('adminProducts.specsLabel')}
      </p>
      <p id={hintId} className={styles.hint}>
        {t('adminProducts.specsHint', {
          rows: PRODUCT_SPECS_MAX,
          name: PRODUCT_SPEC_NAME_MAX,
          value: PRODUCT_SPEC_VALUE_MAX,
        })}
      </p>

      {rows.length > 0 ? (
        <ol className={styles.list}>
          {rows.map((row, index) => {
            const errors = showErrors ? validation.rows[index] : undefined;
            const nameId = specInputId(row.key, 'name');
            const valueId = specInputId(row.key, 'value');
            const n = index + 1;
            return (
              <li key={row.key} className={styles.row}>
                <span className={styles.number} aria-hidden="true">
                  {n}
                </span>
                <div className={styles.field}>
                  <label htmlFor={nameId} className={styles.label}>
                    {t('admin.fieldName')}{' '}
                    <span className="visually-hidden">{t('adminProducts.specOf', { number: n })}</span>
                  </label>
                  <Input
                    id={nameId}
                    value={row.name}
                    maxLength={PRODUCT_SPEC_NAME_MAX * 2}
                    autoComplete="off"
                    placeholder={t('adminProducts.specNamePlaceholder')}
                    disabled={disabled}
                    invalid={Boolean(errors?.name)}
                    aria-describedby={errors?.name ? `${nameId}-error` : undefined}
                    onChange={(e) => update(row.key, { name: e.target.value })}
                  />
                  {errors?.name ? (
                    <p id={`${nameId}-error`} className={styles.error}>
                      {tm(errors.name)}
                    </p>
                  ) : null}
                </div>
                <div className={styles.field}>
                  <label htmlFor={valueId} className={styles.label}>
                    {t('adminProducts.specValue')}{' '}
                    <span className="visually-hidden">{t('adminProducts.specOf', { number: n })}</span>
                  </label>
                  <Input
                    id={valueId}
                    value={row.value}
                    maxLength={PRODUCT_SPEC_VALUE_MAX * 2}
                    autoComplete="off"
                    placeholder={t('adminProducts.specValuePlaceholder')}
                    disabled={disabled}
                    invalid={Boolean(errors?.value)}
                    aria-describedby={errors?.value ? `${valueId}-error` : undefined}
                    onChange={(e) => update(row.key, { value: e.target.value })}
                  />
                  {errors?.value ? (
                    <p id={`${valueId}-error`} className={styles.error}>
                      {tm(errors.value)}
                    </p>
                  ) : null}
                </div>
                <div className={styles.rowActions}>
                  <IconButton
                    id={`${row.key}-up`}
                    label={t('adminProducts.specMoveUp', { spec: label(row, index) })}
                    icon={<Icon name="chevronUp" size={16} />}
                    size="sm"
                    disabled={disabled || index === 0}
                    onClick={() => move(index, -1)}
                  />
                  <IconButton
                    id={`${row.key}-down`}
                    label={t('adminProducts.specMoveDown', { spec: label(row, index) })}
                    icon={<Icon name="chevronDown" size={16} />}
                    size="sm"
                    disabled={disabled || index === rows.length - 1}
                    onClick={() => move(index, 1)}
                  />
                  <IconButton
                    label={t('adminProducts.specDelete', { spec: label(row, index) })}
                    icon={<Icon name="trash" size={16} />}
                    size="sm"
                    disabled={disabled}
                    onClick={() => remove(index)}
                  />
                </div>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className={styles.empty}>{t('adminProducts.specsEmpty')}</p>
      )}

      {listError ? (
        <p id={errorId} className={styles.error} role="alert">
          {tm(listError)}
        </p>
      ) : null}

      <div className={styles.footer}>
        <Button
          id={`${id}-add`}
          variant="secondary"
          size="sm"
          iconLeft={<Icon name="plus" size={16} />}
          disabled={disabled || full}
          onClick={add}
        >
          {t('adminProducts.specAdd')}
        </Button>
        <span className={styles.counter}>
          {full
            ? t('adminProducts.specsFull', { max: PRODUCT_SPECS_MAX })
            : t('adminProducts.specsCounter', { number: rows.length, max: PRODUCT_SPECS_MAX })}
        </span>
      </div>

      <p role="status" className="visually-hidden">
        {tm(announcement)}
      </p>
    </div>
  );
}
