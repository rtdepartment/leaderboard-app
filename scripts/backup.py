#!/usr/bin/env python3
"""Saves a copy of every Strikers table to ~/backups/strikers/YYYY-MM-DD.json.

Runs every night (Hermes cron job "strikers-backup"). Prints nothing when all is
well, so it only sends a message when a table lost rows; a failure exits non-zero.
Keeps 90 days, plus the first backup of every month.

  backup.py                 make today's backup
  backup.py --sql FILE      print SQL that puts the rows of a backup back
"""
import datetime
import json
import os
import sys
import urllib.request
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
OUT = Path(os.environ.get("STRIKERS_BACKUP_DIR", Path.home() / "backups" / "strikers"))
# Parents before children, so a restore never points at a missing row.
TABLES = {
    "seasons": "id", "players": "id", "games": "id", "game_players": "id",
    "game_plans": "id", "player_estimates": "player_id", "motm_votes": "id",
}
KEEP_DAYS = 90
PAGE = 1000


def read_env():
    env = {}
    for line in (REPO / ".env.local").read_text().splitlines():
        if "=" in line and not line.startswith("#"):
            key, value = line.split("=", 1)
            env[key] = value.strip().strip('"')
    return env


def fetch(env, table, key):
    rows = []
    while True:
        url = f"{env['NEXT_PUBLIC_SUPABASE_URL']}/rest/v1/{table}?select=*&order={key}&limit={PAGE}&offset={len(rows)}"
        request = urllib.request.Request(url, headers={"apikey": env["SUPABASE_SECRET_KEY"], "User-Agent": "strikers-backup"})
        with urllib.request.urlopen(request, timeout=30) as response:
            page = json.load(response)
        rows += page
        if len(page) < PAGE:
            return rows


def daily_files():
    return sorted(p for p in OUT.glob("????-??-??.json"))


def backup():
    env = read_env()
    data = {table: fetch(env, table, key) for table, key in TABLES.items()}
    if not data["games"] or not data["players"]:
        sys.exit("Strikers backup stopped: the database returned no games or no players.")

    OUT.mkdir(parents=True, exist_ok=True)
    OUT.chmod(0o700)
    today = datetime.date.today().isoformat()
    earlier = [p for p in daily_files() if p.stem < today]
    if earlier:
        old = json.loads(earlier[-1].read_text())
        lost = [f"{t}: {len(old[t])} -> {len(data[t])}" for t in ("seasons", "players", "games", "game_players")
                if len(data[t]) < len(old.get(t, []))]
        if lost:
            print(f"Strikers backup: rows disappeared since {earlier[-1].stem} ({', '.join(lost)}). "
                  f"If nobody removed them on purpose, restore from {earlier[-1]}.")

    target = OUT / f"{today}.json"
    temp = target.with_suffix(".tmp")
    temp.write_text(json.dumps(data, ensure_ascii=False, indent=1))
    temp.chmod(0o600)
    temp.replace(target)

    cutoff = (datetime.date.today() - datetime.timedelta(days=KEEP_DAYS)).isoformat()
    months = set()
    for path in daily_files():
        first_of_month = path.stem[:7] not in months
        months.add(path.stem[:7])
        if path.stem < cutoff and not first_of_month:
            path.unlink()


def literal(value):
    if value is None:
        return "null"
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, (int, float)):
        return str(value)
    if isinstance(value, list):
        return "'{" + ",".join(str(int(v)) for v in value) + "}'"
    return "'" + str(value).replace("'", "''") + "'"


def restore_sql(path):
    """Puts missing rows back and resets changed ones. Never deletes anything."""
    data = json.loads(Path(path).read_text())
    print("begin;")
    for table, key in TABLES.items():
        for row in data.get(table, []):
            cols = list(row)
            changes = ", ".join(f"{c} = excluded.{c}" for c in cols if c != key)
            identity = " overriding system value" if table in ("game_plans", "motm_votes") else ""
            print(f"insert into public.{table} ({', '.join(cols)}){identity} values "
                  f"({', '.join(literal(row[c]) for c in cols)}) on conflict ({key}) do update set {changes};")
        if key == "id" and data.get(table):
            print(f"select setval(pg_get_serial_sequence('public.{table}', 'id'), (select max(id) from public.{table}));")
    print("commit;")


if __name__ == "__main__":
    if len(sys.argv) == 3 and sys.argv[1] == "--sql":
        restore_sql(sys.argv[2])
    elif len(sys.argv) == 1:
        backup()
    else:
        sys.exit(__doc__)
