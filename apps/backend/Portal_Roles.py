"""Custom (non built-in) portal roles. A role is a name plus a set of permission keys from
`permissions.PERMISSIONS`; built-in roles live in code and never appear here."""

import logging

from Database import get_conn

logger = logging.getLogger(__name__)


def list_roles() -> list[dict]:
    conn = get_conn()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """SELECT r.key, r.name, r.description, r.permissions, r.created_by,
                          u.username AS created_by_name
                   FROM portal_roles r
                   LEFT JOIN team_users u ON u.id = r.created_by
                   ORDER BY LOWER(r.name)"""
            )
            return [dict(r) for r in cur.fetchall()]
    finally:
        conn.close()


def get_role(key: str) -> dict | None:
    for r in list_roles():
        if r["key"] == key:
            return r
    return None


def create_role(
    key: str, name: str, description: str, permissions: list[str], created_by: int | None
) -> bool:
    conn = get_conn()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """INSERT INTO portal_roles (key, name, description, permissions, created_by)
                   VALUES (%s, %s, %s, %s, %s) ON CONFLICT (key) DO NOTHING""",
                (key, name, description, permissions, created_by),
            )
            created = cur.rowcount > 0
        conn.commit()
        return created
    except Exception:
        conn.rollback()
        logger.exception("create_role(%r) failed", key)
        return False
    finally:
        conn.close()


def update_role(key: str, name: str, description: str, permissions: list[str]) -> bool:
    conn = get_conn()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "UPDATE portal_roles SET name = %s, description = %s, permissions = %s WHERE key = %s",
                (name, description, permissions, key),
            )
            updated = cur.rowcount > 0
        conn.commit()
        return updated
    except Exception:
        conn.rollback()
        logger.exception("update_role(%r) failed", key)
        return False
    finally:
        conn.close()


def delete_role(key: str) -> bool:
    conn = get_conn()
    try:
        with conn.cursor() as cur:
            cur.execute("DELETE FROM portal_roles WHERE key = %s", (key,))
            deleted = cur.rowcount > 0
        conn.commit()
        return deleted
    except Exception:
        conn.rollback()
        logger.exception("delete_role(%r) failed", key)
        return False
    finally:
        conn.close()


def assignment_counts() -> dict[str, dict[str, int]]:
    """{role key: {"users": n, "teams": n}} for every role name used on a user or a team."""
    conn = get_conn()
    try:
        out: dict[str, dict[str, int]] = {}
        with conn.cursor() as cur:
            cur.execute("SELECT unnest(roles) AS role, COUNT(*) AS n FROM team_users GROUP BY 1")
            for r in cur.fetchall():
                out.setdefault(r["role"], {"users": 0, "teams": 0})["users"] = int(r["n"])
            cur.execute("SELECT unnest(roles) AS role, COUNT(*) AS n FROM teams GROUP BY 1")
            for r in cur.fetchall():
                out.setdefault(r["role"], {"users": 0, "teams": 0})["teams"] = int(r["n"])
        return out
    finally:
        conn.close()
