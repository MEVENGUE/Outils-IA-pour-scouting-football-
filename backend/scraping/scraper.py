import requests
from bs4 import BeautifulSoup
import re
import time
import os
import sys
import json
import difflib
import unicodedata
from contextvars import ContextVar
from dataclasses import dataclass
from datetime import date, datetime
from urllib.parse import quote


# Même base que l’API, y compris si le script est lancé directement.
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from database import init_db, save_player_to_db, STAT_FIELDS

HEADERS = {
    "User-Agent": "X-Scout/1.0 (https://github.com/MEVENGUE/Outils-IA-pour-scouting-football-)",
    "Accept-Language": "en-US,en;q=0.9,fr;q=0.8",
}

# Le budget appartient à un import, même si plusieurs requêtes API se chevauchent.
@dataclass
class _ImportState:
    deadline: float
    attempted: bool = False
    responded: bool = False


_import_state = ContextVar("scrape_state", default=None)


def _http_get(url, *, params=None, referer=None, accept_json=False):
    """Un seul essai par ressource. Un refus du fournisseur est respecté."""
    state = _import_state.get()
    timeout = 4.0
    if state:
        state.attempted = True
        timeout = min(timeout, state.deadline - time.monotonic())
    if timeout < 0.1:
        return None
    headers = dict(HEADERS)
    if referer:
        headers["Referer"] = referer
    if accept_json:
        headers["Accept"] = "application/json"
    try:
        response = requests.get(url, params=params, headers=headers, timeout=timeout)
    except requests.RequestException:
        return None
    if state and response.status_code in (200, 404):
        state.responded = True
    return response if response.status_code == 200 else None


RESERVE_TEAM_PATTERN = re.compile(
    r"\b(II|III|IV|B|U\d{2}|Youth|Reserve|Academy|Amateurs|Juniors)\b",
    re.IGNORECASE,
)

def _normalize_name_for_match(name: str) -> str:
    if not name:
        return ""
    normalized = unicodedata.normalize("NFD", name.lower())
    normalized = "".join(ch for ch in normalized if unicodedata.category(ch) != "Mn")
    normalized = re.sub(r"[^\w\s]", " ", normalized)
    return re.sub(r"\s+", " ", normalized).strip()

def _name_similarity(left: str, right: str) -> float:
    left_norm = _normalize_name_for_match(left)
    right_norm = _normalize_name_for_match(right)
    if not left_norm or not right_norm:
        return 0.0
    if left_norm == right_norm:
        return 1.0
    return difflib.SequenceMatcher(None, left_norm, right_norm).ratio()

def _is_reserve_team(label: str) -> bool:
    if not label:
        return False
    return bool(RESERVE_TEAM_PATTERN.search(label))

def _absolute_href(href: str, base: str = "https://www.transfermarkt.com") -> str:
    if not href:
        return ""
    if href.startswith(base + "/"):
        return href
    return base + href if href.startswith("/") else ""

def _score_tm_candidate(link_text: str, href: str, query_name: str) -> float:
    score = _name_similarity(link_text, query_name)
    # Un patronyme seul doit correspondre à un mot entier du nom du joueur.
    if _normalize_name_for_match(query_name) in _normalize_name_for_match(link_text).split():
        return max(score, 0.80)
    return score if score >= 0.95 else -1.0

def _pick_best_tm_link(links, query_name: str) -> str | None:
    candidates: list[tuple[float, str]] = []
    for link in links:
        href = link.get("href", "")
        link_text = link.get_text(" ", strip=True) or link.get("title", "")
        if not href:
            continue
        score = _score_tm_candidate(link_text, href, query_name)
        url = _absolute_href(href)
        if url and _extract_tm_player_id(url) and score >= 0.80:
            candidates.append((score, url))
    if not candidates:
        return None
    candidates.sort(key=lambda item: item[0], reverse=True)
    # Ne pas choisir arbitrairement entre deux homonymes.
    best = {url for score, url in candidates if score == candidates[0][0]}
    return best.pop() if len(best) == 1 else None

def get_player_page_url(player_name, site):
    if site != "transfermarkt":
        return None
    response = _http_get(
        "https://www.transfermarkt.com/schnellsuche/ergebnis/schnellsuche",
        params={"query": player_name.strip()},
    )
    if response is None:
        return None
    soup = BeautifulSoup(response.text, "html.parser")
    links = soup.select('a[href*="/profil/spieler/"]')
    return _pick_best_tm_link(links, player_name)


def _age_from_birthdate_str(birthdate_str: str):
    """
    birthdate_str: '1998-12-20' ou '20/12/1998' etc.
    ✅ Renommé pour éviter collision avec _age_from_birthdate(dob) pour Wikidata
    """
    if not birthdate_str:
        return None
    for fmt in ("%Y-%m-%d", "%d.%m.%Y", "%d/%m/%Y", "%Y/%m/%d"):
        try:
            d = datetime.strptime(birthdate_str, fmt).date()
            today = date.today()
            return today.year - d.year - ((today.month, today.day) < (d.month, d.day))
        except ValueError:
            continue
    return None

def _extract_jsonld_player(soup):
    """
    Transfermarkt met souvent un bloc <script type="application/ld+json"> contenant birthDate, height, name…
    """
    scripts = soup.select('script[type="application/ld+json"]')
    for sc in scripts:
        raw = sc.string or sc.get_text(strip=True)
        if not raw:
            continue
        try:
            data = json.loads(raw)
        except Exception:
            continue

        # Parfois c'est une liste
        items = data if isinstance(data, list) else [data]
        for it in items:
            if not isinstance(it, dict):
                continue
            t = (it.get("@type") or "").lower()
            if t in ("person", "sportsplayer"):
                return it
    return None

def scrape_transfermarkt(url: str):
    """Scrape les données depuis une page de profil Transfermarkt - Version robuste avec JSON-LD et fallbacks."""
    data = {}
    try:
        resp = _http_get(url)
        if resp is None:
            return {}
        soup = BeautifulSoup(resp.text, "html.parser")

        # --- 1) JSON-LD (le plus stable) ---
        jsonld = _extract_jsonld_player(soup)
        if jsonld:
            name = _clean_text(jsonld.get("name", "")) or None
            if name:
                data["name"] = name

            birth = jsonld.get("birthDate")
            age = _age_from_birthdate_str(birth) if birth else None  # ✅ Fix: utilise _age_from_birthdate_str pour string
            if age is not None:
                data["age"] = age

            # height peut être "1.78 m" ou "1.78"
            height = jsonld.get("height")
            if isinstance(height, str) and height.strip():
                data["height"] = _clean_text(height)
            elif isinstance(height, (int, float)):
                data["height"] = f"{height} m"

        # --- 2) Header classique ---
        name_elem = soup.select_one("h1.data-header__headline-wrapper, h1.data-header__headline")
        if name_elem and not data.get("name"):
            data["name"] = re.sub(r"^#\d+\s*", "", name_elem.get_text(" ", strip=True))

        mv_elem = soup.select_one(".data-header__market-value-wrapper")
        if mv_elem:
            for update in mv_elem.select(".data-header__last-update"):
                update.decompose()
            mv_text = mv_elem.get_text("", strip=True)
            m = re.search(r"(€\s?[\d.,]+\s?[mk]?)", mv_text, re.IGNORECASE)
            data["market_value"] = _clean_text(m.group(1)) if m else mv_text

        club_link = soup.select_one(".data-header__club a, .data-header__club-info a[href*='/verein/']")
        if club_link:
            data["current_club"] = _clean_text(club_link.get_text(strip=True) or club_link.get("title"))

        image = soup.select_one(".data-header__profile-image[src]")
        if image and image["src"].startswith(("https://img.a.transfermarkt.technology/", "https://img.a.transfermarkt.com/")):
            data["image_url"] = image["src"]

        # Deux présentations, par ligne ou par paires de cellules adjacentes.
        for lab in soup.select(".info-table__label, .info-table__content--regular"):
            val = lab.find_next_sibling(class_=["info-table__content", "info-table__content--bold"])
            if not val:
                continue
            label = lab.get_text(" ", strip=True).lower()
            content = _clean_text(val.get_text(" ", strip=True))
            if not content or content == "-":
                continue

            # AGE (si JSON-LD absent)
            if ("date of birth" in label) or ("geburtsdatum" in label) or ("date de naissance" in label):
                # souvent: "Dec 20, 1998 (26)"
                if "age" in label or "(" in content:
                    m = re.search(r"\((\d+)\)", content)
                    if m:
                        data["age"] = int(m.group(1))

            # NATIONALITY
            if any(x in label for x in ["nationality", "nationalität", "nationalité", "citizenship", "staatsangehörigkeit"]):
                flag = val.select_one("img[title]")
                nat = flag["title"] if flag else content
                nat = re.sub(r"[\U0001F1E6-\U0001F1FF]", "", nat)  # flags
                nat = re.sub(r"[\U0001F300-\U0001F9FF]", "", nat)  # emojis
                nat = nat.split("\n")[0].split(",")[0].split("|")[0]
                nat = _clean_text(nat.strip(".,;:!?()[]{}"))
                if nat:
                    data["nationality"] = nat

            # POSITION
            if any(x in label for x in ["position", "poste"]):
                # Ex: "Centre-Forward" ou "Right-Back"
                if content:
                    pos = content.strip()
                    pos = re.sub(r"\s+", " ", pos)
                    data["position_tm"] = pos
                    data["position"] = pos

            # HEIGHT
            if any(x in label for x in ["height", "größe", "taille"]):
                if content:
                    data["height"] = content.replace(",", ".")

        # Les autres tableaux du profil peuvent décrire la sélection nationale
        # ou les transferts. Seul le bloc saisonnier dédié sert aux statistiques.
    except (ValueError, KeyError, TypeError, AttributeError):
        return {}

    return data


def _extract_tm_player_id(tm_url: str | None) -> str | None:
    if not tm_url:
        return None
    match = re.search(r'/spieler/(\d+)', tm_url)
    return match.group(1) if match else None

def fetch_tm_ceapi_stats(player_id: str) -> dict | None:
    """Récupère les stats saison via l'API JSON Transfermarkt (ceapi)."""
    try:
        api_url = f"https://www.transfermarkt.com/ceapi/player/{player_id}/performance"
        response = _http_get(api_url, accept_json=True)
        if response is None:
            return None

        competitions = response.json()
        if not isinstance(competitions, list) or not competitions:
            return None

        # Une statistique absente dans une compétition rend le total inconnu.
        season_label = competitions[0].get("nameSeason")
        if not season_label:
            return None
        rows = [c for c in competitions if c.get("nameSeason") == season_label]

        def total(*fields):
            values = [row.get(field) for row in rows for field in fields]
            if any(not str(value).strip().isdigit() for value in values):
                return None
            return sum(int(value) for value in values)

        totals = {
            "appearances": total("gamesPlayed"),
            "goals": total("goalsScored"),
            "assists": total("assists"),
            "minutes_played": total("minutesPlayed"),
            "yellow_cards": total("yellowCards"),
            "red_cards": total("redCards", "secondYellowCards"),
        }
        if not _has_stats(totals):
            return None

        if totals["appearances"]:
            for field in ("goals", "assists"):
                if totals[field] is not None:
                    totals[f"{field}_per_match"] = round(totals[field] / totals["appearances"], 3)

        totals["stats_source"] = "transfermarkt_ceapi"
        totals["stats_season"] = season_label
        totals["stats_available"] = True
        return totals
    except Exception as exc:
        print(f"-> Erreur TM ceapi stats pour {player_id}: {exc}")
        return None

def fetch_player_statistics(
    player_name: str,
    tm_url: str | None = None,
    club_hint: str | None = None,
) -> dict | None:
    """Agrège les stats depuis la meilleure source disponible (TM ceapi puis FBref)."""
    player_id = _extract_tm_player_id(tm_url)
    if player_id:
        tm_stats = fetch_tm_ceapi_stats(player_id)
        if tm_stats:
            print(
                f"-> Stats TM ceapi: {tm_stats.get('goals')}G {tm_stats.get('assists')}A "
                f"{tm_stats.get('appearances')}MJ (saison {tm_stats.get('stats_season')})"
            )
            return tm_stats

    season = current_fb_season()
    fb_stats = fbref_stats_for_player(player_name, season=season, club_hint=club_hint)
    if fb_stats:
        fb_stats["stats_source"] = "fbref"
        fb_stats["stats_season"] = fb_stats.get("fbref_season") or None
        fb_stats["stats_available"] = True
        print(
            f"-> Stats FBref: {fb_stats.get('goals')}G {fb_stats.get('assists')}A "
            f"{fb_stats.get('appearances')}MJ (saison {fb_stats.get('stats_season')})"
        )
        return fb_stats

    return None

def fbref_search_player_urls(player_name: str, limit: int = 8) -> list:
    return fbref_search_candidates(player_name, limit)


def scrape_fbref_stats(player_name: str, season=None, tm_club=None) -> dict:
    return fbref_stats_for_player(player_name, season or current_fb_season(), tm_club) or {}


# ========== FBREF SCRAPING (Stats saison courante) ==========
FBREF_BASE = "https://fbref.com"
FBREF_SEARCH = "https://fbref.com/en/search/search.fcgi?search={q}"

def _fbref_uncomment(html: str) -> str:
    # FBref met énormément de tables dans <!-- ... -->
    return re.sub(r"<!--|-->", "", html)

def fbref_search_candidates(player_name: str, limit: int = 8) -> list[dict]:
    q = quote(player_name.strip())
    url = FBREF_SEARCH.format(q=q)
    response = _http_get(url, referer=FBREF_BASE)
    if response is None:
        print(f"-> FBref search blocked or unavailable for {player_name}")
        return []

    soup = BeautifulSoup(_fbref_uncomment(response.text), "html.parser")

    out = []
    for anchor in soup.select('div.search-item-name a[href^="/en/players/"]'):
        href = anchor.get("href")
        name = anchor.get_text(strip=True)
        if href and name:
            out.append({"name": name, "url": FBREF_BASE + href})
            if len(out) >= limit:
                break

    if not out:
        for anchor in soup.select('a[href^="/en/players/"]'):
            href = anchor.get("href")
            name = anchor.get_text(strip=True)
            if href and name:
                out.append({"name": name, "url": FBREF_BASE + href})
                if len(out) >= limit:
                    break

    return out

def fbref_scrape_standard(player_url: str, season: str | None = None, club_hint: str | None = None) -> dict | None:
    response = _http_get(player_url, referer=FBREF_BASE)
    if response is None:
        return None
    soup = BeautifulSoup(_fbref_uncomment(response.text), "html.parser")

    table = soup.select_one("table#stats_standard_dom_lg") or soup.select_one("table#stats_standard")
    if not table:
        return None

    rows = table.select("tbody tr")
    best = None
    best_score = -1

    for row in rows:
        # skip separators
        if "class" in row.attrs and "thead" in row.get("class", []):
            continue

        season_txt = row.select_one('th[data-stat="season"]')
        season_txt = season_txt.get_text(strip=True) if season_txt else ""

        mp = row.select_one('td[data-stat="games"]') or row.select_one('td[data-stat="mp"]')
        gls = row.select_one('td[data-stat="goals"]') or row.select_one('td[data-stat="gls"]')
        ast = row.select_one('td[data-stat="assists"]') or row.select_one('td[data-stat="ast"]')
        mins = row.select_one('td[data-stat="minutes"]') or row.select_one('td[data-stat="min"]')
        squad = row.select_one('td[data-stat="squad"]')

        def to_int(cell):
            if not cell:
                return None
            t = cell.get_text(strip=True).replace(",", "")
            return int(t) if t.isdigit() else None

        mp_i = to_int(mp)
        gls_i = to_int(gls)
        ast_i = to_int(ast)
        mins_i = to_int(mins)
        squad_txt = squad.get_text(" ", strip=True) if squad else ""

        if not season_txt or (season and season_txt != season):
            continue
        score = mins_i or 0
        if club_hint and club_hint.lower() in squad_txt.lower():
            score += 50_000     # bonus si club match

        if score > best_score:
            best_score = score
            best = {
                "fbref_url": player_url,
                "fbref_season": season_txt,
                "appearances": mp_i,
                "goals": gls_i,
                "assists": ast_i,
                "minutes_played": mins_i,
            }

    return best

def fbref_stats_for_player(player_name: str, season: str | None = None, club_hint: str | None = None) -> dict | None:
    candidates = fbref_search_candidates(player_name, limit=8)
    if not candidates:
        return None

    urls = {
        candidate["url"] for candidate in candidates
        if _normalize_name_for_match(candidate["name"]) == _normalize_name_for_match(player_name)
    }
    if len(urls) != 1:
        return None
    stats = fbref_scrape_standard(urls.pop(), season=season, club_hint=club_hint)
    return stats if stats and _has_stats(stats) else None


# ========== WIKIDATA SCRAPING (Source stable pour données de base) ==========

WIKIDATA_API = "https://www.wikidata.org/w/api.php"
WIKIDATA_ENTITY = "https://www.wikidata.org/wiki/Special:EntityData/{qid}.json"

def _parse_wikidata_time(time_str: str) -> date | None:
    # "+2006-07-13T00:00:00Z"
    try:
        s = time_str.strip()
        if s.startswith("+"):
            s = s[1:]
        return date.fromisoformat(s.split("T")[0])
    except Exception:
        return None

def _age_from_dob(dob: date) -> int:
    today = date.today()
    return today.year - dob.year - ((today.month, today.day) < (dob.month, dob.day))

def _clean_text(s: str | None) -> str | None:
    if not s:
        return None
    s = re.sub(r"[\u200b\u200e\u200f]", "", s)
    s = " ".join(s.split()).strip()
    return s or None

def _pos_normalize(label: str) -> str:
    l = (label or "").lower()
    # normalisation simple pour ton UI
    if "goalkeeper" in l or "gardien" in l:
        return "Goalkeeper"
    if "defender" in l or "back" in l or "défenseur" in l:
        return "Defender"
    if "midfielder" in l or "milieu" in l:
        return "Midfielder"
    if "forward" in l or "winger" in l or "atta" in l:
        return "Forward"
    # fallback
    return label

def _is_footballer(description: str) -> bool:
    if re.search(r"\b(rugby|australian rules|gaelic|american football|canadian football)\b", description):
        return False
    return any(term in description for term in ("footballer", "soccer player", "association football player"))


def wikidata_search_qid(player_name: str, lang: str = "en") -> str | None:
    params = {
        "action": "wbsearchentities",
        "format": "json",
        "search": player_name,
        "language": lang,
        "limit": 8,
        "type": "item"
    }
    r = _http_get(WIKIDATA_API, params=params, accept_json=True)
    if r is None:
        return None
    data = r.json()
    results = data.get("search", [])
    if not results:
        return None

    matches = set()
    for result in results:
        description = (result.get("description") or "").lower()
        labels = (result.get("label"), (result.get("match") or {}).get("text"))
        if not _is_footballer(description):
            continue
        if any(_name_similarity(label, player_name) == 1 for label in labels):
            matches.add(result["id"])
    if len(matches) > 1:
        raise ValueError("Plusieurs joueurs portent ce nom.")
    return matches.pop() if matches else None


def wikidata_get_entity(qid: str) -> dict | None:
    url = WIKIDATA_ENTITY.format(qid=qid)
    r = _http_get(url, accept_json=True)
    if r is None:
        return None
    return r.json()

def _wd_get_label(entity: dict, qid: str, lang="en") -> str | None:
    try:
        labels = entity["entities"][qid]["labels"]
        return labels.get(lang, {}).get("value") or labels.get("fr", {}).get("value")
    except Exception:
        return None

def _wd_claims(entity: dict, qid: str, pid: str) -> list:
    try:
        return entity["entities"][qid]["claims"].get(pid, [])
    except Exception:
        return []

def _wd_first_qid(entity: dict, qid: str, pid: str) -> str | None:
    claims = _wd_claims(entity, qid, pid)
    for c in claims:
        dv = c.get("mainsnak", {}).get("datavalue", {}).get("value")
        if isinstance(dv, dict) and "id" in dv:
            return dv["id"]
    return None

def _wd_time(entity: dict, qid: str, pid: str) -> date | None:
    claims = _wd_claims(entity, qid, pid)
    if not claims:
        return None
    dv = claims[0].get("mainsnak", {}).get("datavalue", {}).get("value", {})
    t = dv.get("time")
    return _parse_wikidata_time(t) if t else None

def _wd_quantity(entity: dict, qid: str, pid: str) -> tuple[float | None, str | None]:
    # returns (amount, unit_url)
    claims = _wd_claims(entity, qid, pid)
    if not claims:
        return None, None
    dv = claims[0].get("mainsnak", {}).get("datavalue", {}).get("value", {})
    amount = dv.get("amount")
    unit = dv.get("unit")
    try:
        if amount is None:
            return None, unit
        return float(str(amount).replace("+", "")), unit
    except Exception:
        return None, unit

def _wd_active_teams(entity, qid):
    """Sélectionner les équipes avant de demander les libellés, par ordre de début."""
    teams = []
    for claim in _wd_claims(entity, qid, "P54"):
        if claim.get("rank") == "deprecated":
            continue
        qualifiers = claim.get("qualifiers", {})
        start = (qualifiers.get("P580") or [{}])[0].get("datavalue", {}).get("value", {}).get("time", "")
        end = (qualifiers.get("P582") or [{}])[0].get("datavalue", {}).get("value", {}).get("time")
        if "P582" in qualifiers and (not end or end[1:11] <= date.today().isoformat()):
            continue
        if start and start[1:11] > date.today().isoformat():
            continue
        team = claim.get("mainsnak", {}).get("datavalue", {}).get("value", {}).get("id")
        if team:
            teams.append((start, team))
    return [team for _, team in sorted(teams, reverse=True)]


def _wd_labels(qids):
    ids = list(dict.fromkeys(qid for qid in qids if qid))
    if not ids:
        return {}
    response = _http_get(WIKIDATA_API, params={
        "action": "wbgetentities", "ids": "|".join(ids[:50]), "format": "json",
        "props": "labels", "languages": "en|fr",
    }, accept_json=True)
    if response is None:
        return {}
    try:
        labels = response.json()
    except ValueError:
        return {}
    return {qid: _wd_get_label(labels, qid) for qid in ids}


def _wikipedia_league_stats(soup, season):
    """Ne lire que les colonnes identifiées du championnat de la saison visée."""
    expected = {season, season[:5] + season[-2:]}
    matches = []
    for table in soup.select("table.wikitable"):
        rows = table.select("tr")
        if len(rows) < 3:
            continue
        headings = [[th.get_text(" ", strip=True).lower() for th in row.select("th")] for row in rows[:2]]
        if headings[0][:3] != ["club", "season", "league"] or headings[1][:3] != ["division", "apps", "goals"]:
            continue
        for row in rows[2:]:
            for note in row.select("sup"):
                note.decompose()
            cells = row.find_all(["td", "th"], recursive=False)
            # La cellule club est souvent commune à plusieurs lignes (rowspan).
            for index, cell in enumerate(cells[:2]):
                label = cell.get_text(strip=True).replace("–", "-")
                if label not in expected:
                    continue
                league = cells[index + 1:index + 4]
                if len(league) != 3 or any(c.get("colspan", "1") != "1" for c in league):
                    continue
                division, apps, goals = (c.get_text(strip=True) for c in league)
                if not division or division.isdigit() or not apps.isdecimal() or not goals.isdecimal():
                    continue
                matches.append({
                    "appearances": int(apps), "goals": int(goals),
                    "stats_source": "Wikipedia · " + division, "stats_season": season,
                })
    # Plusieurs clubs sur une saison : ne pas attribuer une somme partielle.
    return matches[0] if len(matches) == 1 else {}


def _wikipedia_profile(player_name, qid=None):
    """Secours quand l'API Wikidata ne fournit pas de fiche exploitable."""
    title = player_name.title() if player_name.islower() or player_name.isupper() else player_name
    url = "https://en.wikipedia.org/wiki/" + quote(title.replace(" ", "_"), safe="")
    response = _http_get(url)
    if response is None:
        return None
    soup = BeautifulSoup(response.text, "html.parser")
    if qid:
        wikidata_link = soup.select_one("#t-wikibase a[href]")
        linked_qid = re.search(r"/(Q\d+)\b", wikidata_link["href"]) if wikidata_link else None
        linked_qid = linked_qid or re.search(r'"wgWikibaseItemId"\s*:\s*"(Q\d+)"', response.text)
        page_qid = linked_qid[1] if linked_qid else None
        if not page_qid:
            summary_url = url.replace("/wiki/", "/api/rest_v1/page/summary/")
            summary = _http_get(summary_url, accept_json=True)
            if summary is None:
                return None
            try:
                page_qid = summary.json().get("wikibase_item")
            except (ValueError, AttributeError):
                return None
        if page_qid != qid:
            return None
    box = soup.select_one("table.infobox.vcard")
    heading = soup.select_one("h1") or soup.select_one("title")
    if not box or not heading:
        return None
    name = heading.get_text(" ", strip=True).removesuffix(" - Wikipedia")
    name = re.sub(r" \(footballer.*\)$", "", name)
    if _name_similarity(name, player_name) != 1:
        return None
    for note in box.select("sup, style"):
        note.decompose()
    fields = {}
    for row in box.select("tr"):
        label, value = row.find("th"), row.find("td")
        if label and value:
            fields[label.get_text(" ", strip=True).lower()] = value.get_text(" ", strip=True)
    position = fields.get("position") or fields.get("position(s)") or ""
    if not re.search(r"\b(goalkeeper|defender|back|midfielder|forward|winger|striker)\b", position, re.I):
        return None
    if "senior career" not in box.get_text(" ", strip=True).lower():
        return None
    out = {"name": name, "position": position, "source_wikipedia": url}
    out.update(_wikipedia_league_stats(soup, current_fb_season()))
    if fields.get("current team"):
        out["current_club"] = fields["current team"]
    dob = box.select_one(".bday")
    if dob:
        out["age"] = _age_from_birthdate_str(dob.get_text(strip=True))
    height = re.search(r"\b(\d[.]\d{1,2})\s*m\b", fields.get("height", ""))
    if height:
        out["height"] = height[1] + " m"
    photo = box.select_one(".infobox-image img[src]")
    if photo and re.match(r"^(https:)?//upload\.wikimedia\.org/", photo["src"]):
        out["image_url"] = photo["src"] if photo["src"].startswith("https:") else "https:" + photo["src"]
    return out


def wikidata_profile(player_name: str) -> dict | None:
    qid = None
    try:
        qid = wikidata_search_qid(player_name, lang="en")
        entity = wikidata_get_entity(qid) if qid else None
    except (requests.RequestException, json.JSONDecodeError):
        entity = None
    if not entity or not entity.get("entities", {}).get(qid):
        return _wikipedia_profile(player_name, qid)

    out = {"wikidata_qid": qid, "name": _wd_get_label(entity, qid, "en") or player_name}

    # age (P569)
    dob = _wd_time(entity, qid, "P569")
    if dob:
        out["age"] = _age_from_dob(dob)

    nat_qid = _wd_first_qid(entity, qid, "P27")
    pos_qid = _wd_first_qid(entity, qid, "P413")
    teams = _wd_active_teams(entity, qid)
    labels = _wd_labels([nat_qid, pos_qid, *teams])
    if labels.get(nat_qid):
        out["nationality"] = labels[nat_qid]
    if labels.get(pos_qid):
        out["position"] = _pos_normalize(labels[pos_qid])
    for team in teams:
        label = labels.get(team)
        if label and not _is_reserve_team(label) and not re.search(r"\bnational\b", label, re.I):
            out["current_club"] = label
            break

    # height (P2048) - ✅ Fix: gestion cm -> m
    amount, unit = _wd_quantity(entity, qid, "P2048")
    if amount is not None:
        # unit url finira souvent par Q11573 (metre) ou Q174728 (centimetre)
        if unit and unit.endswith("Q174728"):  # centimetre
            out["height"] = f"{amount/100:.2f} m"
        elif unit and unit.endswith("Q11573"):
            out["height"] = f"{amount:.2f} m"

    # image (P18)
    p18 = _wd_claims(entity, qid, "P18")
    if p18:
        dv = p18[0].get("mainsnak", {}).get("datavalue", {}).get("value")
        if isinstance(dv, str) and dv.strip():
            out["image_url"] = f"https://commons.wikimedia.org/wiki/Special:FilePath/{quote(dv)}"

    # nettoyage
    out = {k: _clean_text(v) if isinstance(v, str) else v for k, v in out.items()}
    return out

def merge_keep_existing(dst: dict, src: dict) -> dict:
    """
    Merge src dans dst en ne remplaçant que si la valeur src n'est pas None/vide.
    """
    for k, v in src.items():
        if v is not None and v != "":
            dst[k] = v
    return dst

def merge_supplement(dst: dict, src: dict, protected_keys: set[str]) -> dict:
    """Complète dst avec src sans écraser les champs déjà renseignés."""
    for key, value in src.items():
        if key in protected_keys and dst.get(key):
            continue
        if value is not None and value != "":
            dst[key] = value
    return dst

def _has_stats(data: dict) -> bool:
    return any(data.get(field) is not None for field in ("goals", "assists", "appearances"))

def current_fb_season(today: date | None = None) -> str:
    """Saison FBref probable (format YYYY-YYYY). On bascule en juillet."""
    if today is None:
        today = date.today()
    y = today.year
    return f"{y}-{y+1}" if today.month >= 7 else f"{y-1}-{y}"

def current_season_str() -> str:
    """Alias pour compatibilité."""
    return current_fb_season()

def scrape_wikipedia_image(player_name):
    """Cherche le portrait du joueur d’après son nom complet."""
    if not player_name:
        return None

    title = quote(player_name.strip().replace(" ", "_"), safe="")
    try:
        response = _http_get(f"https://en.wikipedia.org/api/rest_v1/page/summary/{title}", accept_json=True)
        if response is None:
            return None
        page = response.json()
        description = (page.get("description") or "").lower()
        if _is_footballer(description):
            return (page.get("thumbnail") or {}).get("source")
    except (requests.RequestException, ValueError, AttributeError):
        pass
    return None


def scrape_and_save_player_data(player_name: str):
    """N’enregistre un profil que si une source a permis de l’identifier."""
    name = " ".join(player_name.split())
    if not name:
        return None
    state = _ImportState(time.monotonic() + 16)
    token = _import_state.set(state)
    try:
        player = _collect_player(name)
        if not player and state.attempted and not state.responded:
            raise requests.ConnectionError("Sources externes indisponibles.")
        return save_player_to_db(player) if player else None
    finally:
        _import_state.reset(token)


def _collect_player(name):
    data = {}
    tm_url = get_player_page_url(name, "transfermarkt")
    if tm_url:
        profile = scrape_transfermarkt(tm_url)
        if profile and profile.get("name") and _score_tm_candidate(profile["name"], tm_url, name) >= 0.80:
            data.update(profile, source_transfermarkt=tm_url)

    try:
        wd = wikidata_profile(data.get("name", name))
        if wd and not (wd.get("age") and data.get("age") and wd["age"] != data["age"]):
            data = merge_supplement(data, wd, set(data))
    except (requests.RequestException, ValueError, KeyError, TypeError, AttributeError):
        pass
    if not data.get("name") or not any(data.get(k) for k in (
        "current_club", "age", "market_value", "position", "nationality", "height"
    )):
        return None

    try:
        stats = fetch_player_statistics(
            data["name"], tm_url=data.get("source_transfermarkt"), club_hint=data.get("current_club"),
        )
        if stats:
            # Remplacer le bloc en entier. Ne pas compléter les chiffres d’une
            # saison avec des valeurs provenant d’une autre compétition.
            for field in STAT_FIELDS:
                data.pop(field, None)
            data.update(stats)
    except (requests.RequestException, ValueError, KeyError, TypeError, AttributeError):
        pass

    if not _has_stats(data) and not data.get("source_wikipedia"):
        wiki = _wikipedia_profile(data["name"], data.get("wikidata_qid"))
        if wiki and not (wiki.get("age") and data.get("age") and wiki["age"] != data["age"]):
            merge_supplement(data, wiki, set(data))
    data["stats_available"] = _has_stats(data)
    if not data.get("image_url"):
        data["image_url"] = scrape_wikipedia_image(data["name"])
    return data


if __name__ == "__main__":
    init_db()
    players_to_scrape = ["Jude Bellingham", "Lamine Yamal", "Fredy Guarín"]
    for name in players_to_scrape:
        scrape_and_save_player_data(name)
        time.sleep(2)
    print("\n--- Scraping de test terminé. ---")
