import csv
import io
import json
import re
import secrets
import time
from fastapi import FastAPI, Depends, HTTPException, Request, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
import auth
import billing
import db
import notify
import scoring
import worker
from config import GOOGLE_CLIENT_ID, TG_TOKEN, TG_BOT, VAPID_PRIVATE, VAPID_PUBLIC
from plans import PLANS, FEATURES, plan_of

app = FastAPI()


def me(request: Request):
    uid = auth.read_token(request.cookies.get("s", ""))
    u = db.one("SELECT * FROM users WHERE id=?", (uid,)) if uid else None
    if not u:
        raise HTTPException(401, "Non connecté")
    return u


U = Depends(me)


def need(ok, msg):
    if not ok:
        raise HTTPException(402, msg)


class SignupIn(BaseModel): email: str; password: str; name: str = ""
class LoginIn(BaseModel): email: str; password: str
class GoogleIn(BaseModel): credential: str
class FavIn(BaseModel): fav: bool
class AlertIn(BaseModel): alert: bool
class FollowIn(BaseModel): follow: bool; seller: str = ""
class SearchIn(BaseModel): query: str; max_price: float | None = None
class ActiveIn(BaseModel): active: bool
class ItemIn(BaseModel): title: str; size: str = ""; buy: float; ask: float | None = None
class SoldIn(BaseModel): price: float
class AskIn(BaseModel): ask: float
class SetIn(BaseModel): values: dict
class UrlIn(BaseModel): url: str
class PlanIn(BaseModel): plan: str; period: str = "m"


@app.on_event("startup")
def startup():
    db.init()
    worker.start()


def open_session(request, res, uid):
    res.set_cookie("s", auth.make_token(uid), httponly=True, samesite="lax", max_age=30 * 86400,
                   secure=request.headers.get("x-forwarded-proto") == "https")


@app.get("/api/public")
def public():
    return {"google_client_id": GOOGLE_CLIENT_ID}


@app.post("/api/signup")
def signup(b: SignupIn, request: Request, res: Response):
    email = b.email.strip().lower()
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
        raise HTTPException(400, "Email invalide")
    if len(b.password) < 8:
        raise HTTPException(400, "Mot de passe : 8 caractères minimum")
    if db.one("SELECT 1 x FROM users WHERE email=?", (email,)):
        raise HTTPException(409, "Un compte existe déjà avec cet email")
    uid = db.run("INSERT INTO users(email,name,pw,created) VALUES(?,?,?,?)",
                 (email, b.name.strip() or email.split("@")[0], auth.hash_pw(b.password), time.time()))
    open_session(request, res, uid)
    return {"ok": True}


@app.post("/api/login")
def login(b: LoginIn, request: Request, res: Response):
    u = db.one("SELECT * FROM users WHERE email=?", (b.email.strip().lower(),))
    if not u or not u["pw"] or not auth.check_pw(b.password, u["pw"]):
        time.sleep(1)
        raise HTTPException(401, "Email ou mot de passe incorrect")
    open_session(request, res, u["id"])
    return {"ok": True}


@app.post("/api/login/google")
def login_google(b: GoogleIn, request: Request, res: Response):
    if not GOOGLE_CLIENT_ID:
        raise HTTPException(400, "Connexion Google non configurée")
    from google.oauth2 import id_token
    from google.auth.transport import requests as greq
    try:
        info = id_token.verify_oauth2_token(b.credential, greq.Request(), GOOGLE_CLIENT_ID)
    except Exception:
        raise HTTPException(401, "Connexion Google refusée")
    if not info.get("email_verified"):
        raise HTTPException(401, "Email Google non vérifié")
    email = info["email"].lower()
    u = db.one("SELECT * FROM users WHERE email=?", (email,))
    if u:
        db.run("UPDATE users SET google_sub=? WHERE id=?", (info["sub"], u["id"]))
        uid = u["id"]
    else:
        uid = db.run("INSERT INTO users(email,name,google_sub,created) VALUES(?,?,?,?)",
                     (email, info.get("given_name") or email.split("@")[0], info["sub"], time.time()))
    open_session(request, res, uid)
    return {"ok": True}


@app.post("/api/logout")
def logout(res: Response):
    res.delete_cookie("s")
    return {"ok": True}


@app.get("/api/me")
def whoami(u=U):
    p = plan_of(u)
    return {"id": u["id"], "email": u["email"], "name": u["name"], "plan": u["plan"], "plan_name": p["name"],
            "tg_linked": bool(u["tg_chat"]), "paid": bool(u["stripe_customer"]),
            "limits": {k: p[k] for k in ("searches", "min_interval", "favs", "sellers", "items", "tg", "drops", "chart", "csv")}}


@app.get("/api/plans")
def plans():
    return [{"id": k, "name": v["name"], "tag": v["tag"], "m": v["m"], "y": v["y"], "popular": v.get("popular", False),
             "features": FEATURES[k]} for k, v in PLANS.items()]


def shape(r, light=True):
    r["photos"] = json.loads(r["photos"] or "[]")
    r["checks"] = json.loads(r["checks"] or "[]")
    r["fav"] = bool(r.get("fav"))
    p, o, m = r["price"], r["old_price"], r["margin"]
    r["kind"] = "drop" if o and p < o else "top" if m and p and m / p >= 0.4 else "ok"
    if light:
        r["photos"] = r["photos"][:1]
        r.pop("checks")
        r.pop("descr")
    return r


FAVJOIN = ("SELECT l.*, (f.listing_id IS NOT NULL) AS fav, f.alert AS favalert, f.saved_price AS saved FROM listings l "
           "LEFT JOIN favs f ON f.listing_id=l.id AND f.user_id=:u ")


@app.get("/api/deals")
def deals(f: str = "all", u=U):
    if f == "fav":
        rows = db.q(FAVJOIN + "WHERE f.listing_id IS NOT NULL ORDER BY l.first_seen DESC", {"u": u["id"]})
    else:
        rows = db.q(FAVJOIN + "WHERE l.margin IS NOT NULL AND l.margin>0 AND l.id IN (SELECT listing_id FROM seen WHERE "
                    "search_id IN (SELECT id FROM searches WHERE user_id=:u)) ORDER BY l.first_seen DESC LIMIT 120",
                    {"u": u["id"]})
    out = [shape(r) for r in rows]
    return [r for r in out if r["kind"] == f] if f in ("top", "drop") else out


@app.get("/api/deals/{lid}")
def deal(lid: int, u=U):
    r = db.one(FAVJOIN + "WHERE l.id=:l", {"u": u["id"], "l": lid})
    if not r:
        raise HTTPException(404, "Annonce introuvable")
    r = shape(r, light=False)
    ok = plan_of(u)["chart"]
    r["chart_ok"] = ok
    r["history"] = db.q("SELECT price,ts FROM history WHERE listing_id=? ORDER BY ts", (lid,)) if ok else []
    r["seller_followed"] = bool(r["seller_id"] and db.one("SELECT 1 x FROM follows WHERE user_id=? AND seller_id=?",
                                                          (u["id"], r["seller_id"])))
    return r


def can_alert(u):
    d = plan_of(u)["drops"]
    return d is None or (d > 0 and db.one("SELECT COUNT(*) c FROM favs WHERE user_id=? AND alert=1", (u["id"],))["c"] < d)


@app.patch("/api/deals/{lid}/fav")
def fav(lid: int, b: FavIn, u=U):
    if b.fav:
        have = db.one("SELECT 1 x FROM favs WHERE user_id=? AND listing_id=?", (u["id"], lid))
        lim = plan_of(u)["favs"]
        need(have or lim is None or db.one("SELECT COUNT(*) c FROM favs WHERE user_id=?", (u["id"],))["c"] < lim,
             f"Limite de {lim} favoris atteinte. Passe à l'offre supérieure.")
        l = db.one("SELECT price FROM listings WHERE id=?", (lid,))
        if not l:
            raise HTTPException(404, "Annonce introuvable")
        alert = int(can_alert(u))
        db.run("INSERT OR REPLACE INTO favs VALUES(?,?,?,?)", (u["id"], lid, l["price"], alert))
        return {"ok": True, "alert": alert}
    db.run("DELETE FROM favs WHERE user_id=? AND listing_id=?", (u["id"], lid))
    return {"ok": True}


@app.patch("/api/deals/{lid}/alert")
def fav_alert(lid: int, b: AlertIn, u=U):
    if b.alert:
        need(can_alert(u), "Les alertes de baisse de prix sont limitées ou réservées aux offres payantes.")
    db.run("UPDATE favs SET alert=? WHERE user_id=? AND listing_id=?", (int(b.alert), u["id"], lid))
    return {"ok": True}


@app.get("/api/sellers")
def sellers(u=U):
    return db.q("SELECT f.seller_id, f.seller, f.alert, (SELECT rating FROM listings WHERE seller_id=f.seller_id LIMIT 1) AS rating, "
                "(SELECT reviews FROM listings WHERE seller_id=f.seller_id LIMIT 1) AS reviews FROM follows f WHERE f.user_id=?",
                (u["id"],))


@app.post("/api/sellers/{sid}/follow")
def follow(sid: int, b: FollowIn, u=U):
    if b.follow:
        have = db.one("SELECT 1 x FROM follows WHERE user_id=? AND seller_id=?", (u["id"], sid))
        lim = plan_of(u)["sellers"]
        need(have or lim is None or db.one("SELECT COUNT(*) c FROM follows WHERE user_id=?", (u["id"],))["c"] < lim,
             f"Limite de {lim} vendeur(s) suivi(s) atteinte. Passe à l'offre supérieure.")
        db.run("INSERT OR IGNORE INTO follows(user_id,seller_id,seller) VALUES(?,?,?)", (u["id"], sid, b.seller))
    else:
        db.run("DELETE FROM follows WHERE user_id=? AND seller_id=?", (u["id"], sid))
    return {"ok": True}


@app.patch("/api/sellers/{sid}/alert")
def seller_alert(sid: int, b: AlertIn, u=U):
    db.run("UPDATE follows SET alert=? WHERE user_id=? AND seller_id=?", (int(b.alert), u["id"], sid))
    return {"ok": True}


@app.get("/api/searches")
def searches(u=U):
    return db.q("SELECT * FROM searches WHERE user_id=? ORDER BY id", (u["id"],))


@app.post("/api/searches")
def add_search(b: SearchIn, u=U):
    if not b.query.strip():
        raise HTTPException(400, "Mot-clé vide")
    lim = plan_of(u)["searches"]
    need(lim is None or db.one("SELECT COUNT(*) c FROM searches WHERE user_id=?", (u["id"],))["c"] < lim,
         f"Limite de {lim} recherches atteinte. Passe à l'offre supérieure.")
    return {"id": db.run("INSERT INTO searches(user_id,query,max_price) VALUES(?,?,?)", (u["id"], b.query.strip(), b.max_price))}


@app.patch("/api/searches/{sid}")
def toggle_search(sid: int, b: ActiveIn, u=U):
    db.run("UPDATE searches SET active=? WHERE id=? AND user_id=?", (int(b.active), sid, u["id"]))
    return {"ok": True}


@app.delete("/api/searches/{sid}")
def del_search(sid: int, u=U):
    db.run("DELETE FROM searches WHERE id=? AND user_id=?", (sid, u["id"]))
    return {"ok": True}


def item_row(x, s):
    now = time.time()
    end = x["sold_at"] if x["status"] == "sold" else now
    x["days"] = int((end - (x["listed_at"] or x["bought_at"])) / 86400)
    x["profit"] = round(x["sell"] - x["buy"] - x["fees"], 2) if x["status"] == "sold" else None
    x["stale"] = x["status"] == "listed" and s["stale_on"] == "1" and x["days"] >= int(s["stale_days"]) and not x["ign"]
    return x


@app.get("/api/items")
def items(u=U):
    s = db.settings(u["id"])
    return [item_row(x, s) for x in db.q("SELECT * FROM items WHERE user_id=? ORDER BY id DESC", (u["id"],))]


@app.post("/api/items")
def add_item(b: ItemIn, u=U):
    lim = plan_of(u)["items"]
    need(lim is None or db.one("SELECT COUNT(*) c FROM items WHERE user_id=?", (u["id"],))["c"] < lim,
         f"Limite de {lim} articles atteinte. Passe à l'offre supérieure.")
    now = time.time()
    return {"id": db.run("INSERT INTO items(user_id,title,size,buy,ask,bought_at,listed_at) VALUES(?,?,?,?,?,?,?)",
                         (u["id"], b.title.strip(), b.size.strip(), b.buy, b.ask, now, now))}


@app.post("/api/items/{iid}/sold")
def sold(iid: int, b: SoldIn, u=U):
    db.run("UPDATE items SET status='sold', sell=?, sold_at=? WHERE id=? AND user_id=?", (b.price, time.time(), iid, u["id"]))
    return {"ok": True}


@app.patch("/api/items/{iid}/ask")
def new_ask(iid: int, b: AskIn, u=U):
    db.run("UPDATE items SET ask=?, listed_at=?, last_alert=0 WHERE id=? AND user_id=?", (b.ask, time.time(), iid, u["id"]))
    return {"ok": True}


@app.patch("/api/items/{iid}/ignore")
def ignore(iid: int, u=U):
    db.run("UPDATE items SET ign=1 WHERE id=? AND user_id=?", (iid, u["id"]))
    return {"ok": True}


@app.delete("/api/items/{iid}")
def del_item(iid: int, u=U):
    db.run("DELETE FROM items WHERE id=? AND user_id=?", (iid, u["id"]))
    return {"ok": True}


@app.get("/api/export.csv")
def export(u=U):
    need(plan_of(u)["csv"], "L'export CSV est réservé aux offres Pro et Elite.")
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["article", "taille", "achat", "prix_affiche", "vente", "frais", "benefice", "statut"])
    for x in db.q("SELECT * FROM items WHERE user_id=? ORDER BY id", (u["id"],)):
        pr = round(x["sell"] - x["buy"] - x["fees"], 2) if x["status"] == "sold" else ""
        w.writerow([x["title"], x["size"], x["buy"], x["ask"] or "", x["sell"] or "", x["fees"], pr, x["status"]])
    return Response(buf.getvalue(), media_type="text/csv", headers={"Content-Disposition": "attachment; filename=ventes.csv"})


@app.get("/api/stats")
def stats(u=U):
    rows = db.q("SELECT * FROM items WHERE user_id=? AND status='sold' ORDER BY sold_at", (u["id"],))
    inv = db.one("SELECT COALESCE(SUM(buy),0) s FROM items WHERE user_id=?", (u["id"],))["s"]
    return {"sales": [{"title": x["title"], "sell": x["sell"], "profit": round(x["sell"] - x["buy"] - x["fees"], 2),
                       "ts": x["sold_at"]} for x in rows], "invested": inv}


@app.get("/api/settings")
def get_set(u=U):
    return db.settings(u["id"])


@app.put("/api/settings")
def put_set(b: SetIn, u=U):
    p = plan_of(u)
    for k, v in b.values.items():
        if k not in db.DEFAULTS:
            continue
        try:
            if k == "interval":
                v = max(p["min_interval"], int(float(v)))
            elif k in ("min_margin", "min_pct", "stale_days"):
                v = int(float(v))
        except ValueError:
            raise HTTPException(400, "Valeur invalide")
        if k == "tg_on" and not p["tg"]:
            v = 0
        db.set_setting(u["id"], k, v)
    return db.settings(u["id"])


@app.get("/api/status")
def status(u=U):
    return {"next": worker.next_for(u["id"]), "blocked": worker.vc.blocked_until > time.time(),
            "push": bool(VAPID_PRIVATE and VAPID_PUBLIC)}


@app.get("/api/push/key")
def push_key(u=U):
    return {"key": VAPID_PUBLIC}


@app.post("/api/push/subscribe")
def push_sub(sub: dict, u=U):
    db.run("INSERT OR REPLACE INTO push VALUES(?,?,?)", (sub["endpoint"], u["id"], json.dumps(sub)))
    return {"ok": True}


@app.post("/api/telegram/link")
def tg_link(u=U):
    need(plan_of(u)["tg"], "Telegram est disponible à partir de l'offre Starter.")
    if not (TG_TOKEN and TG_BOT):
        raise HTTPException(400, "Telegram non configuré sur le serveur")
    code = secrets.token_urlsafe(8)
    db.run("INSERT INTO tgcodes VALUES(?,?,?)", (code, u["id"], time.time()))
    return {"url": f"https://t.me/{TG_BOT}?start={code}"}


@app.post("/api/test-notif")
def test_notif(u=U):
    notify.send(u["id"], "Test", "Les notifications fonctionnent.")
    return {"ok": True}


@app.post("/api/import")
def import_link(b: UrlIn, u=U):
    m = re.search(r"vinted\.[a-z.]+/items/(\d+)", b.url)
    if not m:
        raise HTTPException(400, "Lien Vinted invalide")
    d = worker.vc.item(int(m.group(1)))
    if not d:
        raise HTTPException(502, "Vinted n'a pas répondu (lien invalide, ou pause anti-limite en cours)")
    sim = worker.vc.search(" ".join(re.findall(r"\w+", d["title"])[:4])) or []
    est = scoring.market([x["price"] for x in sim if x["id"] != d["id"]])
    a = scoring.analyse(d, est)
    return {**d, **a, "fiche": scoring.fiche(d, est)}


@app.post("/api/billing/checkout")
def checkout(b: PlanIn, u=U):
    if b.plan not in ("starter", "pro", "elite") or b.period not in ("m", "y"):
        raise HTTPException(400, "Offre inconnue")
    try:
        return {"url": billing.checkout(u, b.plan, b.period)}
    except Exception as e:
        raise HTTPException(400, str(e))


@app.post("/api/billing/portal")
def portal(u=U):
    try:
        return {"url": billing.portal(u)}
    except Exception as e:
        raise HTTPException(400, str(e))


@app.post("/api/stripe/webhook")
async def stripe_hook(request: Request):
    try:
        billing.handle(await request.body(), request.headers.get("stripe-signature", ""))
    except Exception as e:
        raise HTTPException(400, str(e))
    return {"ok": True}


app.mount("/", StaticFiles(directory="static", html=True), name="static")