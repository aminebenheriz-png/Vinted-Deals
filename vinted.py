import re
import time
import requests

BASE = "https://www.vinted.fr"
UA = "VintedDeals/0.1 (usage personnel)"


def _money(v):
    try:
        if isinstance(v, dict):
            v = v.get("amount")
        return float(v)
    except (TypeError, ValueError):
        return 0.0


def parse(it):
    photos = [p.get("full_size_url") or p.get("url") for p in (it.get("photos") or []) if p]
    if not photos and it.get("photo"):
        photos = [it["photo"].get("full_size_url") or it["photo"].get("url")]
    u = it.get("user") or {}
    rep = u.get("feedback_reputation")
    rating = round(rep * 5, 1) if isinstance(rep, (int, float)) and rep <= 1 else (rep or 0)
    iid = int(it.get("id") or 0)
    return {
        "id": iid, "title": it.get("title") or "", "price": _money(it.get("price")),
        "brand": it.get("brand_title") or "", "size": it.get("size_title") or "", "cond": it.get("status") or "",
        "url": it.get("url") or f"{BASE}/items/{iid}", "photos": [p for p in photos if p],
        "seller_id": u.get("id"), "seller": u.get("login") or "", "rating": rating,
        "reviews": int(u.get("feedback_count") or u.get("positive_feedback_count") or 0),
        "descr": it.get("description") or "",
    }


def item_id(url):
    m = re.search(r"/items/(\d+)", url)
    return int(m.group(1)) if m else None


class Vinted:
     def wardrobe(self, user_id, per_page=20):
        d = self._get(f"/api/v2/wardrobe/{user_id}/items",
                      {"page": 1, "per_page": per_page, "order": "newest_first"})
        return [parse(i) for i in d.get("items", []) if i.get("id")] if d else None   
    def __init__(self):
        self.s = requests.Session()
        self.s.headers.update({"User-Agent": UA, "Accept": "application/json", "Accept-Language": "fr-FR,fr;q=0.9"})
        self.primed = False
        self.blocked_until = 0.0
        self.backoff = 120

    def ok(self):
        return time.time() >= self.blocked_until

    def _prime(self):
        try:
            self.primed = self.s.get(BASE, timeout=15).status_code < 400
        except requests.RequestException:
            self.primed = False

    def _get(self, path, params=None, retry=True):
        if not self.ok():
            return None
        if not self.primed:
            self._prime()
        try:
            r = self.s.get(BASE + path, params=params, timeout=15)
        except requests.RequestException as e:
            print("réseau :", e)
            return None
        if r.status_code == 401 and retry:
            self._prime()
            return self._get(path, params, False)
        if r.status_code in (403, 429):
            self.blocked_until = time.time() + self.backoff
            print(f"Vinted limite l'accès ({r.status_code}) : pause de {self.backoff // 60} min")
            self.backoff = min(self.backoff * 2, 3600)
            return None
        if r.status_code != 200:
            print("Vinted a répondu", r.status_code)
            return None
        self.backoff = 120
        try:
            return r.json()
        except ValueError:
            return None

    def search(self, query, max_price=None, per_page=48):
        p = {"search_text": query, "order": "newest_first", "per_page": per_page, "page": 1}
        if max_price:
            p["price_to"] = max_price
        d = self._get("/api/v2/catalog/items", p)
        if not d:
            return None
        return [parse(i) for i in d.get("items", []) if i.get("id")]

    def item(self, iid):
        d = self._get(f"/api/v2/items/{iid}")
        return parse(d["item"]) if d and d.get("item") else None