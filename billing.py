import stripe
import db
from config import STRIPE_KEY, STRIPE_WH, PRICES, BASE_URL


def _ready():
    if not STRIPE_KEY:
        raise RuntimeError("Paiement non configuré")
    stripe.api_key = STRIPE_KEY


def _customer(u):
    _ready()
    if u["stripe_customer"]:
        return u["stripe_customer"]
    c = stripe.Customer.create(email=u["email"], metadata={"user_id": str(u["id"])})
    db.run("UPDATE users SET stripe_customer=? WHERE id=?", (c.id, u["id"]))
    return c.id


def checkout(u, plan, period):
    pid = PRICES.get((plan, period))
    if not pid:
        raise RuntimeError("Prix Stripe manquant pour cette offre")
    s = stripe.checkout.Session.create(
        mode="subscription", customer=_customer(u), line_items=[{"price": pid, "quantity": 1}],
        success_url=BASE_URL + "/?paid=1", cancel_url=BASE_URL + "/?paid=0",
        client_reference_id=str(u["id"]), allow_promotion_codes=True)
    return s.url


def portal(u):
    if not u["stripe_customer"]:
        raise RuntimeError("Aucun abonnement à gérer")
    _ready()
    return stripe.billing_portal.Session.create(customer=u["stripe_customer"], return_url=BASE_URL).url


def handle(payload, sig):
    _ready()
    ev = stripe.Webhook.construct_event(payload, sig, STRIPE_WH)
    if ev["type"] in ("customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted"):
        sub = ev["data"]["object"]
        plan = "free"
        if sub["status"] in ("active", "trialing", "past_due"):
            pid = sub["items"]["data"][0]["price"]["id"]
            plan = next((p for (p, _), v in PRICES.items() if v and v == pid), "free")
        db.run("UPDATE users SET plan=? WHERE stripe_customer=?", (plan, sub["customer"]))