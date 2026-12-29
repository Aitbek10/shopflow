# ShopFlow — demo online electronics store

🇷🇺 [Русский](README.md) · 🇬🇧 [English](README.en.md)

[![CI](https://github.com/Aitbek10/shopflow/actions/workflows/ci.yml/badge.svg)](https://github.com/Aitbek10/shopflow/actions/workflows/ci.yml)
![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17-4169E1?logo=postgresql&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)

> **A learning pet project for a portfolio, not a real store.** The products are fictional, orders
> are not fulfilled or delivered anywhere, and payments are not accepted: the project never asks for
> or stores payment details. The "Demo project" banner says so on every page of the storefront.

**🔗 Live demo: [shopflow-7b5x.onrender.com](https://shopflow-7b5x.onrender.com)** ·
**📖 API (Swagger): [/docs](https://shopflow-7b5x.onrender.com/docs)**

<sub>The demo runs on a free plan that sleeps when idle: the first load may take up to a minute.
No sign-up needed: on the home page or the login page press "Log in as a shopper" or "Open the admin
panel (view only)". Try the promo code `DEMO10` in the cart. The interface language is switched with
RU / EN in the header, the light or dark theme with the switch next to it (both are in the menu on a
phone).</sub>

**ShopFlow** is a full-stack online store: a REST API on **FastAPI + PostgreSQL** and a storefront
(SPA) on **React + TypeScript**. A catalog with search and filters, reviews and ratings, favorites,
a cart with promo codes, checkout with atomic stock updates, JWT authentication with password reset,
an account area and an admin panel with sales charts. The products on the home and product pages are
live 3D models you can turn. It starts with a single Docker command (PostgreSQL + API + nginx) and is
deployed to the internet on Render + Neon.

![The home page in motion: the 3D showcase, then headphones that come apart while scrolling](docs/screenshots/en/demo-3d.webp)

## Screenshots

![ShopFlow home page](docs/screenshots/en/home.jpg)

**The headphones come apart as the page scrolls:** every part is a 3D model of its own

![Bassline 700 headphones taken apart: ear cushions, driver, battery, circuit board and cup](docs/screenshots/en/apart.jpg)

| Product page with reviews | Cart with a promo code |
|:---:|:---:|
| ![Product page: a 3D model, price, rating and reviews](docs/screenshots/en/product.jpg) | ![Cart: items, the DEMO10 promo code discount and the total](docs/screenshots/en/cart-promo.jpg) |
| **Catalog (dark theme)** | **Admin panel: products** |
| ![Product catalog in the dark theme](docs/screenshots/en/catalog-dark.jpg) | ![Admin panel: product list with photos, prices and stock](docs/screenshots/en/admin-products.jpg) |

| Product comparison | Search with suggestions and typo correction |
|:---:|:---:|
| ![Comparison table of three smartphones by their specifications](docs/screenshots/en/compare.jpg) | ![A query with a typo: the site suggests the right product](docs/screenshots/en/search.jpg) |

**One-click login:** a personal demo shopper or the admin panel in view-only mode

![Login page with the quick demo login buttons](docs/screenshots/en/login-demo.jpg)

**Admin panel: sales statistics** (revenue and orders by day, statuses, top 5 products)

![Sales statistics for 30 days in the dark theme](docs/screenshots/en/admin-stats-dark.jpg)

**Mobile version**

<p>
  <img src="docs/screenshots/en/mobile-catalog.jpg" alt="Catalog on a phone" width="260">
  &nbsp;
  <img src="docs/screenshots/en/mobile-product-dark.jpg" alt="Product page on a phone, dark theme" width="260">
</p>

<sub>The data in the screenshots is fictional: the demo catalog, reviews and orders were created for
demonstration. Reviews are in the language they were written in.</sub>

## What's inside (in short)

- **Backend:** FastAPI, SQLAlchemy 2, Alembic, Pydantic 2, PostgreSQL. Layers: routers → services →
  models; migrations; idempotent initial data.
- **Data integrity:** stock, promo code counters and ratings change through atomic conditional
  `UPDATE`s in a single transaction, so parallel purchases cannot "sell" more than there is in stock
  (covered by race-condition tests on PostgreSQL).
- **Security:** JWT with token revocation after a password change, bcrypt, login attempt limits,
  password reset that does not reveal existing accounts, uploaded images checked by file content,
  a strict Content-Security-Policy, nginx with rate limiting and protection from IP spoofing, and an
  application that refuses to start in production with weak secrets.
- **Frontend:** React 19 + TypeScript (strict), TanStack Query, react-router, CSS Modules and design
  tokens, Russian and English (the catalog included), light and dark themes with a switch, responsive layout, accessibility
  (keyboard, ARIA), charts in hand-written SVG without third-party libraries.
- **3D:** 12 product models built in code with three.js (no downloaded models or textures), with shadows and
  floor reflections computed live; everything is drawn in a separate thread (a Web Worker), off the page's main thread; the scenes rest off
  screen and give way to pictures taken from the same models on weak devices ([details](#storefront-frontend)).
- **Tests and CI:** 750+ backend tests (pytest, SQLite and PostgreSQL) and 500+ frontend tests
  (Vitest + Testing Library); GitHub Actions checks linters, types, migrations, the Docker image
  builds and runs a smoke test of the whole stack through nginx; Playwright checks the main scenarios
  in a browser.
- **Deployment:** Docker Compose (PostgreSQL + API + nginx) locally or on a VPS; a free "single
  service" deployment on Render with a Neon database ([guide](#free-deployment-render--neon)).

Author: [Aitbek10](https://github.com/Aitbek10)

---

## Contents

- [Screenshots](#screenshots)
- [What's inside (in short)](#whats-inside-in-short)
- [Features](#features)
- [Tech stack](#tech-stack)
- [Project structure](#project-structure)
- [Quick start with Docker (Windows)](#quick-start-with-docker-windows)
- [Storefront (frontend)](#storefront-frontend)
- [Local development without Docker](#local-development-without-docker)
- [API](#api)
- [Request examples](#request-examples)
- [Database migrations](#database-migrations)
- [Environment variables](#environment-variables)
- [Free deployment: Render + Neon](#free-deployment-render--neon)
- [Deployment to a Linux VPS](#deployment-to-a-linux-vps)
- [Troubleshooting](#troubleshooting)

---

## Features

- **Users and authentication** — sign-up, login with email and password (OAuth2 password flow, JWT
  Bearer tokens), user profile, "customer" and "administrator" roles. Passwords are stored as bcrypt
  hashes, emails are case-insensitive. Changing the password requires the current one and revokes all
  previously issued tokens; password guessing is limited (`429` after a series of failed attempts).
  "Forgot your password?" gives a one-time reset link (valid for 30 minutes). **This is a demo: no
  email is sent**, the link is only written to the server log (`docker compose logs api` or the
  Render logs).
- **One-click demo login** — the "Log in as a shopper" and "Open the admin panel (view only)" buttons
  need no password. Every shopper gets a **new personal** demo account (own cart, favorites and
  orders) that is deleted after a day. The administrator is one shared **read-only** demo account: it
  sees the whole admin panel but cannot change anything, and the emails, names, addresses and phone
  numbers of other users are hidden from it (`i***@g***.com`, "Hidden in demo mode").
- **Catalog** — categories and products, substring search in names and descriptions, filters by
  category, price and availability, sorting (newest, price ↑/↓, name, rating), pagination. Inactive
  products are hidden from customers but available to the administrator. Demo products have
  illustrations, and the administrator can upload a product photo (PNG, JPEG or WebP up to 2 MB; it is
  stored in the database, so it survives restarts on hosts with an ephemeral disk).
- **Search suggestions** — products and categories as you type; a query typed in the wrong keyboard
  layout ("yfeiybrb" → «наушники», "headphones") or with typos («наушнки») still finds products and
  offers "Did you mean…" (on PostgreSQL through the `pg_trgm` extension).
- **Specifications, similar products, comparison** — a product has a list of specifications (screen,
  processor, weight…; fictional for the demo products) that the comparison table is built from; the
  product page shows similar products; products can be fetched by a list of ids for "Recently viewed"
  and the comparison.
- **Favorites** — a heart on every product and a favorites list in the account (up to 200 products).
- **Reviews and ratings** — a rating from 1 to 5 stars and a text, one review per product from each
  customer; the average rating and the number of reviews are stored with the product and recalculated
  in the same transaction. A verified purchase mark is shown if the author has a non-cancelled order
  with the product. The author is shown by name (the email is never revealed), and the administrator
  can delete reviews.
- **Cart** — adding products with quantities summed up, changing and removing items, stock checks,
  automatic totals.
- **Promo codes and discounts** — a percentage or a fixed amount, a minimum order total, a usage
  limit, a validity period; one use of a code per customer. The usage counter changes through an atomic
  conditional `UPDATE`, and cancelling an order gives the use back. The demo codes `DEMO10` and
  `WELCOME500` are fictional discounts on fictional products; `SUMMER2025` is expired on purpose, to
  show the error. The storefront suggests them next to the "Promo code" field.
- **Orders** — an order is placed from the cart in one transaction: stock is taken by an atomic
  conditional `UPDATE`, so parallel purchases cannot "sell" more than there is in stock. The order
  keeps a snapshot of the product name and price. Cancelling an order returns the products to stock.
  The number of unpaid orders per user is limited, and overdue unpaid orders are cancelled
  automatically so that stock does not stay reserved forever.
- **Administration** — managing users (blocking, granting rights), categories, products (including
  photos) and promo codes, review moderation, order statuses with a strict transition scheme, and
  sales statistics for 7, 30 or 90 days (revenue and orders by day, statuses, top 5 products).
- **Storefront** — a single-page React application: home page, catalog with filters in the URL,
  product page with an illustration, reviews and stars, favorites (kept in the browser for guests and
  moved to the account after login), guest cart (moved to the server cart after login), promo codes in
  the cart and at checkout, demo checkout, "Forgot your password?", account area with order history and
  favorites, admin panel. The interface is available in Russian and English, with light and dark themes
  and a responsive layout (see [Storefront (frontend)](#storefront-frontend)).
- **Notifications and monitoring (optional)** — a Telegram message about every new demo order (number,
  amount, quantity — no personal data) and error reporting to Sentry. Both are enabled with environment
  variables; without them nothing is sent.
- **Operations** — Alembic migrations, idempotent creation of the first administrator and the demo
  catalog, a healthcheck that includes the database, multi-stage Docker images running as an
  unprivileged user (API) and with a built-in storefront build (nginx); nginx serves the storefront and
  proxies the API (rate limiting of authentication requests, protection from client IP spoofing,
  security headers and CSP); exact dependency versions in `requirements.lock` and `package-lock.json`,
  tests on pytest and Vitest, CI on GitHub Actions.

## Tech stack

| Component             | What is used                                                |
|-----------------------|-------------------------------------------------------------|
| Language              | Python 3.12 (Docker image and CI); checked locally on 3.12–3.14 |
| Web framework         | FastAPI, Uvicorn                                            |
| Database              | PostgreSQL 17 (in-memory SQLite in tests)                   |
| ORM and migrations    | SQLAlchemy 2.0 (synchronous ORM), Alembic                   |
| Validation / settings | Pydantic 2, pydantic-settings                               |
| Security              | PyJWT (HS256), bcrypt                                       |
| Database driver       | psycopg 3                                                   |
| Integrations (optional) | Telegram Bot API (httpx), Sentry (`sentry-sdk`)           |
| Frontend              | React 19, TypeScript (strict), Vite, react-router 7, TanStack Query 5, three.js, CSS Modules + design tokens |
| Infrastructure        | Docker, Docker Compose, nginx (stable branch, `nginx:stable-alpine`) with a built-in storefront build, Node.js 24 for building |
| Dependencies          | `requirements.txt` (ranges) + `requirements.lock` (exact versions for Docker and CI); `frontend/package-lock.json` |
| Code quality          | pytest, httpx (TestClient), ruff; ESLint, Vitest + Testing Library, Playwright; GitHub Actions |

## Project structure

```text
shopflow/
├── app/                         # API
│   ├── api/
│   │   ├── deps.py              # dependencies: DB session, current user, admin, client IP
│   │   ├── params.py            # bounded path and query parameters (id, limit, offset, slug)
│   │   └── routes/              # routers: health, auth, users, categories, products, cart, orders,
│   │                            #   favorites, reviews, promo_codes, stats
│   ├── core/                    # settings, password hashing and JWT, Sentry, hiding personal data
│   │                            #   from the demo admin, serving the storefront (single service)
│   ├── db/                      # engine, sessions, Declarative Base
│   ├── models/                  # SQLAlchemy models
│   ├── schemas/                 # Pydantic request and response schemas
│   ├── services/                # business logic: catalog, search, photos, favorites, reviews, cart,
│   │                            #   promo codes, orders, statistics, users, password reset, demo login
│   ├── initial_data.py          # first administrator + demo catalog and demo promo codes
│   └── main.py                  # creates the FastAPI application
├── alembic/                     # migrations 0001–0005 (versions/) and their settings
├── docs/screenshots/            # screenshots for the README
├── docker/
│   ├── entrypoint.sh            # migrations → initial data → uvicorn
│   └── nginx/                   # nginx image: storefront build, /api/ and /docs proxy, limits,
│                                #   security headers and Content-Security-Policy (snippets/)
├── frontend/                    # storefront: React + TypeScript + Vite
│   ├── src/
│   │   ├── api/                 # HTTP client and API schema types
│   │   ├── app/, auth/, cart/   # providers, token and current user, guest and server cart
│   │   ├── compare/, favorites/ # product comparison, favorites
│   │   ├── i18n/                # interface languages: RU and EN dictionaries
│   │   ├── layout/              # header, footer, "Demo project" banner, admin layout
│   │   ├── lib/                 # price and date formatting, catalog URL, helpers
│   │   ├── pages/               # pages: storefront/, account/, admin/
│   │   ├── styles/, ui/         # design tokens, global styles, design system components
│   │   ├── test/                # test utilities (renderWithProviders, fetchMock, fixtures)
│   │   └── three/               # 3D: product models, light, scenes and the worker that draws them
│   ├── public/                  # static files (favicon.svg, theme.js, demo product pictures)
│   ├── scripts/                 # render-products.mjs: product pictures from the 3D models
│   ├── CONVENTIONS.md           # conventions for developing pages
│   ├── e2e/                     # Playwright E2E tests (npm run test:e2e)
│   └── package.json             # scripts dev, lint, typecheck, test, test:e2e, build
├── scripts/lock_requirements.py # rebuilds requirements.lock
├── tests/                       # pytest tests (in-memory SQLite, no Docker needed)
├── .github/workflows/ci.yml     # CI: ruff, migrations and pytest (SQLite + PostgreSQL), frontend
│                                #   (lint, typecheck, Vitest, build), images and a stack smoke test,
│                                #   Playwright E2E tests
├── .env.example                 # sample settings — copy to .env
├── docker-compose.yml           # production stack: db + api + nginx (storefront + API proxy)
├── docker-compose.dev.yml       # debugging override: DB and API ports on 127.0.0.1
├── Dockerfile                   # API image
├── Dockerfile.render            # storefront + API in one image (free deployment on Render)
├── render.yaml                  # Render service settings (Blueprint)
├── pyproject.toml               # pytest and ruff settings
├── requirements*.txt            # dependencies (version ranges, edited by hand)
└── requirements.lock            # exact versions of all packages for Docker and CI (generated)
```

## Quick start with Docker (Windows)

**You need** [Docker Desktop](https://www.docker.com/products/docker-desktop/) with the WSL 2 backend
(it must be running) and Git or a downloaded archive of the project. All commands below are for
PowerShell.

1. Go to the project folder and create the settings file:

   ```powershell
   cd $HOME\Downloads\shopflow
   Copy-Item .env.example .env
   ```

2. Generate a secret key for JWT (either way works):

   ```powershell
   # if Python is installed
   python -c "import secrets; print(secrets.token_urlsafe(48))"

   # without Python, through Docker
   docker run --rm python:3.12-slim python -c "import secrets; print(secrets.token_urlsafe(48))"
   ```

3. Open `.env` (`notepad .env`) and change:
   - `SECRET_KEY` — paste the generated key. **With the default key the application deliberately
     refuses to start in the `ENVIRONMENT=production` mode**;
   - `POSTGRES_PASSWORD` — your own database password (only `A-Z a-z 0-9 - _`). **With the password from
     the example the `api` container does not start in `production` either.** The password inside
     `DATABASE_URL` is only needed for running without Docker: in Docker the connection string is built
     from `POSTGRES_*`;
   - `FIRST_ADMIN_EMAIL` / `FIRST_ADMIN_PASSWORD` — the credentials of the first administrator.
     **With the password from the example the administrator is not created**: the `api` container stops
     with an error.

   > **The `$` character in `.env`.** Docker Compose substitutes variables inside `.env` values too:
   > `FIRST_ADMIN_PASSWORD=Secret$word42` without quotes (or in double quotes) turns into `Secret`, and
   > Compose only warns that the variable `word42` is not set. Write passwords and keys that contain `$`
   > in **single quotes**: `FIRST_ADMIN_PASSWORD='Secret$word42'` — this is read literally both by Docker
   > Compose and by the application when it runs without Docker. Do not escape `$` as `$$`: Compose turns
   > `$$` into `$`, the application without Docker does not, and the passwords will differ. The final
   > values are shown by `docker compose config` (a literal `$` is printed there as `$$`). A key from
   > `secrets.token_urlsafe` never contains `$`.

4. Build and start the stack:

   ```powershell
   docker compose up -d --build
   docker compose ps          # db and api must be healthy, nginx must be Up
   ```

   The first build takes a few minutes: besides the API image it builds the nginx image, which runs
   `npm ci` and the storefront build inside. On start the `api` container waits for PostgreSQL, applies
   the migrations, creates the administrator and (with `SEED_DEMO_DATA=true`) a demo catalog of 4
   categories and 12 products.

5. Open the storefront: **<http://localhost>**. The API documentation is at **<http://localhost/docs>**
   (Swagger UI) and <http://localhost/redoc>, the health check is at <http://localhost/api/v1/health>.

**Administrator login.** The login and password are the values of `FIRST_ADMIN_EMAIL` and
`FIRST_ADMIN_PASSWORD` from `.env`. In the storefront log in on the **Log in** page
(<http://localhost/login>): the administrator gets the admin panel in the menu
(<http://localhost/admin>). In Swagger UI press **Authorize** and enter the email in the `username`
field.

How the first administrator is created (on every start of the `api` container):

- `FIRST_ADMIN_*` are used **only while the database has no administrator**. Once there is one, the
  variables are ignored: administrators are managed through the API (`PATCH /users/{id}`), and removed
  rights do not come back after a restart;
- if there is no user with this email, it is created with the password `FIRST_ADMIN_PASSWORD`;
- if the email is already registered (sign-up is open and emails are not verified), the account becomes
  an administrator only if `FIRST_ADMIN_PASSWORD` is its password; otherwise the log gets a warning and
  nothing changes;
- the password of an existing user is **never changed**: editing `FIRST_ADMIN_PASSWORD` in `.env` after
  the first start has no effect. Change the password through `PATCH /api/v1/users/me`.

Useful commands:

```powershell
docker compose logs -f api     # API logs
docker compose up -d           # apply .env changes (recreates the containers that changed)
docker compose restart api     # restart the API (does NOT re-read the settings from .env)
docker compose up -d --build nginx   # rebuild the storefront after changes in frontend/
docker compose restart nginx   # apply edits of docker/nginx/nginx.conf and snippets/ (no rebuild)
docker compose stop            # stop, the data is kept
docker compose down            # remove the containers, the data in the pgdata volume is kept
docker compose down -v         # remove the containers AND the database (irreversible!)
```

If port 80 is taken, set for example `HTTP_PORT=8080` in `.env` and open <http://localhost:8080>
(storefront) and <http://localhost:8080/docs> (API documentation).

## Storefront (frontend)

The storefront is a single-page application (SPA) in the `frontend/` folder: React 19 + TypeScript
(strict), Vite, react-router 7, TanStack Query 5, CSS Modules with design tokens (light and dark
themes), tests on Vitest + Testing Library. It works with the same API that is described below and is
opened from the same address as the API (`/api/v1/...`), so it does not need CORS.

**Interface languages: Russian and English.** The RU / EN switch is in the header (in the menu on a
phone). On the first visit the language follows the browser; the choice is remembered in this browser.
The whole interface is translated: the storefront, the account area, the admin panel, error messages,
dates, numbers and prices. So is the catalog: products, categories and specifications have an English
name and description next to the Russian ones (`name_en`, `description_en`, both editable in the admin
panel), the API returns both, and the search finds a product in either language. A text without a
translation is shown in Russian. Reviews stay in the language they were written in.

This is a demo: the "Demo project" banner is on every page (in the admin panel and on phones too), a
notice before checkout warns that the order is a demo one, and the page of a placed order reminds that
it will not be fulfilled. The storefront promises no delivery, warranty or support and never asks for
bank card details. Conventions for developing pages are in
[frontend/CONVENTIONS.md](frontend/CONVENTIONS.md).

**Pages**

| Address | Page |
|---------|------|
| `/` | Home: a 3D showcase of five products (they change by themselves; pick, drag or stop them), categories, headphones that come apart while scrolling, new products, the "About the project" section |
| `/catalog` | Catalog: search, category, price, availability, sorting and pages — all kept in the URL (`/catalog?q=…&category=…&min_price=…&in_stock=1&sort=price_asc&page=2`) |
| `/product/<slug>` | Product page: a 3D model (turn it with the mouse, a finger or the buttons; the laptop closes, the lamp goes out) or a photo, specifications, favorites, comparison, similar and recently viewed products, reviews and ratings (review pages — `?reviews_page=2`) |
| `/compare` | Comparison of products by their specifications (up to 4 products, the list is kept in the browser), with an option to show only the differences |
| `/cart` | Cart: kept in the browser for guests, moved to the server cart after login. The "Promo code" field (after login) with a hint about the demo codes |
| `/login`, `/register` | Login and sign-up |
| `/forgot-password` | "Forgot your password?": requests a reset link. The answer is always the same; **in the demo no email is sent** — the link is written to the server log |
| `/reset-password?token=…` | A new password by the link from the log; then you log in again |
| `/checkout` | Demo checkout (login required), with the promo code and the discount in the total |
| `/account/favorites` | Favorites: from the account when logged in, from this browser for guests |
| `/account` | Profile: name, password change |
| `/account/orders`, `/account/orders/<id>` | My orders (filter by status) and the order page with the status history, promo code discount and cancelling |
| `/admin` | Admin panel (administrators only): order summary and a revenue chart for 30 days |
| `/admin/stats` | Sales statistics for 7 / 30 / 90 days: revenue, orders, average order, cancellations, charts by day, orders by status and top 5 products |
| `/admin/products`, `/admin/products/new`, `/admin/products/<id>` | Products: a list with thumbnails, search and filters, creating and editing, photo upload (PNG, JPEG or WebP up to 2 MB, by drag and drop or by choosing a file) |
| `/admin/categories` | Categories |
| `/admin/orders` | Orders: filters and status changes by the transition scheme |
| `/admin/users` | Users: blocking and administrator rights |
| `/admin/promo-codes` | Promo codes: statuses (active, off, expired, used up), creating, editing, switching on and off, deleting unused ones |
| `/admin/reviews` | Review moderation: filters by rating and product, deleting |
| any other address | "Not found" page |

### Storefront development

You need Node.js 22.12 or newer (the Docker image and CI use Node.js 24) and a running Docker stack:
the Vite dev server proxies `/api` and `/docs` to the nginx of the stack:

```powershell
docker compose up -d            # the stack must be running (from the project root)
cd frontend
npm install                     # once and after package.json changes
npm run dev                     # http://localhost:5173, changes are applied immediately
```

Where `/api` and `/docs` are proxied to is set by the environment variable `VITE_PROXY_TARGET`
(`http://localhost` by default — the nginx of the stack). If nginx is published on another port
(`HTTP_PORT=8080`) or you need the API directly from `docker-compose.dev.yml`, set it in
`frontend/.env` (copy `frontend/.env.example`) or in the environment before starting (the environment
wins over the file):

```powershell
$env:VITE_PROXY_TARGET = "http://localhost:8080"; npm run dev      # PowerShell
VITE_PROXY_TARGET=http://127.0.0.1:8000 npm run dev                # Git Bash, Linux, macOS
```

Checks (the "Frontend" job in CI runs the same ones):

```powershell
npm run lint         # ESLint (zero warnings expected)
npm run typecheck    # tsc -b (the app, the configuration and the e2e tests)
npm test             # Vitest (jsdom), API requests are mocked in tests
npm run build        # type check + production build into frontend/dist
npm run preview      # look at the built version (http://localhost:4173, with the same proxy)
```

**E2E tests (Playwright, `frontend/e2e/`)** walk through the main scenarios in a real browser against
the running stack: catalog, 3D showcase, search, comparison, the cart with a promo code and a demo order, the demo
admin panel, the language switch, the mobile menu. Every run covers two screens, a computer and a phone;
in CI this is the "E2E (Playwright)" job.

```powershell
docker compose up -d --build --wait     # in the project root
cd frontend
npx playwright install chromium         # once: the browser for the tests
npm run test:e2e                        # report: npx playwright show-report
```

- `PW_CHANNEL=chrome` uses the installed Google Chrome instead of Playwright's browser (in PowerShell:
  `$env:PW_CHANNEL = "chrome"; npm run test:e2e`). You need it if Playwright's browser does not start
  (`spawn UNKNOWN`).
- `E2E_BASE_URL` is the address of the stack, `http://localhost` by default. Do not run the tests against
  the public demo: they create demo shoppers and demo orders (the orders are cancelled afterwards).
- A run makes 4 demo logins, and the API allows 10 in 15 minutes from one address. If the tests report
  a `429`, wait or run `docker compose restart api`.

**Price currency — `VITE_CURRENCY`** (an ISO 4217 code, `RUB` by default): prices are formatted with
`Intl.NumberFormat`, and the value is put into the code **at build time**. Locally set it in
`frontend/.env.local` (`VITE_CURRENCY=RUB`; see `frontend/.env.example`). For Docker add
`VITE_CURRENCY=…` to the root `.env` — Docker Compose passes it as a build argument of the nginx image —
and rebuild the image: `docker compose up -d --build nginx`.

**Light and dark theme.** Until the visitor uses the switch, the theme follows the system (and changes
together with it); the choice is remembered in the browser. The colours of both themes are tokens in
`src/styles/tokens.css`; the `<html data-theme>` attribute selects one. A small script,
`public/theme.js`, sets it before the first paint, so the page never flashes in the wrong theme.

**3D models.** All 12 demo products are built from simple shapes in `frontend/src/three/models/`
(three.js); the screens, the studio light and the shadows are drawn by code, no ready-made models or
textures are downloaded. All of it runs in a thread of its own: `scene.worker.ts` draws on the canvas handed
over to it (`OffscreenCanvas`), and `SceneClient.ts` on the page only tells it the sizes and what the
visitor does. Building the models and drawing therefore stay off the main thread, and clicks and
typing are handled at once. The very first start of the graphics card is still shared by the whole tab
and may hold up the picture for a moment. The worker with three.js (about 160 KB compressed) is loaded separately from the page. The floor under the
products is computed by `ground.ts`: the shadow and the reflection are taken from the model itself in every frame, so they
follow each of its movements. The headphones that come apart (`AnatomyScene.ts`) are driven by scrolling: the position of the
page is the time line. A scene is drawn only while it is visible and something moves, and on a
slow graphics card it lowers the resolution to keep the movement smooth. Visitors without WebGL 2,
`OffscreenCanvas` or hardware acceleration, or with data saving on, see pictures instead of 3D. With the system setting
"reduce motion" nothing moves by itself, and the headphones become a plain picture with a list of parts.

**Product pictures.** The backend puts flat SVGs, `frontend/public/images/products/<slug>.svg`, into
`image_url` of the demo products, and the storefront shows pictures of the 3D models instead,
`images/products/3d/<slug>.webp` (transparent, 20–150 KB); the SVG remains as a fallback. After changing
a model, take its picture again: `npm run render:products` (all) or
`npm run render:products -- lumi-e27` (one); `PW_CHANNEL=chrome` works as in the E2E tests. Photos uploaded by the administrator (`/api/v1/products/<id>/image`)
are shown in full on a neutral background. If `image_url` is empty or the picture failed to load, a
category icon is drawn instead. The picture frame has fixed proportions, so the page does not jump
while loading.

### How the storefront is deployed

There is no separate service for the storefront: it is **built into the nginx image**
(`docker/nginx/Dockerfile`). The first stage on `node:24-alpine` runs `npm ci` (exact versions from
`package-lock.json`) and `npm run build`, the second one is `nginx:stable-alpine` with the built files in
`/usr/share/nginx/html` and the configuration from `docker/nginx/`. Routing in
`docker/nginx/nginx.conf`:

- `/api/...` → API (with a request limit for `/api/v1/auth/`); `/docs`, `/redoc` → API (Swagger UI and
  ReDoc load the schema from `/api/v1/openapi.json`);
- `/assets/...` — build files with a hash in the name, cached by the browser for a year (`immutable`);
  a missing file gives `404`;
- everything else — a file of the build or `index.html` (the application does the routing itself);
  `index.html` is served with `Cache-Control: no-cache`, so a new version is visible right after a
  deployment.

Storefront responses carry a `Content-Security-Policy` header (only own scripts and styles, no
`unsafe-inline`, requests only to the same origin; file `docker/nginx/snippets/spa-headers.conf`).
`/docs` and `/redoc` do not have it: Swagger UI and ReDoc are loaded from a CDN. All responses have the
other security headers (`docker/nginx/snippets/security-headers.conf`).

What to do after changes:

| What changed | Command |
|--------------|---------|
| storefront code (`frontend/`) | `docker compose up -d --build nginx` |
| `docker/nginx/nginx.conf` or `snippets/` | `docker compose restart nginx` — the files are mounted into the container read-only, no rebuild needed (the next build also puts them into the image) |
| `VITE_CURRENCY` in `.env` | `docker compose up -d --build nginx` |

## Local development without Docker

You need Python 3.12–3.14: the Docker image and CI use 3.12, and the project has also been checked
locally on 3.14 (newer versions were not checked). See which versions are installed and pick a suitable
one:

```powershell
py -0p                                  # list of installed Python versions
py -3.14 -m venv .venv                  # use yours: -3.12, -3.13 or -3.14
.\.venv\Scripts\Activate.ps1           # Linux/macOS: python3.12 -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt -c requirements.lock
```

`-c requirements.lock` installs the same package versions as in the Docker image and CI (see
[Dependencies](#dependencies-and-requirementslock)).

> If there is no suitable version, install Python 3.12 from python.org (with the new Python install
> manager — `py install 3.12`): this is the version used in Docker and CI.
>
> If PowerShell forbids running scripts, run this once:
> `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

**Tests and linter** — they run on in-memory SQLite, PostgreSQL and Docker are not needed:

```powershell
pytest                 # all tests
pytest tests/test_orders.py -v
ruff check .           # linter
ruff format --check .  # formatting
```

The same test suite can be run on a real PostgreSQL (CI does this too). Point it at a **separate,
disposable** database — tables are created and dropped in every test:

```powershell
$env:TEST_DATABASE_URL = "postgresql+psycopg://shopflow:PASSWORD@localhost:5432/shopflow_test"
pytest
Remove-Item Env:TEST_DATABASE_URL
```

**Running the API on your machine.** You need PostgreSQL. The easiest way is to start only the database
from docker-compose with the dev override (the port is published on `127.0.0.1` only):

```powershell
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d db
```

Or use a locally installed PostgreSQL. Then set in `.env`:

```dotenv
ENVIRONMENT=development
DATABASE_URL='postgresql+psycopg://shopflow:YOUR_DB_PASSWORD@localhost:5432/shopflow'
```

`ENVIRONMENT=development` is required: without it `production` applies, and the application does not
start with the key and the database password from the example. `FIRST_ADMIN_PASSWORD` from the example is
not accepted here either — set your own or leave `FIRST_ADMIN_*` empty.

And start:

```powershell
alembic upgrade head            # apply the migrations
python -m app.initial_data      # administrator and demo data (idempotent)
uvicorn app.main:app --reload   # http://127.0.0.1:8000/docs
```

The whole stack with ports for debugging (the API directly at <http://127.0.0.1:8000>, the database at
`127.0.0.1:5432`):

```powershell
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d --build
```

### Dependencies and requirements.lock

`requirements.txt` and `requirements-dev.txt` are edited by hand and set the allowed version ranges.
`requirements.lock` is a generated list of the **exact** versions of all packages, including transitive
ones, for the platform of the Docker image and CI (CPython 3.12, Linux x86_64, with `uvloop`, which is
installed only outside Windows). It is used as a constraints file: the Dockerfile runs
`pip install -r requirements.txt -c requirements.lock`, CI does the same for `requirements-dev.txt`. So
rebuilding the image in half a year installs exactly the versions that passed the tests.

Updating dependencies (after editing `requirements*.txt` or to get fresh versions):

```powershell
python scripts/lock_requirements.py                    # rewrites requirements.lock
pip install -r requirements-dev.txt -c requirements.lock
pytest
```

The script works on any OS and without Docker: pip picks packages for Linux and Python 3.12
(`--platform`, `--python-version`), and the script itself recalculates platform markers such as
`sys_platform != 'win32'` for Linux. Commit `requirements.lock` together with the changed
`requirements*.txt`.

## API

All endpoints have the prefix **`/api/v1`**. Responses are JSON with the header
`Content-Type: application/json; charset=utf-8`. Errors are returned in the FastAPI format:
`{"detail": "..."}`. Money values (`price`, `total_amount`, `subtotal`) are serialized as strings, for
example `"24990.00"`. Protected endpoints require the header `Authorization: Bearer <token>`.

Common error codes: `401` — no token, or it has expired or been revoked; `403` — the user is blocked or
administrator rights are required; `422` — invalid data, including an id outside the 32-bit integer
range, a NUL character (`\u0000`) in a string and values that do not fit into the database; `429` — too
many requests (see [Login attempt limits](#login-attempt-limits)).

Access: **all** — no authentication; **user** — any logged-in user; **admin** — administrators only.

### Authentication — `/auth`

| Method | Path            | Access | Description |
|-------|------------------|--------|-------------|
| POST  | `/auth/register` | all    | Sign-up (JSON: `email`, `password` of 8–72 characters and at most 72 bytes, `full_name`). The email is lowercased. `201` + the user; `409` — the email is taken. New users are never administrators |
| POST  | `/auth/login`    | all    | Login: an `application/x-www-form-urlencoded` form with the fields `username` (email) and `password`. Response: `{"access_token": "...", "token_type": "bearer"}`. `401` — wrong email or password, `403` — the user is blocked, `429` — too many failed attempts (`Retry-After` header) |
| POST  | `/auth/password-reset/request` | all | "Forgot your password?": JSON `{"email": "..."}`. **Always** `202` with the same response `{"detail": "..."}`, whether or not such a user exists (the answer does not reveal if an email is registered). For an active user a one-time link `<PUBLIC_BASE_URL>/reset-password?token=...` is created for `PASSWORD_RESET_TOKEN_TTL_MINUTES` minutes, and earlier links stop working. **Demo: no email is sent** — it is written to the server log (logger `app.email`). At most 3 requests per email and 10 per IP in 15 minutes, otherwise `429` with `Retry-After` |
| POST  | `/auth/password-reset/confirm` | all | JSON `{"token": "...", "new_password": "..."}` (the same password rules as for sign-up). `204` — the password is changed, **all** previously issued tokens are revoked, failed login attempts are forgotten. `400 Invalid or expired password reset token` — the link is wrong, already used or expired, or the user is blocked |
| GET   | `/auth/demo-login` | all  | Whether demo login is enabled: `{"enabled": true}` (variable `DEMO_LOGIN_ENABLED`) |
| POST  | `/auth/demo-login` | all  | Demo login without a password: JSON `{"role": "customer"}` or `{"role": "admin"}`. The response is a token, as in `/auth/login`. `404 Demo login is disabled` — demo login is off; `429 Too many requests, please try again later` (+ `Retry-After`) — more than 10 demo logins from one IP (or 300 in total) in 15 minutes; `422` — another role. Details — [Demo accounts](#demo-accounts) |

#### Demo accounts

Demo login lets a portfolio visitor look at the store in one click. Users in API responses have the
field `is_demo`.

- **`customer`** — a **new** demo shopper is created every time
  (`demo-shopper-<12 characters>@example.com`, named «Демо-покупатель», "Demo shopper"), so visitors do
  not see each other's carts and orders. It can do what a regular customer can with the cart, favorites,
  promo codes and demo orders. After `DEMO_ACCOUNT_TTL_HOURS` (24 hours by default) the demo shopper is
  deleted: every demo login cleans up a small batch of old accounts — unpaid orders are cancelled (the
  products and the promo code use are returned), the cart and favorites are deleted, and the account is
  deleted or, if it still has orders, blocked (its tokens are revoked).
- **`admin`** — one shared demo administrator `demo-admin@example.com` («Демо-администратор», "Demo
  administrator"). It **only reads**: any request except `GET`/`HEAD`/`OPTIONS` gets
  `403 Demo admin is read-only`. Personal data of other people is not shown to it: emails are masked
  (`ivan@gmail.com` → `i***@g***.com`), names, delivery addresses, phone numbers and order comments are
  replaced with «Скрыто в демо-режиме» ("Hidden in demo mode"). The data of demo accounts is shown as is
  (except addresses and phone numbers in orders: visitors typed them in).

Limits of demo accounts: password login does not work for them (`401`, as for a wrong password), a
password reset creates nothing (the answer is still `202`), `PATCH /users/me` gives
`403 Demo accounts cannot be changed`, reviews give `403 Demo accounts cannot write reviews`. A regular
account cannot be registered with the address of a demo account (`409`).

#### Login attempt limits

They work on two levels:

- **The application** counts failed password checks for the pair "email + client IP". After 5 failed
  attempts in a row the next one is possible only after 1 second, after the 6th — after 2, then 4, 8 …
  up to 300 seconds. An earlier request immediately gets `429 Too Many Requests` with a `Retry-After`
  header (how many seconds to wait), and the password is not even checked. A successful login resets the
  counter, and after an hour without errors it is forgotten. Attempts from other IPs are not blocked, so
  an attacker cannot lock the owner out of the account. The counter is kept in the memory of each uvicorn
  worker (`WEB_CONCURRENCY`) and is reset on restart: it is a brake, not an exact limit. A wrong
  `current_password` during a password change is counted by the same rules.
- **nginx** (`docker/nginx/nginx.conf`) limits all requests to `/api/v1/auth/` (login and sign-up): 30
  per minute from one IP with a burst allowance of 20 requests. Above that — `429` with the body
  `{"detail": "Too many requests, please try again later"}`. Without nginx (uvicorn directly,
  `docker-compose.dev.yml`) this limit does not exist.

The application takes the client IP from `X-Forwarded-For` only if the request came from the built-in
nginx (see [HTTPS](#4-https)), so it cannot be spoofed with a header. On hosts whose proxy always writes
the visitor's address into its own header (Render — `CF-Connecting-IP`) the name of this header is set by
`CLIENT_IP_HEADER`. IPv6 visitors are counted by their `/64` network: otherwise the limit would be easy to
bypass by changing the address inside one's own network.

### Users — `/users`

| Method | Path              | Access | Description |
|-------|--------------------|--------|-------------|
| GET   | `/users/me`        | user   | Current user |
| PATCH | `/users/me`        | user   | Change your name (`full_name`) and/or password. To change the password send a new `password` (8–72 characters) **and** the current `current_password`: without it or with a wrong one — `400 Current password is missing or incorrect` (after 5 errors — `429`). The response is the profile and, after a password change, a new `access_token` and `token_type` |
| GET   | `/users`           | admin  | List of users (by `id`), pagination with `limit` (1–100, 20 by default) and `offset` (0–100,000). The response includes `is_demo` |
| GET   | `/users/{user_id}` | admin  | User by id; `404` if not found |
| PATCH | `/users/{user_id}` | admin  | Change `full_name`, `is_active`, `is_admin`. `400` — you cannot block yourself or remove your own administrator rights. Blocking and removing administrator rights revoke the user's tokens |

**Token revocation.** Every token contains a version (the user's `token_version`). A password change,
blocking and removing administrator rights increase it, and **all** previously issued tokens, including
the one used for the request, stop working (`401 Could not validate credentials`). That is why
`PATCH /users/me` with a password change returns a new token right away — use it from then on. Tokens
issued before migration `0002` are invalid too: after the update you need to log in again.

### Categories — `/categories`

| Method | Path                 | Access | Description |
|--------|----------------------|--------|-------------|
| GET    | `/categories`        | all    | All categories, alphabetically |
| GET    | `/categories/{id}`   | all    | Category by id; `404` |
| POST   | `/categories`        | admin  | Create (`name`, `slug`, `description`); `201`; `409` — the name or slug is taken |
| PATCH  | `/categories/{id}`   | admin  | Partial update; `404`, `409` |
| DELETE | `/categories/{id}`   | admin  | Delete; `204`. The products of the category stay, but without a category |

### Products — `/products`

| Method | Path                     | Access | Description |
|--------|--------------------------|--------|-------------|
| GET    | `/products`              | all    | List with search, filters, sorting and pagination (see below) |
| GET    | `/products/suggest`      | all    | Search-as-you-type suggestions (see below): `q` (1–100 characters), `limit` 1–10 (6 by default), `lang` |
| GET    | `/products/by-ids`       | all    | Products by a list of ids in the same order: `?ids=3,1,7` (up to 24 ids, otherwise `422`). Missing and inactive ones (for non-admins) are skipped, duplicates are collapsed. For "Recently viewed" and the comparison |
| GET    | `/products/slug/{slug}`  | all    | Product by slug; `404` if it does not exist or is inactive (admins see inactive ones too) |
| GET    | `/products/{product_id}` | all    | Product by id; `404` if it does not exist or is inactive (admins see inactive ones too) |
| GET    | `/products/{product_id}/similar` | all | Similar products, `limit` 1–12 (4 by default): first from the same category (in stock, better rated, closest in price), then the rest. Only active products, without the product itself; `404` as in `GET /products/{product_id}` |
| POST   | `/products`              | admin  | Create; `201`; `409` — the slug is taken; `400` — category not found |
| PATCH  | `/products/{product_id}` | admin  | Partial update (the same checks) |
| DELETE | `/products/{product_id}` | admin  | Delete; `204`. The product disappears from carts and favorites, its reviews and photo are deleted with it; orders keep a snapshot of the name and price |
| PUT    | `/products/{product_id}/image` | admin | Upload a photo: **the file itself** in the request body (not a form), `Content-Type: image/png`, `image/jpeg` or `image/webp`, up to 2 MB. The response is the product with an `image_url` like `/api/v1/products/{id}/image?v=<version>`. `413` — larger than 2 MB; `415` — another type (SVG, GIF etc. are not accepted) or the file content does not match `Content-Type` |
| DELETE | `/products/{product_id}/image` | admin | Delete the uploaded photo; `200` + the product. Demo products get their illustration back, others stay without a picture |
| GET    | `/products/{product_id}/image` | all | The uploaded photo (`404` if there is none or the product is inactive; administrators also see photos of inactive products). With the current `?v=` it is cached for a year, otherwise revalidated by `ETag`. Served with `X-Content-Type-Options: nosniff` and `Content-Security-Policy: default-src 'none'; sandbox` |

Parameters of `GET /products`:

| Parameter          | Description |
|--------------------|-------------|
| `q`                | Case-insensitive substring search in the name or description (up to 200 characters) |
| `category_id`      | Filter by category id |
| `category_slug`    | Filter by category slug |
| `min_price`, `max_price` | Price range (≥ 0, at most two decimal places); `400` if `min_price > max_price` |
| `in_stock`         | `true` — only products with stock > 0, `false` — only those out of stock; without the parameter — all |
| `sort`             | `newest` (default), `price_asc`, `price_desc`, `name`, `rating` (best average rating first, then more reviews; products without reviews come last) |
| `limit`, `offset`  | Pagination: `limit` 1–100 (20 by default), `offset` 0–100,000 (beyond that, narrow the filters) |
| `include_inactive` | Administrators only: `true` — show inactive products too |

List response: `{"items": [...], "total": 12, "limit": 20, "offset": 0}`. Besides the fields of the
create request every product has `id`, `category`, `rating_avg` (the average rating as a string, for
example `"4.33"`, or `null` without reviews), `reviews_count`, `created_at`, `updated_at`.

**Specifications** (`specs`) — a list `[{"name": "Screen", "value": "6.5\" AMOLED"}, ...]` in the given
order: up to 30 entries, `name` of 1–60 characters, `value` of 1–200, names must not repeat (ignoring case
and extra spaces). The field is always present in responses (`[]` by default). `PATCH` with `specs`
replaces the whole list, `[]` clears it, `null` gives `422`. The demo products have fictional
specifications with the same names inside a category (handy for comparing).

**A catalog in two languages.** Next to the Russian texts there are optional English ones: `name_en` and
`description_en` of a product and of a category, `name_en` and `value_en` of a `specs` entry. The API
returns both languages at once and the storefront picks the one it needs; without a translation the
Russian text is shown. The `lang=en` parameter only matters for `sort=name`: it sorts by the English
names. An order also keeps the English product name (`product_name_en`) at the time of purchase.

**Search suggestions** (`GET /products/suggest?q=...`): the response is
`{"products": [{"id", "name", "slug", "price", "image_url", "category"}], "categories": [{"id", "name", "slug"}], "did_you_mean": null}`
(products and categories also carry `name_en`). It looks for a substring in the Russian and English names
of products (those that start with the query come first) and categories, ignoring case; `%` and `_` are ordinary characters. If no product was found (categories that match
the query are still shown):

1. the query is tried in the other keyboard layout (`yfeiybrb` → `наушники`, `тщмф` → `nova`), and
   `did_you_mean` is the corrected query;
2. otherwise similar names are searched for (typos): on PostgreSQL with the `pg_trgm` extension
   (migration `0004` enables it if the database user has the rights), otherwise by comparing strings in
   Python; `did_you_mean` is the name of the most similar product in the language of the `lang`
   parameter (`ru` by default, or `en`).

`image_url` in create and update requests is an `https://...` link or a path on the same site that starts
with `/` (for example `/images/products/vega-14.svg`). Links with `http://`, `//host/...`, `javascript:`,
`data:` and strings with spaces are rejected (`422`); an empty string removes the picture. The
illustrations of the demo products are part of the storefront: `frontend/public/images/products/<slug>.svg`.

nginx lets photo uploads of up to 3 MB through (a `location` for `/api/v1/products/<id>/image`) so that
the API itself answers to a file that is too large (`413` in JSON); other requests are limited to 2 MB.

### Favorites — `/favorites` (logged-in users only)

| Method | Path                        | Access | Description |
|--------|-----------------------------|--------|-------------|
| GET    | `/favorites`                | user   | Favorite products (in the same format as the catalog), recently added first; pagination with `limit`/`offset`. Inactive products are not shown |
| GET    | `/favorites/ids`            | user   | Only the ids of favorite products: `[12, 5, 3]` — to mark the hearts in lists |
| PUT    | `/favorites/{product_id}`   | user   | Add (repeating is not an error); `204`. `404` — the product does not exist or is inactive; `409` — there are already 200 favorite products |
| DELETE | `/favorites/{product_id}`   | user   | Remove (repeating is not an error); `204` |

### Reviews — `/products/{id}/reviews`, `/reviews`

| Method | Path                             | Access          | Description |
|--------|----------------------------------|-----------------|-------------|
| GET    | `/products/{product_id}/reviews` | all             | Reviews of a product, newest first, pagination with `limit`/`offset`. Response: `items`, `total`, `limit`, `offset`, `summary` (`average`, `count`, `distribution` — the number of reviews by stars from 1 to 5) and `my_review` — the review of the current user or `null`. A review has `rating`, `text`, `author_name` (the name or «Покупатель», "Shopper"; the email is not shown), `verified_purchase`, `is_own`, dates. `404` — the product does not exist or is inactive |
| POST   | `/products/{product_id}/reviews` | user            | Write a review: `rating` 1–5, `text` up to 2000 characters (optional); `201`. `409` — you have already reviewed this product; `404` — the product does not exist or is inactive |
| PATCH  | `/reviews/{review_id}`           | author          | Change your review (`rating`, `text`); `403` — someone else's review |
| DELETE | `/reviews/{review_id}`           | author, admin   | Delete a review; `204`; `403` — someone else's review |
| GET    | `/reviews`                       | admin           | All reviews for moderation (with the product name, author email and `verified_purchase`); filters `product_id`, `rating`, pagination |

The average rating (`rating_avg`) and the number of reviews (`reviews_count`) of a product are
recalculated in the same transaction as the review change; the product row is locked meanwhile, so
simultaneous reviews are not lost.

### Cart — `/cart` (logged-in users only)

| Method | Path                       | Access | Description |
|--------|----------------------------|--------|-------------|
| GET    | `/cart`                    | user   | Cart contents with totals (`total_quantity`, `total_amount`) |
| POST   | `/cart/items`              | user   | Add a product (`product_id`, `quantity` 1–100). If it is already in the cart, the quantity is summed up. `404` — the product was not found or is inactive; `400` — not enough in stock or more than 100 pcs |
| PATCH  | `/cart/items/{product_id}` | user   | Set the quantity; `404` — the product is not in the cart; `400` — not enough in stock |
| DELETE | `/cart/items/{product_id}` | user   | Remove an item; `404` — the product is not in the cart |
| DELETE | `/cart`                    | user   | Clear the cart; `204` |
| POST   | `/cart/promo-code/check`   | user   | Check a promo code for the current cart: `{"code": "demo10"}` (case does not matter). Response: `code`, `description`, `discount_type`, `value`, `discount_amount`, `subtotal`, `total`. Errors — see [Promo codes](#promo-codes--promo-codes) |

Simultaneous requests for one cart item run one after another, so additions are not lost. If another
request changed or removed the item at the same time (for example, an order was placed), the answer is
`404` or `409 Cart was modified concurrently, please retry`; repeat the request.

### Orders — `/orders`

| Method | Path                        | Access          | Description |
|-------|------------------------------|-----------------|-------------|
| POST  | `/orders`                    | user            | Place an order from the cart (`shipping_address` 5–1000 characters, `contact_phone` up to 32, `comment` up to 2000, optional `promo_code`); `201`. The order has `subtotal` (sum of the products), `discount_amount` (discount), `promo_code` and `total_amount` = `subtotal` − `discount_amount`. An unsuitable promo code gives the same errors as `POST /cart/promo-code/check`, and no order is created. `400` — the cart is empty; `409` — a product is unavailable or there is not enough of it in stock, the user already has `MAX_PENDING_ORDERS_PER_USER` unpaid orders, or the order total is too large. Stock is taken atomically, the ordered items are removed from the cart (a product added to the cart during checkout stays there), the status is `pending` |
| GET   | `/orders`                    | user            | My orders, newest first; filter `status`, pagination with `limit`/`offset` |
| GET   | `/orders/all`                | admin           | All orders; filters `status`, `user_id`, pagination |
| GET   | `/orders/{order_id}`         | owner, admin    | Order by id; `404` if not found or it belongs to another user |
| POST  | `/orders/{order_id}/cancel`  | owner, admin    | Cancel an order in the `pending` status (otherwise `409`); the products return to stock, the promo code use is given back |
| PATCH | `/orders/{order_id}/status`  | admin           | Change the status by the transition scheme, otherwise `409` `Cannot change status from X to Y`. Moving to `cancelled` returns the products to stock. `409` also if another request changed the status at the same time |

Order status scheme:

```text
pending ──► paid ──► shipped ──► delivered
   │          │
   └──────────┴──► cancelled
```

**Telegram notification.** If `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` are set, a message
`🛒 [Демо] Новый заказ #N на сумму X ₽ (K шт.)` ("[Demo] New order #N for X ₽, K pcs") comes to the chat
after an order is placed. It is sent in the background after the response (4-second timeout): if Telegram
is unavailable, the order is still placed, and only the reason (without the token) is written to the log.

**Unpaid orders.** An order in the `pending` status keeps the products reserved. So that one customer
cannot "buy out" the stock with unpaid orders, a user can have at most `MAX_PENDING_ORDERS_PER_USER` (3 by
default) such orders, and an order that was not moved to `paid` within `PENDING_ORDER_TTL_MINUTES` (1440
minutes = a day by default) is cancelled automatically and its products return to stock. The check runs in
the background every `ORDER_EXPIRY_INTERVAL_SECONDS` seconds and before every new order.

### Promo codes — `/promo-codes`

Promo codes of the demo store are fictional discounts on fictional products: there is no payment, the
discount only reduces the total of a demo order.

| Method | Path                  | Access | Description |
|--------|-----------------------|--------|-------------|
| GET    | `/promo-codes`        | admin  | All promo codes, newest first; pagination |
| POST   | `/promo-codes`        | admin  | Create: `code` (3–32 characters `A-Z 0-9 _ -`, stored in upper case), `description`, `discount_type` (`percent` — a percentage of 1–90, `fixed` — an amount > 0), `value`, `min_order_total` (0 by default), `max_uses` (`null` — unlimited), `valid_from`/`valid_until` (date and time with a time zone or `null`), `is_active`; `201`; `409` — such a code already exists |
| GET    | `/promo-codes/{id}`   | admin  | Promo code by id; the response also has `used_count`, `created_at`, `updated_at` |
| PATCH  | `/promo-codes/{id}`   | admin  | Change everything except the code itself (it is stored in orders); `422` — the rules are broken (a percentage outside 1–90, `valid_from` not earlier than `valid_until`) |
| DELETE | `/promo-codes/{id}`   | admin  | Delete, only if the code has never been used; otherwise `409` — switch it off (`is_active: false`) |

Checking a promo code (`POST /cart/promo-code/check` and placing an order with `promo_code`):

| Code  | `detail`                                               | When |
|-------|--------------------------------------------------------|------|
| `404` | `Promo code not found`                                 | there is no such code or it is switched off |
| `400` | `Promo code is not active yet`                         | `valid_from` has not come yet |
| `400` | `Promo code has expired`                               | `valid_until` has passed |
| `400` | `Promo code usage limit reached`                       | `max_uses` is used up |
| `400` | `You have already used this promo code`                | the customer already has a non-cancelled order with this code |
| `400` | `Order total is below the minimum for this promo code` | the cart total is less than `min_order_total` |
| `400` | `Cart is empty`                                        | the cart is empty |
| `429` | `Too many failed attempts, please try again later`     | too many non-existent codes in a row (protection from guessing, `Retry-After` header) |

A percentage discount is rounded to two decimal places, a fixed discount is never larger than the order
total (the total cannot be negative). The `used_count` counter is increased by a conditional
`UPDATE ... WHERE used_count < max_uses`, so parallel orders cannot exceed the limit; cancelling an order
(by the customer, the administrator or automatically) gives the use back.

Demo promo codes (created with `SEED_DEMO_DATA=true` if there are no promo codes yet): `DEMO10` — 10% off
any order, `WELCOME500` — 500 ₽ off orders from 3000 ₽, `SUMMER2025` — an example of an expired code.

### Statistics — `/stats`

| Method | Path          | Access | Description |
|-------|----------------|--------|-------------|
| GET   | `/stats/sales` | admin  | Sales for the last `days` = `7`, `30` (default) or `90` days in UTC, including today (other values — `422`). Response: `from`, `to`, `days` (every day of the period, including days without orders: `date`, `orders`, `revenue`), `totals` (`orders`, `revenue`, `average_order`, `cancelled`), `by_status` (number of orders by status), `top_products` (up to 5 products by revenue: `product_id`, `name`, `quantity`, `revenue`) |

`orders` are non-cancelled orders; `revenue` covers orders in the `paid`, `shipped` and `delivered`
statuses with discounts taken into account; the revenue of products in `top_products` is counted by item
prices (before the order discount). This is demo statistics of demo orders: there are no real sales.

### Service endpoints

| Method | Path     | Access | Description |
|-------|-----------|--------|-------------|
| GET   | `/health` | all    | `{"status": "ok", "database": "ok"}`; `503` if the database is unavailable. Used by the Docker healthcheck |

## Request examples

### curl (Linux, macOS, Git Bash on Windows)

JSON bodies are passed through standard input (`--data-binary @-` and a heredoc `<<'EOF'`). This way
non-ASCII text (for example Cyrillic) reaches the server in UTF-8 from Git Bash on Windows too: command
line arguments (`-d '{...}'`) are recoded there to the ANSI encoding of the system, and the server answers
`400 There was an error parsing the body`.

```bash
BASE=http://localhost/api/v1

# Sign up
curl -s -X POST "$BASE/auth/register" -H "Content-Type: application/json" --data-binary @- <<'EOF'
{"email": "ivan@example.com", "password": "supersecret1", "full_name": "Ivan Petrov"}
EOF

# Log in and get a token (a form, not JSON!)
TOKEN=$(curl -s -X POST "$BASE/auth/login" \
  --data-urlencode "username=ivan@example.com" \
  --data-urlencode "password=supersecret1" \
  | sed -E 's/.*"access_token":"([^"]+)".*/\1/')
echo "$TOKEN"

# Catalog: smartphones in stock, cheapest first
curl -s "$BASE/products?category_slug=smartphones&in_stock=true&sort=price_asc"

# Add a product to the cart (the body is ASCII only, so -d works too)
curl -s -X POST "$BASE/cart/items" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"product_id": 1, "quantity": 2}'

# Look at the cart
curl -s "$BASE/cart" -H "Authorization: Bearer $TOKEN"

# Place an order
curl -s -X POST "$BASE/orders" -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" --data-binary @- <<'EOF'
{"shipping_address": "1 Demo Street, apt. 10, Demoville", "contact_phone": "+7 900 123-45-67"}
EOF

# My orders
curl -s "$BASE/orders" -H "Authorization: Bearer $TOKEN"

# Change the password: the current one is required. The old token stops working — take the new one
TOKEN=$(curl -s -X PATCH "$BASE/users/me" -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" --data-binary @- <<'EOF' | sed -E 's/.*"access_token":"([^"]+)".*/\1/'
{"current_password": "supersecret1", "password": "evenmoresecret2"}
EOF
)
curl -s "$BASE/users/me" -H "Authorization: Bearer $TOKEN"
```

Example of the response to placing an order (`201 Created`):

```json
{
  "id": 1,
  "user_id": 2,
  "status": "pending",
  "total_amount": "49980.00",
  "shipping_address": "1 Demo Street, apt. 10, Demoville",
  "contact_phone": "+7 900 123-45-67",
  "comment": null,
  "items": [
    {
      "product_id": 1,
      "product_name": "Смартфон Nova X 128 ГБ",
      "unit_price": "24990.00",
      "quantity": 2,
      "subtotal": "49980.00"
    }
  ],
  "created_at": "2026-01-15T10:00:00Z",
  "updated_at": "2026-01-15T10:00:00Z"
}
```

### PowerShell (Windows)

In Windows PowerShell `curl` is an alias of `Invoke-WebRequest`, so `Invoke-RestMethod` is more convenient
(or `curl.exe` explicitly). The body is passed as UTF-8 bytes so that non-ASCII text is sent correctly. The
comma before `[Text.Encoding]` in the function is required: without it PowerShell unrolls the returned byte
array, and the server gets a string like `123 13 10 32 …` instead of JSON (`422 JSON decode error`).

```powershell
$base = "http://localhost/api/v1"
function ConvertTo-Utf8Json($obj) { ,[Text.Encoding]::UTF8.GetBytes(($obj | ConvertTo-Json -Depth 5)) }

# Sign up
Invoke-RestMethod -Method Post "$base/auth/register" -ContentType "application/json" `
  -Body (ConvertTo-Utf8Json @{ email = "ivan@example.com"; password = "supersecret1"; full_name = "Ivan Petrov" })

# Log in (a hashtable is sent as a form)
$token = (Invoke-RestMethod -Method Post "$base/auth/login" `
  -Body @{ username = "ivan@example.com"; password = "supersecret1" }).access_token
$auth = @{ Authorization = "Bearer $token" }

# Cart and order
Invoke-RestMethod -Method Post "$base/cart/items" -Headers $auth -ContentType "application/json" `
  -Body (ConvertTo-Utf8Json @{ product_id = 1; quantity = 2 })
Invoke-RestMethod -Method Post "$base/orders" -Headers $auth -ContentType "application/json" `
  -Body (ConvertTo-Utf8Json @{ shipping_address = "1 Demo Street, apt. 10, Demoville" })
Invoke-RestMethod "$base/orders" -Headers $auth | ConvertTo-Json -Depth 5

# Password change: the old token stops working, use the new one from the response
$me = Invoke-RestMethod -Method Patch "$base/users/me" -Headers $auth -ContentType "application/json" `
  -Body (ConvertTo-Utf8Json @{ current_password = "supersecret1"; password = "evenmoresecret2" })
$auth = @{ Authorization = "Bearer $($me.access_token)" }
Invoke-RestMethod "$base/users/me" -Headers $auth
```

The server marks JSON as `application/json; charset=utf-8`, so both Windows PowerShell 5.1 and PowerShell 7
(`pwsh`) decode Cyrillic in responses correctly. If the text still looks garbled, see
[Troubleshooting](#troubleshooting).

## Database migrations

The database schema is managed by Alembic. The database URL comes from the application settings
(`DATABASE_URL` from the environment or `.env`), it is not in `alembic.ini`. In Docker the migrations are
applied **automatically** on every start of the `api` container (`alembic upgrade head` in
`docker/entrypoint.sh`).

Creating a new migration after changing the models in `app/models/`:

```powershell
# 1. The database must be at the latest revision
alembic upgrade head

# 2. Generate a migration from the difference between the models and the database
alembic revision --autogenerate -m "add product tags" --rev-id 0005

# 3. Always check the file in alembic/versions/ by hand, then apply it
alembic upgrade head
```

Other commands:

```powershell
alembic current          # current revision of the database
alembic history          # migration history
alembic downgrade -1     # roll back the last migration
alembic check            # make sure that the models and migrations match (used in CI)
alembic upgrade head --sql   # show the SQL without connecting to the database (offline mode)
```

Inside a running stack: `docker compose exec api alembic current`.

Tips: autogenerate does not notice renamed tables and columns (it generates drop + add) or changes of
`server_default` — fix such places by hand. For SQLite the batch mode (`render_as_batch`) is enabled
automatically, so migrations can be checked on SQLite too.

## Environment variables

All settings are in `.env` (see [.env.example](.env.example), its detailed comments are in Russian). Put
values with the `$` character in single quotes (see
[Quick start](#quick-start-with-docker-windows), step 3).

**Application** (read by the `api` container or by the application itself when it runs without Docker):

| Variable                      | Default      | Description |
|-------------------------------|--------------|-------------|
| `ENVIRONMENT`                 | `production` | `production`, `development` or `test` (case does not matter, other values are an error). In `production` the application does not start with the default or a short `SECRET_KEY` or with the database password from `.env.example`. `development` — only for your own machine: a weak key is allowed with a warning in the log. `test` — only for automated tests (secret checks are off). If the variable is not set, `production` applies |
| `SECRET_KEY`                  | `change-me-in-production` | JWT signing key, at least 32 characters in production. Changing the key invalidates all tokens |
| `JWT_ALGORITHM`               | `HS256`      | JWT signing algorithm |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `60`         | Token lifetime, minutes |
| `BCRYPT_ROUNDS`               | `12`         | Cost of bcrypt password hashing (4–31). Tests use `4` for speed; do not lower it in production |
| `DATABASE_URL`                | `postgresql+psycopg://shopflow:shopflow@localhost:5432/shopflow` | Database connection. In Docker Compose it is built automatically from `POSTGRES_*`. Strings like `postgres://…` and `postgresql://…` from hosting providers (Neon, Render) are accepted as is |
| `FRONTEND_DIST_DIR`           | empty        | Folder with the storefront build. If set, the API serves the storefront itself ("single service" mode, [`Dockerfile.render`](Dockerfile.render)). Not needed in Docker Compose: nginx serves the storefront |
| `CORS_ORIGINS`                | empty        | Allowed origins separated by commas; empty — CORS is off. The built-in storefront does not need CORS (it has the same origin as the API); it is only needed for a frontend on another domain or port |
| `FIRST_ADMIN_EMAIL`           | —            | Email of the first administrator. Used only while the database has no administrator (see "Administrator login") |
| `FIRST_ADMIN_PASSWORD`        | —            | Password of the first administrator (at least 8 characters, at most 72 bytes). The password from `.env.example` is rejected everywhere except `ENVIRONMENT=test`. Does not change the password of an existing user |
| `SEED_DEMO_DATA`              | `false`      | `true` — create the demo catalog if there are no products yet, give demo products without a picture their illustrations and create demo promo codes if there are none yet (`true` in `.env.example`) |
| `PASSWORD_RESET_TOKEN_TTL_MINUTES` | `30`    | How many minutes a password reset link is valid (1–10080) |
| `PUBLIC_BASE_URL`             | empty        | Address of the storefront, for example `https://shop.example.com`; the link in the password reset email is built from it; empty — the link is relative (`/reset-password?token=...`); on Render the default is `RENDER_EXTERNAL_URL`, which Render sets itself. **No emails are sent in the demo**: the email with the link is only written to the log (`docker compose logs api`, on Render — the Logs tab) |
| `MAX_PENDING_ORDERS_PER_USER` | `3`          | How many unpaid (`pending`) orders a user can have; `0` — unlimited |
| `PENDING_ORDER_TTL_MINUTES`   | `1440`       | After how many minutes an unpaid order is cancelled automatically (the products return to stock); `0` — never |
| `ORDER_EXPIRY_INTERVAL_SECONDS` | `60`       | How often each worker looks for overdue orders in the background; `0` — only when a new order is placed |
| `DEMO_LOGIN_ENABLED`          | `false`      | `true` — one-click demo login (`/auth/demo-login`, see [Demo accounts](#demo-accounts)). `true` in `docker-compose.yml`, `render.yaml` and `.env.example` |
| `DEMO_ACCOUNT_TTL_HOURS`      | `24`         | After how many hours a demo shopper is deleted (1–8760) |
| `TELEGRAM_BOT_TOKEN`          | empty        | Telegram bot token (a secret, from @BotFather). Together with `TELEGRAM_CHAT_ID` enables notifications about new orders |
| `TELEGRAM_CHAT_ID`            | empty        | Id of the chat for notifications. Empty — notifications are off |
| `SENTRY_DSN`                  | empty        | DSN of a Sentry project. Empty — Sentry is off. Personal data (IP, cookies, request bodies and parameters, emails with a password reset link) is not sent, events contain `ENVIRONMENT` |
| `SENTRY_TRACES_SAMPLE_RATE`   | `0`          | Share of requests with performance tracing (0–1); `0` — errors only |
| `PROJECT_NAME`                | `ShopFlow API` | Title in Swagger UI |
| `API_V1_PREFIX`               | `/api/v1`    | API prefix (do not change it: the healthcheck, nginx and tests depend on it) |

**Docker** (used in `docker-compose*.yml`, `Dockerfile` and `docker/entrypoint.sh`):

| Variable                      | Default      | Description |
|-------------------------------|--------------|-------------|
| `POSTGRES_USER`               | `shopflow`   | PostgreSQL user (the `db` container) |
| `POSTGRES_PASSWORD`           | —, required  | PostgreSQL password, only `A-Z a-z 0-9 - _`. In `production` the password from `.env.example` is rejected |
| `POSTGRES_DB`                 | `shopflow`   | Database name |
| `HTTP_PORT`                   | `80`         | Host port of nginx (storefront and API). `127.0.0.1:8080` is possible, to listen locally only |
| `VITE_CURRENCY`               | `RUB`        | Price currency in the storefront (ISO 4217). A build argument of the nginx image: applied at build time, after a change run `docker compose up -d --build nginx` |
| `WEB_CONCURRENCY`             | `2`          | Number of uvicorn workers |
| `FORWARDED_ALLOW_IPS`         | `172.30.57.0/24` | From which addresses uvicorn accepts `X-Forwarded-For`/`X-Forwarded-Proto`: by default the network of the stack, that is the built-in nginx. Change it together with the subnet in `docker-compose.yml` and `nginx.conf`; never set `*` |
| `CLIENT_IP_HEADER`            | empty        | Header with the visitor's IP that the hosting proxy **always** writes itself (`CF-Connecting-IP` in `render.yaml`). Needed for limits by IP. Leave it empty behind the built-in nginx and without a proxy: otherwise any client can put in someone else's address |
| `DB_MIGRATION_ATTEMPTS`, `DB_MIGRATION_RETRY_DELAY` | `10`, `3` | How many times and at what interval (seconds) the `api` container tries to apply the migrations while PostgreSQL is starting |
| `DEV_DB_PORT`, `DEV_API_PORT` | `5432`, `8000` | Ports on `127.0.0.1` for `docker-compose.dev.yml` |

## Free deployment: Render + Neon

To show the project in a portfolio by a link, it can be deployed for free:

- **[Render](https://render.com)** runs one web service from [`Dockerfile.render`](Dockerfile.render): the
  storefront and the API in one container, without nginx (the API serves the storefront itself and adds
  the same security headers as nginx). The service settings are described in [`render.yaml`](render.yaml).
- **[Neon](https://neon.com)** provides a free PostgreSQL. The free Render database is deleted after 30
  days, so it is not used.

Steps:

1. **Neon:** sign up, create a project (region Frankfurt, `AWS eu-central-1`), press **Connect** and copy
   the connection string `postgresql://…?sslmode=require`.
2. **Render:** log in with GitHub, **New → Blueprint**, choose the `shopflow` repository. Render reads
   `render.yaml` and asks for the value of `DATABASE_URL` — paste the string from Neon (`TELEGRAM_*` and
   `SENTRY_DSN` are optional, see below). Press **Deploy Blueprint**. The first build takes 5–10 minutes.
3. The site opens at an address like `https://shopflow-xxxx.onrender.com`. The migrations, the
   administrator and the demo catalog are created automatically on start.

Render generates the administrator password (`admin@example.com`) itself: **service → Environment →
`FIRST_ADMIN_PASSWORD`**. Every `git push` to `main` rebuilds the site automatically (the migrations and
initial data are applied to a database that already has data — they are designed for that).

One-click demo login is enabled on Render (`DEMO_LOGIN_ENABLED=true` in `render.yaml`): a visitor does not
need the administrator password — the demo administrator only looks and does not see other people's
personal data. If the service was not created through the Blueprint, add `DEMO_LOGIN_ENABLED=true` and
`CLIENT_IP_HEADER=CF-Connecting-IP` by hand (**Environment**).

**Telegram notifications (optional):**

1. In Telegram open [@BotFather](https://t.me/BotFather), send `/newbot` and think up a name — BotFather
   sends a **token** like `123456789:AA...`. It is a secret: do not publish it.
2. Send your bot any message (otherwise the bot cannot write to you). Find out the **chat id**: for
   example from [@userinfobot](https://t.me/userinfobot) (your personal id), or add the bot to a group and
   take the group id (it starts with `-100`).
3. Render → service **shopflow → Environment** → set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` →
   **Save Changes** (the service restarts). Empty values — notifications are off.

**Sentry error monitoring (optional):** create a project on [sentry.io](https://sentry.io) (platform
FastAPI), copy the **DSN** (Settings → Client Keys) and set it in Render → Environment → `SENTRY_DSN`.
Errors arrive with the `production` environment.

Limits of the free plans:

- the service "falls asleep" after ~15 minutes without visitors; the first request after that waits up to
  a minute;
- there is no nginx on Render, so its limit on the rate of requests to `/api/v1/auth/` is missing too.
  Protection from password guessing and the demo login limit work in the application itself: the visitor's
  address is taken from `CF-Connecting-IP` (set by the Render proxy, it cannot be faked) and not from
  `X-Forwarded-For` (any client can put anything there);
- overdue unpaid orders are cancelled when new orders are placed and not by a background task
  (`ORDER_EXPIRY_INTERVAL_SECONDS=0`), so that the Neon database can fall asleep and not use up the limit.

## Deployment to a Linux VPS

The guide is for Ubuntu 22.04/24.04 or Debian 12; 1 vCPU and 1–2 GB of RAM are enough.

### 1. Installing Docker

```bash
sudo apt update && sudo apt install -y ca-certificates curl git
curl -fsSL https://get.docker.com | sudo sh          # official Docker installation script
sudo usermod -aG docker $USER                        # log out and in again after this command
docker --version && docker compose version
```

Firewall (an example for ufw):

```bash
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
```

> Docker publishes ports bypassing ufw. That is why only nginx is open to the outside in the stack, and
> PostgreSQL and the API are available only in the internal Docker network. **Do not use
> `docker-compose.dev.yml` on a server.**

### 2. Code and settings

```bash
sudo mkdir -p /opt/shopflow && sudo chown $USER: /opt/shopflow
git clone https://github.com/<your-account>/shopflow.git /opt/shopflow
cd /opt/shopflow
cp .env.example .env
chmod 600 .env
python3 -c "import secrets; print(secrets.token_urlsafe(48))"   # → SECRET_KEY
python3 -c "import secrets; print(secrets.token_urlsafe(24))"   # → POSTGRES_PASSWORD
nano .env
```

In `.env` for production: `ENVIRONMENT=production`, your own `SECRET_KEY`, `POSTGRES_PASSWORD`,
`FIRST_ADMIN_EMAIL`/`FIRST_ADMIN_PASSWORD`, `SEED_DEMO_DATA=false` (if you do not need the demo products).
Leave `CORS_ORIGINS` empty: the storefront is served by the same nginx as the API; it is only needed if you
connect a separate frontend on another domain. Passwords and keys with the `$` character — only in single
quotes (`FIRST_ADMIN_PASSWORD='...'`). To check: `docker compose config | grep PASSWORD` (a literal `$` is
shown as `$$` in this output).

### 3. Starting

```bash
docker compose up -d --build
docker compose ps
curl -s http://localhost/api/v1/health      # {"status":"ok","database":"ok"}
curl -s http://localhost/ | grep 'id="root"'   # storefront (index.html of the application)
```

Building the nginx image includes `npm ci` and the storefront build (TypeScript + Vite) and needs much more
memory than running the stack. If the build fails for lack of memory on a server with 1 GB of RAM, enable
swap.

The containers restart automatically (`restart: unless-stopped`), also after a server reboot. The logs are
limited in size (3 files of 10 MB per service).

### 4. HTTPS

The nginx container listens on HTTP only. For HTTPS put a TLS proxy in front of it on the host.

**Option A — nginx on the host + certbot (Let's Encrypt).** Set `HTTP_PORT=127.0.0.1:8080` in `.env` (the
stack becomes available locally only) and restart with `docker compose up -d`. In `docker/nginx/nginx.conf`
uncomment the two lines marked `trusted proxy` (`set_real_ip_from 172.30.57.1;` and `172.30.57.1 1;` in the
`geo` block) and run `docker compose restart nginx` — this way the inner nginx trusts the headers from the
proxy on the host. Then:

```bash
sudo apt install -y nginx certbot python3-certbot-nginx
sudo tee /etc/nginx/sites-available/shopflow > /dev/null <<'EOF'
server {
    listen 80;
    server_name shop.example.com;

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
EOF
sudo ln -s /etc/nginx/sites-available/shopflow /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d shop.example.com        # gets a certificate and enables the redirect to HTTPS
```

Certbot renews the certificates itself (a systemd timer).

**Option B — Caddy** (automatic HTTPS): the same `HTTP_PORT=127.0.0.1:8080`, the same two `trusted proxy`
lines in `nginx.conf` and a `Caddyfile`:

```text
shop.example.com {
    reverse_proxy 127.0.0.1:8080
}
```

**Option C** — an external load balancer or Cloudflare that terminates TLS. Such a proxy connects not from
the host but from its own addresses: put them (for Cloudflare — the ranges it publishes) instead of
`172.30.57.1` both into `set_real_ip_from` and into the `geo` block in `docker/nginx/nginx.conf` (the
`trusted proxy` lines, uncommented), then `docker compose restart nginx`. Otherwise all clients are seen with
the address of the balancer and share one request limit for `/api/v1/auth/`, and the scheme is taken for
`http`.

**How the application learns the client IP and the scheme (HTTP/HTTPS).** The stack runs in its own Docker
network with the fixed subnet `172.30.57.0/24` (`docker-compose.yml`); its gateway `172.30.57.1` is the host
itself. By default the inner nginx is the edge of the stack and trusts **nobody**: the `X-Forwarded-For` and
`X-Forwarded-Proto` headers from a client are always overwritten with what nginx sees itself, so a client
cannot fake its IP (in the logs and in the login attempt limits) or the scheme. Trust is enabled only
explicitly — with the `trusted proxy` lines in `nginx.conf` for your TLS proxy (options A–C). Do not trust the
whole subnet or the gateway "just in case": in Docker Desktop on Windows/macOS (and on Linux for IPv6
connections) **all** external clients come to nginx from the gateway address `172.30.57.1`, and anyone could
put in someone else's IP. uvicorn, in turn, trusts the headers only from the addresses in
`FORWARDED_ALLOW_IPS` (by default the network of the stack, which can be reached from the outside only through
nginx). So behind a proxy from options A–C FastAPI sees the real client IP and knows that the request came over
HTTPS. (Locally in Docker Desktop all clients look like one gateway address — it does not matter for
development.)

After enabling HTTPS uncomment the `Strict-Transport-Security` header in
`docker/nginx/snippets/security-headers.conf` (it is included both for the API and for the storefront) and run
`docker compose restart nginx`.

### 5. Backups

A backup of the database (custom format, compressed):

```bash
mkdir -p backups
docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' \
  > backups/shopflow_$(date +%F_%H-%M).dump
```

Restoring (overwrites the current data!):

```bash
docker compose stop api
docker compose exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner' \
  < backups/shopflow_2026-01-15_03-00.dump
docker compose start api
```

A daily backup at 03:00 kept for 14 days (`crontab -e`; the `%` character is escaped in crontab):

```text
0 3 * * * cd /opt/shopflow && docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > backups/shopflow_$(date +\%F).dump && find backups -name '*.dump' -mtime +14 -delete
```

Keep copies outside the server too (S3, another host). Check from time to time that they can be restored.

### 6. Updating

```bash
cd /opt/shopflow
docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > backups/before_update.dump
git pull
docker compose pull db                  # a fresh build of postgres:17-alpine
docker compose build --pull api nginx   # API on a fresh python:3.12-slim, storefront and nginx on fresh
                                        # node:24-alpine and nginx:stable-alpine; package versions come
                                        # from requirements.lock and frontend/package-lock.json
docker compose up -d                    # new migrations are applied automatically when api starts
docker image prune -f             # remove old images
docker compose logs -f api
```

The images `postgres:17-alpine`, `nginx:stable-alpine`, `node:24-alpine` and `python:3.12-slim` are regularly
rebuilt with security fixes. To get them, run `docker compose pull db`, `docker compose build --pull api nginx`
and `docker compose up -d` once in a few weeks even without new commits. The package versions do not change
then: they are pinned in `requirements.lock` (how to update them — see
[Dependencies](#dependencies-and-requirementslock)) and `frontend/package-lock.json` (`npm install` /
`npm update` in `frontend/`, then the checks and a commit of the lock file).

> Updating to the version with migration `0002` invalidates all previously issued tokens: users need to log in
> again.
>
> In the same version the network of the stack got the fixed subnet `172.30.57.0/24`. After
> `docker compose up -d` check that
> `docker network inspect shopflow_default --format '{{range .IPAM.Config}}{{.Subnet}}{{end}}'` prints
> `172.30.57.0/24`. If it prints another subnet (the network was created by an old version of Docker Compose and
> was not recreated), run `docker compose down` and `docker compose up -d`: otherwise nginx and uvicorn do not
> trust each other, the application sees all clients with one address, and they share the login attempt limits.

## Troubleshooting

**The `api` container keeps restarting, the logs say `SECRET_KEY must be set to a random string of at least
32 characters in production`.** Generate a key (see "Quick start") and put it into `SECRET_KEY` in `.env`, then
run `docker compose up -d`. If the key is long but the error stays, it most likely contains `$` and Compose cut
it: put the key in single quotes.

**`The database password is still the example value from .env.example`.** In `production` the database password
from the example is not accepted: set your own `POSTGRES_PASSWORD`. If the `pgdata` volume was already created
with the old password, change the password in the database too (see `password authentication failed` below).

**`Input should be 'development', 'production' or 'test'`.** A typo in `ENVIRONMENT` (for example `prod`): only
these three values are allowed.

**`dependency failed to start: container shopflow-api-1 is unhealthy`.** The API could not start — see the
reason in `docker compose logs api`: wrong settings, a migration error, an unavailable database.

**`env file ... .env not found` or `POSTGRES_PASSWORD must be set in .env`.** There is no `.env`:
`Copy-Item .env.example .env` (Linux: `cp .env.example .env`).

**`password authentication failed for user "shopflow"`.** `POSTGRES_PASSWORD` was changed after the first
start. PostgreSQL uses `POSTGRES_USER`/`POSTGRES_PASSWORD` only when the volume is created. Put the old password
back, or change it in the database:
`docker compose exec db psql -U shopflow -c "ALTER USER shopflow PASSWORD 'new-password';"`,
or (if you do not need the data) recreate the volume: `docker compose down -v`.

**Port 80 (or 5432/8000) is already taken** (`bind: address already in use`, `ports are not available`). On
Windows port 80 is often taken by IIS (the "World Wide Web Publishing Service"). Set another port in `.env`:
`HTTP_PORT=8080`, for the dev override — `DEV_DB_PORT=5433` (and fix the port in `DATABASE_URL`) or
`DEV_API_PORT=8001`.

**`error during connect ... dockerDesktopLinuxEngine` / `Cannot connect to the Docker daemon`.** Docker Desktop
is not running. Start it and wait for the "Engine running" status.

**`exec /usr/local/bin/entrypoint.sh: no such file or directory`.** Usually this means CRLF line endings in the
shell script. The Dockerfile removes `\r` automatically, and `.gitattributes` makes git keep `*.sh` with LF. If
you edited the file by hand, save it with LF line endings and rebuild the image:
`docker compose build --no-cache api`.

**nginx answers `502 Bad Gateway`** (on `/api/...` and `/docs`; the storefront opens but says that the data
could not be loaded). The API is still starting or has crashed: `docker compose ps`,
`docker compose logs api`.

**The storefront did not change after edits in `frontend/`.** The storefront code is built into the nginx image
— rebuild it: `docker compose up -d --build nginx`. The browser revalidates `index.html` on every visit, so an
ordinary page refresh is enough.

**Building the nginx image fails on `npm ci` or `npm run build`.** Repeat the steps locally to see the whole
error: `cd frontend; npm ci; npm run build`. `npm ci` requires `package-lock.json` to match `package.json`:
after editing the dependencies run `npm install` and commit the updated `package-lock.json`.

**`npm run dev`: requests to `/api` fail with `ECONNREFUSED` or `502`.** The Docker stack is not running or
nginx is not published on port 80. Run `docker compose up -d` or set the address in the environment variable
`VITE_PROXY_TARGET` (see [Storefront development](#storefront-development)).

**Error `FIRST_ADMIN_PASSWORD must be ...` or `FIRST_ADMIN_EMAIL is not a valid email`.** The administrator
password must have at least 8 characters and at most 72 bytes, and the email must be valid (domains like
`.local` and `.test` are not accepted).

**Error `FIRST_ADMIN_PASSWORD is still the example value from .env.example`.** The administrator is not created
with the password from the example (neither in `production` nor in `development`): set your own
`FIRST_ADMIN_PASSWORD` in `.env` and run `docker compose up -d`.

**`docker compose` warns `The "..." variable is not set. Defaulting to a blank string`.** Some value in `.env`
contains `$`, and Compose put an empty string in place of `$name`. Put this value in single quotes.

**The administrator was created with a truncated password (it contained `$`) and cannot log in.** Fixing `.env`
does not help any more: the administrator is created once, and the password of an existing user is not changed.
Options:

1. Find out the password it was created with: `docker compose exec api printenv FIRST_ADMIN_PASSWORD` (while the
   `api` container has not been recreated with the fixed `.env`). Log in with it and change the password through
   `PATCH /api/v1/users/me` (`current_password` — this password, `password` — the new one). Then fix `.env`
   (single quotes).
2. If the administrator has just been created and has no orders, delete it and let the container create it again
   from the fixed `.env` (put in your own `POSTGRES_USER`, `POSTGRES_DB` and email):

   ```powershell
   docker compose exec db psql -U shopflow -d shopflow -c "DELETE FROM users WHERE email = 'admin@example.com' AND is_admin;"
   docker compose up -d --force-recreate api
   ```

   The administrator is created again only if there is no administrator left in the database.

**The demo products did not appear.** The demo catalog is created only with `SEED_DEMO_DATA=true` and only if the
database has no products yet.

**The password reset email did not arrive.** This is intended: it is a demo, no emails are sent. The reset link is
written to the API log — find the `DEMO email` line in `docker compose logs api` (on Render — in the Logs of the
service) and open the link `/reset-password?token=...` in the storefront.

**Cannot log in to Swagger UI.** In the **Authorize** window the `username` field takes the email. Leave
`client_id`/`client_secret` empty.

**`401 Could not validate credentials` with a token that has just worked.** The token was revoked: the password
was changed (the new token came in the response of `PATCH /users/me`), the user was blocked or lost administrator
rights, `SECRET_KEY` was changed, or the application was updated to migration `0002`. Log in again.

**`429 Too Many Requests`.** Too many failed login attempts for this email from your IP — wait for the number of
seconds in the `Retry-After` header. The response `{"detail": "Too many requests, please try again later"}`
without `Retry-After` is the nginx limit for `/api/v1/auth/` (30 requests per minute from one IP). If all clients
get this answer at once, there is a load balancer in front of the stack that nginx does not know about (see
"HTTPS", option C).

**`409 You already have 3 unpaid order(s)`.** The limit of unpaid orders is reached
(`MAX_PENDING_ORDERS_PER_USER`): pay for one of them or cancel it (in the demo an order becomes "paid" when the
administrator changes its status; no money is involved).

**`Pool overlaps with other one on this address space` on `docker compose up`.** The subnet of the stack
`172.30.57.0/24` is already used by another Docker network or a VPN. Choose another private /24 subnet (for
example `172.31.157.0/24`) and replace it in `docker-compose.yml` (`subnet` and `gateway`) and in
`docker/nginx/nginx.conf` (the `trusted proxy` lines, if you enabled them), and add
`FORWARDED_ALLOW_IPS=172.31.157.0/24` to `.env`. Then run `docker compose down` and `docker compose up -d`.

**`400 There was an error parsing the body` for curl requests from Git Bash.** Non-ASCII text in the `-d '...'`
argument was sent in the Windows encoding and not in UTF-8. Pass JSON through stdin (`--data-binary @- <<'EOF'`) as
in the [examples](#curl-linux-macos-git-bash-on-windows) or from a UTF-8 file (`--data-binary @body.json`).

**`422 JSON decode error` from PowerShell.** The function that returns the bytes of the body must start with a
comma: `,[Text.Encoding]::UTF8.GetBytes(...)`, otherwise PowerShell sends an array of numbers instead of JSON (see
the [example](#powershell-windows)).

**Cyrillic text in PowerShell responses looks garbled.** The API returns JSON with `charset=utf-8`, and
`Invoke-RestMethod` decodes it correctly, so the text is distorted when it is printed to the console. Run
`[Console]::OutputEncoding = [Text.Encoding]::UTF8`, use Windows Terminal or PowerShell 7 (`pwsh`). If the requests
go through a third-party proxy that removes `charset` from `Content-Type`, decode the body by hand in Windows
PowerShell 5.1:
`$r = Invoke-WebRequest -UseBasicParsing "$base/orders" -Headers $auth; [Text.Encoding]::UTF8.GetString($r.RawContentStream.ToArray()) | ConvertFrom-Json`.

**Full reset of the local stack** (deletes the database!):

```powershell
docker compose down -v
docker compose up -d --build
```
