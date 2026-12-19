# syntax=docker/dockerfile:1
#
# ShopFlow web image: nginx serving the storefront (frontend/, React SPA) and proxying the API.
# Build context: the repository root (docker-compose.yml: context ".", dockerfile docker/nginx/Dockerfile).
#
#   docker compose up -d --build nginx                                  # after frontend changes
#   docker compose build --build-arg VITE_CURRENCY=USD nginx           # another price currency

# =====================================================================
# Stage 1 (frontend): install the exact dependencies from package-lock.json and build dist/.
# =====================================================================
FROM node:24-alpine AS frontend

ENV NPM_CONFIG_UPDATE_NOTIFIER=false \
    NPM_CONFIG_FUND=false \
    NPM_CONFIG_AUDIT=false

WORKDIR /frontend

# Dependencies first: this layer is rebuilt only when package*.json change.
COPY frontend/package.json frontend/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci

COPY frontend/ ./

# ISO 4217 code used to format prices (Intl.NumberFormat). Vite inlines VITE_* variables at
# build time, so changing it needs a rebuild of this image.
ARG VITE_CURRENCY=RUB
ENV VITE_CURRENCY=${VITE_CURRENCY}

# tsc -b (type check) + vite build -> /frontend/dist
RUN npm run build


# =====================================================================
# Stage 2 (runtime): nginx with the static build and the configuration.
# =====================================================================
FROM nginx:stable-alpine AS runtime

LABEL org.opencontainers.image.title="ShopFlow web" \
      org.opencontainers.image.description="ShopFlow demo storefront (React SPA) + nginx reverse proxy for the API"

# The image's sample site and server block are not used (our nginx.conf does not include conf.d/).
RUN rm -rf /usr/share/nginx/html/* /etc/nginx/conf.d/default.conf

# docker-compose.yml also bind-mounts these files read-only over the baked-in copies, so config
# edits apply with a restart; the copies make the image work on its own as well.
COPY docker/nginx/nginx.conf /etc/nginx/nginx.conf
COPY docker/nginx/snippets/ /etc/nginx/snippets/

COPY --from=frontend /frontend/dist/ /usr/share/nginx/html/

# Fail the build early on a broken configuration (the "api" upstream is resolved at request time,
# so this works without the rest of the stack).
RUN nginx -t
