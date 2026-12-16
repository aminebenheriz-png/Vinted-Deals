import hashlib
import hmac
import os
import time
from config import APP_SECRET


def hash_pw(p):
    salt = os.urandom(16)
    return salt.hex() + ":" + hashlib.scrypt(p.encode(), salt=salt, n=2 ** 14, r=8, p=1).hex()


def check_pw(p, stored):
    try:
        salt, h = stored.split(":")
        calc = hashlib.scrypt(p.encode(), salt=bytes.fromhex(salt), n=2 ** 14, r=8, p=1).hex()
        return hmac.compare_digest(calc, h)
    except Exception:
        return False


def _sig(msg):
    return hmac.new(APP_SECRET.encode(), msg.encode(), hashlib.sha256).hexdigest()


def make_token(uid):
    msg = f"{uid}.{int(time.time()) + 30 * 86400}"
    return msg + "." + _sig(msg)


def read_token(tok):
    try:
        uid, exp, sig = tok.split(".")
        if hmac.compare_digest(sig, _sig(f"{uid}.{exp}")) and int(exp) > time.time():
            return int(uid)
    except Exception:
        pass
    return None