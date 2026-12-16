from statistics import median

FEES = 4.0
RISKY = ("whatsapp", "virement", "paypal", "western union", "hors vinted", "hors de vinted",
         "telegram", "iban", "contactez-moi", "contactez moi")


def market(prices):
    ps = sorted(p for p in prices if p > 0)
    return round(median(ps) * 0.92, 2) if len(ps) >= 8 else None


def margin(price, est):
    return None if est is None else round(est - price - FEES, 2)


def analyse(l, est):
    rv = int(l.get("reviews") or 0)
    rt = float(l.get("rating") or 0)
    price = l["price"]
    d = (l.get("descr") or "").lower()
    n = len(l.get("photos") or [])
    c = []
    c.append(["ok", f"{rv} avis"] if rv >= 30 else ["warn", f"Peu d'historique ({rv} avis)"] if rv >= 5
             else ["bad", "Compte sans historique" if rv == 0 else f"Très peu d'avis ({rv})"])
    c.append(["warn", "Pas de note"] if rv == 0 else ["ok", f"Note {rt:.1f}/5"] if rt >= 4.5
             else ["warn", f"Note {rt:.1f}/5"] if rt >= 4 else ["bad", f"Note basse ({rt:.1f}/5)"])
    if est is None:
        c.append(["warn", "Marché inconnu"])
    else:
        ratio = price / (est / 0.92)
        txt = f"{round((1 - ratio) * 100)} % sous le marché" if ratio < 1 else "Au prix du marché"
        c.append(["bad" if ratio < 0.4 else "warn" if ratio < 0.6 else "ok", txt])
    if n <= 1 and not d:
        c.append(["warn", "Non analysées"])
    else:
        c.append(["ok", f"{n} photos"] if n >= 3 else ["warn", f"{n} photos"] if n == 2 else ["bad", f"{n} photo"])
    c.append(["warn", "Non analysée"] if not d else ["warn", "Très courte"] if len(d) < 25 else ["ok", "Détaillée"])
    c.append(["bad", "Paiement hors Vinted demandé"] if any(w in d for w in RISKY)
             else ["ok", "Paiement et envoi via Vinted"])
    score = round(sum({"ok": 1, "warn": 0.5, "bad": 0}[s] for s, _ in c) / len(c) * 100)
    return {"est": est, "margin": margin(price, est), "score": score, "checks": c}


def fiche(l, est):
    title = f"{l['title']} – {l['cond']}".strip(" –")
    desc = (f"Vends {l['title']}" + (f" ({l['cond']})" if l["cond"] else "") +
            (f". Taille/format : {l['size']}" if l["size"] else "") +
            ". Photos fidèles de l'article, pas de défaut non mentionné. Envoi rapide et soigné sous 24 h via Vinted. "
            "Je réponds vite aux questions, offres raisonnables acceptées.")
    brand = l["brand"].lower().replace(" ", "")
    tags = " ".join("#" + t for t in [brand, "occasion", "bonneaffaire"] if t)
    return {"title": title, "desc": desc, "tags": tags, "price": round(est) if est else None}