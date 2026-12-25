#!/bin/sh
set -e

DB_HOST="${POSTGRES_HOST:-${DB_HOST:-}}"
DB_PORT="${POSTGRES_PORT:-${DB_PORT:-5432}}"

if [ -n "$DB_HOST" ]; then
  echo "Waiting for PostgreSQL at ${DB_HOST}:${DB_PORT}..."
  until DB_HOST="$DB_HOST" DB_PORT="$DB_PORT" python -c "import os, socket; s = socket.create_connection((os.environ['DB_HOST'], int(os.environ['DB_PORT'])), timeout=2); s.close()" 2>/dev/null; do
    sleep 1
  done
  echo "PostgreSQL is ready."
fi

echo "Applying database migrations..."
python manage.py migrate --noinput

echo "Seeding initial SanoMarket data (idempotent)..."
python manage.py seed_sanomarket

echo "Starting SanoMarket DRF server..."
exec "$@"
