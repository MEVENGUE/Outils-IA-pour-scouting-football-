"""Tests d’intégration locaux. Depuis backend, lancer python -m pytest."""
from contextlib import closing
from unittest.mock import Mock

import pytest
import requests
from fastapi.testclient import TestClient

import database
import main
from scraping import scraper


@pytest.fixture
def client(tmp_path, monkeypatch):
    def offline(*args, **kwargs):
        pytest.fail("Appel réseau inattendu")

    monkeypatch.delenv("XSCOUT_INITIAL_PLAYERS", raising=False)
    monkeypatch.setattr(database, "DB_PATH", tmp_path / "players.db")
    monkeypatch.setattr(main, "OPENAI_API_KEY", "")
    monkeypatch.setattr(requests.sessions.Session, "request", offline)
    with TestClient(main.app) as test_client:
        yield test_client


def test_archive_and_lookup_are_local(client, monkeypatch):
    assert client.get("/health").json() == {
        "status": "healthy", "database": "connected", "openai": "unconfigured",
    }
    assert client.post("/ai", json={"prompt": "Bonjour"}).status_code == 503
    monkeypatch.setattr(main, "OPENAI_API_KEY", "configured-for-test")
    players = client.get("/players").json()["players"]
    assert {p["id"] for p in players} == {1, 3, 4, 6, 7, 8, 9}
    for player in players:
        assert player["updated_at"].startswith("2025-12-11")
        assert player["source_transfermarkt"]
        assert player["stats_available"] is False
        for field in ("goals", "assists", "appearances", "scouting_report"):
            assert player[field] is None
    profile = client.get("/players/8").json()["player"]
    assert profile["name"] == "Kylian Mbappé"
    assert client.get("/player-by-name/mbappe").json()["player"] == profile
    assert client.get("/players", params={"name": "  kYLian-MBAPPE "}).json()["players"] == [profile]
    assert client.get("/players", params={"name": "%_"}).json()["players"] == []
    assert client.get("/players/999").status_code == 404
    assert client.get("/analytics/player-stats").json()["average_goals"] is None


def test_no_seed_on_existing_database(client):
    with closing(database.get_db_connection()) as conn, conn:
        conn.execute("DELETE FROM players WHERE id != 3")
    database.init_db()
    assert [p["id"] for p in database.list_players()] == [3]


def test_empty_scrape_does_not_add_player(client, monkeypatch):
    monkeypatch.setattr(scraper, "get_player_page_url", lambda *args: None)
    monkeypatch.setattr(scraper, "wikidata_profile", lambda *args: None)
    assert client.post("/scrape-player", json={"player_name": " "}).status_code == 400
    assert client.post("/scrape-player", json={"player_name": "Sans données"}).status_code == 404
    assert len(database.list_players()) == 7


def test_import_persists_zero_but_not_missing_stats(client, monkeypatch):
    monkeypatch.setattr(main, "OPENAI_API_KEY", "configured-for-test")
    monkeypatch.setattr(scraper, "get_player_page_url", lambda *args: "https://www.transfermarkt.com/test/profil/spieler/12")
    monkeypatch.setattr(scraper, "scrape_transfermarkt", lambda url: {
        "name": "Test local", "age": 20, "position": "Défenseur", "nationality": "Pérou",
        "assists": 4, "image_url": "https://example.org/avatar.png",
    })
    monkeypatch.setattr(scraper, "wikidata_profile", lambda *args: None)
    stats = {"stats_source": "fbref", "stats_season": "2024-2025", "goals": 0, "appearances": 3}
    monkeypatch.setattr(scraper, "fetch_player_statistics", lambda *args, **kwargs: stats)
    player = client.post("/scrape-player", json={"player_name": "Test local"}).json()["player"]
    assert player["goals"] == 0 and player["assists"] is None
    assert player["stats_available"] is True and player["stats_season"] == "2024-2025"
    filtered = client.get("/players?country=perou&position=defenseur&max_age=20").json()
    assert filtered["players"] == [player]
    assert client.get("/players?max_age=0").json()["players"] == []
    assert client.get("/analytics/player-stats?min_goals=0").json()["players"] == [player]
    averages = client.get("/analytics/player-stats").json()
    assert averages["average_goals"] == 0 and averages["average_assists"] is None


def test_provider_failure_never_echoes_details(client, monkeypatch):
    monkeypatch.setattr(main, "OPENAI_API_KEY", "configured-for-test")
    monkeypatch.setattr(requests, "post", Mock(side_effect=requests.HTTPError("confidential")))
    response = client.post("/ai", json={"prompt": "Bonjour"})
    assert response.status_code == 502 and "confidential" not in response.text


def test_partial_competitions_are_not_zero(monkeypatch):
    result = Mock()
    result.json.return_value = [
        {"nameSeason": "24/25", "gamesPlayed": 4, "goalsScored": 1, "assists": 2},
        {"nameSeason": "24/25", "gamesPlayed": 2, "goalsScored": 0},
        {"nameSeason": "23/24", "gamesPlayed": 20, "goalsScored": 14},
    ]
    monkeypatch.setattr(scraper, "_http_get", lambda *args, **kwargs: result)
    stats = scraper.fetch_tm_ceapi_stats("12")
    assert stats["goals"] == 1 and stats["appearances"] == 6 and stats["assists"] is None


def test_migration_of_legacy_table_preserves_data(tmp_path, monkeypatch):
    monkeypatch.setattr(database, "DB_PATH", tmp_path / "legacy.db")
    with closing(database.get_db_connection()) as conn, conn:
        conn.execute("CREATE TABLE players(id INTEGER PRIMARY KEY, name TEXT UNIQUE, goals INTEGER)")
        conn.execute("INSERT INTO players VALUES (42, 'Existant', 5)")
    database.init_db()
    player, = database.list_players()
    assert player["id"] == 42 and player["goals"] == 5
    assert player["updated_at"] is None and player["stats_available"] is None


def test_reject_ambiguous_names():
    links = scraper.BeautifulSoup(
        '<a href="/abc/profil/spieler/1">Jean Test</a><a href="/xyz/profil/spieler/2">Léo Test</a>',
        "html.parser",
    ).select("a")
    assert scraper._pick_best_tm_link(links, "Test") is None
    assert scraper._pick_best_tm_link(links, "Leo Test").endswith("/spieler/2")


def test_import_never_replaces_a_namesake(client):
    first = database.save_player_to_db({
        "name": "Joueur test", "current_club": "A",
        "source_transfermarkt": "https://www.transfermarkt.com/a/profil/spieler/1",
    })
    other = database.save_player_to_db({
        "name": "Joueur test", "current_club": "B",
        "source_transfermarkt": "https://www.transfermarkt.com/b/profil/spieler/2",
    })
    assert other is None
    assert database.get_player_by_id(first["id"])["current_club"] == "A"


def test_ai_report_uses_database_and_reuses_result(client, monkeypatch):
    assert client.post("/players/8/report").status_code == 503
    assert client.post("/players/9999/report").status_code == 404
    monkeypatch.setattr(main, "OPENAI_API_KEY", "configured-for-test")
    response = Mock(status_code=200)
    response.json.return_value = {"choices": [{"message": {"content": "Profil synthétique"}}]}
    post = Mock(return_value=response)
    monkeypatch.setattr(requests, "post", post)
    one = client.post("/players/8/report", json={"notes": "private", "goals": 999})
    assert one.json() == {"report": "Profil synthétique", "cached": False}
    content = post.call_args.kwargs["json"]["messages"][-1]["content"]
    assert "Mbappé" in content and "private" not in content and "goals" not in content
    assert client.post("/players/8/report").json()["cached"] is True
    post.assert_called_once()
    assert database.get_player_by_id(8)["report_generated_at"]
    database.save_player_to_db({"name": "Kylian Mbappé", "current_club": "Nouveau club"})
    assert not database.get_player_by_id(8)["report_generated_at"]


@pytest.mark.parametrize("status, code, public", [
    (401, "invalid_api_key", "ai_auth"),
    (429, "insufficient_quota", "ai_quota"),
    (429, "rate_limit_exceeded", "ai_rate_limit"),
])
def test_ai_errors_are_sanitized(client, monkeypatch, status, code, public):
    monkeypatch.setattr(main, "OPENAI_API_KEY", "configured-for-test")
    response = Mock(status_code=status)
    response.json.return_value = {"error": {"code": code, "message": "secret provider detail"}}
    monkeypatch.setattr(requests, "post", Mock(return_value=response))
    result = client.post("/players/8/report")
    assert result.status_code in (429, 502)
    assert result.json() == {"detail": public}
    assert database.get_player_by_id(8)["scouting_report"] is None


def test_bootstrap_existing_service_profiles(tmp_path, monkeypatch):
    monkeypatch.setattr(database, "DB_PATH", tmp_path / "restored.db")
    monkeypatch.setenv("XSCOUT_INITIAL_PLAYERS", '[{"id":33,"name":"A","goals":0}]')
    database.init_db()
    player, = database.list_players()
    assert player["id"] == 33 and player["goals"] is None
    monkeypatch.setenv("XSCOUT_INITIAL_PLAYERS", '[{"id":33,"name":"B"}]')
    database.init_db()
    assert database.get_player_by_id(33)["name"] == "A"
