# =====================================================================
# Stage 1 (builder): install runtime dependencies into a virtualenv.
# All dependencies ship manylinux wheels, so no compiler is needed.
# requirements.lock pins every package (transitive ones included) to the versions tested in
# CI, so rebuilding the image later installs exactly the same versions.
# =====================================================================
FROM python:3.12-slim AS builder

ENV PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

RUN python -m venv /opt/venv
ENV PATH="/opt/venv/bin:${PATH}"

COPY requirements.txt requirements.lock /tmp/
RUN pip install --requirement /tmp/requirements.txt --constraint /tmp/requirements.lock


# =====================================================================
# Stage 2 (runtime): slim image with the venv and the application code.
# =====================================================================
FROM python:3.12-slim AS runtime

LABEL org.opencontainers.image.title="ShopFlow API" \
      org.opencontainers.image.description="ShopFlow online store REST backend (FastAPI + PostgreSQL)"

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PATH="/opt/venv/bin:${PATH}" \
    WEB_CONCURRENCY=2 \
    FORWARDED_ALLOW_IPS=172.30.57.0/24

# Unprivileged user to run the application.
RUN groupadd --system --gid 10001 shopflow \
    && useradd --system --uid 10001 --gid shopflow \
       --home-dir /app --no-create-home --shell /usr/sbin/nologin shopflow

WORKDIR /app

COPY --from=builder /opt/venv /opt/venv

# Application code stays owned by root: the app user can read it but not modify it.
COPY alembic.ini ./alembic.ini
COPY alembic ./alembic
COPY app ./app
COPY docker/entrypoint.sh /usr/local/bin/entrypoint.sh

# Strip Windows line endings (CRLF) in case the repo was checked out on Windows.
RUN sed -i 's/\r$//' /usr/local/bin/entrypoint.sh \
    && chmod 0755 /usr/local/bin/entrypoint.sh

USER shopflow

EXPOSE 8000

HEALTHCHECK --interval=15s --timeout=5s --start-period=60s --retries=3 \
    CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/v1/health', timeout=4)"]

# entrypoint.sh: wait for the DB + apply migrations, load initial data, then exec CMD.
ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]

# `sh -c` so that the variables are expanded at runtime; `exec` makes uvicorn PID 1.
# X-Forwarded-For/-Proto are trusted only from FORWARDED_ALLOW_IPS: by default the stack's
# Docker network (docker-compose.yml), i.e. the bundled nginx. Never use '*' - then any client
# that reaches the API could choose its own IP address and scheme.
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers \"${WEB_CONCURRENCY:-2}\" --proxy-headers --forwarded-allow-ips \"${FORWARDED_ALLOW_IPS:-172.30.57.0/24}\""]
