#!/usr/bin/env bash
# Read-only tenant report snapshot → ideacarb_usage.
# Run on the fleet host (sudo -u postgres for tenant SELECTs).
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
ENV_FILE="${ROOT}/.env.local"
LOAD_PY="${SCRIPT_DIR}/load-client-structure.py"

usage() {
  cat <<'EOF'
Usage:
  ./scripts/sync-client-structure.sh

Reads organization id and code from ideacarb_usage.clients.
Queries each ideacarb_<code> database as postgres (read-only SELECT)
and replaces that client's report, scope, and business-unit snapshot.
EOF
}

if [[ "${1:-}" == "-h" || "${1:-}" == "--help" ]]; then
  usage
  exit 0
fi
if [[ $# -gt 0 ]]; then
  echo "Error: unknown option: $1" >&2
  usage
  exit 1
fi

if [[ -f "$ENV_FILE" ]]; then
  set -a
  # shellcheck disable=SC1090
  source "$ENV_FILE"
  set +a
fi

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "Error: DATABASE_URL must be set." >&2
  exit 1
fi
if ! command -v sudo >/dev/null || ! command -v psql >/dev/null; then
  echo "Error: sudo and psql are required." >&2
  exit 1
fi
PYTHON="${ROOT}/api/.venv/bin/python"
if [[ ! -x "$PYTHON" ]]; then
  echo "Error: missing ${PYTHON}" >&2
  exit 1
fi

TENANT_SQL=$(cat <<'SQL'
SELECT json_build_object(
  'reports', COALESCE((
    SELECT json_agg(json_build_object(
      'report_id', r.id,
      'year', r.year,
      'name', r.name,
      'status', COALESCE(r.status, 'draft'),
      'business_unit_id', r.business_unit_id,
      'business_unit_name', bu.name,
      'created_at', r.created_at
    ) ORDER BY r.created_at DESC NULLS LAST, r.name)
    FROM annual_reports r
    JOIN business_units bu ON bu.id = r.business_unit_id
  ), '[]'::json),
  'scopes', COALESCE((
    SELECT json_agg(json_build_object(
      'report_id', report_id,
      'scope', scope,
      'tco2e', tco2e
    ))
    FROM (
      SELECT annual_report_id AS report_id, scope, SUM(co2_equivalent)::text AS tco2e
      FROM annual_emissions
      GROUP BY annual_report_id, scope
    ) totals
  ), '[]'::json),
  'units', COALESCE((
    SELECT json_agg(json_build_object(
      'unit_id', id,
      'name', name,
      'code', code,
      'parent_unit_id', parent_business_unit_id,
      'is_active', COALESCE(is_active, true)
    ) ORDER BY name)
    FROM business_units
  ), '[]'::json),
  'counts', json_build_object(
    'reports', (SELECT COUNT(*) FROM annual_reports),
    'emissions', (SELECT COUNT(*) FROM annual_emissions),
    'emissions_with_data', (
      SELECT COUNT(*) FROM annual_emissions e
      WHERE e.quantity > 0
         OR EXISTS (
           SELECT 1 FROM monthly_emissions_records m
           WHERE m.annual_emission_id = e.id AND m.quantity > 0
         )
    )
  )
)::text;
SQL
)

db_exists() {
  local db_name="$1"
  [[ "$(sudo -u postgres psql -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='${db_name}'" | tr -d '[:space:]')" == "1" ]]
}

client_code_to_db_name() {
  local code="${1//-/_}"
  echo "ideacarb_${code}"
}

failures=0
seen=0
client_list="$(psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -tA -F $'\t' -c "SELECT organization_id::text, code FROM clients ORDER BY code")"

while IFS=$'\t' read -r organization_id code; do
  [[ -z "${organization_id}" || -z "${code}" ]] && continue
  seen=$((seen + 1))
  if [[ ! "$code" =~ ^[A-Za-z0-9_-]+$ ]]; then
    echo "==> ${code} SKIP invalid code" >&2
    failures=$((failures + 1))
    continue
  fi
  db_name="$(client_code_to_db_name "$code")"
  echo "==> ${code} (${db_name})"
  if ! db_exists "$db_name"; then
    echo "    SKIP database not found" >&2
    failures=$((failures + 1))
    continue
  fi
  if ! payload="$(sudo -u postgres psql -d "$db_name" -v ON_ERROR_STOP=1 -tAc "$TENANT_SQL")"; then
    echo "    FAIL read" >&2
    failures=$((failures + 1))
    continue
  fi
  if [[ -z "$payload" ]]; then
    echo "    FAIL empty payload" >&2
    failures=$((failures + 1))
    continue
  fi
  if ! printf '%s' "$payload" | DATABASE_URL="$DATABASE_URL" "$PYTHON" "$LOAD_PY" "$organization_id"; then
    echo "    FAIL load" >&2
    failures=$((failures + 1))
    continue
  fi
done <<< "$client_list"

echo
if (( seen == 0 )); then
  echo "No clients to sync."
  exit 0
fi
if (( failures > 0 )); then
  echo "Finished with ${failures} skip(s) or failure(s)." >&2
  exit 1
fi
echo "Structure sync completed for ${seen} client(s)."
