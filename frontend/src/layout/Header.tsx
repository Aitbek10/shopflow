import { useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { Link, NavLink, useLocation, useNavigate, useSearchParams } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { useCart } from '../cart/CartContext';
import { useFavorites } from '../favorites/FavoritesContext';
import { cn } from '../lib/cn';
import { catalogUrl } from '../lib/catalogUrl';
import { DEMO_NOTICE } from '../lib/demo';
import { formatCount } from '../lib/format';
import { IconButton, LinkButton } from '../ui/Button';
import { Icon, type IconName } from '../ui/Icon';
import { Input } from '../ui/Input';
import { Menu, type MenuItem } from '../ui/Menu';
import { useToast } from '../ui/toastContext';
import { useBodyScrollLock, useFocusTrap } from '../ui/useFocusTrap';
import styles from './Header.module.css';
import { useCategories } from './useCategories';

function SearchForm({ id, onSubmitted }: { id: string; onSubmitted?: () => void }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const currentQ = location.pathname === '/catalog' ? (params.get('q') ?? '') : '';

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const q = String(new FormData(e.currentTarget).get('q') ?? '').trim();
    navigate(catalogUrl({ q }));
    onSubmitted?.();
  };

  return (
    <form role="search" className={styles.searchForm} onSubmit={onSubmit}>
      <label htmlFor={id} className="visually-hidden">
        Поиск по каталогу
      </label>
      <Input
        key={currentQ}
        id={id}
        className={styles.searchInput}
        name="q"
        type="search"
        defaultValue={currentQ}
        placeholder="Поиск товаров…"
        autoComplete="off"
        maxLength={200}
        enterKeyHint="search"
        iconLeft={<Icon name="search" size={18} />}
      />
      <IconButton type="submit" variant="secondary" label="Найти" icon={<Icon name="search" size={18} />} />
    </form>
  );
}

function CategoryNav() {
  const { data } = useCategories();
  const location = useLocation();
  const [params] = useSearchParams();
  const onCatalog = location.pathname === '/catalog';
  const active = onCatalog ? params.get('category') : null;

  return (
    <nav className={styles.catNav} aria-label="Категории">
      <div className="container">
        <ul className={styles.catList}>
          <li>
            <Link
              to="/catalog"
              className={cn(styles.catLink, onCatalog && !active && styles.catLinkActive)}
              aria-current={onCatalog && !active ? 'page' : undefined}
            >
              <Icon name="grid" size={16} />
              Все товары
            </Link>
          </li>
          {data?.map((c) => (
            <li key={c.id}>
              <Link
                to={catalogUrl({ category: c.slug })}
                className={cn(styles.catLink, active === c.slug && styles.catLinkActive)}
                aria-current={active === c.slug ? 'page' : undefined}
              >
                {c.name}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </nav>
  );
}

function CartButton() {
  const { totalQuantity } = useCart();
  const label =
    totalQuantity > 0 ? `Корзина: ${formatCount(totalQuantity)}` : 'Корзина пуста';
  return (
    <NavLink to="/cart" className={styles.cartLink} aria-label={label} title={label}>
      <span className={styles.cartIcon}>
        <Icon name="cart" size={22} />
        {totalQuantity > 0 ? (
          <span className={styles.cartBadge} aria-hidden="true">
            {totalQuantity > 99 ? '99+' : totalQuantity}
          </span>
        ) : null}
      </span>
      <span className={styles.cartText} aria-hidden="true">
        Корзина
      </span>
    </NavLink>
  );
}

function FavoritesButton() {
  const { count } = useFavorites();
  const label = count > 0 ? `Избранное: ${formatCount(count)}` : 'Избранное';
  return (
    <NavLink to="/account/favorites" className={styles.cartLink} aria-label={label} title={label}>
      <span className={styles.cartIcon}>
        <Icon name="heart" size={22} />
        {count > 0 ? (
          <span className={cn(styles.cartBadge, styles.favoritesBadge)} aria-hidden="true">
            {count > 99 ? '99+' : count}
          </span>
        ) : null}
      </span>
    </NavLink>
  );
}

function useLogout() {
  const { logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  return () => {
    logout();
    toast.info('Вы вышли из аккаунта');
    navigate('/');
  };
}

function AccountMenu() {
  const { user, isAdmin, status } = useAuth();
  const doLogout = useLogout();

  if (status === 'loading') {
    return <span className={styles.accountTrigger} aria-hidden="true"><Icon name="user" size={20} /></span>;
  }

  if (!user) {
    return (
      <div className={styles.desktopOnly}>
        <LinkButton to="/login" variant="ghost" iconLeft={<Icon name="login" size={18} />}>
          Войти
        </LinkButton>
        <LinkButton to="/register" variant="secondary">
          Регистрация
        </LinkButton>
      </div>
    );
  }

  const displayName = user.full_name?.trim() || user.email;
  const items: MenuItem[] = [
    { label: 'Мой профиль', icon: 'user', to: '/account' },
    { label: 'Мои заказы', icon: 'package', to: '/account/orders' },
    { label: 'Избранное', icon: 'heart', to: '/account/favorites' },
  ];
  if (isAdmin) items.push({ label: 'Админ-панель', icon: 'shield', to: '/admin' });
  items.push({ type: 'separator' }, { label: 'Выйти', icon: 'logout', onSelect: doLogout, tone: 'danger' });

  return (
    <div className={styles.desktopOnly}>
      <Menu
        triggerClassName={styles.accountTrigger}
        triggerLabel={`Меню аккаунта: ${displayName}`}
        trigger={
          <>
            <Icon name="user" size={20} />
            <span className={styles.accountName}>{user.full_name?.trim() || 'Аккаунт'}</span>
            <Icon name="chevronDown" size={16} />
          </>
        }
        header={
          <>
            <div className={styles.menuHeaderName}>{user.full_name?.trim() || 'Без имени'}</div>
            <div className={styles.menuHeaderEmail}>{user.email}</div>
          </>
        }
        items={items}
      />
    </div>
  );
}

interface DrawerLinkProps {
  to: string;
  icon: IconName;
  label: string;
  onNavigate: () => void;
}

function DrawerLink({ to, icon, label, onNavigate }: DrawerLinkProps) {
  return (
    <NavLink to={to} end className={styles.drawerLink} onClick={onNavigate}>
      <Icon name={icon} size={20} />
      {label}
    </NavLink>
  );
}

function MobileDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const { user, isAdmin } = useAuth();
  const { data: categories } = useCategories();
  const doLogout = useLogout();
  const location = useLocation();
  const [params] = useSearchParams();
  const onCatalog = location.pathname === '/catalog';
  const activeCategory = onCatalog ? params.get('category') : null;
  useFocusTrap(ref, open, { onEscape: onClose });
  useBodyScrollLock(open);

  if (!open) return null;

  return createPortal(
    <>
      <div className={styles.overlay} onClick={onClose} aria-hidden="true" />
      <div ref={ref} className={styles.drawer} role="dialog" aria-modal="true" aria-label="Меню" tabIndex={-1}>
        <div className={styles.drawerHeader}>
          <Link to="/" className={styles.logo} onClick={onClose}>
            <span className={styles.logoMark}>
              <Icon name="cart" size={18} />
            </span>
            ShopFlow
          </Link>
          <IconButton label="Закрыть меню" icon={<Icon name="close" />} onClick={onClose} />
        </div>
        <div className={styles.drawerBody}>
          <SearchForm id="drawer-search" onSubmitted={onClose} />

          <nav className={styles.drawerSection} aria-label="Каталог">
            <p className={styles.drawerTitle}>Каталог</p>
            <Link
              to="/catalog"
              className={styles.drawerLink}
              aria-current={onCatalog && !activeCategory ? 'page' : undefined}
              onClick={onClose}
            >
              <Icon name="grid" size={20} />
              Все товары
            </Link>
            {categories?.map((c) => (
              <Link
                key={c.id}
                to={catalogUrl({ category: c.slug })}
                className={styles.drawerLink}
                aria-current={activeCategory === c.slug ? 'page' : undefined}
                onClick={onClose}
              >
                <Icon name="tag" size={20} />
                {c.name}
              </Link>
            ))}
          </nav>

          <nav className={styles.drawerSection} aria-label="Аккаунт">
            <p className={styles.drawerTitle}>{user ? (user.full_name?.trim() || user.email) : 'Аккаунт'}</p>
            <DrawerLink to="/cart" icon="cart" label="Корзина" onNavigate={onClose} />
            <DrawerLink to="/account/favorites" icon="heart" label="Избранное" onNavigate={onClose} />
            {user ? (
              <>
                <DrawerLink to="/account" icon="user" label="Мой профиль" onNavigate={onClose} />
                <DrawerLink to="/account/orders" icon="package" label="Мои заказы" onNavigate={onClose} />
                {isAdmin ? <DrawerLink to="/admin" icon="shield" label="Админ-панель" onNavigate={onClose} /> : null}
                <button
                  type="button"
                  className={styles.drawerLink}
                  onClick={() => {
                    onClose();
                    doLogout();
                  }}
                >
                  <Icon name="logout" size={20} />
                  Выйти
                </button>
              </>
            ) : (
              <>
                <DrawerLink to="/login" icon="login" label="Войти" onNavigate={onClose} />
                <DrawerLink to="/register" icon="user" label="Регистрация" onNavigate={onClose} />
              </>
            )}
          </nav>

          <p className={styles.drawerNote}>{DEMO_NOTICE}</p>
        </div>
      </div>
    </>,
    document.body,
  );
}

export function Header() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { user } = useAuth();

  return (
    <header className={styles.header}>
      <div className={cn('container', styles.bar)}>
        <span className={styles.burger}>
          <IconButton
            label="Открыть меню"
            icon={<Icon name="menu" size={22} />}
            aria-expanded={menuOpen}
            aria-haspopup="dialog"
            onClick={() => setMenuOpen(true)}
          />
        </span>
        <Link to="/" className={styles.logo} aria-label="ShopFlow — на главную">
          <span className={styles.logoMark} aria-hidden="true">
            <Icon name="cart" size={18} />
          </span>
          <span aria-hidden="true">
            Shop<span className={styles.logoAccent}>Flow</span>
          </span>
          <span className={styles.demoTag} aria-hidden="true">
            демо
          </span>
        </Link>

        <div className={styles.search}>
          <SearchForm id="header-search" />
        </div>

        <div className={styles.actions}>
          <AccountMenu />
          <Link
            to={user ? '/account' : '/login'}
            className={cn(styles.cartLink, styles.mobileLogin)}
            aria-label={user ? 'Мой профиль' : 'Войти'}
            title={user ? 'Мой профиль' : 'Войти'}
          >
            <Icon name="user" size={22} />
          </Link>
          <FavoritesButton />
          <CartButton />
        </div>
      </div>
      <div className={cn('container', styles.searchMobile)}>
        <SearchForm id="mobile-search" />
      </div>
      <CategoryNav />
      <MobileDrawer open={menuOpen} onClose={() => setMenuOpen(false)} />
    </header>
  );
}
