import os
from dotenv import load_dotenv

load_dotenv()
E = lambda k, d="": os.getenv(k, d)
APP_SECRET = E("APP_SECRET")
DB_PATH = E("DB_PATH", "data.db")
BASE_URL = E("BASE_URL", "http://localhost:8000").rstrip("/")
GOOGLE_CLIENT_ID = E("GOOGLE_CLIENT_ID")
TG_TOKEN = E("TELEGRAM_TOKEN")
TG_BOT = E("TELEGRAM_BOT")
VAPID_PRIVATE = E("VAPID_PRIVATE_FILE")
VAPID_PUBLIC = E("VAPID_PUBLIC_KEY")
VAPID_EMAIL = E("VAPID_EMAIL", "mailto:toi@example.com")
STRIPE_KEY = E("STRIPE_SECRET_KEY")
STRIPE_WH = E("STRIPE_WEBHOOK_SECRET")
PRICES = {(p, t): E(f"STRIPE_PRICE_{p.upper()}_{t.upper()}") for p in ("starter", "pro", "elite") for t in ("m", "y")}

if len(APP_SECRET) < 16:
    raise SystemExit("APP_SECRET trop court (16 caractères minimum) dans .env")