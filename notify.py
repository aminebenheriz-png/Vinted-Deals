import html
import json
import requests
import db
from config import TG_TOKEN, VAPID_PRIVATE, VAPID_PUBLIC, VAPID_EMAIL
from plans import PLANS


def tg(chat, title, body, link=None):
    if not (TG_TOKEN and chat):
        return
    text = f"<b>{html.escape(title)}</b>\n{html.escape(body)}" + (f"\n{html.escape(link)}" if link else "")
    try:
        requests.post(f"https://api.telegram.org/bot{TG_TOKEN}/sendMessage",
                      json={"chat_id": chat, "text": text, "parse_mode": "HTML"}, timeout=10)
    except requests.RequestException as e:
        print("telegram :", e)


def push(uid, title, body, url="/"):
    if not (VAPID_PRIVATE and VAPID_PUBLIC):
        return
    from pywebpush import webpush, WebPushException
    for r in db.q("SELECT endpoint,data FROM push WHERE user_id=?", (uid,)):
        try:
            webpush(subscription_info=json.loads(r["data"]), data=json.dumps({"title": title, "body": body, "url": url}),
                    vapid_private_key=VAPID_PRIVATE, vapid_claims={"sub": VAPID_EMAIL})
        except WebPushException as e:
            if e.response is not None and e.response.status_code in (404, 410):
                db.run("DELETE FROM push WHERE endpoint=?", (r["endpoint"],))
        except Exception as e:
            print("push :", e)


def send(uid, title, body, link=None):
    u = db.one("SELECT tg_chat,plan FROM users WHERE id=?", (uid,))
    if not u:
        return
    s = db.settings(uid)
    if s["tg_on"] == "1" and PLANS.get(u["plan"], PLANS["free"])["tg"] and u["tg_chat"]:
        tg(u["tg_chat"], title, body, link)
    if s["push_on"] == "1":
        push(uid, title, body, link or "/")