# Filename: backend/database.py
# Description: Module centralisé pour toutes les opérations de base de données

from contextlib import closing
from pathlib import Path
import re
import json
import sqlite3
import unicodedata
import os
from typing import Optional, Dict, Any, List

# Configuration centralisée de la base de données
DB_NAME = "players.db"

# Chemin de la base de données compatible Railway + Local
# Railway : utilise /app/data (volume persistant recommandé)
# Local : utilise ./data (dossier créé automatiquement)
if os.getenv("RAILWAY_ENVIRONMENT") or os.getenv("PORT"):
    # Production Railway : utilise /app/data
    BASE_DIR = "/app/data"
else:
    # Développement local : utilise ./data
    BASE_DIR = os.path.join(os.path.dirname(__file__), '..', 'data')

DB_PATH = os.path.join(BASE_DIR, DB_NAME)

SEED_PATH = Path(__file__).resolve().parent / "scraping" / DB_NAME
STAT_FIELDS = (
    "goals", "assists", "appearances", "minutes_played", "yellow_cards", "red_cards",
    "goals_per_match", "assists_per_match", "stats_season", "stats_source", "fbref_url",
)


def search_key(text: str | None) -> str:
    """Normalise uniquement pour la recherche, sans altérer les noms affichés."""
    normalized = unicodedata.normalize("NFKD", (text or "").casefold())
    return "".join(char for char in normalized if char.isalnum())


def get_db_connection():
    """Retourne une connexion à la base de données avec row_factory configuré."""
    # S'assure que le répertoire existe
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    # check_same_thread=False est important avec FastAPI (multi-threading)
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.create_function("search_key", 1, search_key, deterministic=True)
    return conn


def init_db():
    """Initialise la base de données avec toutes les tables nécessaires."""
    with closing(get_db_connection()) as conn, conn:
        conn.execute("BEGIN IMMEDIATE")
        _create_tables(conn.cursor())
        if not conn.execute("SELECT 1 FROM players LIMIT 1").fetchone():
            initial = os.getenv("XSCOUT_INITIAL_PLAYERS")
            if initial:
                _import_profiles(conn, json.loads(initial))
            elif SEED_PATH.is_file():
                _import_archive(conn)


def _import_profiles(conn, profiles):
    """Réamorçage facultatif depuis un export du service, avec ses identifiants."""
    keys = ("id", "name", "age", "nationality", "current_club", "position",
            "market_value", "height", "weight", "source_transfermarkt", "image_url",
            "created_at", "updated_at", "contract_expires", "source_wikipedia", "scouting_report")
    conn.executemany(
        f"INSERT INTO players ({', '.join(keys)}, stats_available) VALUES ({', '.join('?' for _ in keys)}, 0)",
        [tuple(row.get(k) for k in keys) for row in profiles],
    )


def _import_archive(conn):
    # La base historique n’est jamais ouverte en écriture. Les anciens zéros
    # par défaut et les rapports générés à partir de ces zéros sont écartés.
    fields = ("id, name, age, nationality, current_club, position, market_value, "
              "height, weight, source_transfermarkt, image_url, created_at, updated_at")
    with closing(sqlite3.connect(SEED_PATH.as_uri() + "?mode=ro", uri=True)) as archive:
        rows = archive.execute(f"SELECT {fields} FROM players ORDER BY id")
        placeholders = ", ".join("?" for _ in rows.description)
        conn.executemany(
            f"INSERT INTO players ({fields}, stats_available) VALUES ({placeholders}, 0)", rows
        )


def _create_tables(cur):
    # Table principale des joueurs avec colonnes étendues
    cur.execute("""
    CREATE TABLE IF NOT EXISTS players (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT UNIQUE,
        age INTEGER,
        nationality TEXT,
        current_club TEXT,
        position TEXT,
        position_tm TEXT,
        position_fbref TEXT,
        market_value TEXT,
        height TEXT,
        weight TEXT,
        goals INTEGER,
        assists INTEGER,
        appearances INTEGER,
        yellow_cards INTEGER,
        red_cards INTEGER,
        minutes_played INTEGER,
        goals_per_match REAL,
        assists_per_match REAL,
        contract_expires TEXT,
        source_wikipedia TEXT,
        source_transfermarkt TEXT,
        scouting_report TEXT,
        image_url TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
    """)

    # Table pour l'historique des transferts
    cur.execute("""
    CREATE TABLE IF NOT EXISTS transfers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        player_id INTEGER,
        player_name TEXT,
        from_club TEXT,
        to_club TEXT,
        transfer_date TEXT,
        transfer_fee TEXT,
        transfer_type TEXT,
        season TEXT,
        created_at TEXT
    )
    """)

    # Table pour l'historique des valeurs de marché
    cur.execute("""
    CREATE TABLE IF NOT EXISTS market_value_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        player_id INTEGER,
        player_name TEXT,
        market_value TEXT,
        date_recorded TEXT,
        created_at TEXT
    )
    """)

    # Sur une base déjà remplie, SQLite interdit l’ajout d’une colonne
    # DEFAULT CURRENT_TIMESTAMP. Ne pas inventer la date des anciennes fiches.
    columns = {row[1] for row in cur.execute("PRAGMA table_info(players)")}
    additions = {
        "age": "INTEGER", "nationality": "TEXT", "current_club": "TEXT", "position": "TEXT",
        "market_value": "TEXT", "height": "TEXT", "source_transfermarkt": "TEXT",
        "goals": "INTEGER", "assists": "INTEGER", "appearances": "INTEGER",
        "scouting_report": "TEXT", "image_url": "TEXT", "weight": "TEXT",
        "yellow_cards": "INTEGER", "red_cards": "INTEGER", "minutes_played": "INTEGER",
        "goals_per_match": "REAL", "assists_per_match": "REAL", "contract_expires": "TEXT",
        "position_tm": "TEXT", "position_fbref": "TEXT", "created_at": "TEXT", "updated_at": "TEXT",
        "stats_available": "INTEGER", "stats_source": "TEXT", "stats_season": "TEXT",
        "wikidata_qid": "TEXT", "fbref_url": "TEXT", "source_wikipedia": "TEXT",
        "report_generated_at": "TEXT",
    }
    for column, kind in additions.items():
        if column not in columns:
            cur.execute(f"ALTER TABLE players ADD COLUMN {column} {kind}")


def _player(row):
    if row is None:
        return None
    player = dict(row)
    if player["stats_available"] is not None:
        player["stats_available"] = bool(player["stats_available"])
    return player


def save_player_to_db(player_data: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    """Enregistre le profil et ses statistiques dans une seule transaction."""
    if not player_data or not search_key(player_data.get("name")):
        return None

    with closing(get_db_connection()) as conn, conn:
        conn.execute("BEGIN IMMEDIATE")
        columns = {row[1] for row in conn.execute("PRAGMA table_info(players)")}
        columns -= {"id", "created_at", "updated_at"}
        values = {k: v for k, v in player_data.items() if k in columns and v not in (None, "")}
        previous = conn.execute(
            "SELECT * FROM players WHERE source_transfermarkt = ? OR name = ? "
            "ORDER BY (source_transfermarkt = ?) DESC LIMIT 1",
            (values.get("source_transfermarkt"), values["name"], values.get("source_transfermarkt")),
        ).fetchone()

        # Le nom est unique dans les anciennes bases. En cas d’homonymie,
        # mieux vaut refuser l’import que remplacer une autre fiche.
        if previous:
            before = re.search(r"/spieler/(\d+)", previous["source_transfermarkt"] or "")
            after = re.search(r"/spieler/(\d+)", values.get("source_transfermarkt", ""))
            if before and after and before[1] != after[1]:
                return None
            if (previous["wikidata_qid"] and values.get("wikidata_qid")
                    and previous["wikidata_qid"] != values["wikidata_qid"]):
                return None

        # Ne pas combiner deux saisons ou deux fournisseurs. Conserver les
        # statistiques sourcées antérieures si le fournisseur est indisponible.
        if values.get("stats_available"):
            for key in STAT_FIELDS:
                values.setdefault(key, None)
        elif previous and previous["stats_available"]:
            for key in (*STAT_FIELDS, "stats_available"):
                values.pop(key, None)
        elif values.get("stats_available") is False:
            for key in STAT_FIELDS:
                values[key] = None

        if previous:
            player_id = previous["id"]
            values["report_generated_at"] = None
            values["scouting_report"] = None
            assignments = ", ".join(f"{key} = ?" for key in values)
            conn.execute(
                f"UPDATE players SET {assignments}, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
                (*values.values(), player_id),
            )
        else:
            fields = ", ".join(values)
            placeholders = ", ".join("?" for _ in values)
            player_id = conn.execute(
                f"INSERT INTO players ({fields}, created_at, updated_at) "
                f"VALUES ({placeholders}, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)",
                tuple(values.values()),
            ).lastrowid
        return _player(conn.execute("SELECT * FROM players WHERE id = ?", (player_id,)).fetchone())


def get_player_by_name(player_name: str) -> Optional[Dict[str, Any]]:
    key = search_key(player_name)
    if not key:
        return None
    with closing(get_db_connection()) as conn:
        return _player(conn.execute(
            "SELECT * FROM players WHERE instr(search_key(name), ?) > 0 "
            "ORDER BY search_key(name) = ? DESC, updated_at DESC, id LIMIT 1",
            (key, key),
        ).fetchone())


def get_player_by_id(player_id: int) -> Optional[Dict[str, Any]]:
    with closing(get_db_connection()) as conn:
        return _player(conn.execute("SELECT * FROM players WHERE id = ?", (player_id,)).fetchone())


def list_players(filters: Optional[Dict[str, Any]] = None) -> List[Dict[str, Any]]:
    filters = filters or {}
    conditions, params = [], []
    for field, column in (("name", "name"), ("country", "nationality"), ("position", "position")):
        if filters.get(field):
            key = search_key(filters[field])
            if not key:
                return []
            conditions.append(f"instr(search_key({column}), ?) > 0" if field != "country"
                              else "search_key(nationality) = ?")
            params.append(key)
    for field, condition in (("max_age", "age <= ?"), ("min_goals", "goals >= ?"),
                             ("min_assists", "assists >= ?")):
        if filters.get(field) is not None:
            if field.startswith("min_"):
                conditions.append("stats_available = 1")
            conditions.append(condition)
            params.append(filters[field])

    where = " WHERE " + " AND ".join(conditions) if conditions else ""
    with closing(get_db_connection()) as conn:
        rows = conn.execute("SELECT * FROM players" + where + " ORDER BY updated_at DESC, id", params)
        return [_player(row) for row in rows]
