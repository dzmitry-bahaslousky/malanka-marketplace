"""Facts that other modules react to. Written in the caller's transaction, delivered afterwards, at least once."""
import json

LISTENERS = {}  # kind -> [(name, function)]
MAX_ATTEMPTS = 12

def listen(kind, name):
    def register(function):
        LISTENERS.setdefault(kind, []).append((name, function))
        return function
    return register

def record(tx, kind, body):
    row = tx.execute("INSERT INTO journal (kind, body) VALUES (%s, %s) RETURNING id", (kind, json.dumps(body))).fetchone()
    for name, _ in LISTENERS.get(kind, []):
        tx.execute("INSERT INTO journal_delivery (journal_id, listener) VALUES (%s, %s)", (row[0], name))

def deliver_one(db):
    with db.transaction():
        row = db.execute(
            "SELECT d.journal_id, d.listener, d.attempts, j.kind, j.body FROM journal_delivery d JOIN journal j ON j.id = d.journal_id "
            "WHERE d.done_at IS NULL AND d.attempts < %s AND d.next_try_at <= now() "
            "ORDER BY d.journal_id LIMIT 1 FOR UPDATE OF d SKIP LOCKED", (MAX_ATTEMPTS,)).fetchone()
        if row is None:
            return False
        journal_id, listener, attempts, kind, body = row
        try:
            with db.transaction():
                dict(LISTENERS[kind])[listener](db, journal_id, body)
            db.execute("UPDATE journal_delivery SET done_at = now() WHERE journal_id = %s AND listener = %s", (journal_id, listener))
        except Exception:
            db.execute("UPDATE journal_delivery SET attempts = attempts + 1, next_try_at = now() + interval '1 minute' * power(2, attempts) "
                       "WHERE journal_id = %s AND listener = %s", (journal_id, listener))
    return True
