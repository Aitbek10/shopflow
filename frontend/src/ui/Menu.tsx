import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { cn } from '../lib/cn';
import { Icon, type IconName } from './Icon';
import styles from './Menu.module.css';

export type MenuItem =
  | {
      type?: 'item';
      label: string;
      icon?: IconName;
      /** Router link target. */
      to?: string;
      onSelect?: () => void;
      tone?: 'default' | 'danger';
    }
  | { type: 'separator' };

export interface MenuProps {
  /** Content of the trigger button. */
  trigger: ReactNode;
  /** Accessible name of the trigger (when its content is not descriptive). */
  triggerLabel?: string;
  triggerClassName?: string;
  items: MenuItem[];
  /** Non-interactive header inside the menu (e.g. the user's email). */
  header?: ReactNode;
  align?: 'start' | 'end';
  className?: string;
}

/**
 * Accessible dropdown menu (menu button pattern): Enter/Space/ArrowDown opens, arrows move,
 * Home/End, Esc closes and returns focus, click outside / Tab closes.
 */
export function Menu({ trigger, triggerLabel, triggerClassName, items, header, align = 'end', className }: MenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<(HTMLElement | null)[]>([]);
  const menuId = useId();
  const pendingFocus = useRef<'first' | 'last' | null>(null);

  const actionable = items
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => item.type !== 'separator');

  const focusItem = (pos: number) => {
    const entry = actionable[(pos + actionable.length) % actionable.length];
    if (entry) itemRefs.current[entry.index]?.focus();
  };

  useEffect(() => {
    if (!open) return;
    const root = rootRef.current;
    if (pendingFocus.current && root) {
      const els = root.querySelectorAll<HTMLElement>('[role="menuitem"]');
      const target = pendingFocus.current === 'first' ? els[0] : els[els.length - 1];
      pendingFocus.current = null;
      target?.focus();
    }
    const onPointerDown = (e: PointerEvent) => {
      if (root && !root.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  const close = (restore = true) => {
    setOpen(false);
    if (restore) buttonRef.current?.focus();
  };

  const onButtonKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'Escape' && open) {
      e.preventDefault();
      setOpen(false);
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (open) focusItem(0);
      else {
        pendingFocus.current = 'first';
        setOpen(true);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (open) focusItem(actionable.length - 1);
      else {
        pendingFocus.current = 'last';
        setOpen(true);
      }
    }
  };

  const onMenuKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const current = actionable.findIndex(({ index }) => itemRefs.current[index] === document.activeElement);
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        focusItem(current + 1);
        break;
      case 'ArrowUp':
        e.preventDefault();
        focusItem(current - 1);
        break;
      case 'Home':
        e.preventDefault();
        focusItem(0);
        break;
      case 'End':
        e.preventDefault();
        focusItem(actionable.length - 1);
        break;
      case 'Escape':
        e.preventDefault();
        e.stopPropagation();
        close();
        break;
      case 'Tab':
        setOpen(false);
        break;
      default:
    }
  };

  return (
    <div ref={rootRef} className={cn(styles.root, className)}>
      <button
        ref={buttonRef}
        type="button"
        className={triggerClassName}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={triggerLabel}
        onClick={() => {
          // Mouse/touch open moves focus to the first item (menu button pattern).
          if (!open) pendingFocus.current = 'first';
          setOpen(!open);
        }}
        onKeyDown={onButtonKeyDown}
      >
        {trigger}
      </button>
      {open ? (
        <div
          id={menuId}
          role="menu"
          aria-label={triggerLabel}
          className={cn(styles.menu, align === 'start' && styles.alignStart)}
          onKeyDown={onMenuKeyDown}
        >
          {header ? (
            <div className={styles.header} role="presentation">
              {header}
            </div>
          ) : null}
          {items.map((item, index) => {
            if (item.type === 'separator') {
              return <div key={`sep-${index}`} role="separator" className={styles.separator} />;
            }
            const className = cn(styles.item, item.tone === 'danger' && styles.danger);
            const content = (
              <>
                {item.icon ? <Icon name={item.icon} size={18} /> : null}
                <span>{item.label}</span>
              </>
            );
            const select = () => {
              item.onSelect?.();
              close(!item.to);
            };
            return item.to ? (
              <Link
                key={item.label}
                ref={(el) => {
                  itemRefs.current[index] = el;
                }}
                to={item.to}
                role="menuitem"
                tabIndex={-1}
                className={className}
                onClick={select}
              >
                {content}
              </Link>
            ) : (
              <button
                key={item.label}
                ref={(el) => {
                  itemRefs.current[index] = el;
                }}
                type="button"
                role="menuitem"
                tabIndex={-1}
                className={className}
                onClick={select}
              >
                {content}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
