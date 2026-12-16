import json
import re
import threading
import time
import requests
import db
import notify
import scoring
from config import TG_TOKEN
from plans import PLANS
from vinted import Vinted

vc = Vinted()
cache = {}
COLS = ("id,title,brand,size,cond,price,url,photos,seller_id,seller,rating,reviews,descr,est,margin,score,checks,"
        "first_seen,last_seen")


def uplan(u):
    return PLANS.get(u["plan"], PLANS["free"])


def interval(u, s):
    return max(int(s["interval"]), uplan(u)["min_interval"])


def next_for(uid):
    u = db.one("SELECT * FROM users WHERE id=?", (uid,))
    iv = interval(u, db.settings(uid))
    ts = [x["last_scan"] + iv for x in db.q("SELECT last_scan FROM searches WHERE user_id=? AND active=1", (uid,))]
    return min(ts) if ts else time.time() + iv


def shared(query, max_price):
    k = (query.lower(), max_price)
    c = cache.get(k)
    if c and time.time() - c[0] < 25:
        return c[1], False
    items = vc.search(query, max_price)
    if items is not None:
        cache[k] = (time.time(), items)
    return items, True


def candidate(a, price, s):
    m = a["margin"]
    return m is not None and m >= float(s["min_margin"]) and m / price * 100 >= float(s["min_pct"])


def upsert(i, a, now):
    old = db.one("SELECT price FROM listings WHERE id=?", (i["id"],))
    if old is None:
        db.run(f"INSERT OR IGNORE INTO listings({COLS}) VALUES({','.join('?' * 19)})",
               (i["id"], i["title"], i["brand"], i["size"], i["cond"], i["price"], i["url"], json.dumps(i["photos"]),
                i["seller_id"], i["seller"], i["rating"], i["reviews"], i["descr"], a["est"], a["margin"], a["score"],
                json.dumps(a["checks"]), now, now))
        db.run("INSERT INTO history VALUES(?,?,?)", (i["id"], i["price"], now))
        return True, None
    db.run("UPDATE listings SET last_seen=? WHERE id=?", (now, i["id"]))
    if abs(i["price"] - old["price"]) > 0.001:
        db.run("UPDATE listings SET old_price=price, price=?, est=?, margin=?, score=?, checks=? WHERE id=?",
               (i["price"], a["est"], a["margin"], a["score"], json.dumps(a["checks"]), i["id"]))
        db.run("INSERT INTO history VALUES(?,?,?)", (i["id"], i["price"], now))
        return False, old["price"]
    return False, None


def enrich(i, est):
    d = vc.item(i["id"]) if vc.ok() else None
    if not d:
        return None
    i["descr"], i["photos"] = d["descr"], d["photos"] or i["photos"]
    a = scoring.analyse(i, est)
    db.run("UPDATE listings SET descr=?, photos=?, score=?, checks=? WHERE id=?",
           (i["descr"], json.dumps(i["photos"]), a["score"], json.dumps(a["checks"]), i["id"]))
    return a


def notify_drop(i, was, a):
    pct = round((was - i["price"]) / was * 100)
    m = f"\nMarge ~{a['margin']:+.0f} €" if a["margin"] is not None else ""
    for f in db.q("SELECT user_id FROM favs WHERE listing_id=? AND alert=1", (i["id"],)):
        notify.send(f["user_id"], "Baisse de prix", f"{i['title']}\n{was:.0f} € → {i['price']:.0f} € (−{pct} %){m}", i["url"])


def process(se, u, items, s):
    est = scoring.market([i["price"] for i in items])
    now = time.time()
    first = not se["primed"]
    for i in items:
        if i["price"] <= 0:
            continue
        a = scoring.analyse(i, est)
        new, was = upsert(i, a, now)
        if was is not None and i["price"] < was:
            notify_drop(i, was, a)
        if db.one("SELECT 1 x FROM seen WHERE search_id=? AND listing_id=?", (se["id"], i["id"])):
            continue
        db.run("INSERT OR IGNORE INTO seen VALUES(?,?)", (se["id"], i["id"]))
        if first or not candidate(a, i["price"], s):
            continue
        if new:
            a = enrich(i, est) or a
        if a["score"] >= 40:
            notify.send(u["id"], "Bonne affaire",
                        f"{i['title']}\n{i['price']:.0f} € → ~{a['est']:.0f} € · marge +{a['margin']:.0f} € · fiabilité {a['score']}",
                        i["url"])
    if first:
        db.run("UPDATE searches SET primed=1 WHERE id=?", (se["id"],))


def check_follows():
    for r in db.q("SELECT DISTINCT seller_id FROM follows"):
        if not vc.ok():
            return
        sid = r["seller_id"]
        items = vc.wardrobe(sid)
        time.sleep(3)
        if items is None:
            continue
        for f in db.q("SELECT * FROM follows WHERE seller_id=?", (sid,)):
            known = {x["item_id"] for x in db.q("SELECT item_id FROM fseen WHERE user_id=? AND seller_id=?", (f["user_id"], sid))}
            new = [i for i in items if i["id"] not in known]
            for i in new:
                db.run("INSERT OR IGNORE INTO fseen VALUES(?,?,?)", (f["user_id"], sid, i["id"]))
            if not f["primed"]:
                db.run("UPDATE follows SET primed=1 WHERE user_id=? AND seller_id=?", (f["user_id"], sid))
                continue
            if f["alert"]:
                for i in new[:3]:
                    notify.send(f["user_id"], f"Nouvelle annonce de {f['seller'] or 'ce vendeur'}",
                                f"{i['title']}\n{i['price']:.0f} €", i["url"])


def refresh_favs():
    for l in db.q("SELECT DISTINCT l.id, l.est FROM listings l JOIN favs f ON f.listing_id=l.id ORDER BY l.last_seen LIMIT 10"):
        if not vc.ok():
            return
        d = vc.item(l["id"])
        time.sleep(3)
        if not d or d["price"] <= 0:
            continue
        a = scoring.analyse(d, l["est"])
        _, was = upsert(d, a, time.time())
        if was is not None and d["price"] < was:
            notify_drop(d, was, a)


def check_stale():
    now = time.time()
    for u in db.q("SELECT id FROM users"):
        s = db.settings(u["id"])
        if s["stale_on"] != "1":
            continue
        th = int(s["stale_days"])
        for x in db.q("SELECT * FROM items WHERE user_id=? AND status='listed' AND ign=0", (u["id"],)):
            days = int((now - (x["listed_at"] or x["bought_at"])) / 86400)
            if days >= th and now - x["last_alert"] > 86400:
                ask = x["ask"] or x["buy"]
                np_ = round(ask * (0.8 if days >= th * 2 else 0.9))
                notify.send(u["id"], "Article invendu", f"{x['title']} : en ligne depuis {days} j.\n"
                            f"Baisse conseillée : {ask:.0f} € → {np_} €.\nDéjà vendu ? Marque-le vendu dans l'appli.")
                db.run("UPDATE items SET last_alert=? WHERE id=?", (now, x["id"]))


def scan_loop():
    last = {"follows": 0, "favs": 0, "stale": 0}
    while True:
        now = time.time()
        for k in [k for k, v in cache.items() if now - v[0] > 120]:
            cache.pop(k, None)
        users = {u["id"]: u for u in db.q("SELECT * FROM users")}
        for se in db.q("SELECT * FROM searches WHERE active=1 ORDER BY id"):
            u = users.get(se["user_id"])
            if not u:
                continue
            s = db.settings(u["id"])
            if s["scan_on"] != "1" or time.time() - se["last_scan"] < interval(u, s):
                continue
            lim = uplan(u)["searches"]
            if lim is not None and se["id"] not in [x["id"] for x in db.q(
                    "SELECT id FROM searches WHERE user_id=? ORDER BY id LIMIT ?", (u["id"], lim))]:
                continue
            if not vc.ok():
                break
            items, net = shared(se["query"], se["max_price"])
            if items is None:
                break
            db.run("UPDATE searches SET last_scan=? WHERE id=?", (time.time(), se["id"]))
            try:
                process(se, u, items, s)
            except Exception as e:
                print("erreur scan :", e)
            if net:
                time.sleep(3)
        for name, fn, every in (("follows", check_follows, 300), ("favs", refresh_favs, 600), ("stale", check_stale, 3600)):
            if time.time() - last[name] > every:
                last[name] = time.time()
                try:
                    fn()
                except Exception as e:
                    print("erreur", name, ":", e)
        time.sleep(5)


def reply(cid, text):
    requests.post(f"https://api.telegram.org/bot{TG_TOKEN}/sendMessage", json={"chat_id": cid, "text": text}, timeout=10)


def command(u, t):
    cmd, _, arg = t.partition(" ")
    cmd, arg = cmd.split("@")[0].lower(), arg.strip()
    uid = u["id"]
    if cmd == "/ajouter" and arg:
        lim = uplan(u)["searches"]
        if lim is not None and db.one("SELECT COUNT(*) c FROM searches WHERE user_id=?", (uid,))["c"] >= lim:
            return f"Limite de {lim} recherches atteinte pour ton offre."
        parts, price = arg.rsplit(" ", 1), None
        if len(parts) == 2 and re.fullmatch(r"\d+([.,]\d+)?", parts[1]):
            arg, price = parts[0], float(parts[1].replace(",", "."))
        db.run("INSERT INTO searches(user_id,query,max_price) VALUES(?,?,?)", (uid, arg, price))
        return f"Recherche ajoutée : {arg}" + (f" (max {price:.0f} €)" if price else "")
    if cmd == "/liste":
        rows = db.q("SELECT * FROM searches WHERE user_id=?", (uid,))
        return "\n".join(("✅ " if r["active"] else "⏸ ") + r["query"] +
                         (f" · max {r['max_price']:.0f} €" if r["max_price"] else "") for r in rows) or "Aucune recherche."
    if cmd == "/pause":
        db.set_setting(uid, "scan_on", 0)
        return "Scan en pause."
    if cmd == "/reprendre":
        db.set_setting(uid, "scan_on", 1)
        return "Scan relancé."
    if cmd == "/seuil" and arg.isdigit():
        db.set_setting(uid, "min_margin", arg)
        return f"Marge minimale : {arg} €"
    if cmd == "/stats":
        sold = db.q("SELECT buy,sell,fees FROM items WHERE user_id=? AND status='sold'", (uid,))
        return f"{len(sold)} ventes · bénéfice {sum(x['sell'] - x['buy'] - x['fees'] for x in sold):+.0f} €"
    return "Commandes : /ajouter mots [prix max], /liste, /pause, /reprendre, /seuil N, /stats"


def tg_loop():
    off = 0
    while True:
        try:
            r = requests.get(f"https://api.telegram.org/bot{TG_TOKEN}/getUpdates",
                             params={"offset": off, "timeout": 30}, timeout=40).json()
            for up in r.get("result", []):
                off = up["update_id"] + 1
                m = up.get("message") or {}
                t = (m.get("text") or "").strip()
                cid = str((m.get("chat") or {}).get("id", ""))
                if t.startswith("/start"):
                    code = t.partition(" ")[2].strip()
                    row = db.one("SELECT * FROM tgcodes WHERE code=? AND ts>?", (code, time.time() - 3600)) if code else None
                    if row:
                        db.run("UPDATE users SET tg_chat=? WHERE id=?", (cid, row["user_id"]))
                        db.run("DELETE FROM tgcodes WHERE code=?", (code,))
                        reply(cid, "Compte lié. Tu recevras tes alertes ici.")
                    else:
                        reply(cid, "Ouvre l'appli, Réglages, puis « Lier Telegram ».")
                elif t.startswith("/"):
                    u = db.one("SELECT * FROM users WHERE tg_chat=?", (cid,))
                    reply(cid, command(u, t) if u else "Compte non lié. Ouvre l'appli, Réglages, « Lier Telegram ».")
        except Exception as e:
            print("telegram :", e)
            time.sleep(5)


def start():
    threading.Thread(target=scan_loop, daemon=True).start()
    if TG_TOKEN:
        threading.Thread(target=tg_loop, daemon=True).start()