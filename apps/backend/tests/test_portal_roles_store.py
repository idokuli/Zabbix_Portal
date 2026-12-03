"""Portal_Roles.py — SQL helpers, with the connection mocked."""

import os

os.environ.setdefault("SECRET_KEY", "test-secret")
os.environ.setdefault("DATABASE_URL", "postgresql://test:test@localhost/test")

from unittest.mock import MagicMock, patch

import pytest


@pytest.fixture
def mc():
    cur = MagicMock()
    conn = MagicMock()
    conn.cursor.return_value.__enter__ = MagicMock(return_value=cur)
    conn.cursor.return_value.__exit__ = MagicMock(return_value=False)
    return conn, cur


def _patch(conn):
    return patch("Portal_Roles.get_conn", return_value=conn)


def test_create_role_reports_whether_a_row_was_inserted(mc):
    import Portal_Roles as pr

    conn, cur = mc
    cur.rowcount = 1
    with _patch(conn):
        assert pr.create_role("k", "K", "", ["hosts.create"], 2) is True
    cur.rowcount = 0  # ON CONFLICT DO NOTHING hit
    with _patch(conn):
        assert pr.create_role("k", "K", "", [], None) is False


def test_create_update_delete_roll_back_and_return_false_on_error(mc):
    import Portal_Roles as pr

    conn, cur = mc
    cur.execute.side_effect = RuntimeError("db")
    with _patch(conn):
        assert pr.create_role("k", "K", "", [], None) is False
        assert pr.update_role("k", "K", "", []) is False
        assert pr.delete_role("k") is False
    assert conn.rollback.call_count == 3


def test_update_and_delete_report_rows_changed(mc):
    import Portal_Roles as pr

    conn, cur = mc
    cur.rowcount = 1
    with _patch(conn):
        assert pr.update_role("k", "K", "d", ["hosts.create"]) is True
        assert pr.delete_role("k") is True
    cur.rowcount = 0
    with _patch(conn):
        assert pr.update_role("k", "K", "d", []) is False
        assert pr.delete_role("k") is False


def test_assignment_counts_merges_users_and_teams(mc):
    import Portal_Roles as pr

    conn, cur = mc
    cur.fetchall.side_effect = [
        [{"role": "junior", "n": 3}, {"role": "operator", "n": 5}],
        [{"role": "junior", "n": 1}],
    ]
    with _patch(conn):
        counts = pr.assignment_counts()
    assert counts["junior"] == {"users": 3, "teams": 1}
    assert counts["operator"] == {"users": 5, "teams": 0}


def test_list_roles_and_get_role(mc):
    import Portal_Roles as pr

    conn, cur = mc
    cur.fetchall.return_value = [{"key": "a", "permissions": []}, {"key": "b", "permissions": []}]
    with _patch(conn):
        assert [r["key"] for r in pr.list_roles()] == ["a", "b"]
        assert pr.get_role("b")["key"] == "b"
        assert pr.get_role("zzz") is None
