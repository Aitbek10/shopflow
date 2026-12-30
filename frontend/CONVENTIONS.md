# ShopFlow storefront — conventions for page authors

ShopFlow is a **demo / portfolio pet project**, not a real shop. Every page must keep it that way:
fictional products only, no marketing promises (no "быстрая доставка", "гарантия", "24/7", phone
numbers, addresses, legal entities, payment logos, made-up reviews or ratings — only the real ones visitors
leave through the reviews feature), and never ask for card or payment data.
Ready-made copy lives in the `demo` dictionary (`demo.notice`, `demo.orderNotice`, `demo.orderPlacedNote`,
`demo.petProject`) and in `src/lib/demo.ts` (`PROJECT_FEATURES`, `PROJECT_STACK`, `DEMO_PROMO_CODES`). The `DemoBanner` and footer note are already
rendered on every page by `AppLayout`.

Stack: React 19 + TypeScript (strict) + Vite 8 + react-router 7 (library mode) + TanStack Query 5,
plain CSS (tokens + CSS Modules), Vitest + Testing Library. The UI is in Russian and English (section 11).

```
npm run dev        # http://localhost:5173, proxies /api and /docs to VITE_PROXY_TARGET (default http://localhost)
npm run typecheck  # tsc -b
npm run lint       # eslint (zero warnings expected)
npm test           # vitest run
npm run test:e2e   # playwright against a running local stack (PW_CHANNEL=chrome uses the installed Chrome)
npm run build      # tsc -b && vite build
```

## 1. Folder layout and ownership

```
src/
  api/        client.ts (request, ApiError), types.ts (all backend schemas),
              auth/users/catalog/cart/orders/favorites/reviews/promoCodes/stats.ts
  auth/       AuthContext (useAuth), AuthProvider, guards (RequireAuth, RequireAdmin)
  cart/       CartContext (useCart), CartProvider, guestCart (pure logic)
  favorites/  FavoritesContext (useFavorites), FavoritesProvider, guestFavorites, FavoriteButton
  compare/    useCompare, compareStore (localStorage, at most 4 products), CompareButton
  i18n/       I18nProvider, useI18n, translate, locales/ru + locales/en (dictionaries)
  layout/     AppLayout, Header, SearchCombobox, LanguageSwitch, Footer, DemoBanner, AdminLayout, useCategories
  lib/        errors, format, orderStatus, queryKeys, storage, slugify, catalogUrl, navigation, demo, pagination, cn ...
  ui/         design-system components, exported from src/ui/index.ts
  styles/     tokens.css (design tokens), global.css (reset + utilities)
  test/       renderWithProviders, fixtures, fetchMock, setup
  three/      3D: SceneClient (the page's end), scene.worker (draws), ProductScene, ShowcaseScene, AnatomyScene, FrameLoop,
              studio (light, camera), ground (shadow and reflection), models/
  pages/
    storefront/  HomePage, CatalogPage, ProductPage, ComparePage,
                 NotFoundPage
    account/     CartPage, CheckoutPage, LoginPage, RegisterPage,
                 ProfilePage, OrdersPage, OrderPage
    admin/       AdminDashboardPage, AdminStatsPage, AdminProductsPage, AdminProductEditPage,
                 AdminCategoriesPage, AdminOrdersPage, AdminUsersPage,
                 AdminPromoCodesPage, AdminReviewsPage
```

* Each area lives in its own folder (`src/pages/<area>/**`). Page-specific components go to
  `src/pages/<area>/components/`, page-specific hooks to `src/pages/<area>/hooks/`.
* Shared foundation files (`api/`, `auth/`, `cart/`, `layout/`, `lib/`, `ui/`, `styles/`, `test/`,
  `routes.tsx`, configs) are used by every area: change them only when the change is useful for all of
  them, otherwise keep the code in the area folder.
* Each page file keeps a **default export** (routes.tsx lazy-loads it). Routes already exist:

| Route | File | Guard |
| --- | --- | --- |
| `/` | storefront/HomePage | — |
| `/catalog` | storefront/CatalogPage | — |
| `/product/:slug` | storefront/ProductPage (remounted per slug) | — |
| `/compare` | storefront/ComparePage (up to 4 products of this browser) | — |
| `*` | storefront/NotFoundPage | — |
| `/cart` | account/CartPage | — (guest or server cart) |
| `/login`, `/register` | account/LoginPage, RegisterPage | — |
| `/checkout` | account/CheckoutPage | RequireAuth |
| `/account` | account/ProfilePage | RequireAuth |
| `/account/orders`, `/account/orders/:id` | account/OrdersPage, OrderPage (remounted per id) | RequireAuth |
| `/account/favorites` | account/FavoritesPage (guests see the favorites kept in the browser) | — |
| `/forgot-password`, `/reset-password?token=` | account/ForgotPasswordPage, ResetPasswordPage | — |
| `/admin` … `/admin/users`, `/admin/stats?days=7\|30\|90`, `/admin/promo-codes`, `/admin/reviews?rating=&product=` | admin/* (`/admin/products/new` and `/admin/products/:id` share AdminProductEditPage; `useParams().id` is undefined for "new") | RequireAdmin + AdminLayout |

URL helpers (`src/lib/catalogUrl.ts`): `catalogUrl({ q, category, min_price, max_price, in_stock, sort, page })`,
`productUrl(slug)`, `orderUrl(id)`. **Catalog URL contract:**
`/catalog?q=&category=<slug>&min_price=&max_price=&in_stock=1&sort=newest|price_asc|price_desc|name&page=N`
(page is 1-based; the header search and category nav already produce these URLs).
`loginPath(next)` and `safeNextPath(next)` (`src/lib/navigation.ts`) build/validate `?next=` redirects —
always pass `?next` through `safeNextPath` before navigating to it.

## 2. Page structure

```tsx
export default function OrdersPage() {
  useDocumentTitle('Мои заказы');            // -> "Мои заказы — ShopFlow"; null -> default demo title
  return (
    <div className="container page">        {/* storefront/account pages */}
      <PageHeader title="Мои заказы" description="…" breadcrumbs={[{ label: 'Главная', to: '/' }, { label: 'Мои заказы' }]} actions={…} />
      …
    </div>
  );
}
```

* Exactly one `<h1>` per page — `PageHeader` renders it. Sections below use `h2`/`h3`.
* **Admin pages do NOT add `container page`** — `AdminLayout` already provides the container, side nav and
  padding. Start admin pages directly with `<PageHeader … />`.
* Global utility classes: `container`, `page`, `stack`, `cluster`, `muted`, `text-sm`, `text-center`,
  `truncate`, `visually-hidden`.
* Loading → `Skeleton` (layout-shaped) or `<Spinner centered />`; error → `<ErrorState error={error} onRetry={refetch} />`;
  empty → `<EmptyState icon=… title=… description=… action={<LinkButton to="/catalog">В каталог</LinkButton>} />`.

## 3. Fetching data

Always: **api function + `queryKeys` + react-query**. Never call `fetch` directly.

```tsx
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { catalogApi, ordersApi, errorMessage } from '../../api';
import { queryKeys } from '../../lib/queryKeys';

const params = { q, category_slug: category ?? undefined, sort, limit: 12, offset: pageToOffset(page, 12) };
const { data, isPending, isError, error, refetch, isPlaceholderData } = useQuery({
  queryKey: queryKeys.products.list(params),
  queryFn: ({ signal }) => catalogApi.listProducts(params, signal),
  placeholderData: keepPreviousData,       // keep the old page visible while paginating
});

const queryClient = useQueryClient();
const toast = useToast();
const cancel = useMutation({
  mutationFn: (id: number) => ordersApi.cancelOrder(id),
  onSuccess: (order) => {
    queryClient.setQueryData(queryKeys.orders.detail(order.id), order);
    void queryClient.invalidateQueries({ queryKey: queryKeys.orders.all });
    void queryClient.invalidateQueries({ queryKey: queryKeys.products.all }); // stock restored
    toast.success('Заказ отменён');
  },
  onError: (e) => toast.error(errorMessage(e)),
});
```

API modules (all return typed promises; list endpoints return `Page<T> = { items, total, limit, offset }`):

* `authApi`: `register(data)`, `login(email, password)` — prefer `useAuth().login/register`.
* `favoritesApi`: `listFavorites({limit, offset})`, `getFavoriteIds()`, `addFavorite(id)`, `removeFavorite(id)` — in
  components use `useFavorites()` / `<FavoriteButton>` (optimistic, guest storage, merge on login).
* `reviewsApi`: `listProductReviews(productId, {limit, offset})` → `ProductReviews` (`summary`, `my_review`),
  `createReview(productId, {rating, text})`, `updateReview(id, data)`, `deleteReview(id)`, admin: `listAllReviews({product_id?, rating?, limit, offset})`.
* `promoCodesApi`: `checkPromoCode(code)` → `PromoCodeQuote` (cart/checkout use `usePromoCode()`), admin:
  `listPromoCodes`, `getPromoCode`, `createPromoCode`, `updatePromoCode`, `deletePromoCode`.
* `statsApi`: admin `getSalesStats(7 | 30 | 90)` → `SalesStats`.
* `catalogApi` admin images: `uploadProductImage(id, file)` (check with `validateProductImageFile` from
  `lib/productImages` first: PNG/JPEG/WebP ≤ 2 MB, never SVG), `deleteProductImage(id)`.
* `authApi`: `requestPasswordReset(email)`, `confirmPasswordReset(token, newPassword)`.
* `usersApi`: `getMe()`, `updateMe({ full_name?, password?, current_password? })` → `UserMeUpdated` (with a NEW
  `access_token` after a password change), admin: `listUsers({limit, offset})`, `getUser(id)`, `updateUser(id, { full_name?, is_active?, is_admin? })`.
* `catalogApi`: `listCategories()`, `getCategory(id)`, `createCategory`, `updateCategory`, `deleteCategory`;
  `listProducts(params)`, `getProduct(id)`, `getProductBySlug(slug)`, `createProduct`, `updateProduct`, `deleteProduct`; `getHealth()`.
  `ProductListParams`: `q, category_id, category_slug, min_price, max_price, in_stock, sort, limit (≤100), offset, include_inactive (admin)`.
* `cartApi` — **do not use in pages**, use `useCart()` (below).
* `ordersApi`: `createOrder({ shipping_address (5..1000), contact_phone? (≤32), comment? (≤2000) })` (checks out the
  WHOLE server cart, backend empties the cart), `listMyOrders({ status?, limit, offset })`, `getOrder(id)`, `cancelOrder(id)`,
  admin: `listAllOrders({ status?, user_id?, limit, offset })`, `updateOrderStatus(id, status)`.

`useCategories()` (`src/layout/useCategories.ts`) returns the cached public category list.

**Invalidation rules**

| After | Invalidate / update |
| --- | --- |
| product create/update/delete | `queryKeys.products.all` |
| category create/update/delete | `queryKeys.categories.all` **and** `queryKeys.products.all` (products embed the category) |
| order created (checkout) | `queryKeys.cart`, `queryKeys.orders.all`, `queryKeys.products.all` (stock changed) |
| order cancelled (customer or admin → cancelled) | `queryKeys.orders.all`, `queryKeys.products.all` |
| admin status change | `setQueryData(orders.detail(id), order)` + `queryKeys.orders.all` |
| admin user update | `queryKeys.users.all` (+ `useAuth().refreshUser()` if it is the current user) |
| profile update | `useAuth().setUser(updated)`; if `updated.access_token` → `useAuth().updateToken(updated.access_token)` |
| review create/update/delete | `queryKeys.reviews.productAll(productId)`, `queryKeys.reviews.admin()` **and** `queryKeys.products.all` (rating_avg / reviews_count) |
| product image upload/delete | `queryKeys.products.all` |
| promo code create/update/delete (admin) | `queryKeys.promoCodes.all` |
| order created with a promo code | additionally `queryKeys.promoCodes.all` (used_count) and `queryKeys.stats.all` |

Money is a decimal **string** (`"24990.00"`): display with `<Price value={…} />` or `formatMoney()`, compute
with `toNumber`, `multiplyMoney`, `sumMoney` (`src/lib/format.ts`). Dates: `formatDate`, `formatDateTime`.
All of them follow the current language. Plurals: `t('common.productCount', { count: 3 })` → "3 товара" / "3 products".
Order number: `formatOrderNumber(id)` → "№ 42" / "#42".

Pagination helpers (`src/lib/pagination.ts`): `pageCount(total, limit)`, `pageToOffset(page, limit)`, `parsePage(searchParams.get('page'))`.
Keep list state (filters, page, status) in the URL search params.

## 4. Auth and cart

`useAuth()` → `{ user, status ('loading'|'authenticated'|'anonymous'|'error'), isAuthenticated, isAdmin, login(email, pw), register({email, password, full_name?}), logout(), updateToken(token), setUser(user), refreshUser() }`.

* `login`/`register` throw `ApiError` (401 wrong credentials, 403 inactive, 409 email taken, 422 fields, 429 with `retryAfter`).
  `register` logs in automatically. After success navigate to `safeNextPath(searchParams.get('next'))`.
* A 401 on any authenticated request is handled globally (logout + toast "Сессия истекла, войдите снова" + redirect to `/login?next=…`). Don't handle it in pages.
* Password change: `usersApi.updateMe({ password, current_password })` → store `res.access_token` via `updateToken` (old tokens are revoked).

`useCart()` — one interface for guests (localStorage) and logged-in users (server cart):
`{ mode, items: CartLine[], totalQuantity, totalAmount (number), isEmpty, isLoading, isError, error, refetch, isMerging, isPending(productId), getQuantity(productId), add(product, qty?), setQuantity(productId, qty), remove(productId), clear() }`.

* `CartLine = { productId, quantity, product: { id, name, slug, price, stock, is_active, image_url, category_slug }, subtotal (number), maxQuantity (min(stock,100)), available }`.
* `add(product, qty)` accepts a `ProductRead` (preferred: remembers the category for the image placeholder);
  it clamps to `min(stock, 100)` and resolves `{ quantity, added, limited }`; it rejects with an `ApiError`
  that already has a translated `message` (out of stock / max reached / inactive / backend errors). Show
  `toast.success(t('product.addedTitle'))` / `toast.error(errorMessage(e))` and, if `limited`, a warning.
* Guest items are merged into the server cart automatically after login (with a toast for problems).
* Checkout requires login (route guard). Before creating an order, check `items.every(i => i.available)`.
  The backend returns 409 for stock problems and for the limit of 3 unpaid ("pending") orders; pending orders auto-cancel after 24 h.

Order statuses (`src/lib/orderStatus.ts`): `orderStatusLabel(status)` (pending «Ожидает оплаты», paid «Оплачен», shipped «Отправлен», delivered «Доставлен», cancelled «Отменён»),
`ORDER_STATUS_TONES`, `orderStatusOptions(lang)`, `ORDER_STATUS_TRANSITIONS` / `allowedTransitions(status)` / `canTransition(a, b)`
(pending→paid|cancelled, paid→shipped|cancelled, shipped→delivered), `canCustomerCancel(status)`. Render with `<OrderStatusBadge status=… />`.

## 5. Errors and forms

* Every API error is an `ApiError` with: `status` (0 = network), `message` (ready text in the current language — show it as is),
  `fieldErrors` (`{ email: 'Введите корректный email.' }` from 422 `loc`), `fieldMessages` (the same as translatable
  messages, for forms that keep errors in state), `detail`/`detailText` (raw English, for
  matching specific cases), `retryAfter` (seconds, 429). `errorMessage(anything)` returns a translated message for any thrown value.
* Map field errors onto inputs: `<FormField label="Email" error={fieldErrors.email ?? apiError?.fieldErrors.email} required><Input … /></FormField>`.
  `FormField` wires `id`, `aria-describedby`, `aria-invalid`, `required` into the child control automatically.
* Form-level errors: `<Alert tone="danger" role="alert">{error.message}</Alert>` above the submit button.
* Validate on the client too (same limits as the backend: password 8–72 bytes, slug `^[a-z0-9]+(?:-[a-z0-9]+)*$` → `isValidSlug`/`slugify`, price ≥ 0 with max 2 decimals, stock ≥ 0, address 5–1000).
* Disable double submits: `<Button type="submit" loading={mutation.isPending}>`.

## 6. Toasts

```tsx
const toast = useToast();
toast.success('Товар добавлен в корзину');
toast.error(errorMessage(e));
toast.show({ tone: 'warning', title: '…', message: '…', action: { label: 'Перейти в корзину', onClick: () => navigate('/cart') } });
```
Success/info toasts are polite live-region announcements, errors/warnings are assertive. Don't toast loading states.

## 7. UI components (`import { … } from '../../ui'`)

| Component | Key props |
| --- | --- |
| `Button` | `variant` primary/secondary/ghost/danger, `size` sm/md/lg, `loading`, `fullWidth`, `iconLeft`, `iconRight`, all `<button>` props (`type` defaults to "button") |
| `LinkButton` | router `<Link>` styled as Button: `to` + Button style props |
| `IconButton` | `label` (required, a11y name), `icon`, `variant` (ghost), `size`, `round` |
| `Icon` | `name` (cart, user, users, search, menu, close, chevronDown/Up/Left/Right, arrowLeft/Right, plus, minus, trash, edit, check, checkCircle, filter, logout, login, package, shield, info, alert, alertCircle, home, grid, tag, externalLink, code, refresh, phone, laptop, headphones, house, box, heart, star, percent, key, chart, compare, clock, sparkles, sun, moon, rotateLeft, rotateRight, play, pause; pass `fill="currentColor"` for a filled heart/star), `size`, `title` (omit = decorative) |
| `FormField` | `label`, `hint`, `error`, `required`, `optional`, `hideLabel`, `id`; child = one control |
| `Input` | `size`, `invalid`, `iconLeft`, `endAdornment`, all `<input>` props |
| `Textarea`, `Select` | `Select`: `options=[{value,label}]` or `<option>` children, `placeholder` (adds an empty option) |
| `Checkbox`, `Switch` | `label`, `description`; `Switch` has `onCheckedChange(checked)` |
| `Card` | `as`, `padding` none/sm/md/lg, `interactive` (hover lift), `title`, `titleAs`, `actions` |
| `Badge` | `tone` neutral/accent/teal/amber/warning/blue/info/green/success/gray/danger/solid, `size`, `dot` |
| `OrderStatusBadge` | `status`, `size` |
| `Price` | `value` (decimal string/number), `size` sm/md/lg/xl, `muted` |
| `Spinner` | `size`, `label`, `showLabel`, `centered` |
| `Skeleton` | `variant` rect/text/circle, `width`, `height`, `lines`, `radius` (aria-hidden; pair with an SR status) |
| `EmptyState` | `title`, `description`, `icon`, `action`, `compact`, `plain`, `headingAs` |
| `ErrorState` | `error` or `message`, `title`, `onRetry`, `retrying`, `action`, `compact` |
| `Alert` | `tone` info/warning/success/danger, `title`, children, `role` |
| `Pagination` | `page` (1-based), `pageCount`, `onPageChange`, `siblings`, `label` (renders nothing for 1 page) |
| `QuantityStepper` | `value`, `onChange`, `min` (1), `max` (use `line.maxQuantity`), `disabled`, `size`, `label` |
| `Modal` | `open`, `onClose`, `title`, `description`, `footer`, `size`, `initialFocus`, `closeOnOverlayClick` (focus trap, Esc, portal, scroll lock) |
| `ConfirmDialog` | `open`, `title`, `message`, `confirmLabel`, `cancelLabel`, `tone` primary/danger, `loading`, `onConfirm`, `onCancel` |
| `ProductImage` | `src` (image_url), `alt`, `categorySlug`, `aspect` square/landscape/wide/fill, `rounded`, `size` (sm for thumbnails), `priority` |
| `RatingStars` | read-only stars: `value` (0..5, decimal string ok), `size`, `label` (default "Оценка 4,3 из 5") |
| `Breadcrumbs` | `items=[{label, to?}]` |
| `PageHeader` | `title` (h1), `description`, `breadcrumbs`, `actions` |
| `SegmentedControl` | `options=[{value,label}]`, `value`, `onChange`, `label` (required), `fullWidth`, `scrollable` |
| `Table` + `tableCell` | `caption`, `captionHidden`, `dense`, `minWidth`; children `<thead>/<tbody>`; cell classes `tableCell.num/actions/nowrap/muted/empty` |
| `Menu` | dropdown menu button: `trigger`, `triggerLabel`, `items=[{label, icon?, to?, onSelect?, tone?} | {type:'separator'}]`, `header`, `align` |
| `useToast`, `useFocusTrap`, `useBodyScrollLock` | hooks |

Demo products have SVG art (`/images/products/<slug>.svg`, shown as the render of their 3D model), others may have an uploaded photo or nothing:
always render `ProductImage` with `src={product.image_url}` and `categorySlug={product.category?.slug}` (fallback icon)
(cart lines: `line.product.category_slug`).

## 8. Styling

* One CSS Module per component/page next to it: `CatalogPage.module.css`, `ProductCard.module.css`.
  Class names in **camelCase** (`.filterPanel`, `.cardTitle`), referenced as `styles.filterPanel`. Combine with `cn()` (`src/lib/cn.ts`).
* Use tokens only (`src/styles/tokens.css`): colors `--color-text`, `--color-text-muted`, `--color-bg`, `--color-surface`,
  `--color-surface-2`, `--color-surface-hover`, `--color-border(-strong)`, `--color-accent(-hover|-soft|-text|-contrast)`,
  `--color-highlight(-soft|-text)`, `--color-danger(-soft|-text)`, `--color-success(-soft|-text)`, `--color-info(-soft|-text)`;
  spacing `--space-1…20` (4px scale); radii `--radius-sm/md/lg` (8/12/20) and `--radius-full`; shadows `--shadow-xs/sm/md/lg`;
  z-index `--z-dropdown/sticky/header/drawer/modal/toast`; motion `--transition-fast/normal/slow`; type `--text-xs…4xl` and `--text-display`, `--weight-*`.
  No hex colors in modules (dark mode comes for free from the tokens). The theme is `<html data-theme>`, not the media
  query: a rare exception is written `:global(:root[data-theme='dark']) .x` inside `@media screen` (paper stays light), and scripts use `lib/theme.ts`.
* Mobile-first: base styles for 360px, then `@media (min-width: 640px | 768px | 1024px | 1280px)`.
* Don't override a shared component's `display`/layout from outside via `className` (CSS Modules load order is
  not guaranteed between chunks) — wrap it in your own element instead.
* Keep `:focus-visible` rings, respect `prefers-reduced-motion` (global rule already shortens animations).
* No `dangerouslySetInnerHTML` (lint error), no external fonts/CDNs/images (CSP is `'self'`).

### Movement and 3D

* 3D runs in a worker (`three/scene.worker.ts`), so its code never blocks the main thread. Pages use only `three/SceneClient.ts`,
  `three/support.ts` and `lib/productModels.ts`; three.js, the scenes and the models are imported only inside `src/three/`.
* A worker has no `document` and cannot measure anything: sizes, visibility and pointer movements come through
  `SceneClient` (`three/protocol.ts` lists the messages). Textures are drawn on an `OffscreenCanvas`.
* A canvas is handed over once and for good: after `whenIdle()` (StrictMode runs effects twice), and with a new `key`
  whenever the scene is created again.
* 3D is a bonus: every scene has a picture under it and the page works fully without WebGL (`canUse3D()`, `onLost`).
* JavaScript movement goes through `Spring` (`lib/motion.ts`), never "add a bit per frame": the speed must not depend
  on the frame rate. Scenes return `false` from `frame()` when nothing moves, so the loop can rest.
* The movement of the page belongs to the products: the showcase at the top and the headphones that come apart
  (`Anatomy.tsx`, time line in `lib/anatomy.ts`). Blocks do not fly in while scrolling, cards do not tilt.
* The look is a photo studio. `--paper-<category>` is the coloured paper behind one product (opening, category rolls,
  product page) with `--on-paper-<category>` for text on it; lists use the grey `--gradient-<category>`.
* The header is a group of islands (`Header.module.css`, class `island`) in two rows, together `--header-full` high; the page
  shows between them. A page may draw its backdrop behind them: `--chrome` on `<main>` is the height of everything above it.
* The floor (`three/ground.ts`) computes the shadow and the reflection from the model every frame; a model only says
  how high it hangs (`hover`). Glows are marked with `asEffect()`, otherwise they are mirrored and throw shadows.
* Nothing starts to move by itself under `prefers-reduced-motion`; anything that keeps moving has a stop button.
* A changed model needs a new picture (`npm run render:products -- <slug>`): the first 3D frame must match it exactly. For the headphones also
  `bassline-700-apart`.

## 9. Copy tone (Russian)

Polite «вы» (lower-case), short and friendly: «Корзина пуста», «Добавьте товары из каталога», «Не удалось загрузить заказы».
Buttons are verbs: «В корзину», «Оформить демо-заказ», «Сохранить», «Отменить заказ». Use «ё» (Отменён, ещё).
Number + noun via plural keys (`common.productCount`). Never promise real delivery, payment, warranty or support.
Checkout must show `demo.orderNotice` («Это демонстрационный заказ: он не будет доставлен, оплата не списывается.») before submit;
order/thank-you pages mention the order is a demo (`demo.orderPlacedNote`).

## 10. Testing

Tests live next to the code: `src/pages/<area>/CatalogPage.test.tsx` (or `__tests__/`). Pattern:

```tsx
import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { mockFetch } from '../../test/fetchMock';
import { categories, page, products, makeCartLine, makeOrder, customerUser, adminUser } from '../../test/fixtures';
import { renderWithProviders } from '../../test/renderWithProviders';
import CatalogPage from './CatalogPage';

it('filters by category', async () => {
  const api = mockFetch([
    { path: '/categories', body: categories },
    { path: '/products', body: (req) => page(products.filter(p => p.category?.slug === req.query.get('category_slug'))) },
  ]);
  const { user } = renderWithProviders(<CatalogPage />, { route: '/catalog?category=audio' });
  expect(await screen.findByText('Наушники Pulse ANC')).toBeInTheDocument();
  expect(api.callsTo('GET', '/products')[0].query.get('category_slug')).toBe('audio');
});
```

* `renderWithProviders(ui, { route, path: '/product/:slug', auth: 'anonymous'|'customer'|'admin'|{…}, cart: {items: [...]} | 'real', guestItems, extraRoutes, queryClient })`
  returns `{ user (userEvent), auth, cart, queryClient, ...RTL }`. Fake `auth`/`cart` methods are `vi.fn()` — assert on them.
  The current location is rendered in `screen.getByTestId('location')` (assert redirects).
* `mockFetch(routes)` matches `method` + `path` (without `/api/v1` and query; string or RegExp); `body` may be a function of the request
  (`req.query`, `req.body`, `req.headers`); `status`, `headers`, `once`, `delay`. Unmatched requests return 500. Use `api.calls` / `api.callsTo()`.
* The tests run in a "Russian browser"; pass `lang: 'en'` to `renderWithProviders` for the English version.
* Query by role and accessible name (Russian labels), not by class names. CSS module class names are not scoped in tests.
* localStorage/sessionStorage and the token are reset after each test (`src/test/setup.ts`).

## 11. Languages (RU / EN)

* No interface text in components: everything lives in `src/i18n/locales/ru/<namespace>.ts` and `locales/en/<namespace>.ts`.
  The Russian file is the source of truth: a missing key, an extra key or a forgotten `{parameter}` in the English one
  fails `npm run typecheck`, and Cyrillic outside the dictionaries fails `src/i18n/sources.test.ts`.
* In components: `const { t, tm, rich } = useI18n()`. `t('cart.maxPieces', { count })` returns a string, `rich(key, { link: <Link … /> })`
  puts elements into a text. Outside of rendering (toasts in mutation callbacks): `translate(key, params)`.
* Pure code (validators, API errors) returns a `Message` made with `msg(key, params)`; components render it with `tm(message)`,
  so it follows a language switch.
* Admin pages import from `i18n/admin`, which also loads the `admin*` dictionaries; other code must not use those keys.
* A number with a noun is a plural key with `count`. After «до» / «не более» Russian needs the genitive ("до 4 товаров"):
  write such a text out with a `{max}` parameter instead of inserting a plural.
* The language is the visitor's choice (`shopflow.lang`) or the browser language: Russian for `ru*`, English otherwise.
* Texts of the catalog come from the API in both languages (`name`, `name_en`, ...). Never render `product.name` directly:
  use `localName()`, `localDescription()`, `localSpec()`, `localProductName()` from `lib/localized.ts`. Reviews are not translated.
