PLANS = {
    "free": {"name": "Gratuit", "tag": "Pour tester l'appli", "m": 0, "y": 0, "searches": 2, "min_interval": 600, "favs": 5,
             "sellers": 1, "items": 10, "tg": False, "drops": 0, "chart": False, "csv": False},
    "starter": {"name": "Starter", "tag": "Pour débuter la revente", "m": 4.99, "y": 3.99, "searches": 5, "min_interval": 180,
                "favs": 25, "sellers": 5, "items": None, "tg": True, "drops": 10, "chart": True, "csv": False},
    "pro": {"name": "Pro", "tag": "Pour revendre régulièrement", "m": 9.99, "y": 7.99, "searches": 15, "min_interval": 60,
            "favs": 100, "sellers": 20, "items": None, "tg": True, "drops": None, "chart": True, "csv": True, "popular": True},
    "elite": {"name": "Elite", "tag": "Pour les gros volumes", "m": 19.99, "y": 15.99, "searches": None, "min_interval": 30,
              "favs": None, "sellers": None, "items": None, "tg": True, "drops": None, "chart": True, "csv": True},
}
FEATURES = {
    "free": [("2 recherches actives", 1), ("Scan toutes les 10 min", 1), ("Alertes push", 1), ("5 favoris · 1 vendeur suivi", 1),
             ("Achats : 10 articles", 1), ("Stats de base", 1), ("Baisse de prix", 0), ("Graphique de prix", 0),
             ("Telegram", 0), ("Export CSV", 0)],
    "starter": [("5 recherches actives", 1), ("Scan toutes les 3 min", 1), ("Push + Telegram", 1),
                ("Alerte baisse de prix (10 annonces)", 1), ("25 favoris · 5 vendeurs suivis", 1),
                ("Graphique de prix sur l'annonce", 1), ("Achats illimités + stats complètes", 1), ("Export CSV", 0)],
    "pro": [("15 recherches actives", 1), ("Scan toutes les 60 s", 1), ("Push + Telegram", 1), ("Baisse de prix illimitée", 1),
            ("100 favoris · 20 vendeurs suivis", 1), ("Marge détaillée + score vendeur", 1), ("Alerte invendus réglable", 1),
            ("Export CSV", 1)],
    "elite": [("Recherches illimitées", 1), ("Scan toutes les 30 s", 1), ("Favoris et vendeurs illimités", 1),
              ("Baisse de prix illimitée", 1), ("Export CSV", 1), ("Support prioritaire", 1)],
}


def plan_of(u):
    return PLANS.get(u["plan"], PLANS["free"])