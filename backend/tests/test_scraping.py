"""Les réponses externes sont simulées, la base de production n'est jamais ouverte."""
from datetime import date
from unittest.mock import Mock

import pytest
import requests

from scraping import scraper


@pytest.fixture(autouse=True)
def offline(monkeypatch):
    def unexpected(*args, **kwargs):
        pytest.fail("Appel réseau inattendu")

    monkeypatch.setattr(requests.sessions.Session, "request", unexpected)
    save = Mock(side_effect=lambda player: player)
    monkeypatch.setattr(scraper, "save_player_to_db", save)
    return save


def response(html="", data=None, status=200):
    result = Mock(status_code=status, text=html)
    result.json.return_value = data
    return result


def test_transfermarkt_profile_and_partial_stats(monkeypatch):
    search = '<a href="/bukayo-saka/profil/spieler/433177">Bukayo Saka</a>'
    profile = """
        <h1 class="data-header__headline-wrapper"><span>#7</span>Bukayo <strong>Saka</strong></h1>
        <span class="data-header__club"><a title="Arsenal FC">Arsenal</a></span>
        <a class="data-header__market-value-wrapper"><span>€</span>100.00<span>M</span>
            <p class="data-header__last-update">Last update: 2026</p></a>
        <img class="data-header__profile-image" src="https://img.a.transfermarkt.technology/portrait/header/433177.jpg">
        <span class="info-table__content--regular">Position:</span>
        <span class="info-table__content--bold">Right Winger</span>
        <span class="info-table__content--regular">Citizenship:</span>
        <span class="info-table__content--bold"><img title="England">England Nigeria</span>
        <table class="items"><thead><tr><th>Goals</th><th>Matches</th><th>Assists</th></tr></thead>
          <tbody><tr><td>12</td><td>56</td><td>30</td></tr></tbody></table>
    """
    monkeypatch.setattr(scraper, "wikidata_profile", lambda _: None)
    fetch = Mock(side_effect=[response(search), response(profile), response(data=[
        {"nameSeason": "26/27", "gamesPlayed": 10, "goalsScored": 0}
    ])])
    monkeypatch.setattr(requests, "get", fetch)
    player = scraper.scrape_and_save_player_data("  bukayo   saka  ")
    assert player["name"] == "Bukayo Saka"
    assert player["current_club"] == "Arsenal"
    assert player["position"] == "Right Winger"
    assert player["nationality"] == "England"
    assert player["market_value"] == "€100.00M"
    assert player["image_url"].endswith("/433177.jpg")
    assert player["source_transfermarkt"].endswith("/spieler/433177")
    assert player["assists"] is None and player["goals"] == 0
    assert player["stats_season"] == "26/27"
    assert all(call.kwargs["timeout"] <= 4 for call in fetch.call_args_list)


def test_wikidata_single_label_lookup_for_active_clubs(monkeypatch):
    def team(qid, start, end=None):
        def qualifier(year):
            return [{"datavalue": {"value": {"time": f"+{year}-00-00T00:00:00Z"}}}]
        dates = {"P580": qualifier(start)}
        if end:
            dates["P582"] = qualifier(end)
        return {"mainsnak": {"datavalue": {"value": {"id": qid}}}, "qualifiers": dates}

    claims = {
        "P54": [team("Q2", 1999, 2012), team("Q3", 2015), team("Q4", 2020)],
        "P27": [{"mainsnak": {"datavalue": {"value": {"id": "Q5"}}}}],
    }
    candidate = {"id": "Q1", "label": "André Test", "description": "French footballer"}
    names = {"Q3": "Test FC", "Q4": "France national football team", "Q5": "France"}
    labels = {key: {"labels": {"en": {"value": name}}} for key, name in names.items()}
    fetch = Mock(side_effect=[
        response(data={"search": [candidate]}),
        response(data={"entities": {"Q1": {"claims": claims, "labels": {"en": {"value": "André Test"}}}}}),
        response(data={"entities": labels}),
    ])
    monkeypatch.setattr(requests, "get", fetch)
    player = scraper.wikidata_profile("Andre Test")
    assert player["current_club"] == "Test FC" and player["nationality"] == "France"
    assert "Q2" not in fetch.call_args.kwargs["params"]["ids"]
    assert fetch.call_count == 3


def test_unavailable_providers_use_verified_wikipedia_infobox(monkeypatch):
    html = """
        <h1>Bukayo Saka</h1>
        <table class="infobox vcard">
          <tr><th>Date of birth</th><td><span class="bday">2001-09-05</span></td></tr>
          <tr><th>Position</th><td>Right winger<sup>[2]</sup></td></tr>
          <tr><th>Current team</th><td>Arsenal</td></tr>
          <tr><th>Senior career</th></tr>
        </table>
    """
    fetch = Mock(side_effect=[response(status=403), response(status=429), response(html),
                              response(status=403), response(status=404)])
    monkeypatch.setattr(requests, "get", fetch)
    player = scraper.scrape_and_save_player_data("bukayo saka")
    assert player["source_wikipedia"] == "https://en.wikipedia.org/wiki/Bukayo_Saka"
    assert player["age"] == scraper._age_from_dob(date(2001, 9, 5))
    assert player["position"] == "Right winger"
    assert player["current_club"] == "Arsenal"
    assert player["stats_available"] is False
    assert player.get("goals") is None


def test_unavailable_sources_and_no_match_are_distinct(monkeypatch, offline):
    monkeypatch.setattr(requests, "get", Mock(side_effect=requests.Timeout("private")))
    with pytest.raises(requests.ConnectionError, match="^Sources externes indisponibles"):
        scraper.scrape_and_save_player_data("Nom inconnu")
    monkeypatch.setattr(requests, "get", Mock(return_value=response(status=404)))
    assert scraper.scrape_and_save_player_data("Nom inconnu") is None
    offline.assert_not_called()


def test_no_arbitrary_namesake(monkeypatch, offline):
    namesakes = [{"label": "Test", "id": qid, "description": "footballer"} for qid in ("Q1", "Q2")]
    fetch = Mock(side_effect=[response(""), response(data={"search": namesakes})])
    monkeypatch.setattr(requests, "get", fetch)
    assert scraper.scrape_and_save_player_data("Test") is None
    offline.assert_not_called()


def test_fbref_uses_only_requested_season(monkeypatch):
    html = """
        <!-- <table id="stats_standard_dom_lg"><tbody>
        <tr><th data-stat="season">2024-2025</th><td data-stat="goals">11</td></tr>
        <tr><th data-stat="season">2025-2026</th><td data-stat="goals">0</td></tr>
        </tbody></table> -->
    """
    monkeypatch.setattr(scraper, "_http_get", lambda *args, **kwargs: response(html))
    assert scraper.fbref_scrape_standard("url", "2026-2027") is None
    assert scraper.fbref_scrape_standard("url", "2025-2026")["goals"] == 0


@pytest.mark.parametrize("goals,qid,valid", [("0", "Q1", True), ("—", "Q1", False), ("3", "Q2", False)])
def test_wikipedia_league_stats_require_identity_and_numbers(monkeypatch, goals, qid, valid):
    html = f"""
        <h1>Test</h1>
        <table class="infobox vcard">
          <tr><th>Position</th><td>Winger</td></tr>
          <tr><th>Senior career</th></tr>
        </table>
        <table class="wikitable">
          <tr><th>Club</th><th>Season</th><th colspan="3">League</th><th>Cup</th></tr>
          <tr><th>Division</th><th>Apps</th><th>Goals</th><th>Apps</th></tr>
          <tr><td rowspan="2">Test FC</td><td>2025–26</td><td>Premier League</td><td>23</td><td>4</td><td>7</td></tr>
          <tr><td>2026–27<sup>[1]</sup></td><td>Premier League</td><td>7</td><td>{goals}</td><td>5</td></tr>
        </table>
    """
    monkeypatch.setattr(scraper, "current_fb_season", lambda: "2026-2027")
    monkeypatch.setattr(scraper, "get_player_page_url", lambda *args: None)
    monkeypatch.setattr(scraper, "wikidata_profile", lambda _: {
        "name": "Test", "age": 20, "image_url": "https://example.org/a.png", "wikidata_qid": "Q1",
    })
    monkeypatch.setattr(scraper, "fetch_player_statistics", lambda *args, **kwargs: None)
    fetch = Mock(side_effect=[response(html), response(data={"wikibase_item": qid})])
    monkeypatch.setattr(requests, "get", fetch)
    player = scraper.scrape_and_save_player_data("Test")
    assert player["stats_available"] is valid
    assert player.get("assists") is None
    if valid:
        assert player["goals"] == 0 and player["appearances"] == 7
        assert player["stats_season"] == "2026-2027"
        assert player["stats_source"] == "Wikipedia · Premier League"
    else:
        assert player.get("goals") is None
