# ShopFlow

> **Учебный pet-проект для портфолио, а не настоящий магазин.** Товары вымышленные, заказы не
> выполняются и никуда не доставляются, оплата не принимается — платёжные данные проект не
> запрашивает и не хранит. На каждой странице витрины это напоминает баннер «Демо-проект».

**ShopFlow** — демо интернет-магазина электроники: REST API на FastAPI и PostgreSQL и витрина
(SPA) на React + TypeScript. Каталог товаров с поиском и фильтрами, корзина, оформление
демо-заказов с атомарным списанием остатков, JWT-авторизация, личный кабинет и админ-панель.
Проект запускается в Docker одной командой (PostgreSQL + API + nginx, который раздаёт витрину и
проксирует API), содержит миграции Alembic, начальные данные, тесты бэкенда и фронтенда и CI.

---

## Содержание

- [Возможности](#возможности)
- [Технологии](#технологии)
- [Структура проекта](#структура-проекта)
- [Быстрый старт в Docker (Windows)](#быстрый-старт-в-docker-windows)
- [Витрина (frontend)](#витрина-frontend)
- [Локальная разработка без Docker](#локальная-разработка-без-docker)
- [API](#api)
- [Примеры запросов](#примеры-запросов)
- [Миграции базы данных](#миграции-базы-данных)
- [Переменные окружения](#переменные-окружения)
- [Бесплатный деплой: Render + Neon](#бесплатный-деплой-render--neon)
- [Деплой на Linux VPS](#деплой-на-linux-vps)
- [Решение проблем](#решение-проблем)

---

## Возможности

- **Пользователи и авторизация** — регистрация, вход по email и паролю (OAuth2 password flow,
  JWT Bearer-токены), профиль пользователя, роли «покупатель» и «администратор». Пароли хранятся
  в виде bcrypt-хешей, email не зависит от регистра. Смена пароля требует текущий пароль и отзывает
  все выданные ранее токены, подбор пароля ограничен (`429` после серии неудачных попыток).
- **Каталог** — категории и товары, поиск по подстроке в названии и описании, фильтры по
  категории, цене и наличию, сортировка (новые, цена ↑/↓, название), пагинация. Неактивные товары
  скрыты от покупателей, но доступны администратору.
- **Корзина** — добавление товаров с суммированием количества, изменение и удаление позиций,
  проверка остатков, автоматический подсчёт суммы.
- **Заказы** — оформление заказа из корзины в одной транзакции: остатки списываются атомарным
  условным `UPDATE`, поэтому параллельные покупки не могут «продать» больше, чем есть на складе.
  В заказе сохраняется снимок названия и цены товара. Отмена заказа возвращает товары на склад.
  Число неоплаченных заказов на пользователя ограничено, а просроченные неоплаченные заказы
  отменяются автоматически, чтобы товар не «зависал» в резерве.
- **Администрирование** — управление пользователями (блокировка, выдача прав), категориями,
  товарами и статусами заказов по строгой схеме переходов.
- **Витрина** — одностраничное приложение на React: главная, каталог с фильтрами в URL, карточка
  товара, гостевая корзина (переносится в серверную после входа), оформление демо-заказа, личный
  кабинет с историей заказов и админ-панель. Интерфейс на русском, светлая и тёмная темы,
  адаптивная вёрстка (см. [Витрина (frontend)](#витрина-frontend)).
- **Эксплуатация** — миграции Alembic, идемпотентное создание первого администратора и
  демо-каталога, healthcheck с проверкой БД, multi-stage Docker-образы от непривилегированного
  пользователя (API) и со сборкой витрины (nginx), nginx раздаёт витрину и проксирует API (лимит
  запросов к авторизации, защита от подмены IP клиента, заголовки безопасности и CSP), точные
  версии зависимостей в `requirements.lock` и `package-lock.json`, тесты на pytest и Vitest, CI на
  GitHub Actions.

## Технологии

| Компонент          | Что используется                                            |
|--------------------|-------------------------------------------------------------|
| Язык               | Python 3.12 (Docker-образ и CI); локально проверено на 3.12–3.14 |
| Веб-фреймворк      | FastAPI, Uvicorn                                            |
| База данных        | PostgreSQL 17 (в тестах — SQLite in-memory)                 |
| ORM и миграции     | SQLAlchemy 2.0 (синхронный ORM), Alembic                    |
| Валидация/настройки| Pydantic 2, pydantic-settings                               |
| Безопасность       | PyJWT (HS256), bcrypt                                       |
| Драйвер БД         | psycopg 3                                                   |
| Фронтенд           | React 19, TypeScript (strict), Vite, react-router 7, TanStack Query 5, CSS Modules + дизайн-токены |
| Инфраструктура     | Docker, Docker Compose, nginx (ветка stable, `nginx:stable-alpine`) со встроенной сборкой витрины, Node.js 24 для сборки |
| Зависимости        | `requirements.txt` (диапазоны) + `requirements.lock` (точные версии для Docker и CI); `frontend/package-lock.json` |
| Качество кода      | pytest, httpx (TestClient), ruff; ESLint, Vitest + Testing Library; GitHub Actions |

## Структура проекта

```text
shopflow/
├── app/
│   ├── api/
│   │   ├── deps.py              # зависимости: сессия БД, текущий пользователь, админ, IP клиента
│   │   ├── params.py            # ограниченные параметры пути и запроса (id, limit, offset, slug)
│   │   └── routes/              # роутеры: health, auth, users, categories, products, cart, orders
│   ├── core/
│   │   ├── config.py            # настройки приложения (переменные окружения / .env)
│   │   ├── frontend.py          # раздача витрины самим API (режим «один сервис», Render)
│   │   └── security.py          # хеширование паролей (bcrypt), выпуск и проверка JWT
│   ├── db/
│   │   ├── base.py              # Declarative Base с соглашением об именах ограничений
│   │   └── session.py           # engine, SessionLocal, get_db
│   ├── models/                  # модели SQLAlchemy: User, Category, Product, CartItem, Order, OrderItem
│   ├── schemas/                 # Pydantic-схемы запросов и ответов
│   ├── services/                # бизнес-логика: каталог, корзина, заказы, пользователи,
│   │                            #   ограничение попыток входа (login_throttle.py)
│   ├── initial_data.py          # первый администратор + демо-каталог (python -m app.initial_data)
│   └── main.py                  # создание FastAPI-приложения
├── alembic/
│   ├── env.py                   # берёт DATABASE_URL из настроек приложения
│   ├── script.py.mako           # шаблон новых миграций
│   └── versions/
│       ├── 0001_initial_schema.py
│       └── 0002_security_and_integrity_hardening.py   # token_version, индексы, NUMERIC(14,2)
├── docker/
│   ├── entrypoint.sh            # миграции → начальные данные → запуск uvicorn
│   └── nginx/
│       ├── Dockerfile           # образ nginx: сборка витрины (node:24-alpine) + nginx:stable-alpine
│       ├── nginx.conf           # витрина (SPA), прокси /api/ и /docs к API, лимиты, кэширование
│       └── snippets/
│           ├── security-headers.conf   # заголовки безопасности (и HSTS для HTTPS)
│           └── spa-headers.conf        # они же + Content-Security-Policy для витрины
├── frontend/                    # витрина: React + TypeScript + Vite (см. «Витрина (frontend)»)
│   ├── src/
│   │   ├── api/                 # HTTP-клиент и типы схем API
│   │   ├── app/                 # провайдеры приложения (react-query, авторизация, корзина)
│   │   ├── auth/                # токен, текущий пользователь, защита маршрутов
│   │   ├── cart/                # корзина: гостевая (localStorage) и серверная
│   │   ├── layout/              # шапка, подвал, баннер «Демо-проект», раскладка админки
│   │   ├── lib/                 # форматирование цен и дат, URL каталога, демо-тексты (demo.ts)
│   │   ├── pages/               # страницы: storefront/, account/, admin/
│   │   ├── styles/              # дизайн-токены и глобальные стили
│   │   ├── test/                # утилиты тестов (renderWithProviders, fetchMock, фикстуры)
│   │   ├── ui/                  # компоненты дизайн-системы
│   │   ├── main.tsx
│   │   └── routes.tsx           # маршруты (страницы загружаются лениво)
│   ├── public/                  # статические файлы (favicon.svg)
│   ├── CONVENTIONS.md           # соглашения для разработки страниц
│   ├── index.html
│   ├── package.json             # скрипты dev, lint, typecheck, test, build
│   ├── package-lock.json        # точные версии npm-пакетов
│   ├── eslint.config.js
│   ├── tsconfig*.json
│   └── vite.config.ts           # dev-прокси /api и /docs, настройки Vitest
├── scripts/
│   └── lock_requirements.py     # пересборка requirements.lock
├── tests/                       # тесты pytest (SQLite in-memory, Docker не нужен)
├── .github/workflows/ci.yml     # CI: ruff, миграции и pytest (SQLite + PostgreSQL), фронтенд
│                                #   (lint, typecheck, Vitest, build), образы и smoke-тест стека
├── .env.example                 # пример настроек — скопируйте в .env
├── alembic.ini
├── docker-compose.yml           # production-стек: db + api + nginx (витрина + прокси API)
├── docker-compose.dev.yml       # override для отладки: порты БД и API на 127.0.0.1
├── Dockerfile                   # образ API
├── Dockerfile.render            # витрина + API в одном образе (бесплатный деплой на Render)
├── render.yaml                  # настройки сервиса Render (Blueprint)
├── pyproject.toml               # настройки pytest и ruff
├── requirements.txt             # зависимости приложения (диапазоны версий, правятся руками)
├── requirements-dev.txt         # + зависимости для тестов и линтера
└── requirements.lock            # точные версии всех пакетов для Docker и CI (генерируется)
```

## Быстрый старт в Docker (Windows)

**Что нужно:** [Docker Desktop](https://www.docker.com/products/docker-desktop/) с бэкендом WSL 2
(должен быть запущен) и Git или скачанный архив проекта. Все команды ниже — для PowerShell.

1. Перейдите в папку проекта и создайте файл настроек:

   ```powershell
   cd $HOME\Downloads\shopflow
   Copy-Item .env.example .env
   ```

2. Сгенерируйте секретный ключ для JWT (любой из способов):

   ```powershell
   # если установлен Python
   python -c "import secrets; print(secrets.token_urlsafe(48))"

   # без Python — через Docker
   docker run --rm python:3.12-slim python -c "import secrets; print(secrets.token_urlsafe(48))"
   ```

3. Откройте `.env` (`notepad .env`) и измените:
   - `SECRET_KEY` — вставьте сгенерированный ключ. **С ключом по умолчанию приложение в режиме
     `ENVIRONMENT=production` намеренно не запустится**;
   - `POSTGRES_PASSWORD` — свой пароль для БД (только `A-Z a-z 0-9 - _`). **С паролем из примера
     в режиме `production` контейнер `api` тоже не запустится.** Пароль внутри `DATABASE_URL`
     нужен только для запуска без Docker — в Docker строка подключения собирается из `POSTGRES_*`;
   - `FIRST_ADMIN_EMAIL` / `FIRST_ADMIN_PASSWORD` — учётные данные первого администратора.
     **С паролем из примера администратор не будет создан** — контейнер `api` остановится с ошибкой.

   > **Символ `$` в `.env`.** Docker Compose подставляет переменные и внутри значений `.env`:
   > `FIRST_ADMIN_PASSWORD=Secret$word42` без кавычек (и в двойных кавычках) превратится в
   > `Secret`, а Compose лишь предупредит, что переменная `word42` не задана. Пароли и ключи с `$`
   > пишите в **одинарных кавычках**: `FIRST_ADMIN_PASSWORD='Secret$word42'` — так значение читается
   > буквально и Docker Compose, и приложением при запуске без Docker. Не экранируйте `$` как `$$`:
   > Compose превратит `$$` в `$`, а приложение без Docker — нет, и пароли разойдутся. Итоговые
   > значения показывает `docker compose config` (буквальный `$` там выводится как `$$`). Ключ из
   > `secrets.token_urlsafe` символа `$` не содержит.

4. Соберите и запустите стек:

   ```powershell
   docker compose up -d --build
   docker compose ps          # db и api должны быть в состоянии healthy, nginx — Up
   ```

   Первая сборка занимает несколько минут: кроме образа API собирается образ nginx, внутри
   которого выполняются `npm ci` и сборка витрины. При старте контейнер `api` сам дождётся
   PostgreSQL, применит миграции, создаст администратора и (при `SEED_DEMO_DATA=true`) демо-каталог
   из 4 категорий и 12 товаров.

5. Откройте витрину: **<http://localhost>**. Документация API по-прежнему доступна по адресам
   **<http://localhost/docs>** (Swagger UI) и <http://localhost/redoc>, проверка
   работоспособности — <http://localhost/api/v1/health>.

**Вход администратора.** Логин и пароль — значения `FIRST_ADMIN_EMAIL` и `FIRST_ADMIN_PASSWORD`
из `.env`. На витрине войдите на странице **Вход** (<http://localhost/login>) — для
администратора в меню появится админ-панель (<http://localhost/admin>). В Swagger UI нажмите
**Authorize** и введите email в поле `username`.

Как работает создание первого администратора (при каждом старте контейнера `api`):

- `FIRST_ADMIN_*` используются, **только пока в базе нет ни одного администратора**. Когда он
  есть, переменные игнорируются: администраторами управляют через API (`PATCH /users/{id}`), и
  снятые права при перезапуске не возвращаются;
- если пользователя с таким email нет — он создаётся с паролем `FIRST_ADMIN_PASSWORD`;
- если такой email уже зарегистрирован (регистрация открыта, почта не подтверждается), аккаунт
  станет администратором, только если `FIRST_ADMIN_PASSWORD` — его пароль; иначе в логе будет
  предупреждение, и ничего не изменится;
- пароль существующего пользователя **никогда не меняется**: правка `FIRST_ADMIN_PASSWORD` в `.env`
  после первого запуска ни на что не влияет. Пароль меняют через `PATCH /api/v1/users/me`.

Полезные команды:

```powershell
docker compose logs -f api     # логи API
docker compose up -d           # применить изменения .env (пересоздаёт изменившиеся контейнеры)
docker compose restart api     # перезапуск API (настройки из .env при этом НЕ перечитываются)
docker compose up -d --build nginx   # пересобрать витрину после изменений в frontend/
docker compose restart nginx   # применить правки docker/nginx/nginx.conf и snippets/ (без пересборки)
docker compose stop            # остановить, данные сохраняются
docker compose down            # удалить контейнеры, данные в томе pgdata сохраняются
docker compose down -v         # удалить контейнеры И базу данных (необратимо!)
```

Если порт 80 занят, укажите в `.env`, например, `HTTP_PORT=8080` и откройте <http://localhost:8080>
(витрина) и <http://localhost:8080/docs> (документация API).

## Витрина (frontend)

Витрина — одностраничное приложение (SPA) в папке `frontend/`: React 19 + TypeScript (strict),
Vite, react-router 7, TanStack Query 5, CSS Modules с дизайн-токенами (светлая и тёмная темы),
тесты на Vitest + Testing Library. Интерфейс на русском. Приложение работает с тем же API, что
описан ниже, и открывается с того же адреса, что и API (`/api/v1/...`), поэтому CORS ему не нужен.

Это демо: баннер «Демо-проект» есть на каждой странице (и в админке, и на телефоне), перед
оформлением заказа показывается предупреждение, что заказ демонстрационный, а страница созданного
заказа напоминает, что он не будет выполнен. Витрина не обещает доставку, гарантию или поддержку
и никогда не спрашивает данные банковской карты. Соглашения для разработки страниц —
в [frontend/CONVENTIONS.md](frontend/CONVENTIONS.md).

**Страницы**

| Адрес | Страница |
|-------|----------|
| `/` | Главная: категории, новинки, блок «О проекте» |
| `/catalog` | Каталог: поиск, категория, цена, наличие, сортировка и страницы — всё хранится в URL (`/catalog?q=…&category=…&min_price=…&in_stock=1&sort=price_asc&page=2`) |
| `/product/<slug>` | Карточка товара |
| `/cart` | Корзина: у гостя хранится в браузере, после входа переносится в серверную |
| `/login`, `/register` | Вход и регистрация |
| `/checkout` | Оформление демо-заказа (нужен вход) |
| `/account` | Профиль: имя, смена пароля |
| `/account/orders`, `/account/orders/<id>` | Мои заказы (фильтр по статусу) и страница заказа с историей статусов и отменой |
| `/admin` | Админ-панель (только администратор): сводка по заказам |
| `/admin/products`, `/admin/products/new`, `/admin/products/<id>` | Товары: список с поиском и фильтрами, создание и редактирование |
| `/admin/categories` | Категории |
| `/admin/orders` | Заказы: фильтры и смена статуса по схеме переходов |
| `/admin/users` | Пользователи: блокировка и права администратора |
| любой другой адрес | Страница «не найдено» |

### Разработка витрины

Нужен Node.js 22.12 или новее (Docker-образ и CI используют Node.js 24) и запущенный стек Docker
— dev-сервер Vite проксирует запросы `/api` и `/docs` на nginx стека:

```powershell
docker compose up -d            # стек должен работать (из корня проекта)
cd frontend
npm install                     # один раз и после изменения package.json
npm run dev                     # http://localhost:5173, изменения применяются сразу
```

Куда проксировать `/api` и `/docs`, задаёт переменная окружения `VITE_PROXY_TARGET` (по умолчанию
`http://localhost` — nginx стека). Если nginx опубликован на другом порту (`HTTP_PORT=8080`) или
нужен API напрямую из `docker-compose.dev.yml`, задайте её в `frontend/.env` (скопируйте
`frontend/.env.example`) или в окружении перед запуском (окружение важнее файла):

```powershell
$env:VITE_PROXY_TARGET = "http://localhost:8080"; npm run dev      # PowerShell
VITE_PROXY_TARGET=http://127.0.0.1:8000 npm run dev                # Git Bash, Linux, macOS
```

Проверки (те же выполняет CI в задаче «Frontend»):

```powershell
npm run lint         # ESLint (ожидается ноль предупреждений)
npm run typecheck    # tsc -b
npm test             # Vitest (jsdom), запросы к API подменяются в тестах
npm run build        # проверка типов + production-сборка в frontend/dist
npm run preview      # посмотреть собранную версию (http://localhost:4173, с тем же прокси)
```

**Валюта цен — `VITE_CURRENCY`** (код ISO 4217, по умолчанию `RUB`): цены форматируются через
`Intl.NumberFormat`, а значение подставляется в код **при сборке**. Локально задайте его в
`frontend/.env.local` (`VITE_CURRENCY=RUB`; пример — `frontend/.env.example`). Для Docker
добавьте `VITE_CURRENCY=…` в корневой `.env` — Docker Compose передаст его аргументом сборки
образа nginx — и пересоберите образ: `docker compose up -d --build nginx`.

### Как витрина развёрнута

Отдельного сервиса для витрины нет: она **собирается внутрь образа nginx**
(`docker/nginx/Dockerfile`). Первая стадия на `node:24-alpine` выполняет `npm ci` (точные версии
из `package-lock.json`) и `npm run build`, вторая — `nginx:stable-alpine` с готовыми файлами в
`/usr/share/nginx/html` и конфигурацией из `docker/nginx/`. Маршрутизация в
`docker/nginx/nginx.conf`:

- `/api/...` → API (для `/api/v1/auth/` — лимит запросов); `/docs`, `/redoc` → API (Swagger UI и
  ReDoc загружают схему с `/api/v1/openapi.json`);
- `/assets/...` — файлы сборки с хешем в имени, кэшируются браузером на год (`immutable`);
  несуществующий файл — `404`;
- всё остальное — файл из сборки или `index.html` (маршрутизацию выполняет само приложение);
  `index.html` отдаётся с `Cache-Control: no-cache`, поэтому новая версия видна сразу после
  деплоя.

Ответы витрины содержат заголовок `Content-Security-Policy` (только свои скрипты и стили, без
`unsafe-inline`, запросы — только к своему origin; файл `docker/nginx/snippets/spa-headers.conf`).
На `/docs` и `/redoc` его нет: Swagger UI и ReDoc загружаются с CDN. Остальные заголовки
безопасности (`docker/nginx/snippets/security-headers.conf`) есть у всех ответов.

Что делать после изменений:

| Что изменилось | Команда |
|----------------|---------|
| код витрины (`frontend/`) | `docker compose up -d --build nginx` |
| `docker/nginx/nginx.conf` или `snippets/` | `docker compose restart nginx` — файлы подключены в контейнер только для чтения, пересборка не нужна (при следующей сборке они попадут и в образ) |
| `VITE_CURRENCY` в `.env` | `docker compose up -d --build nginx` |

## Локальная разработка без Docker

Нужен Python 3.12–3.14: Docker-образ и CI используют 3.12, локально проект проверен и на 3.14
(более новые версии не проверялись). Посмотрите, какие версии установлены, и выберите подходящую:

```powershell
py -0p                                  # список установленных версий Python
py -3.14 -m venv .venv                  # подставьте свою: -3.12, -3.13 или -3.14
.\.venv\Scripts\Activate.ps1           # Linux/macOS: python3.12 -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt -c requirements.lock
```

`-c requirements.lock` ставит те же версии пакетов, что в Docker-образе и CI (см.
[Зависимости](#зависимости-и-requirementslock)).

> Если подходящей версии нет, установите Python 3.12 с python.org (с новым установщиком Python
> install manager — `py install 3.12`): это та же версия, что в Docker и CI.
>
> Если PowerShell запрещает запуск скриптов, выполните один раз:
> `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

**Тесты и линтер** — работают на SQLite в памяти, PostgreSQL и Docker не нужны:

```powershell
pytest                 # все тесты
pytest tests/test_orders.py -v
ruff check .           # линтер
ruff format --check .  # форматирование
```

Тот же набор тестов можно прогнать на настоящем PostgreSQL (так делает и CI). Укажите
**отдельную, ненужную** базу — таблицы создаются и удаляются в каждом тесте:

```powershell
$env:TEST_DATABASE_URL = "postgresql+psycopg://shopflow:ПАРОЛЬ@localhost:5432/shopflow_test"
pytest
Remove-Item Env:TEST_DATABASE_URL
```

**Запуск API на своей машине.** Нужен PostgreSQL. Проще всего поднять только базу из
docker-compose с dev-override (порт публикуется лишь на `127.0.0.1`):

```powershell
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d db
```

Либо используйте локально установленный PostgreSQL. Затем в `.env` укажите:

```dotenv
ENVIRONMENT=development
DATABASE_URL='postgresql+psycopg://shopflow:ВАШ_ПАРОЛЬ_БД@localhost:5432/shopflow'
```

`ENVIRONMENT=development` обязателен: без него действует `production`, и приложение не
запустится с ключом и паролем БД из примера. `FIRST_ADMIN_PASSWORD` из примера не принимается и
здесь — задайте свой или оставьте `FIRST_ADMIN_*` пустыми.

И запустите:

```powershell
alembic upgrade head            # применить миграции
python -m app.initial_data      # администратор и демо-данные (идемпотентно)
uvicorn app.main:app --reload   # http://127.0.0.1:8000/docs
```

Весь стек с портами для отладки (API напрямую на <http://127.0.0.1:8000>, БД на `127.0.0.1:5432`):

```powershell
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d --build
```

### Зависимости и requirements.lock

`requirements.txt` и `requirements-dev.txt` правятся руками и задают допустимые диапазоны версий.
`requirements.lock` — сгенерированный список **точных** версий всех пакетов, включая транзитивные,
для платформы Docker-образа и CI (CPython 3.12, Linux x86_64, вместе с `uvloop`, который ставится
только не на Windows). Он подключается как файл ограничений: Dockerfile выполняет
`pip install -r requirements.txt -c requirements.lock`, CI — то же для `requirements-dev.txt`.
Поэтому пересборка образа через полгода установит ровно те версии, что прошли тесты.

Обновить зависимости (после правки `requirements*.txt` или чтобы получить свежие версии):

```powershell
python scripts/lock_requirements.py                    # перезапишет requirements.lock
pip install -r requirements-dev.txt -c requirements.lock
pytest
```

Скрипт работает на любой ОС и без Docker: pip подбирает пакеты для Linux и Python 3.12
(`--platform`, `--python-version`), а маркеры платформы вроде `sys_platform != 'win32'` скрипт
пересчитывает для Linux сам. Коммитьте `requirements.lock` вместе с изменёнными `requirements*.txt`.

## API

Все эндпоинты доступны с префиксом **`/api/v1`**. Ответы — JSON с заголовком
`Content-Type: application/json; charset=utf-8`. Ошибки возвращаются в формате FastAPI:
`{"detail": "..."}`. Денежные значения (`price`, `total_amount`, `subtotal`) сериализуются
строками, например `"24990.00"`. Защищённые эндпоинты требуют заголовок
`Authorization: Bearer <токен>`.

Общие коды ошибок: `401` — нет токена, он просрочен или отозван; `403` — пользователь
заблокирован или нужны права администратора; `422` — некорректные данные, в том числе id вне
диапазона 32-битного целого, символ NUL (`\u0000`) в строке и значения, которые не помещаются
в базу; `429` — слишком много запросов (см. [Ограничение попыток](#ограничение-попыток-входа)).

Доступ: **все** — без авторизации; **user** — любой авторизованный пользователь;
**admin** — только администратор.

### Авторизация — `/auth`

| Метод | Путь             | Доступ | Описание |
|-------|------------------|--------|----------|
| POST  | `/auth/register` | все    | Регистрация (JSON: `email`, `password` 8–72 символа и не длиннее 72 байт, `full_name`). Email приводится к нижнему регистру. `201` + пользователь; `409` — email уже занят. Новые пользователи никогда не администраторы |
| POST  | `/auth/login`    | все    | Вход: форма `application/x-www-form-urlencoded` с полями `username` (email) и `password`. Ответ: `{"access_token": "...", "token_type": "bearer"}`. `401` — неверный email или пароль, `403` — пользователь заблокирован, `429` — слишком много неудачных попыток (заголовок `Retry-After`) |

#### Ограничение попыток входа

Работает на двух уровнях:

- **Приложение** считает неудачные проверки пароля для пары «email + IP клиента». После 5 неудачных
  попыток подряд следующая возможна только через 1 секунду, после 6-й — через 2, затем 4, 8 … и
  до 300 секунд. Раньше срока запрос сразу получает `429 Too Many Requests` с заголовком
  `Retry-After` (сколько секунд ждать), пароль при этом даже не проверяется. Успешный вход
  сбрасывает счётчик, через час без ошибок он забывается. Попытки с других IP не блокируются,
  поэтому злоумышленник не может «запереть» владельца аккаунта. Счётчик хранится в памяти каждого
  воркера uvicorn (`WEB_CONCURRENCY`) и обнуляется при перезапуске — это замедлитель, а не точный
  лимит. По тем же правилам считается неверный `current_password` при смене пароля.
- **nginx** (`docker/nginx/nginx.conf`) ограничивает все запросы к `/api/v1/auth/` (вход и
  регистрация): 30 в минуту с одного IP с запасом на всплеск в 20 запросов. Сверх этого —
  `429` с телом `{"detail": "Too many requests, please try again later"}`. При запуске без nginx
  (uvicorn напрямую, `docker-compose.dev.yml`) этого лимита нет.

IP клиента приложение берёт из `X-Forwarded-For`, только если запрос пришёл от встроенного nginx
(см. [HTTPS](#4-https)), поэтому подменить его заголовком нельзя.

### Пользователи — `/users`

| Метод | Путь               | Доступ | Описание |
|-------|--------------------|--------|----------|
| GET   | `/users/me`        | user   | Текущий пользователь |
| PATCH | `/users/me`        | user   | Изменить своё имя (`full_name`) и/или пароль. Для смены пароля передайте новый `password` (8–72 символа) **и** текущий `current_password`: без него или с неверным — `400 Current password is missing or incorrect` (после 5 ошибок — `429`). В ответе — профиль, а после смены пароля ещё и новые `access_token` и `token_type` |
| GET   | `/users`           | admin  | Список пользователей (по `id`), пагинация `limit` (1–100, по умолчанию 20) и `offset` (0–100 000) |
| GET   | `/users/{user_id}` | admin  | Пользователь по id; `404`, если не найден |
| PATCH | `/users/{user_id}` | admin  | Изменить `full_name`, `is_active`, `is_admin`. `400` — нельзя заблокировать себя или снять права администратора с самого себя. Блокировка и снятие прав администратора отзывают токены пользователя |

**Отзыв токенов.** В каждом токене записана версия (`token_version` пользователя). Смена пароля,
блокировка и снятие прав администратора увеличивают её, и **все** выданные ранее токены, включая
тот, которым сделан запрос, перестают действовать (`401 Could not validate credentials`). Поэтому
`PATCH /users/me` со сменой пароля сразу возвращает новый токен — используйте его дальше. Токены,
выпущенные до миграции `0002`, тоже недействительны: после обновления нужно войти заново.

### Категории — `/categories`

| Метод  | Путь                 | Доступ | Описание |
|--------|----------------------|--------|----------|
| GET    | `/categories`        | все    | Все категории, по алфавиту |
| GET    | `/categories/{id}`   | все    | Категория по id; `404` |
| POST   | `/categories`        | admin  | Создать (`name`, `slug`, `description`); `201`; `409` — имя или slug заняты |
| PATCH  | `/categories/{id}`   | admin  | Частичное изменение; `404`, `409` |
| DELETE | `/categories/{id}`   | admin  | Удалить; `204`. Товары категории остаются, но без категории |

### Товары — `/products`

| Метод  | Путь                     | Доступ | Описание |
|--------|--------------------------|--------|----------|
| GET    | `/products`              | все    | Список с поиском, фильтрами, сортировкой и пагинацией (см. ниже) |
| GET    | `/products/slug/{slug}`  | все    | Товар по slug; `404`, если нет или неактивен (админ видит и неактивные) |
| GET    | `/products/{product_id}` | все    | Товар по id; `404`, если нет или неактивен (админ видит и неактивные) |
| POST   | `/products`              | admin  | Создать; `201`; `409` — slug занят; `400` — категория не найдена |
| PATCH  | `/products/{product_id}` | admin  | Частичное изменение (те же проверки) |
| DELETE | `/products/{product_id}` | admin  | Удалить; `204`. Товар исчезает из корзин, в заказах остаётся снимок названия и цены |

Параметры `GET /products`:

| Параметр           | Описание |
|--------------------|----------|
| `q`                | Поиск подстроки без учёта регистра в названии или описании (до 200 символов) |
| `category_id`      | Фильтр по id категории |
| `category_slug`    | Фильтр по slug категории |
| `min_price`, `max_price` | Диапазон цены (≥ 0, не больше двух знаков после запятой); `400`, если `min_price > max_price` |
| `in_stock`         | `true` — только товары с остатком > 0, `false` — только отсутствующие; без параметра — все |
| `sort`             | `newest` (по умолчанию), `price_asc`, `price_desc`, `name` |
| `limit`, `offset`  | Пагинация: `limit` 1–100 (по умолчанию 20), `offset` 0–100 000 (дальше — уточняйте фильтры) |
| `include_inactive` | Только для администратора: `true` — показать и неактивные товары |

Ответ списка: `{"items": [...], "total": 12, "limit": 20, "offset": 0}`.

### Корзина — `/cart` (только для авторизованных)

| Метод  | Путь                       | Доступ | Описание |
|--------|----------------------------|--------|----------|
| GET    | `/cart`                    | user   | Содержимое корзины с суммами (`total_quantity`, `total_amount`) |
| POST   | `/cart/items`              | user   | Добавить товар (`product_id`, `quantity` 1–100). Если товар уже в корзине — количество суммируется. `404` — товар не найден или неактивен; `400` — не хватает на складе или больше 100 шт. |
| PATCH  | `/cart/items/{product_id}` | user   | Установить количество; `404` — товара нет в корзине; `400` — не хватает на складе |
| DELETE | `/cart/items/{product_id}` | user   | Удалить позицию; `404` — товара нет в корзине |
| DELETE | `/cart`                    | user   | Очистить корзину; `204` |

Одновременные запросы к одной позиции корзины выполняются по очереди, поэтому добавления не
теряются. Если позицию в это же время изменил или удалил другой запрос (например, оформление
заказа), ответ — `404` или `409 Cart was modified concurrently, please retry`; повторите запрос.

### Заказы — `/orders`

| Метод | Путь                         | Доступ          | Описание |
|-------|------------------------------|-----------------|----------|
| POST  | `/orders`                    | user            | Оформить заказ из корзины (`shipping_address` 5–1000 символов, `contact_phone` до 32, `comment` до 2000); `201`. `400` — корзина пуста; `409` — товар недоступен или его не хватает на складе, у пользователя уже `MAX_PENDING_ORDERS_PER_USER` неоплаченных заказов или сумма заказа слишком велика. Остатки списываются атомарно, оформленные позиции удаляются из корзины (товар, добавленный в корзину во время оформления, остаётся в ней), статус `pending` |
| GET   | `/orders`                    | user            | Мои заказы, новые первыми; фильтр `status`, пагинация `limit`/`offset` |
| GET   | `/orders/all`                | admin           | Все заказы; фильтры `status`, `user_id`, пагинация |
| GET   | `/orders/{order_id}`         | владелец, admin | Заказ по id; `404`, если не найден или принадлежит другому пользователю |
| POST  | `/orders/{order_id}/cancel`  | владелец, admin | Отменить заказ в статусе `pending` (иначе `409`); товары возвращаются на склад |
| PATCH | `/orders/{order_id}/status`  | admin           | Сменить статус по схеме переходов, иначе `409` `Cannot change status from X to Y`. Переход в `cancelled` возвращает товары на склад. `409` — также если статус одновременно изменил другой запрос |

Схема статусов заказа:

```text
pending ──► paid ──► shipped ──► delivered
   │          │
   └──────────┴──► cancelled
```

**Неоплаченные заказы.** Заказ в статусе `pending` держит товар в резерве. Чтобы один покупатель
не мог «выкупить» склад неоплаченными заказами, у пользователя может быть не больше
`MAX_PENDING_ORDERS_PER_USER` (по умолчанию 3) таких заказов, а заказ, который не перевели в `paid`
за `PENDING_ORDER_TTL_MINUTES` (по умолчанию 1440 минут = сутки), отменяется автоматически, и товар
возвращается на склад. Проверка идёт в фоне каждые `ORDER_EXPIRY_INTERVAL_SECONDS` секунд и перед
каждым оформлением заказа.

### Служебное

| Метод | Путь      | Доступ | Описание |
|-------|-----------|--------|----------|
| GET   | `/health` | все    | `{"status": "ok", "database": "ok"}`; `503`, если БД недоступна. Используется healthcheck-ом Docker |

## Примеры запросов

### curl (Linux, macOS, Git Bash в Windows)

JSON-тела передаются через стандартный ввод (`--data-binary @-` и heredoc `<<'EOF'`). Так кириллица
уходит на сервер в UTF-8 и из Git Bash в Windows: аргументы командной строки (`-d '{...}'`) там
перекодируются в ANSI-кодировку системы (cp1251), и сервер отвечает
`400 There was an error parsing the body`.

```bash
BASE=http://localhost/api/v1

# Регистрация
curl -s -X POST "$BASE/auth/register" -H "Content-Type: application/json" --data-binary @- <<'EOF'
{"email": "ivan@example.com", "password": "supersecret1", "full_name": "Иван Петров"}
EOF

# Вход — получаем токен (форма, а не JSON!)
TOKEN=$(curl -s -X POST "$BASE/auth/login" \
  --data-urlencode "username=ivan@example.com" \
  --data-urlencode "password=supersecret1" \
  | sed -E 's/.*"access_token":"([^"]+)".*/\1/')
echo "$TOKEN"

# Каталог: смартфоны в наличии, сначала дешёвые
curl -s "$BASE/products?category_slug=smartphones&in_stock=true&sort=price_asc"

# Добавить товар в корзину (в теле только ASCII, поэтому можно и через -d)
curl -s -X POST "$BASE/cart/items" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"product_id": 1, "quantity": 2}'

# Посмотреть корзину
curl -s "$BASE/cart" -H "Authorization: Bearer $TOKEN"

# Оформить заказ
curl -s -X POST "$BASE/orders" -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" --data-binary @- <<'EOF'
{"shipping_address": "Москва, ул. Тверская, д. 1, кв. 10", "contact_phone": "+7 900 123-45-67"}
EOF

# Мои заказы
curl -s "$BASE/orders" -H "Authorization: Bearer $TOKEN"

# Сменить пароль: нужен текущий. Старый токен после этого не действует — берём новый из ответа
TOKEN=$(curl -s -X PATCH "$BASE/users/me" -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" --data-binary @- <<'EOF' | sed -E 's/.*"access_token":"([^"]+)".*/\1/'
{"current_password": "supersecret1", "password": "evenmoresecret2"}
EOF
)
curl -s "$BASE/users/me" -H "Authorization: Bearer $TOKEN"
```

Пример ответа на оформление заказа (`201 Created`):

```json
{
  "id": 1,
  "user_id": 2,
  "status": "pending",
  "total_amount": "49980.00",
  "shipping_address": "Москва, ул. Тверская, д. 1, кв. 10",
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

В Windows PowerShell `curl` — это псевдоним `Invoke-WebRequest`, поэтому удобнее
`Invoke-RestMethod` (или явно `curl.exe`). Тело с кириллицей передаём в UTF-8 байтами. Запятая
перед `[Text.Encoding]` в функции обязательна: без неё PowerShell «разворачивает» возвращаемый
массив байтов, и на сервер уходит строка вида `123 13 10 32 …` вместо JSON
(`422 JSON decode error`).

```powershell
$base = "http://localhost/api/v1"
function ConvertTo-Utf8Json($obj) { ,[Text.Encoding]::UTF8.GetBytes(($obj | ConvertTo-Json -Depth 5)) }

# Регистрация
Invoke-RestMethod -Method Post "$base/auth/register" -ContentType "application/json" `
  -Body (ConvertTo-Utf8Json @{ email = "ivan@example.com"; password = "supersecret1"; full_name = "Иван Петров" })

# Вход (хэш-таблица отправляется как форма)
$token = (Invoke-RestMethod -Method Post "$base/auth/login" `
  -Body @{ username = "ivan@example.com"; password = "supersecret1" }).access_token
$auth = @{ Authorization = "Bearer $token" }

# Корзина и заказ
Invoke-RestMethod -Method Post "$base/cart/items" -Headers $auth -ContentType "application/json" `
  -Body (ConvertTo-Utf8Json @{ product_id = 1; quantity = 2 })
Invoke-RestMethod -Method Post "$base/orders" -Headers $auth -ContentType "application/json" `
  -Body (ConvertTo-Utf8Json @{ shipping_address = "Москва, ул. Тверская, д. 1, кв. 10" })
Invoke-RestMethod "$base/orders" -Headers $auth | ConvertTo-Json -Depth 5

# Смена пароля: старый токен перестаёт действовать, дальше используем новый из ответа
$me = Invoke-RestMethod -Method Patch "$base/users/me" -Headers $auth -ContentType "application/json" `
  -Body (ConvertTo-Utf8Json @{ current_password = "supersecret1"; password = "evenmoresecret2" })
$auth = @{ Authorization = "Bearer $($me.access_token)" }
Invoke-RestMethod "$base/users/me" -Headers $auth
```

Сервер помечает JSON как `application/json; charset=utf-8`, поэтому и Windows PowerShell 5.1, и
PowerShell 7 (`pwsh`) декодируют кириллицу в ответах правильно. Если текст всё же выглядит как
«кракозябры», см. [Решение проблем](#решение-проблем).

## Миграции базы данных

Схема БД управляется Alembic. URL базы берётся из настроек приложения (`DATABASE_URL` из
окружения или `.env`), в `alembic.ini` его нет. В Docker миграции применяются **автоматически**
при каждом старте контейнера `api` (`alembic upgrade head` в `docker/entrypoint.sh`).

Создание новой миграции после изменения моделей в `app/models/`:

```powershell
# 1. БД должна быть на последней ревизии
alembic upgrade head

# 2. Сгенерировать миграцию по разнице между моделями и БД
alembic revision --autogenerate -m "add product rating" --rev-id 0003

# 3. Обязательно проверить файл в alembic/versions/ вручную, затем применить
alembic upgrade head
```

Другие команды:

```powershell
alembic current          # текущая ревизия БД
alembic history          # история миграций
alembic downgrade -1     # откатить последнюю миграцию
alembic check            # убедиться, что модели и миграции совпадают (используется в CI)
alembic upgrade head --sql   # показать SQL без подключения к БД (offline-режим)
```

Внутри работающего стека: `docker compose exec api alembic current`.

Советы: autogenerate не замечает переименования таблиц и колонок (генерирует drop + add) и
изменения `server_default` — такие места правьте руками. Для SQLite автоматически включается
batch-режим (`render_as_batch`), поэтому миграции можно проверять и на SQLite.

## Переменные окружения

Все настройки задаются в `.env` (см. [.env.example](.env.example) с подробными комментариями).
Значения с символом `$` заключайте в одинарные кавычки (см. [Быстрый старт](#быстрый-старт-в-docker-windows), шаг 3).

**Приложение** (читает контейнер `api` или само приложение при запуске без Docker):

| Переменная                    | По умолчанию | Описание |
|-------------------------------|--------------|----------|
| `ENVIRONMENT`                 | `production` | `production`, `development` или `test` (регистр не важен, другие значения — ошибка). В `production` приложение не запустится со стандартным или коротким `SECRET_KEY` и с паролем БД из `.env.example`. `development` — только для своей машины: слабый ключ допускается с предупреждением в логе. `test` — только для автотестов (проверки секретов отключены). Если переменная не задана, действует `production` |
| `SECRET_KEY`                  | `change-me-in-production` | Ключ подписи JWT, минимум 32 символа в production. Смена ключа делает недействительными все токены |
| `JWT_ALGORITHM`               | `HS256`      | Алгоритм подписи JWT |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `60`         | Время жизни токена, минут |
| `BCRYPT_ROUNDS`               | `12`         | Стоимость bcrypt-хеширования паролей (4–31). Тесты используют `4` для скорости; в production не уменьшайте |
| `DATABASE_URL`                | `postgresql+psycopg://shopflow:shopflow@localhost:5432/shopflow` | Подключение к БД. В Docker Compose собирается автоматически из `POSTGRES_*`. Строки вида `postgres://…` и `postgresql://…` от хостингов (Neon, Render) принимаются как есть |
| `FRONTEND_DIST_DIR`           | пусто        | Папка со сборкой витрины. Если задана, API сам раздаёт витрину (режим «один сервис», [`Dockerfile.render`](Dockerfile.render)). В Docker Compose не нужна: витрину раздаёт nginx |
| `CORS_ORIGINS`                | пусто        | Разрешённые origins через запятую; пусто — CORS выключен. Встроенной витрине CORS не нужен (она на том же origin, что и API); нужен только для фронтенда на другом домене или порту |
| `FIRST_ADMIN_EMAIL`           | —            | Email первого администратора. Используется, только пока в базе нет ни одного администратора (см. «Вход администратора») |
| `FIRST_ADMIN_PASSWORD`        | —            | Пароль первого администратора (от 8 символов, не длиннее 72 байт). Пароль из `.env.example` отклоняется везде, кроме `ENVIRONMENT=test`. Пароль уже существующего пользователя не меняет |
| `SEED_DEMO_DATA`              | `false`      | `true` — создать демо-каталог, если товаров ещё нет (в `.env.example` — `true`) |
| `MAX_PENDING_ORDERS_PER_USER` | `3`          | Сколько неоплаченных (`pending`) заказов может быть у пользователя; `0` — без ограничения |
| `PENDING_ORDER_TTL_MINUTES`   | `1440`       | Через сколько минут неоплаченный заказ отменяется автоматически (товар возвращается на склад); `0` — никогда |
| `ORDER_EXPIRY_INTERVAL_SECONDS` | `60`       | Как часто каждый воркер ищет просроченные заказы в фоне; `0` — только при оформлении нового заказа |
| `PROJECT_NAME`                | `ShopFlow API` | Название в Swagger UI |
| `API_V1_PREFIX`               | `/api/v1`    | Префикс API (не меняйте: на него завязаны healthcheck, nginx и тесты) |

**Docker** (используются в `docker-compose*.yml`, `Dockerfile` и `docker/entrypoint.sh`):

| Переменная                    | По умолчанию | Описание |
|-------------------------------|--------------|----------|
| `POSTGRES_USER`               | `shopflow`   | Пользователь PostgreSQL (контейнер `db`) |
| `POSTGRES_PASSWORD`           | —, обязателен| Пароль PostgreSQL, только `A-Z a-z 0-9 - _`. В `production` пароль из `.env.example` отклоняется |
| `POSTGRES_DB`                 | `shopflow`   | Имя базы данных |
| `HTTP_PORT`                   | `80`         | Порт хоста для nginx (витрина и API). Можно `127.0.0.1:8080`, чтобы слушать только локально |
| `VITE_CURRENCY`               | `RUB`        | Валюта цен на витрине (ISO 4217). Аргумент сборки образа nginx: подставляется при сборке, после изменения — `docker compose up -d --build nginx` |
| `WEB_CONCURRENCY`             | `2`          | Число воркеров uvicorn |
| `FORWARDED_ALLOW_IPS`         | `172.30.57.0/24` | От каких адресов uvicorn принимает `X-Forwarded-For`/`X-Forwarded-Proto`: по умолчанию сеть стека, то есть встроенный nginx. Меняйте вместе с подсетью в `docker-compose.yml` и `nginx.conf`; никогда не ставьте `*` |
| `DB_MIGRATION_ATTEMPTS`, `DB_MIGRATION_RETRY_DELAY` | `10`, `3` | Сколько раз и с каким интервалом (сек) контейнер `api` пытается применить миграции, пока PostgreSQL запускается |
| `DEV_DB_PORT`, `DEV_API_PORT` | `5432`, `8000` | Порты на `127.0.0.1` для `docker-compose.dev.yml` |

## Бесплатный деплой: Render + Neon

Чтобы показать проект в портфолио по ссылке, его можно бесплатно выложить так:

- **[Render](https://render.com)** запускает один веб-сервис из [`Dockerfile.render`](Dockerfile.render):
  витрина и API в одном контейнере, без nginx (API сам раздаёт витрину и добавляет те же
  заголовки безопасности, что nginx). Настройки сервиса описаны в [`render.yaml`](render.yaml).
- **[Neon](https://neon.com)** даёт бесплатный PostgreSQL. Бесплатная база Render удаляется через
  30 дней, поэтому она не используется.

Шаги:

1. **Neon:** зарегистрируйтесь, создайте проект (регион — Frankfurt, `AWS eu-central-1`), нажмите
   **Connect** и скопируйте строку подключения `postgresql://…?sslmode=require`.
2. **Render:** войдите через GitHub, **New → Blueprint**, выберите репозиторий `shopflow`.
   Render прочитает `render.yaml` и попросит значение `DATABASE_URL` — вставьте строку из Neon.
   Нажмите **Deploy Blueprint**. Первая сборка занимает 5–10 минут.
3. Сайт откроется по адресу вида `https://shopflow-xxxx.onrender.com`. Миграции, администратор и
   демо-каталог создаются автоматически при запуске.

Пароль администратора (`admin@example.com`) Render генерирует сам: **сервис → Environment →
`FIRST_ADMIN_PASSWORD`**. Каждый `git push` в `main` пересобирает сайт автоматически.

Ограничения бесплатных тарифов:

- сервис «засыпает» через ~15 минут без посетителей; первый запрос после этого ждёт до минуты;
- в Render нет nginx, поэтому нет и его ограничения частоты запросов к `/api/v1/auth/`. Защита
  от подбора пароля работает, но адрес клиента за прокси Render не доверяется (заголовок
  `X-Forwarded-For` можно подделать), поэтому счётчик неудачных входов фактически общий на email;
- просроченные неоплаченные заказы отменяются при оформлении новых заказов, а не фоновой задачей
  (`ORDER_EXPIRY_INTERVAL_SECONDS=0`), чтобы база Neon могла засыпать и не тратить лимит.

## Деплой на Linux VPS

Инструкция для Ubuntu 22.04/24.04 или Debian 12; достаточно 1 vCPU и 1–2 ГБ RAM.

### 1. Установка Docker

```bash
sudo apt update && sudo apt install -y ca-certificates curl git
curl -fsSL https://get.docker.com | sudo sh          # официальный скрипт установки Docker
sudo usermod -aG docker $USER                        # перелогиньтесь после этой команды
docker --version && docker compose version
```

Брандмауэр (пример для ufw):

```bash
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
```

> Docker публикует порты в обход ufw. Поэтому в стеке наружу открыт только nginx, а PostgreSQL
> и API доступны лишь во внутренней сети Docker. **Не используйте `docker-compose.dev.yml` на
> сервере.**

### 2. Код и настройки

```bash
sudo mkdir -p /opt/shopflow && sudo chown $USER: /opt/shopflow
git clone https://github.com/<ваш-аккаунт>/shopflow.git /opt/shopflow
cd /opt/shopflow
cp .env.example .env
chmod 600 .env
python3 -c "import secrets; print(secrets.token_urlsafe(48))"   # → SECRET_KEY
python3 -c "import secrets; print(secrets.token_urlsafe(24))"   # → POSTGRES_PASSWORD
nano .env
```

В `.env` для продакшена: `ENVIRONMENT=production`, свой `SECRET_KEY`, `POSTGRES_PASSWORD`,
`FIRST_ADMIN_EMAIL`/`FIRST_ADMIN_PASSWORD`, `SEED_DEMO_DATA=false` (если демо-товары не нужны).
`CORS_ORIGINS` оставьте пустым: витрина отдаётся тем же nginx, что и API; он нужен, только если
вы подключаете отдельный фронтенд на другом домене. Пароли и ключи с символом `$` — только в
одинарных кавычках (`FIRST_ADMIN_PASSWORD='...'`). Проверка: `docker compose config | grep PASSWORD`
(буквальный `$` в этом выводе показывается как `$$`).

### 3. Запуск

```bash
docker compose up -d --build
docker compose ps
curl -s http://localhost/api/v1/health      # {"status":"ok","database":"ok"}
curl -s http://localhost/ | grep 'id="root"'   # витрина (index.html приложения)
```

Сборка образа nginx включает `npm ci` и сборку витрины (TypeScript + Vite) и требует заметно
больше памяти, чем работа самого стека. Если на сервере с 1 ГБ RAM сборка падает из-за нехватки
памяти, включите swap.

Контейнеры перезапускаются автоматически (`restart: unless-stopped`), в том числе после
перезагрузки сервера. Логи ограничены по размеру (3 файла по 10 МБ на сервис).

### 4. HTTPS

Контейнер nginx слушает только HTTP. Для HTTPS поставьте перед ним TLS-прокси на хосте.

**Вариант A — nginx на хосте + certbot (Let's Encrypt).** В `.env` укажите
`HTTP_PORT=127.0.0.1:8080` (стек будет доступен только локально) и перезапустите
`docker compose up -d`. В `docker/nginx/nginx.conf` раскомментируйте две строки с пометкой
`trusted proxy` (`set_real_ip_from 172.30.57.1;` и `172.30.57.1 1;` в блоке `geo`) и выполните
`docker compose restart nginx` — так внутренний nginx будет доверять заголовкам от прокси на хосте.
Затем:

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
sudo certbot --nginx -d shop.example.com        # получит сертификат и включит редирект на HTTPS
```

Certbot сам продлевает сертификаты (systemd-таймер).

**Вариант B — Caddy** (автоматический HTTPS): тот же `HTTP_PORT=127.0.0.1:8080`, те же две
строки `trusted proxy` в `nginx.conf` и `Caddyfile`:

```text
shop.example.com {
    reverse_proxy 127.0.0.1:8080
}
```

**Вариант C** — внешний балансировщик или Cloudflare с терминированием TLS. Такой прокси
подключается не с хоста, а со своих адресов: впишите их (для Cloudflare — опубликованные им
диапазоны) вместо `172.30.57.1` и в `set_real_ip_from`, и в блок `geo` в `docker/nginx/nginx.conf`
(строки `trusted proxy`, раскомментировав их), затем
`docker compose restart nginx`. Иначе все клиенты будут видны с адреса балансировщика, разделят
один лимит запросов к `/api/v1/auth/`, а схема будет считаться `http`.

**Как приложение узнаёт IP клиента и схему (HTTP/HTTPS).** Стек работает в собственной сети
Docker с фиксированной подсетью `172.30.57.0/24` (`docker-compose.yml`); её шлюз `172.30.57.1` —
сам хост. По умолчанию внутренний nginx — край стека и **никому** не доверяет: заголовки
`X-Forwarded-For` и `X-Forwarded-Proto` от клиента всегда перезаписываются тем, что nginx видит
сам, поэтому клиент не может подменить свой IP (в логах и в ограничении попыток входа) или схему.
Доверие включается только явно — строками `trusted proxy` в `nginx.conf` для вашего TLS-прокси
(варианты A–C). Доверять всей подсети или шлюзу «на всякий случай» нельзя: в Docker Desktop на
Windows/macOS (и на Linux для IPv6-подключений) **все** внешние клиенты приходят к nginx с адреса
шлюза `172.30.57.1`, и любой смог бы подставить чужой IP. uvicorn, в свою очередь, доверяет
заголовкам только от адресов из `FORWARDED_ALLOW_IPS` (по умолчанию сеть стека, в которую извне
попасть можно только через nginx). Поэтому за прокси из вариантов A–C FastAPI видит настоящий IP
клиента и знает, что запрос пришёл по HTTPS. (Локально в Docker Desktop все клиенты выглядят как
один адрес шлюза — для разработки это не важно.)

После включения HTTPS раскомментируйте заголовок `Strict-Transport-Security` в
`docker/nginx/snippets/security-headers.conf` (он подключается и для API, и для витрины) и
выполните `docker compose restart nginx`.

### 5. Резервные копии

Резервная копия базы (формат custom, сжатый):

```bash
mkdir -p backups
docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' \
  > backups/shopflow_$(date +%F_%H-%M).dump
```

Восстановление (перезапишет текущие данные!):

```bash
docker compose stop api
docker compose exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner' \
  < backups/shopflow_2026-01-15_03-00.dump
docker compose start api
```

Ежедневный бэкап в 03:00 с хранением 14 дней (`crontab -e`; символ `%` в crontab экранируется):

```text
0 3 * * * cd /opt/shopflow && docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > backups/shopflow_$(date +\%F).dump && find backups -name '*.dump' -mtime +14 -delete
```

Храните копии и вне сервера (S3, другой хост). Периодически проверяйте восстановление.

### 6. Обновление

```bash
cd /opt/shopflow
docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > backups/before_update.dump
git pull
docker compose pull db                  # свежая сборка postgres:17-alpine
docker compose build --pull api nginx   # API на свежем python:3.12-slim, витрина и nginx на свежих
                                        # node:24-alpine и nginx:stable-alpine; версии пакетов —
                                        # из requirements.lock и frontend/package-lock.json
docker compose up -d                    # новые миграции применятся автоматически при старте api
docker image prune -f             # удалить старые образы
docker compose logs -f api
```

Образы `postgres:17-alpine`, `nginx:stable-alpine`, `node:24-alpine` и `python:3.12-slim`
регулярно пересобираются с исправлениями безопасности. Чтобы их получить, команды
`docker compose pull db`, `docker compose build --pull api nginx` и `docker compose up -d` стоит
выполнять раз в несколько недель и без новых коммитов. Версии пакетов при этом не меняются — они
зафиксированы в `requirements.lock` (как их обновить — в разделе
[Зависимости](#зависимости-и-requirementslock)) и `frontend/package-lock.json` (`npm install` /
`npm update` в `frontend/`, затем проверки и коммит lock-файла).

> Обновление до версии с миграцией `0002` делает недействительными все выданные ранее токены:
> пользователям нужно войти заново.
>
> В этой же версии у сети стека появилась фиксированная подсеть `172.30.57.0/24`. Проверьте после
> `docker compose up -d`: `docker network inspect shopflow_default --format '{{range .IPAM.Config}}{{.Subnet}}{{end}}'`
> должна вывести `172.30.57.0/24`. Если выводится другая подсеть (сеть создана старой версией
> Docker Compose и не пересоздалась), выполните `docker compose down` и `docker compose up -d`:
> иначе nginx и uvicorn не доверяют друг другу, все клиенты видны приложению с одного адреса и
> делят между собой лимиты попыток входа.

## Решение проблем

**Контейнер `api` перезапускается, в логах `SECRET_KEY must be set to a random string of at least
32 characters in production`.** Сгенерируйте ключ (см. «Быстрый старт») и пропишите его в
`SECRET_KEY` в `.env`, затем `docker compose up -d`. Если ключ длинный, а ошибка остаётся, —
скорее всего, в нём есть `$` и Compose его обрезал: возьмите ключ в одинарные кавычки.

**`The database password is still the example value from .env.example`.** В `production` пароль БД
из примера не принимается: задайте свой `POSTGRES_PASSWORD`. Если том `pgdata` уже создан со старым
паролем, смените пароль и в самой базе (см. `password authentication failed` ниже).

**`Input should be 'development', 'production' or 'test'`.** Опечатка в `ENVIRONMENT` (например,
`prod`): допустимы только эти три значения.

**`dependency failed to start: container shopflow-api-1 is unhealthy`.** API не смог запуститься —
смотрите причину в `docker compose logs api`: неверные настройки, ошибка миграции, недоступная БД.

**`env file ... .env not found` или `POSTGRES_PASSWORD must be set in .env`.** Не создан `.env`:
`Copy-Item .env.example .env` (Linux: `cp .env.example .env`).

**`password authentication failed for user "shopflow"`.** Пароль `POSTGRES_PASSWORD` изменили уже
после первого запуска. PostgreSQL применяет `POSTGRES_USER`/`POSTGRES_PASSWORD` только при создании
тома. Верните старый пароль, либо смените его в базе:
`docker compose exec db psql -U shopflow -c "ALTER USER shopflow PASSWORD 'новый-пароль';"`,
либо (если данные не нужны) пересоздайте том: `docker compose down -v`.

**Порт 80 (или 5432/8000) уже занят** (`bind: address already in use`, `ports are not available`).
На Windows порт 80 часто занят IIS (служба «World Wide Web Publishing Service»). Укажите другой
порт в `.env`: `HTTP_PORT=8080`, для dev-override — `DEV_DB_PORT=5433` (и поправьте порт в
`DATABASE_URL`) или `DEV_API_PORT=8001`.

**`error during connect ... dockerDesktopLinuxEngine` / `Cannot connect to the Docker daemon`.**
Docker Desktop не запущен. Запустите его и дождитесь статуса «Engine running».

**`exec /usr/local/bin/entrypoint.sh: no such file or directory`.** Обычно это переводы строк CRLF
в shell-скрипте. Dockerfile удаляет `\r` автоматически, а `.gitattributes` заставляет git
сохранять `*.sh` с LF. Если редактировали файл вручную — сохраните его с окончаниями строк LF и
пересоберите образ: `docker compose build --no-cache api`.

**nginx отвечает `502 Bad Gateway`** (на `/api/...` и `/docs`; витрина при этом открывается, но
пишет, что не удалось загрузить данные). API ещё стартует или упал: `docker compose ps`,
`docker compose logs api`.

**Витрина не обновилась после изменений в `frontend/`.** Код витрины встроен в образ nginx —
пересоберите его: `docker compose up -d --build nginx`. `index.html` браузер перепроверяет при
каждом заходе, поэтому достаточно обычного обновления страницы.

**Сборка образа nginx падает на `npm ci` или `npm run build`.** Повторите шаги локально, чтобы
увидеть ошибку целиком: `cd frontend; npm ci; npm run build`. `npm ci` требует, чтобы
`package-lock.json` соответствовал `package.json`: после правки зависимостей выполните
`npm install` и закоммитьте обновлённый `package-lock.json`.

**`npm run dev`: запросы к `/api` падают с `ECONNREFUSED` или `502`.** Стек Docker не запущен
или nginx опубликован не на порту 80. Запустите `docker compose up -d` либо укажите адрес в
переменной окружения `VITE_PROXY_TARGET` (см. [Разработка витрины](#разработка-витрины)).

**Ошибка `FIRST_ADMIN_PASSWORD must be ...` или `FIRST_ADMIN_EMAIL is not a valid email`.**
Пароль администратора должен быть от 8 символов и не длиннее 72 байт, email — корректным (домены
вроде `.local` и `.test` не принимаются).

**Ошибка `FIRST_ADMIN_PASSWORD is still the example value from .env.example`.** Администратор не
создаётся с паролем из примера (ни в `production`, ни в `development`): задайте свой
`FIRST_ADMIN_PASSWORD` в `.env` и выполните `docker compose up -d`.

**В логе `docker compose` предупреждение `The "..." variable is not set. Defaulting to a blank
string`.** В каком-то значении `.env` есть `$`, и Compose подставил вместо `$имя` пустую строку.
Возьмите это значение в одинарные кавычки.

**Администратор создан с обрезанным паролем (в пароле был `$`), войти не получается.** Исправление
`.env` уже не поможет: администратор создаётся один раз, а пароль существующего пользователя не
меняется. Варианты:

1. Узнайте пароль, с которым его создали: `docker compose exec api printenv FIRST_ADMIN_PASSWORD`
   (пока контейнер `api` не пересоздан с исправленным `.env`). Войдите с ним и смените пароль через
   `PATCH /api/v1/users/me` (`current_password` — этот пароль, `password` — новый). Затем исправьте
   `.env` (одинарные кавычки).
2. Если администратор только что создан и заказов у него нет, удалите его и дайте контейнеру
   создать его заново из исправленного `.env` (подставьте свои `POSTGRES_USER`, `POSTGRES_DB` и
   email):

   ```powershell
   docker compose exec db psql -U shopflow -d shopflow -c "DELETE FROM users WHERE email = 'admin@example.com' AND is_admin;"
   docker compose up -d --force-recreate api
   ```

   Администратор создаётся заново, только если в базе не осталось ни одного администратора.

**Не появились демо-товары.** Демо-каталог создаётся только при `SEED_DEMO_DATA=true` и только
если в базе ещё нет ни одного товара.

**Не получается войти в Swagger UI.** В окне **Authorize** в поле `username` вводится email.
`client_id`/`client_secret` оставьте пустыми.

**`401 Could not validate credentials` с только что работавшим токеном.** Токен отозван: пароль
сменили (новый токен пришёл в ответе `PATCH /users/me`), пользователя заблокировали или лишили прав
администратора, сменили `SECRET_KEY`, либо обновились до миграции `0002`. Войдите заново.

**`429 Too Many Requests`.** Слишком много неудачных попыток входа для этого email с вашего IP —
подождите столько секунд, сколько указано в заголовке `Retry-After`. Ответ
`{"detail": "Too many requests, please try again later"}` без `Retry-After` — лимит nginx на
`/api/v1/auth/` (30 запросов в минуту с IP). Если так отвечают всем клиентам сразу, перед стеком
стоит балансировщик, который nginx не знает (см. «HTTPS», вариант C).

**`409 You already have 3 unpaid order(s)`.** Достигнут лимит неоплаченных заказов
(`MAX_PENDING_ORDERS_PER_USER`): оплатите или отмените один из них.

**`Pool overlaps with other one on this address space` при `docker compose up`.** Подсеть стека
`172.30.57.0/24` уже занята другой сетью Docker или VPN. Выберите другую частную подсеть /24
(например, `172.31.157.0/24`) и замените её в `docker-compose.yml` (`subnet` и `gateway`), в
`docker/nginx/nginx.conf` (строки `trusted proxy`, если вы их включали), а в `.env` добавьте
`FORWARDED_ALLOW_IPS=172.31.157.0/24`. Затем `docker compose down` и `docker compose up -d`.

**`400 There was an error parsing the body` при запросах curl из Git Bash.** Кириллица в аргументе
`-d '...'` ушла в кодировке Windows (cp1251), а не в UTF-8. Передавайте JSON через stdin
(`--data-binary @- <<'EOF'`), как в [примерах](#curl-linux-macos-git-bash-в-windows), или из файла
в UTF-8 (`--data-binary @body.json`).

**`422 JSON decode error` из PowerShell.** Функция, которая возвращает байты тела, должна начинаться с
запятой: `,[Text.Encoding]::UTF8.GetBytes(...)`, иначе PowerShell отправит массив чисел вместо
JSON (см. [пример](#powershell-windows)).

**Кириллица в ответах PowerShell отображается «кракозябрами».** API отдаёт JSON с
`charset=utf-8`, и `Invoke-RestMethod` декодирует его правильно — значит, текст искажается при
выводе в консоль. Выполните `[Console]::OutputEncoding = [Text.Encoding]::UTF8`, используйте
Windows Terminal или PowerShell 7 (`pwsh`). Если запросы идут через сторонний прокси, который
убирает `charset` из `Content-Type`, в Windows PowerShell 5.1 декодируйте тело вручную:
`$r = Invoke-WebRequest -UseBasicParsing "$base/orders" -Headers $auth; [Text.Encoding]::UTF8.GetString($r.RawContentStream.ToArray()) | ConvertFrom-Json`.

**Полный сброс локального стенда** (удалит базу данных!):

```powershell
docker compose down -v
docker compose up -d --build
```
