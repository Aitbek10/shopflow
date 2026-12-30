import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, NavLink, useLocation, useNavigate, useSearchParams } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { useCart } from '../cart/CartContext';
import { COMPARE_PATH, useCompare } from '../compare/useCompare';
import { useFavorites } from '../favorites/FavoritesContext';
import { useI18n } from '../i18n';
import { cn } from '../lib/cn';
import { catalogUrl } from '../lib/catalogUrl';
import { systemText } from '../lib/systemText';
import { IconButton, LinkButton } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { Icon, type IconName } from '../ui/Icon';
import { Menu, type MenuItem } from '../ui/Menu';
import { useToast } from '../ui/toastContext';
import { useBodyScrollLock, useFocusTrap } from '../ui/useFocusTrap';
import { localName } from '../lib/localized';
import styles from './Header.module.css';
import { LanguageSwitch } from './LanguageSwitch';
import { SearchCombobox } from './SearchCombobox';
import { ThemeSwitch } from './ThemeSwitch';
import { useCategories } from './useCategories';

function CategoryNav() {
  const { t } = useI18n();
  const { data } = useCategories();
  const location = useLocation();
  const [params] = useSearchParams();
  const onCatalog = location.pathname === '/catalog';
  const active = onCatalog ? params.get('category') : null;

  return (
    <nav className={cn(styles.island, styles.catNav)} aria-label={t('common.categories')}>
      <ul className={styles.catList}>
        <li>
          <Link
            to="/catalog"
            className={cn(styles.catLink, onCatalog && !active && styles.catLinkActive)}
            aria-current={onCatalog && !active ? 'page' : undefined}
          >
            <Icon name="grid" size={16} />
            {t('common.allProducts')}
          </Link>
        </li>
        {data?.map((c) => (
          <li key={c.id}>
            <Link
              to={catalogUrl({ category: c.slug })}
              className={cn(styles.catLink, active === c.slug && styles.catLinkActive)}
              aria-current={active === c.slug ? 'page' : undefined}
            >
              {localName(c)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function CartButton() {
  const { t } = useI18n();
  const { totalQuantity } = useCart();
  const label =
    totalQuantity > 0
      ? t('layout.cartWithItems', { items: t('common.productCount', { count: totalQuantity }) })
      : t('common.cartEmpty');
  return (
    <NavLink to="/cart" className={cn(styles.island, styles.cart)} aria-label={label} title={label}>
      <span className={styles.iconBox}>
        <Icon name="cart" size={22} />
        {totalQuantity > 0 ? (
          <span className={styles.badge} aria-hidden="true">
            {totalQuantity > 99 ? '99+' : totalQuantity}
          </span>
        ) : null}
      </span>
      <span className={styles.cartText} aria-hidden="true">
        {t('common.cart')}
      </span>
    </NavLink>
  );
}

function FavoritesButton() {
  const { t } = useI18n();
  const { count } = useFavorites();
  const label =
    count > 0 ? t('layout.favoritesWithItems', { items: t('common.productCount', { count }) }) : t('common.favorites');
  return (
    <NavLink to="/account/favorites" className={styles.iconLink} aria-label={label} title={label}>
      <span className={styles.iconBox}>
        <Icon name="heart" size={22} />
        {count > 0 ? (
          <span className={cn(styles.badge, styles.favoritesBadge)} aria-hidden="true">
            {count > 99 ? '99+' : count}
          </span>
        ) : null}
      </span>
    </NavLink>
  );
}

function CompareButton() {
  const { t } = useI18n();
  const { count } = useCompare();
  const label =
    count > 0 ? t('layout.compareWithItems', { items: t('common.productCount', { count }) }) : t('common.compare');
  return (
    <NavLink to={COMPARE_PATH} className={cn(styles.iconLink, styles.compareLink)} aria-label={label} title={label}>
      <span className={styles.iconBox}>
        <Icon name="compare" size={22} />
        {count > 0 ? (
          <span className={cn(styles.badge, styles.compareBadge)} aria-hidden="true">
            {count}
          </span>
        ) : null}
      </span>
    </NavLink>
  );
}

/** "Демо" marker of one-click demo accounts. */
function DemoAccountBadge() {
  const { t } = useI18n();
  return (
    <Badge tone="amber" className={styles.demoBadge}>
      {t('common.demo')}
    </Badge>
  );
}

function useLogout() {
  const { t } = useI18n();
  const { logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  return () => {
    logout();
    toast.info(t('common.loggedOut'));
    navigate('/');
  };
}

function AccountMenu() {
  const { t } = useI18n();
  const { user, isAdmin, isDemo, status } = useAuth();
  const doLogout = useLogout();

  if (status === 'loading') {
    return (
      <div className={cn(styles.island, styles.account)} aria-hidden="true">
        <span className={styles.accountTrigger}>
          <Icon name="user" size={20} />
        </span>
      </div>
    );
  }

  if (!user) {
    return (
      <div className={cn(styles.island, styles.account)}>
        <LinkButton to="/login" variant="ghost">
          {t('common.logIn')}
        </LinkButton>
        <LinkButton to="/register" variant="secondary">
          {t('common.signUp')}
        </LinkButton>
      </div>
    );
  }

  const fullName = systemText(user.full_name?.trim() ?? '');
  const displayName = fullName || user.email;
  const items: MenuItem[] = [
    { label: t('common.myProfile'), icon: 'user', to: '/account' },
    { label: t('common.myOrders'), icon: 'package', to: '/account/orders' },
    { label: t('common.favorites'), icon: 'heart', to: '/account/favorites' },
  ];
  if (isAdmin) items.push({ label: t('common.adminPanel'), icon: 'shield', to: '/admin' });
  items.push({ type: 'separator' }, { label: t('common.logOut'), icon: 'logout', onSelect: doLogout, tone: 'danger' });

  return (
    <div className={cn(styles.island, styles.account)}>
      <Menu
        triggerClassName={styles.accountTrigger}
        triggerLabel={t(isDemo ? 'layout.accountMenuDemo' : 'layout.accountMenu', { name: displayName })}
        trigger={
          <>
            <Icon name="user" size={20} />
            <span className={styles.accountName}>{fullName || t('common.account')}</span>
            {isDemo ? <DemoAccountBadge /> : null}
            <Icon name="chevronDown" size={16} />
          </>
        }
        header={
          <>
            <div className={styles.menuHeaderName}>
              {fullName || t('layout.noName')}
              {isDemo ? <DemoAccountBadge /> : null}
            </div>
            <div className={styles.menuHeaderEmail}>{user.email}</div>
            {isDemo ? (
              <div className={styles.menuHeaderNote}>
                {t(isAdmin ? 'layout.demoAdminNote' : 'layout.demoShopperNote')}
              </div>
            ) : null}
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
  const { t } = useI18n();
  const ref = useRef<HTMLDivElement>(null);
  const { user, isAdmin, isDemo } = useAuth();
  const { count: compareCount } = useCompare();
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
      <div
        ref={ref}
        className={styles.drawer}
        role="dialog"
        aria-modal="true"
        aria-label={t('layout.menu')}
        tabIndex={-1}
      >
        <div className={styles.drawerHeader}>
          <Link to="/" className={styles.logo} onClick={onClose}>
            <span className={styles.logoMark}>
              <Icon name="cart" size={18} />
            </span>
            ShopFlow
          </Link>
          <IconButton label={t('layout.closeMenu')} icon={<Icon name="close" />} onClick={onClose} />
        </div>
        <div className={styles.drawerBody}>
          <SearchCombobox id="drawer-search" onSubmitted={onClose} />
          <div className={styles.drawerSettings}>
            <LanguageSwitch showLabel />
            <ThemeSwitch showLabel />
          </div>

          <nav className={styles.drawerSection} aria-label={t('common.catalog')}>
            <p className={styles.drawerTitle}>{t('common.catalog')}</p>
            <Link
              to="/catalog"
              className={styles.drawerLink}
              aria-current={onCatalog && !activeCategory ? 'page' : undefined}
              onClick={onClose}
            >
              <Icon name="grid" size={20} />
              {t('common.allProducts')}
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
                {localName(c)}
              </Link>
            ))}
          </nav>

          <nav className={styles.drawerSection} aria-label={t('common.account')}>
            <p className={styles.drawerTitle}>
              {user ? systemText(user.full_name?.trim() ?? '') || user.email : t('common.account')}
              {isDemo ? <DemoAccountBadge /> : null}
            </p>
            <DrawerLink to="/cart" icon="cart" label={t('common.cart')} onNavigate={onClose} />
            <DrawerLink to="/account/favorites" icon="heart" label={t('common.favorites')} onNavigate={onClose} />
            <DrawerLink
              to={COMPARE_PATH}
              icon="compare"
              label={compareCount > 0 ? t('layout.compareWithNumber', { number: compareCount }) : t('common.compare')}
              onNavigate={onClose}
            />
            {user ? (
              <>
                <DrawerLink to="/account" icon="user" label={t('common.myProfile')} onNavigate={onClose} />
                <DrawerLink to="/account/orders" icon="package" label={t('common.myOrders')} onNavigate={onClose} />
                {isAdmin ? (
                  <DrawerLink to="/admin" icon="shield" label={t('common.adminPanel')} onNavigate={onClose} />
                ) : null}
                <button
                  type="button"
                  className={styles.drawerLink}
                  onClick={() => {
                    onClose();
                    doLogout();
                  }}
                >
                  <Icon name="logout" size={20} />
                  {t('common.logOut')}
                </button>
              </>
            ) : (
              <>
                <DrawerLink to="/login" icon="login" label={t('common.logIn')} onNavigate={onClose} />
                <DrawerLink to="/register" icon="user" label={t('common.signUp')} onNavigate={onClose} />
              </>
            )}
          </nav>

          <p className={styles.drawerNote}>{t('demo.notice')}</p>
        </div>
      </div>
    </>,
    document.body,
  );
}

export function Header() {
  const { t } = useI18n();
  const [menuOpen, setMenuOpen] = useState(false);
  const { user } = useAuth();

  return (
    <header className={styles.header}>
      <div className={cn('container', styles.row)}>
        <div className={cn(styles.island, styles.brand)}>
          <span className={styles.burger}>
            <IconButton
              variant="ghost"
              round
              label={t('layout.openMenu')}
              icon={<Icon name="menu" size={22} />}
              aria-expanded={menuOpen}
              aria-haspopup="dialog"
              onClick={() => setMenuOpen(true)}
            />
          </span>
          <Link to="/" className={styles.logo} aria-label={t('layout.logoLabel')}>
            <span className={styles.logoMark} aria-hidden="true">
              <Icon name="cart" size={18} />
            </span>
            <span aria-hidden="true">
              Shop<span className={styles.logoAccent}>Flow</span>
            </span>
            <span className={styles.demoTag} aria-hidden="true">
              {t('layout.demoTag')}
            </span>
          </Link>
        </div>

        <div className={cn(styles.island, styles.search)}>
          <SearchCombobox id="header-search" />
        </div>

        <AccountMenu />

        <div className={styles.island}>
          <Link
            to={user ? '/account' : '/login'}
            className={cn(styles.iconLink, styles.mobileLogin)}
            aria-label={t(user ? 'common.myProfile' : 'common.logIn')}
            title={t(user ? 'common.myProfile' : 'common.logIn')}
          >
            <Icon name="user" size={22} />
          </Link>
          <CompareButton />
          <FavoritesButton />
        </div>

        <CartButton />
      </div>

      <div className={cn('container', styles.row, styles.second)}>
        <div className={cn(styles.island, styles.searchMobile)}>
          <SearchCombobox id="mobile-search" />
        </div>
        <CategoryNav />
        <div className={cn(styles.island, styles.settings)}>
          <LanguageSwitch />
          <ThemeSwitch />
        </div>
      </div>
      <MobileDrawer open={menuOpen} onClose={() => setMenuOpen(false)} />
    </header>
  );
}
