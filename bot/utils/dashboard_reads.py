"""Fresh batched, read-only dashboard projections, evaluated off both loops."""
import os
import sqlite3
from database.runtime import read_snapshots


def module_counts(checks, guild_id):
    paths = {name: name if os.path.exists(name) else 'db/' + name for _, _, name, _, _, _ in checks}
    result = []
    with read_snapshots(paths.values()) as databases:
        for _, _, name, table, condition, _ in checks:
            db = databases[paths[name]]
            count = 0
            if db is not None:
                try:
                    columns = {row[1] for row in db.execute(f'PRAGMA table_info([{table}])')}
                    column = next((key for key in ('guild_id', 'guildId', 'server_id') if key in columns), None)
                    if column:
                        sql = f'SELECT COUNT(*) FROM [{table}] WHERE [{column}]=?'
                        if condition:
                            sql += f' AND ({condition})'
                        count = int(db.execute(sql, (guild_id,)).fetchone()[0])
                except sqlite3.OperationalError:
                    # Absent legacy feature/table/column still means not configured.
                    count = 0
            result.append(count)
    return result


def shift_access(user_id):
    from utils import team_operations, team_update_store, teamlist_store
    paths = (team_operations.DB_PATH, team_update_store.DB_PATH, teamlist_store.DB_PATH)
    with read_snapshots(paths) as databases:
        def rows(path, sql, args=()):
            db = databases[path]
            if db is None:
                return []
            try:
                return list(db.execute(sql, args))
            except sqlite3.OperationalError as error:
                if 'no such table' not in str(error).lower():
                    raise
                return []
        history = {row[0] for row in rows(paths[0], 'SELECT DISTINCT guild_id FROM shift_sessions WHERE user_id=?', (user_id,))}
        roles = {}
        for guild_id, role_id in rows(paths[0], 'SELECT guild_id,role_id FROM shift_roles'):
            roles.setdefault(guild_id, set()).add(int(role_id))
        settings = {row['guild_id']: team_update_store._row_to_settings(row)
                    for row in rows(paths[1], 'SELECT * FROM team_settings')}
        fallback = {gid: {int(value) for value in config.get('team_roles', [])} for gid, config in settings.items()}
        for guild_id, role_id in rows(paths[2], 'SELECT guild_id,role_id FROM teamlist_groups'):
            fallback.setdefault(guild_id, set()).add(int(role_id))
    return history, roles, fallback, settings


def module_switches(guild_id, keys=('verification', 'honeypot', 'supportqueue', 'antinuke', 'automod')):
    from utils import antinuke_store, automod_store, verify_store, honeypot, support_queue
    sources = {'verification': (verify_store.DB_PATH, 'verification_config', bool(verify_store.DEFAULTS['enabled'])),
               'honeypot': (honeypot.DB_PATH, 'honeypot', False),
               'supportqueue': (support_queue.DB_PATH, 'support_queue', False),
               'antinuke': (antinuke_store.DB_PATH, 'antinuke', False), 'automod': (automod_store.DB_PATH, 'automod', False)}
    result = {}
    with read_snapshots([sources[key][0] for key in keys]) as databases:
        for key in keys:
            path, table, default = sources[key]
            db = databases[path]
            row = None
            if db is not None:
                try:
                    row = db.execute(f'SELECT {"status" if key == "antinuke" else "enabled"} FROM [{table}] WHERE guild_id=?', (guild_id,)).fetchone()
                except sqlite3.OperationalError as error:
                    if 'no such table' not in str(error).lower():
                        raise
            result[key] = default if row is None or row[0] is None else bool(row[0])
    return result


def admin_counts(since, now):
    checks = {
        'firewall_blocks': ('db/firewall.db', 'SELECT COUNT(*) FROM firewall_events WHERE created_at >= ? AND blocked = 1', (since,)),
        'premium_new': ('db/premium_membership.db', 'SELECT COUNT(*) FROM premium_purchase_requests WHERE created_at >= ?', (since,)),
        'premium_pending': ('db/premium_membership.db', "SELECT COUNT(*) FROM premium_purchase_requests WHERE status = 'pending'", ()),
        'premium_active': ('db/premium_membership.db', 'SELECT COUNT(*) FROM premium_accounts WHERE revoked = 0 AND (lifetime = 1 OR expires_at > ?)', (now,)),
        'ideas_new': ('db/ideas.db', 'SELECT COUNT(*) FROM ideas WHERE created_at >= ?', (since,)),
        'ideas_open': ('db/ideas.db', "SELECT COUNT(*) FROM ideas WHERE status IN ('open', 'needs_info')", ()),
        'applications_new': ('db/web_apply.db', 'SELECT COUNT(*) FROM web_applications WHERE created_at >= ?', (since,)),
        'applications_open': ('db/web_apply.db', "SELECT COUNT(*) FROM web_applications WHERE status = 'open'", ()),
    }
    result = {}
    with read_snapshots({path for path, _, _ in checks.values()}) as databases:
        for name, (path, query, args) in checks.items():
            db = databases[path]
            if db is None:
                result[name] = 0
                continue
            try:
                result[name] = int(db.execute(query, args).fetchone()[0] or 0)
            except sqlite3.OperationalError as error:
                # An unused legacy feature may have no schema yet. Actual
                # storage failures must never appear as fabricated zero totals.
                if 'no such table' not in str(error).lower() and 'no such column' not in str(error).lower():
                    raise
                result[name] = 0
    return result
