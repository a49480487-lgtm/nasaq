# Nasaq - FastAPI backend + Next.js frontend in one container.
# Serves the web app on $PORT (Render sets it; defaults to 7860) with the API on 127.0.0.1:8000.
FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    NEXT_TELEMETRY_DISABLED=1 \
    FASTAPI_URL=http://127.0.0.1:8000 \
    DB_PATH=/app/storage/app.db \
    DEMO_AUTOLOGIN=1 \
    OMP_NUM_THREADS=1 \
    MALLOC_ARENA_MAX=2 \
    WEB_PORT=7860

# Node 22 (same Debian base) so the Next.js frontend can be built and served in this image.
COPY --from=node:22-slim /usr/local/lib/node_modules /usr/local/lib/node_modules
RUN ln -sf /usr/local/lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
 && ln -sf /usr/local/lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx \
 && ln -sf /usr/local/lib/node_modules/corepack/dist/corepack.js /usr/local/bin/corepack
COPY --from=node:22-slim /usr/local/bin/node /usr/local/bin/node

RUN apt-get update \
 && apt-get install -y --no-install-recommends curl ca-certificates libstdc++6 \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Python deps first (slowest layer, cached)
COPY pyproject.toml ./
COPY src ./src
RUN pip install --no-cache-dir -e ".[api]"

# Frontend: install (dev deps included: Tailwind/PostCSS/TypeScript are needed to build) + build
COPY frontend ./frontend
RUN cd frontend && npm install --no-audit --no-fund --include=dev && npm run build
ENV NODE_ENV=production

# App code and trained models
COPY api ./api
COPY scripts ./scripts
COPY configs ./configs
COPY data ./data
COPY models ./models
COPY docs ./docs

COPY deploy/entrypoint.sh /app/entrypoint.sh
RUN chmod +x /app/entrypoint.sh && mkdir -p /app/storage

EXPOSE 7860
CMD ["/app/entrypoint.sh"]
