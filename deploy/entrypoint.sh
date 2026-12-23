#!/usr/bin/env bash
# Start the FastAPI backend, seed the demo account, then serve the Next.js frontend on $PORT.
set -u
cd /app || exit 1
mkdir -p /app/storage

echo "[nasaq] starting API on 127.0.0.1:8000"
uvicorn api.main:app --host 127.0.0.1 --port 8000 --log-level info &
API_PID=$!

for i in $(seq 1 120); do
  if curl -sf http://127.0.0.1:8000/api/health >/dev/null 2>&1; then
    echo "[nasaq] API ready after ${i}s"
    break
  fi
  sleep 1
done

if ! curl -sf http://127.0.0.1:8000/api/health >/dev/null 2>&1; then
  echo "[nasaq] API did not come up; keeping the process alive so the log stays visible"
  wait $API_PID
  exit 1
fi

echo "[nasaq] seeding the demo account"
python scripts/seed_demo.py || echo "[nasaq] demo seed failed (continuing)"

echo "[nasaq] starting the web app on 0.0.0.0:${WEB_PORT:-7860}"
cd /app/frontend || exit 1
exec ./node_modules/.bin/next start -H 0.0.0.0 -p "${WEB_PORT:-7860}"
