import sqlite3
from config import DB_PATH

SCHEMA = """
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT UNIQUE, name TEXT, pw TEXT, google_sub TEXT,
  plan TEXT DEFAULT 'free', stripe_customer TEXT, tg_chat TEXT, created REAL);
CREATE TABLE IF NOT EXISTS searches(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, query TEXT NOT NULL, max_price REAL,
  active INTEGER DEFAULT 1, last_scan REAL DEFAULT 0, primed INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS listings(id INTEGER PRIMARY KEY, title TEXT, brand TEXT, size TEXT, cond TEXT, price REAL, old_price REAL,
  url TEXT, photos TEXT, seller_id INTEGER, seller TEXT, rating REAL, reviews INTEGER, descr TEXT, est REAL, margin REAL,
  score INTEGER, checks TEXT, first_seen REAL, last_seen REAL);
CREATE TABLE IF NOT EXISTS history(listing_id INTEGER, price REAL, ts REAL);
CREATE TABLE IF NOT EXISTS seen(search_id INTEGER, listing_id INTEGER, PRIMARY KEY(search_id, listing_id));
CREATE TABLE IF NOT EXISTS favs(user_id INTEGER, listing_id INTEGER, saved_price REAL, alert INTEGER DEFAULT 1,
  PRIMARY KEY(user_id, listing_id));
CREATE TABLE IF NOT EXISTS follows(user_id INTEGER, seller_id INTEGER, seller TEXT, alert INTEGER DEFAULT 1,
  primed INTEGER DEFAULT 0, PRIMARY KEY(user_id, seller_id));
CREATE TABLE IF NOT EXISTS fseen(user_id INTEGER, seller_id INTEGER, item_id INTEGER, PRIMARY KEY(user_id, seller_id, item_id));
CREATE TABLE IF NOT EXISTS items(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, title TEXT, size TEXT, buy REAL, ask REAL,
  sell REAL, fees REAL DEFAULT 4, status TEXT DEFAULT 'listed', bought_at REAL, listed_at REAL, sold_at REAL,
  ign INTEGER DEFAULT 0, last_alert REAL DEFAULT 0);
CREATE TABLE IF NOT EXISTS settings(user_id INTEGER, key TEXT, value TEXT, PRIMARY KEY(user_id, key));
CREATE TABLE IF NOT EXISTS push(endpoint TEXT PRIMARY KEY, user_id INTEGER, data TEXT);
CREATE TABLE IF NOT EXISTS tgcodes(code TEXT PRIMARY KEY, user_id INTEGER, ts REAL);
CREATE INDEX IF NOT EXISTS i_searches_user ON searches(user_id);
"""
DEFAULTS = {"interval": "60", "min_margin": "10", "min_pct": "30", "stale_days": "14", "stale_on": "1",
            "tg_on": "1", "push_on": "1", "scan_on": "1"}


def _c():
    c = sqlite3.connect(DB_PATH, timeout=10)
    c.row_factory = sqlite3.Row
    return c


def q(sql, args=()):
    c = _c()
    try:
        return [dict(r) for r in c.execute(sql, args).fetchall()]
    finally:
        c.close()


def one(sql, args=()):
    r = q(sql, args)
    return r[0] if r else None


def run(sql, args=()):
    c = _c()
    try:
        cur = c.execute(sql, args)
        c.commit()
        return cur.lastrowid
    finally:
        c.close()


def settings(uid):
    return {**DEFAULTS, **{r["key"]: r["value"] for r in q("SELECT key,value FROM settings WHERE user_id=?", (uid,))}}


def set_setting(uid, k, v):
    run("INSERT INTO settings VALUES(?,?,?) ON CONFLICT(user_id,key) DO UPDATE SET value=excluded.value", (uid, k, str(v)))


def init():
    c = _c()
    c.execute("PRAGMA journal_mode=WAL")
    c.executescript(SCHEMA)
    c.commit()
    c.close()