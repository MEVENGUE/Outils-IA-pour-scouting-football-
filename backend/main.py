# Filename: backend/main.py
# Description: API FastAPI unifiée pour servir les données de scouting et l'IA.

from contextlib import asynccontextmanager, closing
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel
import sqlite3
import sys
import os
from dotenv import load_dotenv

# Import correct du scraper (robuste Railway)
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, BASE_DIR)  # important sur Railway

from scraping.scraper import scrape_and_save_player_data
from scout_ai import complete, report_messages

# Import du module de base de données centralisé
from database import (
    get_db_connection,
    init_db,
    search_key,
    get_player_by_name as db_get_player_by_name,
    get_player_by_id as db_get_player_by_id,
    list_players as db_list_players
)


@asynccontextmanager
async def lifespan(app):
    init_db()
    yield


app = FastAPI(title="Unified Scouting API", version="3.0", lifespan=lifespan)


@app.exception_handler(sqlite3.Error)
async def database_error(request, exc):
    return JSONResponse(status_code=503, content={"detail": "Base de données indisponible."})


# --- Middleware CORS ---
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",  # Développement local
        "http://127.0.0.1:5173",  # Développement local
        "https://scoutfootballai-siteweb.vercel.app",  # Votre domaine Vercel
    ],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],  # OPTIONS explicite pour preflight
    allow_headers=["*"],
)

def _load_env_files() -> None:
    for env_path in (
        os.path.join(BASE_DIR, '.env'),
        os.path.join(BASE_DIR, '..', '.env'),
    ):
        if os.path.isfile(env_path):
            load_dotenv(env_path, override=False)

_load_env_files()

# Récupère la clé API depuis la variable d'environnement
# Si la variable n'existe pas, utilise une valeur par défaut vide (à configurer)
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "")

def openai_available() -> bool:
    return bool(OPENAI_API_KEY and OPENAI_API_KEY.strip())

# --- Route racine ---
@app.get("/")
def root():
    """Page d'accueil de l'API avec les informations principales."""
    return {
        "message": "Bienvenue sur l'API Unified Scouting",
        "version": "3.0",
        "endpoints": {
            "documentation": "/docs",
            "players": "/players",
            "player_by_id": "/players/{player_id}",
            "countries": "/countries",
            "scrape_player": "/scrape-player (POST)",
            "ai_proxy": "/ai (POST)"
        },
        "status": "running"
    }

@app.get("/health")
def health_check():
    """Vérification de l'état de santé de l'API."""
    try:
        with closing(get_db_connection()) as conn:
            conn.execute("SELECT id FROM players LIMIT 1")
        return {
            "status": "healthy",
            "database": "connected",
            "openai": "configured" if openai_available() else "unconfigured",
        }
    except (sqlite3.Error, OSError):
        return JSONResponse(
            status_code=503,
            content={"status": "unhealthy", "database": "disconnected"}
        )


@app.post("/ai")
def ai_proxy(body: dict):
    """Les appels IA restent explicites, distincts des lectures et des imports."""
    if not openai_available():
        raise HTTPException(status_code=503, detail="ai_unconfigured")

    messages = body.get("messages")
    if not messages:
        prompt = body.get("prompt")
        if not prompt:
            try:
                prompt = body["contents"][0]["parts"][0]["text"]
            except (TypeError, KeyError, IndexError):
                raise HTTPException(status_code=400, detail="Question manquante.") from None
        messages = [{"role": "user", "content": prompt}]

    content = complete(OPENAI_API_KEY, messages, tokens=1200)
    return {"choices": [{"message": {"role": "assistant", "content": content}}]}


@app.post("/players/{player_id}/report")
def generate_report(player_id: int):
    player = db_get_player_by_id(player_id)
    if not player:
        raise HTTPException(404, detail="Joueur introuvable.")
    if player.get("report_generated_at") and player.get("scouting_report"):
        return {"report": player["scouting_report"], "cached": True}
    content = complete(OPENAI_API_KEY, report_messages(player))
    with closing(get_db_connection()) as conn, conn:
        saved = conn.execute(
            "UPDATE players SET scouting_report = ?, report_generated_at = CURRENT_TIMESTAMP "
            "WHERE id = ? AND updated_at IS ?",
            (content, player_id, player["updated_at"]),
        )
        if not saved.rowcount:
            raise HTTPException(409, detail="profile_changed")
    return {"report": content, "cached": False}


class PlayerRequest(BaseModel):
    player_name: str


@app.post("/scrape-player")
def trigger_player_scraping(player_req: PlayerRequest):
    name = " ".join(player_req.player_name.split())
    if len(name) > 120 or len(search_key(name)) < 2:
        raise HTTPException(status_code=400, detail="Saisissez un nom de joueur valide.")

    try:
        player = scrape_and_save_player_data(name)
    except sqlite3.Error:
        raise
    except Exception:
        raise HTTPException(status_code=502, detail="Sources externes indisponibles.") from None
    if not player:
        raise HTTPException(status_code=404, detail="Aucune fiche vérifiable trouvée. Vérifiez le nom ou réessayez plus tard.")
    return {"player": player, "ai_status": "ready" if openai_available() else "unconfigured"}


# --- Endpoints de Données Joueurs ---
@app.get("/players")
def list_players(name: str = None, country: str = None, position: str = None, max_age: int = None):
    """
    Récupère la liste des joueurs, éventuellement filtrée par nom, nationalité, poste ou âge maximum.
    """
    filters = {}
    if name:
        filters['name'] = name
    if country:
        filters['country'] = country
    if position:
        filters['position'] = position
    if max_age is not None:
        filters['max_age'] = max_age

    players = db_list_players(filters if filters else None)
    return {"players": players}

@app.get("/players/{player_id}")
def get_player(player_id: int):
    """
    Récupère le détail d'un joueur par son ID.
    """
    player = db_get_player_by_id(player_id)
    if player:
        return {"player": player}
    else:
        raise HTTPException(status_code=404, detail="Joueur introuvable.")

@app.get("/countries")
def list_countries():
    """
    Récupère toutes les nationalités de joueurs présentes et leur nombre de joueurs.
    """
    conn = get_db_connection()
    cur = conn.cursor()
    cur.execute("SELECT nationality, COUNT(*) as count FROM players GROUP BY nationality")
    rows = cur.fetchall()
    conn.close()
    countries = []
    for row in rows:
        country = row[0] or "Unknown"
        count = row[1]
        countries.append({"country": country, "players_count": count})
    return {"countries": countries}

@app.get("/player/{player_id}/transfers")
def get_player_transfers(player_id: int):
    """
    Récupère l'historique des transferts d'un joueur.
    """
    conn = get_db_connection()
    cur = conn.cursor()
    cur.execute("""
        SELECT * FROM transfers
        WHERE player_id = ?
        ORDER BY transfer_date DESC, created_at DESC
    """, (player_id,))
    rows = cur.fetchall()
    conn.close()
    transfers = [dict(row) for row in rows]
    return {"transfers": transfers}

@app.get("/player/{player_id}/market-value-history")
def get_market_value_history(player_id: int):
    """
    Récupère l'historique des valeurs de marché d'un joueur.
    """
    conn = get_db_connection()
    cur = conn.cursor()
    cur.execute("""
        SELECT * FROM market_value_history
        WHERE player_id = ?
        ORDER BY date_recorded DESC, created_at DESC
    """, (player_id,))
    rows = cur.fetchall()
    conn.close()
    history = [dict(row) for row in rows]
    return {"history": history}

@app.get("/analytics/player-stats")
def get_player_analytics(
    min_goals: int = None,
    min_assists: int = None,
    position: str = None,
    country: str = None
):
    """
    Endpoint d'analyse pour filtrer et analyser les joueurs selon différents critères.
    """
    players = db_list_players({
        "min_goals": min_goals, "min_assists": min_assists, "position": position, "country": country,
    })

    def average(field):
        data = [p[field] for p in players if p["stats_available"] and p[field] is not None]
        return round(sum(data) / len(data), 2) if data else None

    return {
        "total_players": len(players),
        "average_goals": average("goals"),
        "average_assists": average("assists"),
        "players": players,
    }


@app.get("/player-by-name/{player_name}")
def get_player_by_name(player_name: str):
    """Lecture locale, sans génération de rapport ni appel réseau."""
    player = db_get_player_by_name(player_name)
    if not player:
        raise HTTPException(status_code=404, detail="Joueur introuvable.")
    return {"player": player}
