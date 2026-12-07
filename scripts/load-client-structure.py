#!/usr/bin/env python3
"""Replace one client's report snapshot in ideacarb_usage."""

from __future__ import annotations

import json
import os
import sys
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation
from uuid import UUID

import psycopg


def as_uuid(value: object) -> str | None:
    if value is None or value == "":
        return None
    return str(UUID(str(value)))


def report_created(value: object) -> datetime | None:
    if value is None or value == "":
        return None
    parsed = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed


def reports(rows: object) -> list[tuple]:
    if not isinstance(rows, list):
        return []
    loaded: list[tuple] = []
    for row in rows:
        if not isinstance(row, dict):
            continue
        try:
            loaded.append(
                (
                    as_uuid(row.get("report_id")),
                    int(row["year"]),
                    str(row.get("name") or "").strip(),
                    str(row.get("status") or "draft").strip() or "draft",
                    as_uuid(row.get("business_unit_id")),
                    str(row.get("business_unit_name") or "").strip(),
                    report_created(row.get("created_at")),
                )
            )
        except (KeyError, TypeError, ValueError):
            continue
    return [row for row in loaded if row[0] and row[2] and row[4] and row[5]]


def scopes(rows: object) -> list[tuple]:
    if not isinstance(rows, list):
        return []
    loaded: list[tuple] = []
    for row in rows:
        if not isinstance(row, dict):
            continue
        try:
            scope = int(row["scope"])
            tco2e = Decimal(str(row["tco2e"]))
            report_id = as_uuid(row.get("report_id"))
        except (KeyError, TypeError, ValueError, InvalidOperation):
            continue
        if report_id and scope in {1, 2, 3, 4}:
            loaded.append((report_id, scope, tco2e))
    return loaded


def units(rows: object) -> list[tuple]:
    if not isinstance(rows, list):
        return []
    loaded: list[tuple] = []
    for row in rows:
        if not isinstance(row, dict):
            continue
        try:
            unit_id = as_uuid(row.get("unit_id"))
            parent = as_uuid(row.get("parent_unit_id"))
            name = str(row.get("name") or "").strip()
        except (TypeError, ValueError):
            continue
        if not unit_id or not name or parent == unit_id:
            continue
        code = row.get("code")
        code_text = str(code).strip() if code else None
        loaded.append((unit_id, name, code_text or None, parent, bool(row.get("is_active", True))))
    return loaded


def counts(raw: object) -> tuple[int, int, int]:
    if not isinstance(raw, dict):
        return 0, 0, 0

    def number(key: str) -> int:
        try:
            value = int(raw.get(key) or 0)
        except (TypeError, ValueError):
            return 0
        return max(value, 0)

    emissions = number("emissions")
    with_data = min(number("emissions_with_data"), emissions)
    return number("reports"), emissions, with_data


def replace(conn, organization_id: str, payload: dict) -> None:
    synced_at = datetime.now(timezone.utc)
    report_rows = reports(payload.get("reports"))
    scope_rows = scopes(payload.get("scopes"))
    unit_rows = units(payload.get("units"))
    report_count, emission_count, emission_with_data_count = counts(payload.get("counts"))
    known_units = {row[0] for row in unit_rows}
    unit_rows = [
        (unit_id, name, code, parent if parent in known_units else None, active)
        for unit_id, name, code, parent, active in unit_rows
    ]
    with conn.transaction():
        conn.execute("DELETE FROM client_scope_totals WHERE organization_id = %s", (organization_id,))
        conn.execute("DELETE FROM client_reports WHERE organization_id = %s", (organization_id,))
        conn.execute("DELETE FROM client_business_units WHERE organization_id = %s", (organization_id,))
        conn.execute("DELETE FROM client_structure_counts WHERE organization_id = %s", (organization_id,))
        conn.execute(
            """
            INSERT INTO client_structure_counts (
              organization_id, report_count, emission_count, emission_with_data_count, synced_at
            ) VALUES (%s, %s, %s, %s, %s)
            """,
            (organization_id, report_count, emission_count, emission_with_data_count, synced_at),
        )
        with conn.cursor() as cur:
            if unit_rows:
                cur.executemany(
                    """
                    INSERT INTO client_business_units (
                      organization_id, unit_id, name, code, parent_unit_id, is_active
                    ) VALUES (%s, %s, %s, %s, %s, %s)
                    """,
                    [(organization_id, *row) for row in unit_rows],
                )
            if report_rows:
                cur.executemany(
                    """
                    INSERT INTO client_reports (
                      organization_id, report_id, year, name, status,
                      business_unit_id, business_unit_name, created_at, synced_at
                    ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
                    """,
                    [(organization_id, *row, synced_at) for row in report_rows],
                )
            if scope_rows:
                cur.executemany(
                    """
                    INSERT INTO client_scope_totals (organization_id, report_id, scope, tco2e)
                    VALUES (%s, %s, %s, %s)
                    """,
                    [(organization_id, *row) for row in scope_rows],
                )


def main() -> int:
    if len(sys.argv) != 2:
        print("usage: load-client-structure.py <organization_id>", file=sys.stderr)
        return 1
    organization_id = str(UUID(sys.argv[1]))
    payload = json.load(sys.stdin)
    if not isinstance(payload, dict):
        print("payload must be an object", file=sys.stderr)
        return 1
    url = os.environ.get("DATABASE_URL", "").strip()
    if not url:
        print("DATABASE_URL is required", file=sys.stderr)
        return 1
    with psycopg.connect(url) as conn:
        replace(conn, organization_id, payload)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
